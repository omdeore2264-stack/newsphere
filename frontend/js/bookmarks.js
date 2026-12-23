
function safeURL(value) {
    try {
        const url = new URL(value);
        return ["http:", "https:"].includes(url.protocol) &&
               !url.username && !url.password
            ? url.href
            : "";
    } catch {
        return "";
    }
}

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

const bookmarkGrid = document.getElementById("bookmarkGrid");
const bookmarkStatus = document.getElementById("bookmarkStatus");

async function loadBookmarks() {
    const token = localStorage.getItem("newsphere_token");

    if (!token) {
        bookmarkStatus.textContent = "Please login to view your bookmarks.";
        bookmarkGrid.innerHTML = "";
        return;
    }

    bookmarkStatus.textContent = "Loading your saved stories...";
    bookmarkGrid.innerHTML = "";

    try {
        const result = await getBookmarks();
        const bookmarks = result.bookmarks || [];

        if (!bookmarks.length) {
            bookmarkStatus.textContent = "";
            bookmarkGrid.innerHTML = `
                <div class="empty-bookmarks">
                    <h2>No bookmarks yet!</h2>
                    <p>Save interesting news stories and find them here.</p>
                    <a href="index.html">Explore News</a>
                </div>
            `;
            return;
        }

        bookmarkStatus.textContent = `${bookmarks.length} saved stories`;

        bookmarks.forEach(article => {
            const card = document.createElement("article");
            card.className = "bookmark-card";

            const image = document.createElement("img");
            image.src = safeURL(article.image_url) || "assets/cover.svg";
            image.alt = "News image";
            image.onerror = () => {
                image.src = "assets/cover.svg";
            };

            const content = document.createElement("div");
            content.className = "bookmark-content";

            const source = document.createElement("span");
            source.textContent = article.source || "News";

            const title = document.createElement("h3");
            title.textContent = article.title || "Untitled story";

            const description = document.createElement("p");
            description.textContent = cleanNewsDescription(article.description) || "No description available.";

            const actions = document.createElement("div");
            actions.className = "bookmark-actions";

            const readLink = document.createElement("a");
            readLink.href = safeURL(article.url) || "#";
            readLink.textContent = "Read Full Story";
            readLink.target = "_blank";
            readLink.rel = "noopener noreferrer";

            const removeButton = document.createElement("button");
            removeButton.className = "remove-bookmark";
            removeButton.textContent = "Remove Bookmark";

            removeButton.addEventListener("click", async () => {
                removeButton.disabled = true;
                removeButton.textContent = "Removing...";

                try {
                    await removeBookmark(article.article_id);
                    card.remove();

                    const remaining = bookmarkGrid.querySelectorAll(".bookmark-card").length;
                    bookmarkStatus.textContent = `${remaining} saved stories`;

                    if (remaining === 0) {
                        bookmarkStatus.textContent = "";
                        bookmarkGrid.innerHTML = `
                            <div class="empty-bookmarks">
                                <h2>No bookmarks yet!</h2>
                                <p>Save interesting news stories and find them here.</p>
                                <a href="index.html">Explore News</a>
                            </div>
                        `;
                    }
                } catch (error) {
                    alert(error.message);
                    removeButton.disabled = false;
                    removeButton.textContent = "Remove Bookmark";
                }
            });

            actions.append(readLink, removeButton);
            content.append(source, title, description, actions);
            card.append(image, content);
            bookmarkGrid.appendChild(card);
        });

    } catch (error) {
        bookmarkStatus.textContent = error.message;
    }
}

loadBookmarks();

