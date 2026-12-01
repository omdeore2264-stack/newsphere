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
        const data = await request(`${STORY_API}/stories?limit=100`);
        stories = data.stories || [];
        document.getElementById("storyCount").textContent = data.total ?? stories.length;

        const articleTotal = stories.reduce((sum, story) => sum + (story.article_count || 0), 0);
        const publishers = new Set(stories.flatMap(story =>
            (story.articles || []).map(article => article.source).filter(Boolean)
        ));
        document.getElementById("articleCount").textContent = articleTotal;
        document.getElementById("sourceCount").textContent = publishers.size;

        renderStories(stories);
        setStatus(`${stories.length} stories loaded successfully.`);
        if (stories.length && !selectedStoryId) selectStory(stories[0].id);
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
            <span class="story-meta">${story.article_count || 0} reports connected</span>`;
        button.addEventListener("click", () => selectStory(story.id));
        storyList.appendChild(button);
    });
}

async function selectStory(id) {
    selectedStoryId = id;
    renderStories(stories.filter(story =>
        story.headline.toLowerCase().includes(document.getElementById("storySearch").value.toLowerCase())
    ));
    const story = stories.find(item => item.id === id);
    if (!story) return;

    detailPanel.innerHTML = '<div class="empty-state">Loading story details...</div>';
    try {
        const data = await request(`${STORY_API}/stories/${id}`);
        renderStory(data);
    } catch (error) {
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
        <div class="article-list">
            ${articles.map(article => `
                <article class="article-card">
                    <span class="category">${escapeHTML(article.source || "Publisher")}</span>
                    <h3>${escapeHTML(article.title)}</h3>
                    <p>${escapeHTML(article.description || "No description available.")}</p>
                    <p class="story-meta">Published: ${escapeHTML(article.published_at || "Date unavailable")}</p>
                    <a href="${escapeHTML(article.url)}" target="_blank" rel="noopener noreferrer">Read original report ↗</a>
                </article>`).join("")}
        </div>
        <div class="action-row">
            <button id="analyzeBtn" class="analyze-btn">✦ Analyze with AI</button>
            <span class="story-meta">AI analysis uses the connected reports.</span>
        </div>
        <div id="analysisResult"></div>`;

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
        renderAnalysis(data);
        setStatus("AI analysis completed successfully.");
    } catch (error) {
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
