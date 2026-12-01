const SOURCES_API = "http://127.0.0.1:8000/api/news/sources";

const sourcesGrid = document.getElementById("sourcesGrid");
const sourcesStatus = document.getElementById("sourcesStatus");
const sourceSearch = document.getElementById("sourceSearch");
const categoryFilter = document.getElementById("categoryFilter");

let allPublishers = [];

function escapeSourceHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function updateSourceStats(publishers) {
    const feedCount = publishers.reduce(
        (total, publisher) => total + publisher.feeds.length,
        0
    );

    const categories = new Set();

    publishers.forEach(publisher => {
        publisher.feeds.forEach(feed => categories.add(feed.category));
    });

    document.getElementById("publisherCount").textContent = publishers.length;
    document.getElementById("feedCount").textContent = feedCount;
    document.getElementById("categoryCount").textContent = categories.size;
}

function renderPublishers() {
    const searchTerm = sourceSearch.value.trim().toLowerCase();
    const selectedCategory = categoryFilter.value;

    const filteredPublishers = allPublishers.map(publisher => {
        const matchingFeeds = publisher.feeds.filter(feed => {
            const matchesCategory =
                !selectedCategory || feed.category === selectedCategory;

            const matchesSearch =
                publisher.name.toLowerCase().includes(searchTerm) ||
                feed.name.toLowerCase().includes(searchTerm) ||
                feed.category.toLowerCase().includes(searchTerm);

            return matchesCategory && matchesSearch;
        });

        return {
            ...publisher,
            feeds: matchingFeeds
        };
    }).filter(publisher => publisher.feeds.length > 0);

    if (!filteredPublishers.length) {
        sourcesGrid.innerHTML = `
            <div class="sources-empty">
                <h3>No sources found</h3>
                <p>Try another publisher name or category.</p>
            </div>
        `;
        return;
    }

    sourcesGrid.innerHTML = filteredPublishers.map(publisher => `
        <article class="publisher-card">
            <div class="publisher-card-header">
                <h3 class="publisher-name">
                    ${escapeSourceHTML(publisher.name)}
                </h3>
                <span class="publisher-feed-count">
                    ${publisher.feeds.length}
                    ${publisher.feeds.length === 1 ? "Feed" : "Feeds"}
                </span>
            </div>

            <div class="publisher-feeds">
                ${publisher.feeds.map(feed => `
                    <div class="publisher-feed">
                        <div class="publisher-feed-top">
                            <span class="publisher-feed-name">
                                ${escapeSourceHTML(feed.name)}
                            </span>
                            <span class="feed-status">● Configured</span>
                        </div>

                        <span class="feed-category">
                            Category: ${escapeSourceHTML(feed.category)}
                        </span>

                        <br>

                        <a
                            class="feed-website"
                            href="${escapeSourceHTML(feed.url)}"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Visit original source ↗
                        </a>
                    </div>
                `).join("")}
            </div>
        </article>
    `).join("");
}

async function loadNewsSources() {
    sourcesStatus.textContent = "Loading news sources...";
    sourcesStatus.classList.remove("sources-error");

    try {
        const response = await fetch(SOURCES_API);

        if (!response.ok) {
            throw new Error(`Server returned ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data.publishers)) {
            throw new Error("Invalid sources API response");
        }

        allPublishers = data.publishers.map(publisher => ({
            ...publisher,
            feeds: Array.isArray(publisher.feeds) ? publisher.feeds : []
        }));

        updateSourceStats(allPublishers);
        renderPublishers();

        sourcesStatus.textContent =
            `Showing ${data.total_publishers} publishers and ${data.total_feeds} configured RSS feeds.`;

    } catch (error) {
        console.error("NEWS SOURCES ERROR:", error);

        sourcesStatus.textContent =
            "Unable to load news sources. Check that the NewsSphere backend is running.";

        sourcesStatus.classList.add("sources-error");

        sourcesGrid.innerHTML = `
            <div class="sources-empty">
                <h3>Sources unavailable</h3>
                <p>Please check your backend connection and try again.</p>
            </div>
        `;
    }
}

sourceSearch.addEventListener("input", renderPublishers);
categoryFilter.addEventListener("change", renderPublishers);

document.getElementById("refreshSources").addEventListener(
    "click",
    loadNewsSources
);

const themeToggle = document.getElementById("themeToggle");

themeToggle.addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");

    const isDark = document.body.classList.contains("dark-mode");

    localStorage.setItem("theme", isDark ? "dark" : "light");
    themeToggle.textContent = isDark ? "☀" : "☾";
});

if (localStorage.getItem("theme") === "dark") {
    document.body.classList.add("dark-mode");
    themeToggle.textContent = "☀";
}

loadNewsSources();
