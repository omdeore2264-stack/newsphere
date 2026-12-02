
const API_BASE = "http://127.0.0.1:8000/api/time-machine";

const storyList = document.getElementById("storyList");
const timelinePanel = document.getElementById("timelinePanel");
const statusBox = document.getElementById("status");
const searchInput = document.getElementById("storySearch");

let stories = [];
let selectedStoryId = null;
let currentArticles = [];
let currentStory = null;
let selectedIndex = 0;

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function safeURL(value) {
    try {
        const url = new URL(value);
        return ["http:", "https:"].includes(url.protocol)
            ? url.href
            : "";
    } catch {
        return "";
    }
}

function setStatus(message, error = false) {
    statusBox.textContent = message;
    statusBox.className = error ? "status error" : "status";
}

function getToken() {
    return localStorage.getItem("newsphere_token");
}

async function apiRequest(endpoint) {
    const token = getToken();

    if (!token) {
        throw new Error("Please log in to use News Time Machine.");
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
            throw new Error("Login session expired. Please log in again.");
        }

        throw new Error(data.detail || `API request failed (${response.status})`);
    }

    return data;
}

// POST request for Gemini AI comparison
async function apiPost(endpoint) {
    const token = getToken();

    if (!token) {
        throw new Error("Please log in to use AI comparison.");
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
            throw new Error("Login session expired. Please log in again.");
        }

        throw new Error(data.detail || `API request failed (${response.status})`);
    }

    return data;
}

