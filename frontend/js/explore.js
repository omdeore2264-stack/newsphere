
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

    function safeExploreURL(value) {
        if (typeof value !== "string" || !value.trim() || value.length > 2048) return "";
        try {
            const base = new URL(API_URL, window.location.origin);
            const url = new URL(value, base);
            if (!["http:", "https:"].includes(url.protocol)) return "";
            if (url.username || url.password) return "";
            return url.href;
        } catch {
            return "";
        }
    }

    const categoriesContainer = document.getElementById("exploreCategories");
    const recommendedGrid = document.getElementById("recommendedGrid");
    const newsGrid = document.getElementById("exploreNewsGrid");

    const recommendedStatus = document.getElementById("recommendedStatus");
    const newsStatus = document.getElementById("exploreStatus");

    const searchInput = document.getElementById("exploreSearch");


    const refreshRecommended = document.getElementById("refreshRecommended");
    const refreshNews = document.getElementById("refreshExplore");

    let allArticles = [];
    let selectedCategory = "";
    let recommendedArticles = [];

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
        image.src = safeExploreURL(article.image_url) ||
            "assets/cover.svg";
        image.alt = article.title || "News image";
        image.loading = "lazy";

        image.onerror = () => {
            image.src = "assets/cover.svg";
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
        readButton.href = safeExploreURL(article.url) || "#";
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
        window.mhStamp(article,title);
        card.append(image, body);

        return card;
    }

    // -------------------------------------
    // Render News
    // -------------------------------------

    function renderArticles(articles, container) {
        document.getElementById(container.id+"More")?.remove();
        container.innerHTML = "";

        if (!articles.length) {
            container.innerHTML =
                `<p class="explore-empty">No news articles found.</p>`;
            return;
        }

        const appendStory = article => container.appendChild(createNewsCard(article));
        if(container===newsGrid) window.mhPage(container,articles,appendStory);
        else articles.forEach(appendStory);
    }

    // -------------------------------------
    // Load Latest News
    // -------------------------------------

    let latestRequest=0;
    async function loadExploreNews(category = "") {
        const ticket=++latestRequest;
        allArticles=[];
        newsGrid.replaceChildren();
        document.getElementById(newsGrid.id+"More")?.remove();
        selectedCategory = category;

        newsStatus.textContent = "Loading latest news...";

        try {
            const data = await getNews(category);

            if(ticket!==latestRequest)return;
            allArticles = extractArticles(data);

            displayFilteredNews();

            newsStatus.textContent =
                `${allArticles.length} articles available`;

        } catch (error) {
            if(ticket!==latestRequest)return;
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
        

        await Promise.all([
            loadExploreNews(),
            loadRecommendations()
        ]);
    }

    initializeExplore();
});
