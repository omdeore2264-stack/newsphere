const toolsStyle = document.createElement('link');
toolsStyle.rel = 'stylesheet';
toolsStyle.href = 'css/story-tools.css';
document.head.appendChild(toolsStyle);
const linkedStory = Number(new URLSearchParams(location.search).get('story'));
const initialStory = Number.isSafeInteger(linkedStory) && linkedStory > 0 ? linkedStory : null;
let mapObserver;

function safeURL(value) {
    try {
        const url = new URL(value);
        return ["http:", "https:"].includes(url.protocol) &&
               !url.username && !url.password
            ? url.href
            : "";
    } catch {
        return "";
    }
}
const STORY_API = "http://127.0.0.1:8000/api/storyscope";
const storyList = document.getElementById("storyList");
const detailPanel = document.getElementById("detailPanel");
const statusBox = document.getElementById("status");
let stories = [];
let selectedStoryId = null;

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[char]);
}

function setStatus(message, error = false) {
    statusBox.textContent = message;
    statusBox.className = error ? "status error" : "status";
}

async function request(url, options = {}) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.detail || `Request failed (${response.status})`);
    }
    return data;
}

async function loadStories() {
    setStatus("Loading stories from NewsSphere...");
    storyList.innerHTML = "";
    try {
        let data = await request(`${STORY_API}/stories?limit=100`);
        if (!data.stories?.length) {
            setStatus("Checking news feeds for stories…");
            await request("http://127.0.0.1:8000/api/news/").catch(()=>null);
            data = await request(`${STORY_API}/stories?limit=100`);
            if (!data.stories?.length) detailPanel.innerHTML = '<div class="empty-state">No feed reports available yet. <a href="time-machine.html#historicalExplorer">Browse Year Highlights</a></div>';
        }
        stories = (data.stories || []).slice().sort((a,b)=>Number(b.article_count>1)-Number(a.article_count>1));
        document.getElementById("storyCount").textContent = data.total ?? stories.length;

        const articleTotal = stories.reduce((sum, story) => sum + (story.article_count || 0), 0);
        const publishers = new Set(stories.flatMap(story =>
            (story.articles || []).map(article => article.source).filter(Boolean)
        ));
        document.getElementById("articleCount").textContent = articleTotal;
        document.getElementById("sourceCount").textContent = publishers.size;

        renderStories(stories);
        setStatus(`${stories.length} stories loaded successfully.`);
        if (!selectedStoryId && (initialStory || stories.length)) selectStory(initialStory || stories[0].id);
        else if (selectedStoryId && stories.some(s => s.id === selectedStoryId)) selectStory(selectedStoryId);
    } catch (error) {
        setStatus(error.message, true);
        storyList.innerHTML = `<p class="story-meta">${escapeHTML(error.message)}</p>`;
    }
}

function renderStories(items) {
    storyList.innerHTML = "";
    if (!items.length) {
        storyList.innerHTML = '<p class="story-meta">No matching stories found.</p>';
        return;
    }
    items.forEach(story => {
        const button = document.createElement("button");
        button.className = `story-item ${story.id === selectedStoryId ? "active" : ""}`;
        button.innerHTML = `
            <span class="category">${escapeHTML(story.category || "News")}</span>
            <strong>${escapeHTML(story.headline)}</strong>
            <span class="story-meta">${story.article_count===1?'Single report':story.article_count+' reports connected'}</span>`;
        button.addEventListener("click", () => selectStory(story.id));
        storyList.appendChild(button);
    });
}

async function selectStory(id) {
    selectedStoryId = id;
    renderStories(stories.filter(story =>
        story.headline.toLowerCase().includes(document.getElementById("storySearch").value.toLowerCase())
    ));
    mapObserver?.disconnect();

    detailPanel.innerHTML = '<div class="empty-state">Loading story details...</div>';
    try {
        const data = await request(`${STORY_API}/stories/${id}`);
        if(selectedStoryId === id) renderStory(data);
    } catch (error) {
        if(selectedStoryId !== id) return;
        detailPanel.innerHTML = `<div class="empty-state">${escapeHTML(error.message)}</div>`;
    }
}

