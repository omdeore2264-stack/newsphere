const API_URL = "http://127.0.0.1:8000/api";
const SERVER_URL = "http://127.0.0.1:8000";
const token = localStorage.getItem("newsphere_token");

const profileStatus = document.getElementById("profileStatus");
const profileCard = document.getElementById("profileCard");
const postsStatus = document.getElementById("postsStatus");
const postsList = document.getElementById("postsList");

const userId = new URLSearchParams(window.location.search).get("id");

function logout() {
    localStorage.removeItem("newsphere_token");
    window.location.href = "login.html";
}

function imageUrl(path) {
    if (typeof path !== "string" || !path.trim()) return null;
    try {
        const base = new URL(SERVER_URL);
        const url = new URL(path, base);
        if (!["http:", "https:"].includes(url.protocol)) return null;
        if (url.origin !== base.origin) return null;
        if (url.username || url.password) return null;
        return url.href;
    } catch {
        return null;
    }
}

async function apiRequest(endpoint) {
    const response = await fetch(API_URL + endpoint, {
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    if (response.status === 401) {
        logout();
        throw new Error("Session expired. Please login again.");
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.detail || "Unable to load information.");
    }

    return data;
}

function showProfile(user) {
    const name = user.full_name || user.username || "User";
    const avatar = document.getElementById("profileAvatar");
    const picture = imageUrl(user.profile_picture);

    avatar.textContent = name.charAt(0).toUpperCase();

    if (picture) {
        const img = document.createElement("img");
        img.src = picture;
        img.alt = "Profile picture";
        img.onerror = () => {
            img.remove();
            avatar.textContent = name.charAt(0).toUpperCase();
        };
        avatar.replaceChildren(img);
    }

    document.getElementById("profileName").textContent = name;
    document.getElementById("profileUsername").textContent =
        "@" + user.username;
    document.getElementById("profileBio").textContent =
        user.bio || "No bio added yet.";
    document.getElementById("profileDate").textContent =
        user.created_at
            ? "Joined " + new Date(user.created_at).toLocaleDateString()
            : "";

    document.title = name + " | NewsSphere";
    profileStatus.hidden = true;
    profileCard.hidden = false;
}

function renderPosts(posts) {
    postsList.replaceChildren();

    document.getElementById("postCount").textContent =
        `${posts.length} ${posts.length === 1 ? "post" : "posts"}`;

    if (!posts.length) {
        postsStatus.textContent = "No posts published yet.";
        postsStatus.hidden = false;
        postsList.hidden = true;
        return;
    }

    postsStatus.hidden = true;
    postsList.hidden = false;

    posts.forEach(post => {
        const card = document.createElement("article");
        card.className = "public-post-card";

        const content = document.createElement("p");
        content.className = "public-post-content";
        content.textContent = post.content || "";
        card.appendChild(content);

        if (post.image_url) {
            const image = document.createElement("img");
            image.className = "public-post-image";
            image.src = imageUrl(post.image_url);
            image.alt = "Post image";
            image.loading = "lazy";
            card.appendChild(image);
        }

        const meta = document.createElement("div");
        meta.className = "public-post-meta";

        const likes = document.createElement("span");
        likes.textContent = `♥ ${post.likes_count ?? 0} Likes`;

        const comments = document.createElement("span");
        comments.textContent = `💬 ${post.comments_count ?? 0} Comments`;

        const date = document.createElement("span");
        date.textContent = post.created_at
            ? new Date(post.created_at).toLocaleDateString()
            : "";

        meta.append(likes, comments, date);
        card.appendChild(meta);
        postsList.appendChild(card);
    });
}

async function initializePublicProfile() {
    if (!token) {
        logout();
        return;
    }

    if (!userId || !/^\d+$/.test(userId)) {
        profileStatus.textContent = "Invalid profile link.";
        return;
    }

    try {
        const user = await apiRequest(`/users/${encodeURIComponent(userId)}`);
        showProfile(user);

        try {
            const posts = await apiRequest(
                `/posts/user/${encodeURIComponent(userId)}`
            );
            renderPosts(posts);
        } catch (error) {
            postsStatus.textContent = error.message;
        }
    } catch (error) {
        profileStatus.textContent = error.message;
    }
}

initializePublicProfile();
