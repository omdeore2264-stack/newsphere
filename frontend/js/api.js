
const API_BASE_URL = "http://127.0.0.1:8000/api";

async function apiRequest(endpoint) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`);

    if (!response.ok) {
        throw new Error(`API Error: ${response.status}`);
    }

    return response.json();
}

async function getNews(category = "") {
    const query = category
        ? `?category=${encodeURIComponent(category)}`
        : "";

    return apiRequest(`/news/${query}`);
}

async function getCategories() {
    return apiRequest("/news/categories");
}


async function getPersonalizedFeed() {
    const token = localStorage.getItem("newsphere_token");

    if (!token) {
        throw new Error("Please login to view your personalized feed.");
    }

    const response = await fetch(`${API_BASE_URL}/recommendations/feed`, {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });

    if (!response.ok) {
        throw new Error(`Personalized Feed Error: ${response.status}`);
    }

    return response.json();
}

async function getPreferences() {
    const token = localStorage.getItem("newsphere_token");

    const response = await fetch(`${API_BASE_URL}/preferences/`, {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });

    if (!response.ok) {
        throw new Error(`Preferences Error: ${response.status}`);
    }

    return response.json();
}

async function updatePreferences(categories) {
    const token = localStorage.getItem("newsphere_token");

    const response = await fetch(`${API_BASE_URL}/preferences/`, {
        method: "PUT",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ categories })
    });

    if (!response.ok) {
        throw new Error(`Update Preferences Error: ${response.status}`);
    }

    return response.json();
}

async function getBookmarks() {
    const token = localStorage.getItem("newsphere_token");

    const response = await fetch(`${API_BASE_URL}/bookmarks/`, {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });

    if (!response.ok) {
        throw new Error(`Get Bookmarks Error: ${response.status}`);
    }

    return response.json();
}

async function addBookmark(article) {
    const token = localStorage.getItem("newsphere_token");

    const response = await fetch(`${API_BASE_URL}/bookmarks/`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            title: article.title,
            url: article.url,
            description: article.description || null,
            image_url: article.image_url || null,
            source: article.source || null,
            category: article.category || null
        })
    });

    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || `Add Bookmark Error: ${response.status}`);
    }

    return response.json();
}

async function removeBookmark(articleId) {
    const token = localStorage.getItem("newsphere_token");

    const response = await fetch(`${API_BASE_URL}/bookmarks/${articleId}`, {
        method: "DELETE",
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });

    if (!response.ok) {
        throw new Error(`Remove Bookmark Error: ${response.status}`);
    }

    return response.json();
}

