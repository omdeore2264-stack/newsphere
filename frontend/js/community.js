
/* =====================================================
   NEWSSPHERE COMMUNITY — JAVASCRIPT
   Premium Feed + User Profiles + Image Upload
===================================================== */

const API_URL = "http://127.0.0.1:8000/api";
const SERVER_URL = "http://127.0.0.1:8000";
const token = localStorage.getItem("newsphere_token");

const MAX_IMAGE_SIZE = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const feed = document.getElementById("postFeed");
const feedStatus = document.getElementById("feedStatus");
const postInput = document.getElementById("postContent");
const postMessage = document.getElementById("postMessage");

const createPostButton = document.getElementById("createPostButton");
const refreshFeedButton = document.getElementById("refreshFeed");
const logoutButton = document.getElementById("logoutButton");

const postImageInput = document.getElementById("postImageInput");
const selectPostImageButton = document.getElementById("selectPostImageButton");
const postImagePreview = document.getElementById("postImagePreview");
const postPreviewImage = document.getElementById("postPreviewImage");
const removePostImageButton = document.getElementById("removePostImageButton");

let currentUser = null;
let usersMap = new Map();
let selectedPostImage = null;
let selectedPreviewUrl = null;


/* ================= AUTHENTICATION ================= */

if (!token) {
    window.location.href = "login.html";
}


/* ================= API REQUEST ================= */

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.headers || {})
        }
    });

    if (response.status === 401) {
        localStorage.removeItem("newsphere_token");
        window.location.href = "login.html";
        throw new Error("Session expired. Please login again.");
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(result.detail || "Something went wrong");
    }

    return result;
}


/* ================= DOM HELPERS ================= */

function createElement(tag, className = "", text = undefined) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}


/* ================= USER HELPERS ================= */

function getUser(userId) {
    return usersMap.get(Number(userId)) || null;
}


function getUserDisplayName(userId) {
    const user = getUser(userId);

    if (!user) {
        return `Community Member #${userId}`;
    }

    return user.full_name || user.username || `Member #${userId}`;
}


function safeCommunityImageURL(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    try {
        const url = new URL(value, SERVER_URL);
        if (!["http:", "https:"].includes(url.protocol)) return null;
        if (url.username || url.password) return null;
        return url.href;
    } catch {
        return null;
    }
}

function getProfilePictureUrl(path) {
    return safeCommunityImageURL(path);
}


function createAvatar(userId) {
    const user = getUser(userId);
    const avatar = createElement("div", "community-avatar");

    const name = getUserDisplayName(userId);
    const picture = getProfilePictureUrl(user?.profile_picture);

    if (picture) {
        const image = createElement("img", "community-avatar-image");
        image.src = picture;
        image.alt = `${name}'s profile picture`;
        image.loading = "lazy";

        image.onerror = () => {
            image.remove();
            avatar.textContent = name.charAt(0).toUpperCase();
        };

        avatar.appendChild(image);
    } else {
        avatar.textContent = name.charAt(0).toUpperCase();
    }

    return avatar;
}


/* ================= IMAGE URL HELPER ================= */

function getPostImageUrl(path) {
    return safeCommunityImageURL(path);
}


/* ================= LOAD USER DATA ================= */

async function loadUserData() {
    const [me, users] = await Promise.all([
        apiRequest("/users/me"),
        apiRequest("/users/")
    ]);

    currentUser = me;

    usersMap = new Map(
        users.map(user => [Number(user.id), user])
    );

    usersMap.set(Number(me.id), me);
}


/* ================= DATE FORMAT ================= */

function formatDate(dateValue) {
    if (!dateValue) return "Recently";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Recently";
    }

    return date.toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}


/* ================= POST IMAGE SELECTION ================= */

function showImagePreview(file) {
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        postMessage.textContent =
            "Select a JPEG, PNG or WebP image.";

        postImageInput.value = "";
        return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
        postMessage.textContent =
            "Image must be 2 MB or smaller.";

        postImageInput.value = "";
        return;
    }

    if (selectedPreviewUrl) {
        URL.revokeObjectURL(selectedPreviewUrl);
    }

    selectedPostImage = file;
    selectedPreviewUrl = URL.createObjectURL(file);

    postPreviewImage.src = selectedPreviewUrl;
    postImagePreview.hidden = false;

    postMessage.textContent = "Image ready to upload.";
}


selectPostImageButton.addEventListener("click", () => {
    postImageInput.click();
});


postImageInput.addEventListener("change", () => {
    const file = postImageInput.files[0];

    if (file) {
        showImagePreview(file);
    }
});


/* ================= REMOVE SELECTED IMAGE ================= */

function removeSelectedImage() {
    selectedPostImage = null;

    if (selectedPreviewUrl) {
        URL.revokeObjectURL(selectedPreviewUrl);
        selectedPreviewUrl = null;
    }

    postImageInput.value = "";
    postPreviewImage.removeAttribute("src");
    postImagePreview.hidden = true;

    postMessage.textContent = "Image removed.";
}


