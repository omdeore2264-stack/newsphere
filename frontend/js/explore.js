
function cleanNewsDescription(value) {
    if (!value) return "";

    const parser = new DOMParser();
    const parsed = parser.parseFromString(String(value), "text/html");

    parsed.querySelectorAll("script, style, a").forEach(element => {
        element.remove();
    });

    return (parsed.body.textContent || "")
        .replace(/\\s+/g, " ")
        .trim();
}


/* =========================================
   NEWSSPHERE - EXPLORE PAGE
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    const API_URL = API_BASE_URL.replace(/\/api$/, "");

    const categoriesContainer = document.getElementById("exploreCategories");
    const recommendedGrid = document.getElementById("recommendedGrid");
    const newsGrid = document.getElementById("exploreNewsGrid");

    const recommendedStatus = document.getElementById("recommendedStatus");
    const newsStatus = document.getElementById("exploreStatus");

    const searchInput = document.getElementById("exploreSearch");
    const themeButton = document.getElementById("themeToggle");

    const refreshRecommended = document.getElementById("refreshRecommended");
    const refreshNews = document.getElementById("refreshExplore");

    let allArticles = [];
    let selectedCategory = "";
    let recommendedArticles = [];

    // -------------------------------------
    // Theme
    // -------------------------------------

    if (themeButton) {
        themeButton.addEventListener("click", () => {
            document.body.classList.toggle("dark");

            themeButton.textContent =
                document.body.classList.contains("dark") ? "☀" : "☾";
        });
    }

    // -------------------------------------
    // Authentication Navigation
    // -------------------------------------

    async function setupNavigation() {
        const headerActions = document.querySelector(".header-actions");

        if (!headerActions) return;

        const token = localStorage.getItem("newsphere_token");

        if (!token) return;

        headerActions.innerHTML = `
            <button class="theme-toggle" id="themeToggle" type="button">
                ☾
            </button>
            <a href="profile.html" class="explore-profile-link"
               title="My Profile">
                <img id="exploreProfileImage"
                     src=""
                     alt="Profile"
                     class="explore-profile-image">
            </a>
            <button id="exploreLogout" class="explore-logout-btn">
                Logout
            </button>
        `;

        const newThemeButton = document.getElementById("themeToggle");

        newThemeButton.addEventListener("click", () => {
            document.body.classList.toggle("dark");

            newThemeButton.textContent =
                document.body.classList.contains("dark") ? "☀" : "☾";
        });

        document.getElementById("exploreLogout")
            .addEventListener("click", () => {
                localStorage.removeItem("newsphere_token");
                window.location.href = "login.html";
            });

        try {
            const response = await fetch(`${API_BASE_URL}/users/me`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (!response.ok) return;

            const user = await response.json();

            const profileImage =
                document.getElementById("exploreProfileImage");

            if (profileImage && user.profile_picture) {
                profileImage.src = user.profile_picture.startsWith("http")
                    ? user.profile_picture
                    : `${API_URL}${user.profile_picture}`;
            } else if (profileImage) {
                profileImage.src =
                    "https://ui-avatars.com/api/?name=User&background=263F63&color=fff";
            }

        } catch (error) {
            console.error("Profile loading error:", error);
        }
    }

    // -------------------------------------
    // Normalize API response
    // -------------------------------------

    function extractArticles(data) {
        if (Array.isArray(data)) return data;

        if (Array.isArray(data?.articles)) return data.articles;

        if (Array.isArray(data?.news)) return data.news;

        return [];
    }

    // -------------------------------------
    // News Card
    // -------------------------------------

    function createNewsCard(article) {
        const card = document.createElement("article");
        card.className = "news-card explore-card";

        const image = document.createElement("img");
        image.className = "explore-news-image";
        image.src = article.image_url || 
            "https://placehold.co/600x350?text=NewsSphere";
        image.alt = article.title || "News image";
        image.loading = "lazy";

        image.onerror = () => {
            image.src = "https://placehold.co/600x350?text=NewsSphere";
        };

        const body = document.createElement("div");
        body.className = "news-body";

        const category = document.createElement("span");
        category.className = "explore-card-category";
        category.textContent = article.category || "Latest News";

        const title = document.createElement("h3");
        title.textContent = article.title || "Untitled News";

        const description = document.createElement("p");
        description.textContent =
            cleanNewsDescription(article.description) || "Read the full story.";

        const source = document.createElement("small");
        source.textContent = article.source || "NewsSphere";

        const actions = document.createElement("div");
        actions.className = "explore-card-actions";

        const readButton = document.createElement("a");
        readButton.className = "explore-read-btn";
        readButton.textContent = "Read More";
        readButton.href = article.url || "#";
        readButton.target = "_blank";
        readButton.rel = "noopener noreferrer";

        const bookmarkButton = document.createElement("button");
        bookmarkButton.className = "explore-bookmark-btn";
        bookmarkButton.textContent = "🔖 Save";

        bookmarkButton.addEventListener("click", async () => {
            if (!localStorage.getItem("newsphere_token")) {
                alert("Please login to save bookmarks.");
                window.location.href = "login.html";
                return;
            }

            try {
                await addBookmark(article);
                bookmarkButton.textContent = "✓ Saved";
                bookmarkButton.disabled = true;
            } catch (error) {
                alert(error.message || "Unable to save bookmark.");
            }
        });

        actions.append(readButton, bookmarkButton);

        body.append(category, title, description, source, actions);
        card.append(image, body);

        return card;
    }

    // -------------------------------------
    // Render News
    // -------------------------------------

    function renderArticles(articles, container) {
        container.innerHTML = "";

        if (!articles.length) {
            container.innerHTML =
                `<p class="explore-empty">No news articles found.</p>`;
            return;
        }

        articles.forEach(article => {
            container.appendChild(createNewsCard(article));
        });
    }

    // -------------------------------------
    // Load Latest News
    // -------------------------------------

    async function loadExploreNews(category = "") {
        selectedCategory = category;

        newsStatus.textContent = "Loading latest news...";

        try {
            const data = await getNews(category);

            allArticles = extractArticles(data);

            displayFilteredNews();

            newsStatus.textContent =
                `${allArticles.length} articles available`;

        } catch (error) {
            console.error("Explore news error:", error);
            newsStatus.textContent =
                "Unable to load news. Please try again.";
        }
    }

    // -------------------------------------
    // Search / Filter
    // -------------------------------------

    function displayFilteredNews() {
        const query = searchInput?.value.trim().toLowerCase() || "";

        const filtered = allArticles.filter(article => {
            const searchableText = [
                article.title,
                article.description,
                article.source,
                article.category
            ].join(" ").toLowerCase();

            return searchableText.includes(query);
        });

        renderArticles(filtered, newsGrid);
    }

    if (searchInput) {
        searchInput.addEventListener("input", displayFilteredNews);
    }

    // -------------------------------------
    // Category Buttons
    // -------------------------------------

    if (categoriesContainer) {
        categoriesContainer.addEventListener("click", event => {
            const button = event.target.closest("[data-category]");

            if (!button) return;

            categoriesContainer
                .querySelectorAll("[data-category]")
                .forEach(item => item.classList.remove("active"));

            button.classList.add("active");

            if (searchInput) searchInput.value = "";

            loadExploreNews(button.dataset.category === "all"
                ? ""
                : button.dataset.category);
        });
    }

    // -------------------------------------
    // Personalized Recommendations
    // -------------------------------------

    async function loadRecommendations() {
        recommendedStatus.textContent =
            "Finding news recommended for you...";

        recommendedGrid.innerHTML = "";

        if (!localStorage.getItem("newsphere_token")) {
            recommendedStatus.textContent =
                "Login to discover news selected for your interests.";
            return;
        }

        try {
            const data = await getPersonalizedFeed();

            recommendedArticles = extractArticles(data);

            if (!recommendedArticles.length) {
                recommendedStatus.textContent =
                    data.message ||
                    "No recommendations yet. Select your interests first.";
                return;
            }

            renderArticles(recommendedArticles, recommendedGrid);

            recommendedStatus.textContent =
                "Recommended based on your interests.";

        } catch (error) {
            console.error("Recommendation error:", error);

            recommendedStatus.textContent =
                "Unable to load recommendations. Please try again.";
        }
    }

    // -------------------------------------
    // Refresh Buttons
    // -------------------------------------

    if (refreshRecommended) {
        refreshRecommended.addEventListener(
            "click",
            loadRecommendations
        );
    }

    if (refreshNews) {
        refreshNews.addEventListener("click", () => {
            loadExploreNews(selectedCategory);
        });
    }

    // -------------------------------------
    // Initialize Explore
    // -------------------------------------

    async function initializeExplore() {
        await setupNavigation();

        await Promise.all([
            loadExploreNews(),
            loadRecommendations()
        ]);
    }

    initializeExplore();
});
