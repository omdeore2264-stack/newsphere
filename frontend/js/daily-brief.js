(() => {
  "use strict";
  if (document.querySelector("#ns-daily-brief") || !document.querySelector("#latestNews")) return;
  const options = [
    ["audio","Listen to News","Audio briefing","♫"],
    ["ai","AI Daily Summary","A combined news digest","✦"]
  ];
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const root=el("section");root.id="ns-daily-brief";root.setAttribute("aria-label","Daily news brief");
  const header=el("div","db-head");
  const left=el("div");left.append(el("span","db-kicker","YOUR DAILY BRIEF"));
  const greeting=el("h2");left.append(greeting,el("p","db-sub","Here's what happened while you were away."));
  const date=el("div","db-date");
  const dateText=el("strong");date.append(dateText,el("span","","Malegaon, Maharashtra"));
  header.append(left,date);
  const menu=el("div","db-menu");menu.setAttribute("role","group");menu.setAttribute("aria-label","Brief sections");
  const panel=el("div","db-panel");panel.setAttribute("aria-live","polite");
  root.append(header,menu,panel);document.querySelector("#latestNews").before(root);
  function clock(){
    const now=new Date(), fmt=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",hourCycle:"h23"});
    const h=Number(fmt.format(now));greeting.textContent=(h<12?"Good Morning":h<17?"Good Afternoon":"Good Evening")+" 👋";
    dateText.textContent=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"numeric",month:"long"}).format(now);
  }
  clock();setInterval(clock,60000);
  let revision=0, audioRun=0;
  const cache=new Map();
  const base=typeof API_BASE_URL==="string"?API_BASE_URL:"http://127.0.0.1:8000/api";
  async function request(path,init={}){
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),60000);
    try{const r=await fetch(base+path,{...init,signal:controller.signal});if(!r.ok)throw new Error(String(r.status));return await r.json();}
    finally{clearTimeout(timer);}
  }
  async function news(category=""){
    if(!category && typeof currentArticles!=="undefined" && typeof activeCategory!=="undefined" && !activeCategory && currentArticles.length) return currentArticles;
    const now=Date.now(), key=category||"all";
    if(cache.has(key)&&now-cache.get(key).at<120000)return cache.get(key).promise;
    const promise=request("/news/"+(category?"?category="+encodeURIComponent(category):"")).then(r=>Array.isArray(r.articles)?r.articles:[]).catch(e=>{cache.delete(key);throw e;});
    cache.set(key,{at:now,promise});return promise;
  }
  const timestamp=a=>Date.parse(a.published_at||"");
  const day=d=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
  function unique(rows){
    const seen=new Set();
    return rows.filter(a=>a&&a.title).sort((a,b)=>(timestamp(b)||0)-(timestamp(a)||0)).filter(a=>{const key=String(a.title).trim().toLowerCase();if(seen.has(key))return false;seen.add(key);return true;});
  }
  function today(rows){const current=day(new Date());return unique(rows).filter(a=>Number.isFinite(timestamp(a))&&day(new Date(timestamp(a)))===current);}
  const topSet=rows=>{const t=today(rows);return (t.length?t:unique(rows)).slice(0,5);};
  const safeUrl=s=>{try{const u=new URL(s);if(["https:","http:"].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{}return "";};
  const plain=s=>new DOMParser().parseFromString(String(s||""),"text/html").body.textContent.trim();
  function reset(title,subtitle){
    panel.replaceChildren();const head=el("div","db-panel-head");head.append(el("h3","",title));if(subtitle)head.append(el("p","",subtitle));panel.append(head);
  }
  function rows(articles){
    if(!articles.length){panel.append(el("p","db-empty","No matching stories are available right now."));return;}
    const list=el("ol","db-list");
    articles.forEach((a,i)=>{const li=el("li");li.append(el("span","db-number",String(i+1).padStart(2,"0")));
      const body=el("div");const url=safeUrl(a.url);const title=el(url?"a":"strong","db-story",plain(a.title));
      if(url){title.href=url;title.target="_blank";title.rel="noopener noreferrer";}
      const when=Number.isFinite(timestamp(a))?new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}).format(new Date(timestamp(a)))+" IST":"Publication time unavailable";
      body.append(title,el("small","",String(a.source||"News source")+" · "+when));li.append(body);list.append(li);
    });panel.append(list);
  }
  function action(label,fn){const b=el("button","db-action",label);b.type="button";b.addEventListener("click",fn);panel.append(b);return b;}
  function stopAudio(){audioRun++;if("speechSynthesis" in window)window.speechSynthesis.cancel();}
  async function open(key){
    stopAudio();const id=++revision;
    for(const b of menu.children)b.setAttribute("aria-pressed",String(b.dataset.key===key));
    panel.hidden=false;reset(options.find(x=>x[0]===key)[1],"Loading…");
    try{
      // Wait briefly for the homepage's existing first request to avoid a duplicate fetch.
      if(typeof currentArticles!=="undefined"&&!currentArticles.length){
        for(let i=0;i<50&&!currentArticles.length;i++){await new Promise(r=>setTimeout(r,300));if(id!==revision)return;if(document.querySelector("#newsStatus")?.textContent?.includes("Unable"))break;}
      }
      const all=await news();if(id!==revision)return;
      const top=topSet(all);
      if(key==="audio"){
        reset("Listen to News","Hear "+top.length+" recent headlines using your browser’s text-to-speech voices.");
        if(!("speechSynthesis" in window)||!top.length){panel.append(el("p","db-empty","Audio is unavailable on this browser or there are no headlines."));return;}
        action("▶ Play headlines",()=>{
          stopAudio();const run=audioRun;let n=0;
          function next(){if(run!==audioRun||id!==revision||n>=top.length)return;const a=top[n++],u=new SpeechSynthesisUtterance(plain(a.title));u.lang=/[\u0900-\u097f]/.test(u.text)?"mr-IN":"en-IN";const v=speechSynthesis.getVoices().find(x=>x.lang===u.lang)||speechSynthesis.getVoices().find(x=>x.lang.startsWith(u.lang.slice(0,2)));if(v)u.voice=v;u.rate=.93;u.onend=next;speechSynthesis.speak(u);}
          next();
        });action("■ Stop",stopAudio);
      }
      if(key==="ai"){
        reset("AI Daily Summary","Generate a combined brief from "+top.length+" recent source headlines.");
        if(!top.length)return;
        const choices=el("select","db-language");choices.setAttribute("aria-label","Summary language");for(const l of ["English","Marathi","Hindi"]){const o=el("option","",l);o.value=l;choices.append(o);}panel.append(choices);
        const out=el("div","db-result");
        action("✦ Generate summary",async e=>{
          const b=e.currentTarget;const token=localStorage.getItem("newsphere_token");if(!token){out.textContent="Please sign in first to generate an AI summary.";return;}
          b.disabled=true;out.textContent="Generating summary…";
          try{
            const lang=choices.value,content=top.map((a,i)=>String(i+1)+". "+plain(a.title)+" — "+String(a.source||"Source unavailable")+"\n"+plain(a.description).slice(0,1000)).join("\n\n");
            const payload={title:"NewsSphere daily briefing from "+top.length+" source headlines",content:content.padEnd(50," "),language:lang};
            const r=await request("/ai/summarize",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(payload)});if(id===revision){out.textContent=r.summary||"No summary returned.";if(r.summary){const details=el("details","db-sources");details.append(el("summary","","View source headlines"));panel.append(details);const list=el("ul");for(const a of top){const li=el("li");const url=safeUrl(a.url);const t=el(url?"a":"span","",plain(a.title));if(url){t.href=url;t.target="_blank";t.rel="noopener noreferrer";}li.append(t);list.append(li);}details.append(list);const previous=panel.querySelectorAll(".db-sources");if(previous.length>1)previous[0].remove();}}
          }catch(err){if(id===revision)out.textContent=err.message==="401"?"Your session has expired. Please sign in again.":"AI summary is currently unavailable. You can still read the source headlines above.";}
          finally{b.disabled=false;}
        });panel.append(out);
      }
    }catch(err){if(id!==revision)return;reset(options.find(x=>x[0]===key)[1],"Could not load this section. Check your backend connection.");action("Try again",()=>open(key));}
  }
  for(const [key,title,sub,icon] of options){const b=el("button","db-tab");b.type="button";b.dataset.key=key;b.append(el("span","db-icon",icon));const d=el("span","db-tab-copy");d.append(el("strong","",title),el("small","",sub));b.append(d);b.addEventListener("click",()=>open(key));menu.append(b);}
  window.addEventListener("pagehide",stopAudio);panel.hidden=true;for(const b of menu.children)b.setAttribute("aria-pressed","false");
})();