removePostImageButton.addEventListener("click", removeSelectedImage);


/* ================= UPLOAD POST IMAGE ================= */

async function uploadPostImage(file) {
    const formData = new FormData();

    formData.append("file", file);

    const result = await apiRequest("/posts/image", {
        method: "POST",
        body: formData
    });

    return result.image_url;
}


/* ================= LOAD COMMUNITY FEED ================= */

async function loadFeed() {
    feed.innerHTML = "";
    feedStatus.textContent = "Loading community posts...";

    try {
        const posts = await apiRequest("/posts/feed");

        feedStatus.textContent = posts.length
            ? ""
            : "No posts yet. Be the first to share something!";

        posts.forEach(post => renderPost(post));

    } catch (error) {
        feedStatus.textContent = error.message;
    }
}


/* ================= RENDER POST ================= */

function renderPost(post) {
    const card = createElement("article", "post-card");
    card.dataset.postId = post.id;

    /* Author */

    const author = createElement("div", "post-author");

    const avatar = createAvatar(post.user_id);

    const authorDetails = createElement("div", "post-author-details");

    const authorName = createElement(
        "h3",
        "post-author-name",
        getUserDisplayName(post.user_id)
    );

    authorName.style.cursor = "pointer";
    authorName.title = "View profile";

    authorName.addEventListener("click", () => {
        openUserProfile(post.user_id);
    });

    avatar.style.cursor = "pointer";
    avatar.title = "View profile";

    avatar.addEventListener("click", () => {
        openUserProfile(post.user_id);
    });

    const date = createElement(
        "span",
        "post-date",
        formatDate(post.created_at)
    );

    authorDetails.append(authorName, date);
    author.append(avatar, authorDetails);


    /* Post Content */

    const content = createElement(
        "p",
        "post-content",
        post.content
    );


    /* Community Post Image */

    let postImage = null;

    if (post.image_url) {
        postImage = createElement("img", "community-post-image");

        postImage.src = getPostImageUrl(post.image_url);
        postImage.alt = "Community post image";
        postImage.loading = "lazy";

        postImage.onerror = () => {
            postImage.remove();
        };
    }


    /* Statistics */

    const stats = createElement(
        "div",
        "post-stats",
        `${post.likes_count} likes · ${post.comments_count} comments`
    );


    /* Actions */

    const actions = createElement("div", "post-actions");

    const likeButton = createElement(
        "button",
        post.liked_by_me ? "like-btn liked" : "like-btn",
        post.liked_by_me ? "♥ Liked" : "♡ Like"
    );

    likeButton.type = "button";

    likeButton.addEventListener("click", async () => {
        likeButton.disabled = true;

        try {
            const method = post.liked_by_me ? "DELETE" : "POST";

            await apiRequest(`/posts/${post.id}/like`, {
                method
            });

            await loadFeed();

        } catch (error) {
            alert(error.message);
            likeButton.disabled = false;
        }
    });


    /* Comment Toggle */

    const commentButton = createElement(
        "button",
        "comment-toggle-btn",
        `💬 Comments (${post.comments_count})`
    );

    commentButton.type = "button";


    /* Comments Container */

    const commentsArea = createElement("div", "comments-area");
    commentsArea.hidden = true;

    const commentList = createElement("div", "comment-list");

    const commentForm = createElement("form", "comment-form");

    const commentInput = createElement("input");
    commentInput.type = "text";
    commentInput.placeholder = "Write a comment...";
    commentInput.maxLength = 2000;
    commentInput.required = true;
    commentInput.setAttribute("aria-label", "Write a comment");

    const submitComment = createElement(
        "button",
        "",
        "Send"
    );

    submitComment.type = "submit";

    commentForm.append(commentInput, submitComment);
    commentsArea.append(commentList, commentForm);


    commentButton.addEventListener("click", async () => {
        commentsArea.hidden = !commentsArea.hidden;

        if (!commentsArea.hidden) {
            await loadComments(post.id, commentsArea);
        }
    });


    /* Comment Submission */

    commentForm.addEventListener("submit", async event => {
        event.preventDefault();

        const comment = commentInput.value.trim();

        if (!comment) return;

        submitComment.disabled = true;

        try {
            await apiRequest(`/posts/${post.id}/comments`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    content: comment
                })
            });

            commentInput.value = "";

            await loadFeed();

            const updatedCard = feed.querySelector(
                `[data-post-id="${post.id}"]`
            );

            if (updatedCard) {
                const updatedArea =
                    updatedCard.querySelector(".comments-area");

                updatedArea.hidden = false;

                await loadComments(post.id, updatedArea);
            }

        } catch (error) {
            alert(error.message);
        } finally {
            submitComment.disabled = false;
        }
    });


    /* Delete Post — Only Owner */

    if (currentUser && Number(post.user_id) === Number(currentUser.id)) {

        const deleteButton = createElement(
            "button",
            "delete-post",
            "Delete"
        );

        deleteButton.type = "button";

        deleteButton.addEventListener("click", async () => {
            if (!confirm("Are you sure you want to delete this post?")) {
                return;
            }

            deleteButton.disabled = true;

            try {
                await apiRequest(`/posts/${post.id}`, {
                    method: "DELETE"
                });

                await loadFeed();

            } catch (error) {
                alert(error.message);
                deleteButton.disabled = false;
            }
        });

        actions.append(likeButton, commentButton, deleteButton);

    } else {
        actions.append(likeButton, commentButton);
    }


    /* Append Post Elements */

    card.append(author);

    if (post.content) {
        card.append(content);
    }

    if (postImage) {
        card.append(postImage);
    }

    card.append(
        stats,
        actions,
        commentsArea
    );

    feed.appendChild(card);
}


