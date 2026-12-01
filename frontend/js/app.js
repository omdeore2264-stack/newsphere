
const newsGrid = document.getElementById("newsGrid");
const newsStatus = document.getElementById("newsStatus");
const searchInput = document.getElementById("searchInput");

let currentArticles = [];
let activeCategory = "";

function cleanNewsDescription(value) {
    if (!value) return "";

    const parser = new DOMParser();
    const document = parser.parseFromString(String(value), "text/html");

    return (document.body.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
}

async function loadNews(category = "") {
    activeCategory = category;
    newsStatus.textContent = "Loading latest stories...";
    newsGrid.innerHTML = "";

    try {
        const result = await getNews(category);
        currentArticles = result.articles || [];
        renderNews(currentArticles);
        newsStatus.textContent = `${currentArticles.length} stories available`;
    } catch (error) {
        newsStatus.textContent = "Unable to load news. Check backend connection.";
        newsGrid.innerHTML = '<div class="empty-state">News could not be loaded.</div>';
    }
}

function renderNews(articles, targetGrid = newsGrid) {
    targetGrid.innerHTML = "";

    if (!articles.length) {
        targetGrid.innerHTML = '<div class="empty-state">No stories found.</div>';
        return;
    }

    articles.forEach(article => {
        const card = document.createElement("article");
        card.className = "news-card";

        const image = document.createElement("img");
        image.className = "news-image";
        image.alt = "News image";
        image.src = article.image_url || "https://placehold.co/600x350?text=NewsSphere";
        image.onerror = () => image.src = "https://placehold.co/600x350?text=NewsSphere";

        const body = document.createElement("div");
        body.className = "news-body";

        const source = document.createElement("span");
        source.className = "news-source";
        source.textContent = article.source || article.category || "News";

        const title = document.createElement("h3");
        title.textContent = article.title || "Untitled story";

        const description = document.createElement("p");
        description.textContent = cleanNewsDescription(article.description) || "Read the full story for more details.";

        const link = document.createElement("a");
        link.className = "read-more";
        link.textContent = "Read Full Story →";
        link.href = article.url || "#";
        link.target = "_blank";
        link.rel = "noopener noreferrer";

        // BOOKMARK BUTTON
        const bookmarkButton = document.createElement("button");
        bookmarkButton.className = "bookmark-btn";
        bookmarkButton.textContent = "☆ Save Bookmark";

        bookmarkButton.addEventListener("click", async () => {
            const token = localStorage.getItem("newsphere_token");

            if (!token) {
                alert("Please login to save bookmarks.");
                return;
            }

            bookmarkButton.disabled = true;
            bookmarkButton.textContent = "Saving...";

            try {
                const result = await addBookmark(article);

                bookmarkButton.textContent =
                    result.message === "Article already bookmarked"
                        ? "✓ Already Saved"
                        : "✓ Saved";

            } catch (error) {
                alert(error.message);
                bookmarkButton.textContent = "☆ Save Bookmark";
            } finally {
                bookmarkButton.disabled = false;
            }
        });

        // AI LANGUAGE SELECTOR
        const language = document.createElement("select");
        language.className = "ai-language";

        ["English", "Marathi", "Hindi"].forEach(lang => {
            const option = document.createElement("option");
            option.value = lang;
            option.textContent = lang;
            language.appendChild(option);
        });

        // AI SUMMARIZER BUTTON
        const aiButton = document.createElement("button");
        aiButton.className = "ai-summary-btn";
        aiButton.textContent = "🤖 AI Summarize";

        const summary = document.createElement("div");
        summary.className = "ai-summary-result";
        summary.hidden = true;

        const actions = document.createElement("div");
        actions.className = "ai-summary-actions";
        actions.hidden = true;

        const copyButton = document.createElement("button");
        copyButton.className = "ai-copy-btn";
        copyButton.textContent = "📋 Copy Summary";

        const regenerateButton = document.createElement("button");
        regenerateButton.className = "ai-regenerate-btn";
        regenerateButton.textContent = "🔄 Regenerate";

        actions.append(copyButton, regenerateButton);

        async function generateSummary() {
            const token = localStorage.getItem("newsphere_token");

            if (!token) {
                summary.hidden = false;
                summary.textContent = "Please login to use AI Summarizer.";
                return;
            }

            const content = article.description || "";

            if (content.trim().length < 50) {
                summary.hidden = false;
                summary.textContent = "Not enough article content available to summarize.";
                return;
            }

            aiButton.disabled = true;
            regenerateButton.disabled = true;
            copyButton.disabled = true;
            actions.hidden = true;

            aiButton.textContent = "Generating summary...";
            summary.hidden = false;
            summary.textContent = "NewsSphere AI is preparing your summary...";

            try {
                const response = await fetch(`${API_BASE_URL}/ai/summarize`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        title: article.title || "News Article",
                        content: content,
                        language: language.value
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || `Request failed: ${response.status}`);
                }

                summary.textContent = data.summary;
                actions.hidden = false;
                copyButton.disabled = false;

            } catch (error) {
                summary.textContent = `AI Error: ${error.message}`;
            } finally {
                aiButton.disabled = false;
                regenerateButton.disabled = false;
                aiButton.textContent = "🤖 AI Summarize";
            }
        }

        aiButton.addEventListener("click", generateSummary);
        regenerateButton.addEventListener("click", generateSummary);

        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(summary.textContent);
                copyButton.textContent = "✓ Copied!";

                setTimeout(() => {
                    copyButton.textContent = "📋 Copy Summary";
                }, 1800);

            } catch (error) {
                copyButton.textContent = "Copy not available";
            }
        });

        body.append(
            source,
            title,
            description,
            link,
            bookmarkButton,
            language,
            aiButton,
            summary,
            actions
        );

        card.append(image, body);
        targetGrid.appendChild(card);
    });
}