function renderStory(story) {
    const articles = story.articles || [];
    detailPanel.innerHTML = `
        <div class="detail-header">
            <p class="eyebrow">${escapeHTML(story.category || "NEWS STORY")}</p>
            <h2>${escapeHTML(story.headline)}</h2>
            <div class="detail-meta">${articles.length} connected reports · Story ID ${story.id}</div>
            ${story.summary ? `<p>${escapeHTML(story.summary)}</p>` : ""}
        </div>
        <section id="reportMap" class="ns-tools" hidden></section>
        <section id="sourcePair" class="ns-tools" hidden></section>
        <div class="article-list">
            ${articles.map(article => `
                <article class="article-card">
                    <span class="category">${escapeHTML(article.source || "Publisher")}</span>
                    <h3>${escapeHTML(article.title)}</h3>
                    <p>${escapeHTML(article.description || "No description available.")}</p>
                    <p class="story-meta">Published: ${escapeHTML(article.published_at || "Date unavailable")}</p>
                    <a href="${escapeHTML(safeURL(article.url))}" target="_blank" rel="noopener noreferrer">Read original report ↗</a>
                </article>`).join("")}
        </div>
        <div class="action-row">
            <button id="analyzeBtn" class="analyze-btn">✦ Analyze with AI</button>
            <span class="story-meta">AI analysis uses the connected reports.</span>
        </div>
        <div id="analysisResult"></div>`;

    mountReportMap(story,articles);
    mountSourcePair(articles);
    document.getElementById("analyzeBtn").addEventListener("click", () => analyzeStory(story.id));
}

function renderAnalysis(data) {
    const root = document.getElementById("analysisResult");
    const analysis = data.analysis || {};
    const section = (title, content) => `
        <h3>${escapeHTML(title)}</h3>
        <div class="analysis-card">${content}</div>`;

    const list = (items, formatter) => {
        if (!Array.isArray(items) || !items.length) return "<p>No information returned for this section.</p>";
        return `<ul>${items.map(item => `<li>${formatter(item)}</li>`).join("")}</ul>`;
    };

    let html = '<div class="analysis"><p class="eyebrow">GEMINI AI STORY ANALYSIS</p>';
    html += section("Story summary", `<p>${escapeHTML(analysis.summary || "No summary available.")}</p>`);

    html += section("Key facts", list(analysis.key_facts, item => {
        const fact = typeof item === "string" ? item : item.fact;
        const sources = typeof item === "object" && Array.isArray(item.sources)
            ? item.sources.map(s => `<span class="source-tag">${escapeHTML(s)}</span>`).join("") : "";
        return `<strong>${escapeHTML(fact)}</strong><br>${sources}`;
    }));

    html += section("Perspectives", list(analysis.perspectives, item =>
        escapeHTML(typeof item === "string" ? item : JSON.stringify(item))
    ));
    html += section("Claims", list(analysis.claims, item =>
        escapeHTML(typeof item === "string" ? item : JSON.stringify(item))
    ));
    html += section("Event timeline", list(analysis.timeline, item =>
        escapeHTML(typeof item === "string" ? item : JSON.stringify(item))
    ));
    html += section("Conflicting reports", list(analysis.conflicts, item =>
        escapeHTML(typeof item === "string" ? item : JSON.stringify(item))
    ));
    html += section("Limitations", list(analysis.limitations, item =>
        escapeHTML(typeof item === "string" ? item : JSON.stringify(item))
    ));
    html += `<p class="story-meta">Analyzed ${data.sources_analyzed ?? "—"} source reports. AI output is an analysis of supplied reporting, not independent verification.</p></div>`;
    root.innerHTML = html;
}

async function analyzeStory(id) {
    const button = document.getElementById("analyzeBtn");
    const token = localStorage.getItem("newsphere_token");
    if (!token) {
        setStatus("Please log in to use AI story analysis.", true);
        return;
    }

    button.disabled = true;
    button.textContent = "Analyzing reports...";
    document.getElementById("analysisResult").innerHTML =
        '<p class="story-meta">Gemini is analyzing the connected reports. Please wait...</p>';

    try {
        const data = await request(`${STORY_API}/stories/${id}/analyze`, {
            method: "POST",
            headers: { "Authorization": `Bearer ${token}` }
        });
        if(!button.isConnected)return;
        renderAnalysis(data);
        setStatus("AI analysis completed successfully.");
    } catch (error) {
        if(!button.isConnected)return;
        document.getElementById("analysisResult").innerHTML =
            `<p class="status error">${escapeHTML(error.message)}</p>`;
        setStatus(error.message, true);
    } finally {
        button.disabled = false;
        button.textContent = "✦ Analyze with AI";
    }
}