/* ================= LOAD COMMENTS ================= */

async function loadComments(postId, area) {
    const list = area.querySelector(".comment-list");

    list.textContent = "Loading comments...";

    try {
        const comments = await apiRequest(
            `/posts/${postId}/comments`
        );

        list.innerHTML = "";

        if (!comments.length) {
            list.textContent =
                "No comments yet. Start the conversation!";

            return;
        }

        comments.forEach(comment => {

            const item = createElement("div", "comment-item");

            const commentHeader = createElement(
                "div",
                "comment-header"
            );

            const commentAuthor = createElement(
                "strong",
                "comment-author",
                getUserDisplayName(comment.user_id)
            );

            commentAuthor.style.cursor = "pointer";
            commentAuthor.title = "View profile";

            commentAuthor.addEventListener("click", () => {
                openUserProfile(comment.user_id);
            });

            const commentDate = createElement(
                "span",
                "comment-date",
                formatDate(comment.created_at)
            );

            commentHeader.append(commentAuthor, commentDate);

            const commentContent = createElement(
                "p",
                "comment-content",
                comment.content
            );

            item.append(commentHeader, commentContent);


            /* Delete Own Comment */

            if (
                currentUser &&
                Number(comment.user_id) === Number(currentUser.id)
            ) {
                const deleteCommentButton = createElement(
                    "button",
                    "delete-comment-btn",
                    "Delete"
                );

                deleteCommentButton.type = "button";

                deleteCommentButton.addEventListener("click", async () => {

                    if (!confirm("Delete this comment?")) return;

                    deleteCommentButton.disabled = true;

                    try {
                        await apiRequest(
                            `/posts/comments/${comment.id}`,
                            { method: "DELETE" }
                        );

                        await loadFeed();

                        const updatedCard = feed.querySelector(
                            `[data-post-id="${postId}"]`
                        );

                        if (updatedCard) {
                            const updatedArea =
                                updatedCard.querySelector(".comments-area");

                            updatedArea.hidden = false;

                            await loadComments(postId, updatedArea);
                        }

                    } catch (error) {
                        alert(error.message);
                        deleteCommentButton.disabled = false;
                    }
                });

                item.appendChild(deleteCommentButton);
            }

            list.appendChild(item);
        });

    } catch (error) {
        list.textContent = error.message;
    }
}


/* ================= CREATE POST ================= */

createPostButton.addEventListener("click", async () => {

    const content = postInput.value.trim();

    if (!content && !selectedPostImage) {
        postMessage.textContent =
            "Write something or select an image first.";

        return;
    }

    createPostButton.disabled = true;
    selectPostImageButton.disabled = true;

    postMessage.textContent = "Publishing...";

    try {
        let imageUrl = null;

        /* Upload image first, if selected */

        if (selectedPostImage) {
            postMessage.textContent = "Uploading image...";

            imageUrl = await uploadPostImage(selectedPostImage);
        }

        /* Create post with image URL */

        postMessage.textContent = "Publishing post...";

        await apiRequest("/posts/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                content,
                image_url: imageUrl
            })
        });

        postInput.value = "";
        removeSelectedImage();

        postMessage.textContent =
            "Post published successfully!";

        await loadFeed();

    } catch (error) {
        postMessage.textContent = error.message;

    } finally {
        createPostButton.disabled = false;
        selectPostImageButton.disabled = false;
    }
});


/* ================= REFRESH FEED ================= */

refreshFeedButton.addEventListener("click", loadFeed);


/* ================= LOGOUT ================= */

logoutButton?.addEventListener("click", () => {
    localStorage.removeItem("newsphere_token");
    window.location.href = "login.html";
});


/* ================= INITIALIZATION ================= */

async function initializeCommunity() {
    try {
        await loadUserData();
        await loadFeed();

    } catch (error) {
        feedStatus.textContent = error.message;
    }
}

initializeCommunity();


/* ================= OPEN USER PROFILE ================= */

function openUserProfile(userId) {
    if (currentUser && Number(userId) === Number(currentUser.id)) {
        window.location.href = "profile.html";
        return;
    }

    window.location.href =
        `public-profile.html?id=${encodeURIComponent(userId)}`;
}