// CATEGORY FILTER
document.getElementById("categories").addEventListener("click", event => {
    const button = event.target.closest("[data-category]");
    if (!button) return;

    document.querySelectorAll(".category").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    loadNews(button.dataset.category);
});

// REFRESH NEWS
document.getElementById("refreshNews").addEventListener("click", () => loadNews(activeCategory));

// SEARCH NEWS
searchInput.addEventListener("input", () => {
    const query = searchInput.value.toLowerCase().trim();

    const filtered = currentArticles.filter(article =>
        `${article.title} ${article.description} ${article.source}`.toLowerCase().includes(query)
    );

    renderNews(filtered);
});

// THEME
function updateThemeButton() {
    const button = document.getElementById("themeToggle");

    if (button) {
        button.addEventListener("click", () => {
            document.body.classList.toggle("dark");
        });
    }
}

// AUTHENTICATION NAVIGATION + PROFILE PICTURE
async function updateAuthNavigation() {
    const token = localStorage.getItem("newsphere_token");
    const actions = document.querySelector(".header-actions");

    if (actions && token) {
        actions.innerHTML = `
            <button id="themeToggle" class="icon-btn" aria-label="Toggle theme">🌙</button>

            <a href="profile.html" class="nav-profile-link" aria-label="My Profile">
                <img
                    id="navProfilePicture"
                    class="nav-profile-picture"
                    src="https://placehold.co/80x80?text=User"
                    alt="My Profile"
                >
            </a>

            <button id="logoutBtn" class="signup-btn">Logout</button>
        `;

        const profilePicture = document.getElementById("navProfilePicture");

        profilePicture.onerror = () => {
            profilePicture.src = "https://placehold.co/80x80?text=User";
        };

        try {
            const response = await fetch(`${API_BASE_URL}/users/me`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (response.status === 401) {
                localStorage.removeItem("newsphere_token");
                window.location.reload();
                return;
            }

            if (!response.ok) {
                throw new Error("Could not load user profile");
            }

            const user = await response.json();

            if (user.profile_picture) {
                profilePicture.src =
                    `http://127.0.0.1:8000${user.profile_picture}?v=${Date.now()}`;
            }

        } catch (error) {
            console.error("Navbar profile picture error:", error);
        }

        document.getElementById("logoutBtn").addEventListener("click", () => {
            localStorage.removeItem("newsphere_token");
            window.location.reload();
        });
    }

    updateThemeButton();
}

updateAuthNavigation();
loadNews();

// PERSONALIZED NEWS
const personalizedButton = document.getElementById("loadPersonalized");
const personalizedGrid = document.getElementById("personalizedGrid");
const personalizedStatus = document.getElementById("personalizedStatus");

if (personalizedButton) {
    personalizedButton.addEventListener("click", async () => {
        personalizedButton.disabled = true;
        personalizedStatus.textContent = "Loading your personalized news...";
        personalizedGrid.innerHTML = "";

        try {
            const result = await getPersonalizedFeed();
            const articles = result.articles || [];

            renderNews(articles, personalizedGrid);

            personalizedStatus.textContent =
                `${articles.length} personalized stories available`;

        } catch (error) {
            personalizedStatus.textContent = error.message;
        } finally {
            personalizedButton.disabled = false;
        }
    });
}

// MY INTERESTS
const interestOptions = document.getElementById("interestOptions");
const saveInterestsButton = document.getElementById("saveInterests");
const interestStatus = document.getElementById("interestStatus");

if (interestOptions && saveInterestsButton) {

    async function loadSavedInterests() {
        if (!localStorage.getItem("newsphere_token")) return;

        try {
            const result = await getPreferences();

            interestOptions.querySelectorAll("input").forEach(input => {
                input.checked = (result.categories || []).includes(input.value);
            });

        } catch (error) {
            interestStatus.textContent = error.message;
        }
    }

    saveInterestsButton.addEventListener("click", async () => {
        const selected = [...interestOptions.querySelectorAll("input:checked")]
            .map(input => input.value);

        if (!selected.length) {
            interestStatus.textContent = "Please select at least one interest.";
            return;
        }

        saveInterestsButton.disabled = true;
        interestStatus.textContent = "Saving your interests...";

        try {
            const result = await updatePreferences(selected);
            interestStatus.textContent = result.message;

        } catch (error) {
            interestStatus.textContent = error.message;

        } finally {
            saveInterestsButton.disabled = false;
        }
    });

    loadSavedInterests();
}