document.getElementById("storySearch").addEventListener("input", event => {
    const query = event.target.value.toLowerCase();
    renderStories(stories.filter(story => story.headline.toLowerCase().includes(query)));
});

document.getElementById("refreshBtn").addEventListener("click", loadStories);
loadStories();


function mountReportMap(story, articles) {
    const box = document.querySelector('#reportMap');
    if (!articles.length) return;
    const groups = new Map();
    articles.forEach(a => {
        const source = a.source || 'Unknown publisher';
        if (!groups.has(source)) groups.set(source, []);
        groups.get(source).push(a);
    });
    const names = Array.from(groups.keys());
    box.hidden = false;
    box.innerHTML = `
      <div class="ns-bar"><b>STORY MAP · ${names.length} SOURCES</b>
      <a href="time-machine.html?story=${encodeURIComponent(story.id)}">History replay →</a></div>
      <canvas aria-hidden="true"></canvas>
      <div class="ns-bar"><select aria-label="Publisher">${names.map((s,i)=>`<option value="${i}">${escapeHTML(s)}</option>`).join('')}</select>
      <button aria-label="Zoom out">−</button><button aria-label="Zoom in">+</button><button>Reset</button></div>
      <small>Drag to rotate · Select a publisher to explore its reports</small>
      <div class="ns-info" aria-live="polite"></div>
      <div class="ns-bar"><button>Previous</button><button>Next</button><span></span></div>`;
    const canvas = box.querySelector('canvas'), ctx = canvas.getContext('2d');
    const selector = box.querySelector('select');
    const [minus,plus,reset,prev,next] = box.querySelectorAll('button');
    let yaw=0, pitch=0, zoom=1, active=0, report=0, nodes=[], drag=null;
    const tau = 2*Math.PI;
    function draw(){
        const w=canvas.clientWidth,h=canvas.clientHeight, d=Math.min(devicePixelRatio,2);
        canvas.width=w*d; canvas.height=h*d;
        ctx.scale(d,d);
        const cx=w/2,cy=h/2,r=Math.min(w*.33,h*.34)*zoom;
        ctx.textAlign='center'; ctx.font='600 12px system-ui';
        // Page dense groups so every publisher remains reachable via the selector.
        const count=w<410?4:8;
        const first=Math.floor(active/count)*count, page=names.slice(first,first+count);
        nodes=page.map((name,i)=>{
            const t=tau*i/page.length+yaw;
            const x=Math.sin(t), y=-Math.cos(t), z=.44*Math.sin(2*t+.5);
            const depth=y*Math.sin(pitch)+z*Math.cos(pitch);
            const k=1/(1-.26*depth);
            return {id:first+i,name,x:cx+r*x*k*1.12,y:cy+r*(y*Math.cos(pitch)-z*Math.sin(pitch))*k*.86,k};
        }).sort((a,b)=>a.k-b.k);
        for(const n of nodes){
            ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(n.x,n.y);
            ctx.strokeStyle=n.id===active?'#ffc887':'#6fdaba88';ctx.stroke();
        }
        function dot(x,y,size,color){
            ctx.beginPath();ctx.arc(x,y,size,0,tau);ctx.fillStyle=color;
            ctx.shadowColor=color;ctx.shadowBlur=14;ctx.fill();ctx.shadowBlur=0;
        }
        dot(cx,cy,22,'#a2ffda');ctx.fillStyle='#003629';ctx.fillText('Story',cx,cy+4);
        for(const n of nodes){
            const on=n.id===active;
            dot(n.x,n.y,(on?10:7)*n.k,on?'#ffc887':'#82ebcc');
            const label=n.name.length>15?n.name.slice(0,13)+'…':n.name;
            const half=Math.min(w/2,ctx.measureText(label).width/2+3);
            n.lx=Math.min(w-half,Math.max(half,n.x)); n.ly=Math.max(13,Math.min(h-5,n.y+(n.y<cy?-16:22)));
            ctx.fillStyle=on?'#ffe2ae':'#fff';ctx.fillText(label,n.lx,n.ly);
        }
    }
    function update(){
        const items=groups.get(names[active]), a=items[report], url=safeURL(a.url);
        selector.value=active;
        box.querySelector('.ns-info').innerHTML=`<small>${escapeHTML(names[active])} · ${escapeHTML(a.published_at?.slice(0,10)||'Undated')}</small>
        <strong>${escapeHTML(a.title)}</strong>${url?`<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">Read report ↗</a>`:''}`;
        prev.disabled=report===0;next.disabled=report===items.length-1;
        box.querySelector('span').textContent=(report+1)+' / '+items.length;
        draw();
    }
    function choose(i){active=i;report=0;update();}
    selector.onchange=()=>choose(Number(selector.value));
    prev.onclick=()=>{report--;update();}; next.onclick=()=>{report++;update();};
    minus.onclick=()=>{zoom=Math.max(.65,zoom-.1);draw();};
    plus.onclick=()=>{zoom=Math.min(1.12,zoom+.1);draw();};
    reset.onclick=()=>{yaw=pitch=0;zoom=1;draw();};
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw,pitch};};
    canvas.onpointermove=e=>{
        if(!drag)return;
        yaw=drag.yaw+(e.clientX-drag.x)/100;
        pitch=Math.max(-.65,Math.min(.65,drag.pitch+(e.clientY-drag.y)/120));draw();
    };
    canvas.onpointercancel=()=>drag=null;
    canvas.onpointerup=e=>{
        if(drag && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
            const n=nodes.slice().reverse().find(p=>Math.hypot(p.x-e.offsetX,p.y-e.offsetY)<17 ||
                (Math.abs(p.lx-e.offsetX)<40 && Math.abs(p.ly-e.offsetY)<10));
            if(n)choose(n.id);
        }
        drag=null;
    };
    mapObserver=new ResizeObserver(draw);mapObserver.observe(canvas);
    update();
}

