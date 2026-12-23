(() => {
    if (document.getElementById("ns-chatbot")) return;

    const API_URL = "http://127.0.0.1:8000/api/chat/message";

    let history = [];
    let busy = false;

    const button = document.createElement("button");
    button.id = "ns-chatbot-button";
    button.type = "button";
    button.textContent = "✦";
    button.title = "Ask NewsSphere AI";
    button.setAttribute("aria-label", "Open NewsSphere AI");

    const panel = document.createElement("section");
    panel.id = "ns-chatbot";
    panel.setAttribute("aria-label", "NewsSphere AI Chat");

    panel.innerHTML = `
        <div class="ns-chat-header">
            <div class="ns-chat-avatar">✦</div>
            <div class="ns-chat-heading">
                <strong>NewsSphere AI</strong>
                <small>NewsSphere feeds · Gemini AI</small>
            </div>
            <button class="ns-chat-close" type="button" aria-label="Close">×</button>
        </div>

        <div class="ns-chat-toolbar">
            <select id="ns-chat-language" aria-label="Response language">
                <option value="Auto">Auto Detect</option>
                <option value="English">English</option>
                <option value="Marathi">मराठी</option>
                <option value="Hindi">हिन्दी</option>
            </select>
            <button id="ns-chat-clear" type="button">＋ New Chat</button>
        </div>

        <div id="ns-chat-messages" aria-live="polite">
            <div class="ns-message ai">Hello! 👋 I'm NewsSphere AI.

Ask for today’s headlines, search a topic, or ask me to explain a story.</div>
        </div>

        <form class="ns-chat-input-area" id="ns-chat-form">
            <input
                id="ns-chat-input"
                type="text"
                maxlength="4000"
                placeholder="Ask anything..."
                autocomplete="off"
                required
            >
            <button id="ns-chat-send" type="submit" aria-label="Send message">➤</button>
        </form>

        <div class="ns-chat-footer">Powered by Gemini AI · NewsSphere 2027</div>
    `;

    document.body.append(button, panel);

    const messages = panel.querySelector("#ns-chat-messages");
    const form = panel.querySelector("#ns-chat-form");
    const input = panel.querySelector("#ns-chat-input");
    const send = panel.querySelector("#ns-chat-send");
    const language = panel.querySelector("#ns-chat-language");

    let lastSources = [];
    const style=document.createElement('style');
    style.textContent=`
    #ns-chatbot .ns-news-actions{display:flex;gap:6px;padding:8px 12px 0;flex-wrap:wrap}
    #ns-chatbot .ns-news-actions button{background:#153c37;color:#c1f5e3;border:1px solid #337065;border-radius:16px;font:500 12px system-ui;padding:6px 9px;cursor:pointer}
    #ns-chatbot .ns-news-actions button:hover{background:#16604c}
    #ns-chatbot .ns-citations{margin-top:10px;white-space:normal;border-top:1px solid #ffffff38}
    #ns-chatbot .ns-citations a{display:block;color:#9af3cc;text-decoration:underline;text-underline-offset:2px;padding:5px 0}
    #ns-chatbot .ns-citations small{display:block;color:#c7ddd8;font-size:11px}
    #ns-chatbot #ns-chat-messages{scroll-behavior:auto}
    #ns-chatbot .ns-message.ai{color:#f5fffa;background:#12322f;border-color:#30544e}
    `;
    document.head.append(style);
    const actions=document.createElement('div');
    actions.className='ns-news-actions';
    for (const [label,query] of [["Today's news","Today's top 5 headlines"],["India","Latest India news"],["Tech","Latest technology news"],["World","Latest world news"]]){
        const b=document.createElement('button');
        b.type='button';b.textContent=label;
        b.onclick=()=>{if(!busy){input.value=query;form.requestSubmit()}};
        actions.append(b);
    }
    form.before(actions);
    function citations(target,sources){
        lastSources=[];
        if(!Array.isArray(sources)||!sources.length)return;
        const links=document.createElement('div');
        links.className='ns-citations';
        for(const [i,item] of sources.slice(0,8).entries()){
            let url;
            try{url=new URL(item.url)}catch{continue}
            if(!['https:','http:'].includes(url.protocol)||url.username||url.password)continue;
            const a=document.createElement('a');
            a.href=url.href;a.rel='noopener noreferrer';a.target='_blank';
            a.textContent='['+(i+1)+'] '+item.source+' ↗';a.title=item.title;
            const dt=document.createElement('small');dt.textContent=item.time;
            links.append(a,dt);
            lastSources.push(item.url);
        }
        if(lastSources.length)target.append(links);
    }

    function addMessage(text, role) {
        const item = document.createElement("div");
        item.className = `ns-message ${role}`;
        item.textContent = text;
        messages.appendChild(item);
        messages.scrollTop = messages.scrollHeight;
        return item;
    }

    button.addEventListener("click", () => {
        panel.classList.toggle("ns-open");
        if (panel.classList.contains("ns-open")) input.focus();
    });

    panel.querySelector(".ns-chat-close").addEventListener("click", () => {
        panel.classList.remove("ns-open");
    });

    panel.querySelector("#ns-chat-clear").addEventListener("click", () => {
        if (busy) return;

        history = [];
        lastSources = [];
        messages.innerHTML = "";

        addMessage(
            "New conversation started! 👋 How can I help you?",
            "ai"
        );
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const message = input.value.trim();

        if (!message || busy) return;

        const token = localStorage.getItem("newsphere_token");

        if (!token) {
            addMessage("Please login to use NewsSphere AI.", "error");
            return;
        }

        addMessage(message, "user");
        input.value = "";

        busy = true;
        send.disabled = true;

        const typing = addMessage("NewsSphere AI is thinking...", "ai");

        try {
            const response = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    message: message,
                    history: history,
                    news_refs: lastSources,
                    language: language.value
                })
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.detail || `Request failed: ${response.status}`
                );
            }

            if (!result.reply) {
                throw new Error("AI returned an empty response.");
            }

            typing.textContent = result.reply;
            citations(typing,result.sources);

            history.push(
                { role: "user", content: message },
                { role: "assistant", content: result.reply.slice(0,4000) }
            );

            history = history.slice(-20);

        } catch (error) {
            typing.classList.add("error");
            typing.textContent = error.message === "Failed to fetch"
                ? "Cannot connect to NewsSphere server. Please check your backend."
                : error.message;

        } finally {
            busy = false;
            send.disabled = false;
            input.focus();
            if(lastSources.length)typing.scrollIntoView({block:'start',behavior:'instant'});
            else messages.scrollTop=messages.scrollHeight;
        }
    });
})();