function formatDate(value) {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatShortDate(value) {
    if (!value) return "Unknown date";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Unknown date";
    }

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

// Load available stories
async function loadStories() {
    setStatus("Discovering available stories...");
    storyList.innerHTML = '<div class="loading-state">Loading stories...</div>';

    try {
        const data = await apiRequest("/stories?limit=100");

        stories = data.stories || [];

        document.getElementById("storyCount").textContent =
            data.total ?? stories.length;

        const totalArticles = stories.reduce(
            (sum, story) => sum + (story.article_count || 0),
            0
        );

        document.getElementById("articleCount").textContent =
            totalArticles;

        renderStories(stories);

        setStatus(`${stories.length} stories discovered successfully.`);

        if (stories.length) {
            await selectStory(stories[0].id);
        } else {
            timelinePanel.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">◷</div>
                    <h2>No stories available</h2>
                    <p>Try syncing stories in StoryScope first.</p>
                </div>`;
        }

    } catch (error) {
        setStatus(error.message, true);

        storyList.innerHTML = `
            <p class="no-results">${escapeHTML(error.message)}</p>`;

        if (!getToken()) {
            timelinePanel.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">🔒</div>
                    <h2>Login required</h2>
                    <p>Please log in to explore your News Time Machine.</p>
                    <a class="read-link" href="login.html">Go to Login →</a>
                </div>`;
        }
    }
}

// Render story list
function renderStories(items) {
    storyList.innerHTML = "";

    if (!items.length) {
        storyList.innerHTML = `
            <p class="no-results">No matching stories found.</p>`;
        return;
    }

    items.forEach(story => {
        const button = document.createElement("button");

        button.className =
            `story-item ${story.id === selectedStoryId ? "active" : ""}`;

        button.innerHTML = `
            <span class="story-category">
                ${escapeHTML(story.category || "News")}
            </span>

            <strong>${escapeHTML(story.headline)}</strong>

            <span class="story-meta">
                ${story.article_count || 0} connected reports
            </span>
        `;

        button.addEventListener("click", () => selectStory(story.id));

        storyList.appendChild(button);
    });
}

// Select story and load its timeline
async function selectStory(id) {
    selectedStoryId = id;
    selectedIndex = 0;

    renderStories(
        stories.filter(story =>
            story.headline.toLowerCase().includes(
                searchInput.value.toLowerCase()
            )
        )
    );

    timelinePanel.innerHTML = `
        <div class="loading-state">
            Loading the story's history...
        </div>`;

    setStatus("Loading chronological reports...");

    try {
        const data = await apiRequest(
            `/stories/${encodeURIComponent(id)}/timeline`
        );

        // Ignore an old response if another story was selected.
        if (selectedStoryId !== id) return;

        currentStory = data;

        currentArticles = (data.timeline || []).slice().sort(
            (a, b) => new Date(a.published_at) - new Date(b.published_at)
        );

        document.getElementById("publisherCount").textContent =
            new Set(
                currentArticles.map(article => article.source).filter(Boolean)
            ).size;

        renderTimeline();

        setStatus(
            `${currentArticles.length} dated reports loaded for this story.`
        );

    } catch (error) {
        if (selectedStoryId !== id) return;

        timelinePanel.innerHTML = `
            <div class="empty-state">
                <h2>Unable to load timeline</h2>
                <p>${escapeHTML(error.message)}</p>
            </div>`;

        setStatus(error.message, true);
    }
}

// Render complete timeline
function renderTimeline() {
    if (!currentStory) return;

    const articles = currentArticles;

    if (!articles.length) {
        timelinePanel.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">◷</div>
                <h2>No dated reports</h2>
                <p>This story currently has no articles with publication dates.</p>
            </div>`;
        return;
    }

    selectedIndex = Math.max(
        0,
        Math.min(selectedIndex, articles.length - 1)
    );

    const selectedArticle = articles[selectedIndex];

    const visibleArticles = articles.slice(0, selectedIndex + 1);

    timelinePanel.innerHTML = `
        <div class="story-header">
            <p class="eyebrow">
                ${escapeHTML(currentStory.category || "NEWS STORY")}
            </p>

            <h2>${escapeHTML(currentStory.headline)}</h2>

            ${currentStory.summary ? `
                <p class="story-summary">
                    ${escapeHTML(currentStory.summary)}
                </p>` : ""}

            <div class="story-information">
                Story ID: ${currentStory.story_id}
                · ${articles.length} dated reports available
            </div>
        </div>

        <!-- GEMINI AI WHAT CHANGED FEATURE -->

        <section class="comparison-tool" aria-label="AI report comparison">

            <div class="comparison-intro">
                <span class="comparison-kicker">GEMINI AI</span>

                <h3>What Changed?</h3>

                <p>
                    Compare the earliest and latest available reports
                    for this story.
                </p>
            </div>

            <button
                class="compare-button"
                id="compareBtn"
                type="button"
                ${articles.length < 2 ? "disabled" : ""}
            >
                ✦ Compare Reports
            </button>

            <div id="comparisonResult" aria-live="polite"></div>

        </section>

        <!-- TIME MACHINE SLIDER -->

        <section class="time-controls">

            <div class="time-control-top">
                <strong>◷ Travel through this story</strong>

                <span class="date-display" id="selectedDate">
                    ${escapeHTML(formatShortDate(selectedArticle.published_at))}
                </span>
            </div>

            <input
                type="range"
                id="dateSlider"
                class="date-slider"
                min="0"
                max="${articles.length - 1}"
                value="${selectedIndex}"
                step="1"
                aria-label="Select timeline date"
            >

            <div class="slider-labels">
                <span>
                    ${escapeHTML(formatShortDate(articles[0].published_at))}
                </span>

                <span>
                    ${escapeHTML(formatShortDate(articles[articles.length - 1].published_at))}
                </span>
            </div>

            <div class="time-control-bottom">
                <span>Viewing reports available up to the selected date.</span>

                <button class="reset-button" id="showAllBtn">
                    Show all reports
                </button>
            </div>

        </section>

        <div class="timeline-heading">
            <h3>Story timeline</h3>

            <span id="visibleCount">
                ${visibleArticles.length} of ${articles.length} reports
            </span>
        </div>

        <div class="timeline" id="timelineEvents">
            ${visibleArticles.map(renderArticle).join("")}
        </div>
    `;

    // Date slider
    document.getElementById("dateSlider").addEventListener(
        "input",
        event => {
            selectedIndex = Number(event.target.value);
            renderTimeline();
        }
    );

    // Show all reports
    document.getElementById("showAllBtn").addEventListener(
        "click",
        () => {
            selectedIndex = articles.length - 1;
            renderTimeline();
        }
    );

    // Gemini AI comparison button
    const compareButton = document.getElementById("compareBtn");

    if (compareButton) {
        compareButton.addEventListener("click", compareStory);
    }
}

// Call Gemini comparison API
async function compareStory() {
    const storyId = selectedStoryId;

    const button = document.getElementById("compareBtn");
    const resultBox = document.getElementById("comparisonResult");

    if (!storyId || !button || !resultBox) return;

    button.disabled = true;
    button.textContent = "✦ Comparing reports...";

    resultBox.innerHTML = `
        <div class="comparison-loading">
            <span class="loading-spinner" aria-hidden="true"></span>

            Gemini is analysing the available reports.
            This may take a few seconds.
        </div>
    `;

    try {
        const data = await apiPost(
            `/stories/${encodeURIComponent(storyId)}/what-changed`
        );

        // Ignore response if user selected another story.
        if (selectedStoryId !== storyId) return;

        renderComparison(data);

        setStatus("AI report comparison completed successfully.");

    } catch (error) {
        if (selectedStoryId !== storyId) return;

        resultBox.innerHTML = `
            <div class="comparison-error" role="alert">
                <strong>Unable to compare reports</strong>

                <p>${escapeHTML(error.message)}</p>
            </div>
        `;

        setStatus(error.message, true);

    } finally {
        if (selectedStoryId === storyId) {
            const currentButton = document.getElementById("compareBtn");

            if (currentButton) {
                currentButton.disabled = false;
                currentButton.textContent = "✦ Compare Reports Again";
            }
        }
    }
}

// Display Gemini AI comparison result
function renderComparison(data) {
    const resultBox = document.getElementById("comparisonResult");

    if (!resultBox) return;

    const result = data?.comparison || {};

    function renderList(items, renderer, emptyMessage) {
        if (!Array.isArray(items) || items.length === 0) {
            return `
                <p class="comparison-empty">
                    ${escapeHTML(emptyMessage)}
                </p>
            `;
        }

        return `<ul>${items.map(renderer).join("")}</ul>`;
    }

    resultBox.innerHTML = `
        <div class="comparison-panel">

            <div class="comparison-heading">
                <span class="comparison-kicker">
                    AI-POWERED ANALYSIS
                </span>

                <h3>What Changed?</h3>

                <p>
                    Compared ${Number(data.reports_compared) || 0} dated reports
                    · ${escapeHTML(formatShortDate(data.first_report_date))}
                    to ${escapeHTML(formatShortDate(data.latest_report_date))}
                </p>
            </div>

            <section class="comparison-section">
                <h4>Executive Summary</h4>

                <p>
                    ${escapeHTML(result.summary || "No summary available.")}
                </p>
            </section>

            <section class="comparison-section">
                <h4>Earliest Reporting</h4>

                <p>
                    ${escapeHTML(result.initial_reporting || "Not available.")}
                </p>
            </section>

            <section class="comparison-section">
                <h4>Latest Reporting</h4>

                <p>
                    ${escapeHTML(result.latest_reporting || "Not available.")}
                </p>
            </section>

            <section class="comparison-section">
                <h4>New Information</h4>

                ${renderList(
                    result.new_information,

                    item => `
                        <li>
                            <strong>
                                ${escapeHTML(item?.information || "")}
                            </strong>

                            <p>
                                Source: ${escapeHTML(item?.source || "Unknown")}
                                · ${escapeHTML(formatDate(item?.published_at))}
                            </p>
                        </li>
                    `,

                    "No additional information was established from the available reports."
                )}
            </section>

            <section class="comparison-section">
                <h4>Changed Understanding</h4>

                ${renderList(
                    result.changed_understanding,

                    item => `
                        <li>
                            <p>
                                ${escapeHTML(item?.change || "")}
                            </p>

                            <p>
                                Earlier source:
                                ${escapeHTML(item?.earlier_source || "Unknown")}

                                · Latest source:
                                ${escapeHTML(item?.latest_source || "Unknown")}
                            </p>
                        </li>
                    `,

                    "No confirmed change in understanding was established."
                )}
            </section>

            <section class="comparison-section">
                <h4>Unresolved Questions</h4>

                ${renderList(
                    result.unresolved_questions,

                    item => `
                        <li>${escapeHTML(item)}</li>
                    `,

                    "No unresolved questions were returned."
                )}
            </section>

            <section class="comparison-section">
                <h4>Source Contributions</h4>

                ${renderList(
                    result.source_comparison,

                    item => `
                        <li>
                            <strong>
                                ${escapeHTML(item?.publisher || "Unknown publisher")}
                            </strong>

                            <p>
                                ${escapeHTML(item?.contribution || "")}
                            </p>
                        </li>
                    `,

                    "No source contributions were returned."
                )}
            </section>

            <section class="comparison-section">
                <h4>Limitations</h4>

                ${renderList(
                    result.limitations,

                    item => `
                        <li>${escapeHTML(item)}</li>
                    `,

                    "No limitations were returned by the analysis."
                )}
            </section>

            <p class="comparison-disclaimer">
                ${escapeHTML(
                    data.disclaimer ||
                    "This AI comparison is based only on stored report information and is not independent fact verification."
                )}
            </p>

        </div>
    `;
}

// Render individual article card
function renderArticle(article) {
    const articleURL = safeURL(article.url);
    const imageURL = safeURL(article.image_url);

    return `
        <article class="timeline-card">

            <div class="article-date">
                ◷ ${escapeHTML(formatDate(article.published_at))}
            </div>

            <span class="article-source">
                ${escapeHTML(article.source || "Unknown publisher")}
            </span>

            <h4>${escapeHTML(article.title)}</h4>

            ${article.description ? `
                <p>${escapeHTML(article.description)}</p>
            ` : ""}

            ${imageURL ? `
                <img
                    class="article-image"
                    src="${escapeHTML(imageURL)}"
                    alt="${escapeHTML(article.title)}"
                    loading="lazy"
                    onerror="this.style.display='none'"
                >
            ` : ""}

            ${articleURL ? `
                <a
                    class="read-link"
                    href="${escapeHTML(articleURL)}"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Read original report ↗
                </a>
            ` : ""}

        </article>
    `;
}

// Story search
searchInput.addEventListener("input", () => {
    const query = searchInput.value.toLowerCase();

    const filtered = stories.filter(story =>
        story.headline.toLowerCase().includes(query) ||
        (story.category || "").toLowerCase().includes(query)
    );

    renderStories(filtered);
});

// Start application
loadStories();
