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
                <small>● AI Assistant Online</small>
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

Ask me anything about technology, news, education or general topics. How can I help you today?</div>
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

            history.push(
                { role: "user", content: message },
                { role: "assistant", content: result.reply }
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
            messages.scrollTop = messages.scrollHeight;
        }
    });
})();