// Compare stored reporting without sending another AI request.
function headlineTerms(text) {
    const ignored = new Set('a an the is of for on from by in as it to at with and or'.split(' '));
    return new Set((String(text||'').normalize('NFC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)||[])
        .filter(word=>!ignored.has(word)));
}

function mountSourcePair(articles) {
    const box=document.getElementById('sourcePair');
    if(articles.length<2)return;
    box.hidden=false;
    const options=articles.map((a,i)=>
        `<option value="${i}">${i+1} · ${escapeHTML(a.source||'Publisher')} — ${escapeHTML(a.title)}</option>`).join('');
    box.innerHTML=`<div class="ns-bar"><b>COMPARE REPORTS</b></div>
      <small>Compare stored headlines and descriptions. Highlighted headline words appear in only one title. Different wording does not establish a factual disagreement.</small>
      <div class="ns-columns">${['A','B'].map(letter=>`<div><label>Report ${letter}
        <select>${options}</select></label><div class="ns-info"></div></div>`).join('')}</div>
      <small aria-live="polite" class="ns-summary"></small>`;
    const picks=Array.from(box.querySelectorAll('select'));
    const cards=box.querySelectorAll('.ns-info');
    const other=articles.findIndex(a=>a.source && a.source!==articles[0].source);
    picks[1].value=String(other>0?other:1);
    function refresh(){
        const pair=picks.map(p=>articles[Number(p.value)]);
        const sets=pair.map(a=>headlineTerms(a.title));
        pair.forEach((a,i)=>{
            const opposite=1-i;
            for(const opt of picks[i].options)opt.disabled=opt.value===picks[opposite].value;
            const title=String(a.title||'Untitled').split(/([\p{L}\p{N}][\p{L}\p{N}\p{M}]*)/gu).map(t=>{
                const key=t.normalize('NFC').toLowerCase();
                return sets[i].has(key)&&!sets[opposite].has(key)?`<mark>${escapeHTML(t)}</mark>`:escapeHTML(t);
            }).join('');
            const url=safeURL(a.url);
            cards[i].innerHTML=`<small>${escapeHTML(a.source||'Publisher')} · ${escapeHTML(a.published_at?.slice(0,10)||'Undated')}</small>
             <strong>${title}</strong>${escapeHTML(a.description||'No description available.')}
             ${url?`<div><a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">Read original ↗</a></div>`:''}`;
        });
        const shared=[...sets[0]].filter(t=>sets[1].has(t));
        box.querySelector('.ns-summary').textContent=
           (pair[0].source && pair[0].source===pair[1].source?'Same publisher · ':'')+
           'Shared headline terms: '+(shared.join(', ')||'None');
    }
    picks.forEach(p=>p.onchange=refresh);
    refresh();
}
