
(() => {
    const API = "http://127.0.0.1:8000/api/cricket/matches";
    const container = document.getElementById("homeCricketMatches");
    const refreshButton = document.getElementById("homeCricketRefresh");

    if (!container) return;

    const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[c]);

    function scoreText(score) {
        if (!score) return "Yet to bat";
        return `${score.r ?? 0}/${score.w ?? 0}`;
    }

    function team(match, index) {
        const name = match.teams?.[index] || `Team ${index + 1}`;
        const score = match.score?.[index];
        const overs = score && score.o !== undefined
            ? `${score.o} overs`
            : "";

        return `
            <div class="home-team-row">
                <span>${safe(name)}</span>
                <span class="home-team-score">
                    ${safe(scoreText(score))}
                    <span class="home-team-overs">${safe(overs)}</span>
                </span>
            </div>
        `;
    }

    async function fetchMatches(status) {
        const response = await fetch(`${API}?status=${status}`);

        if (!response.ok) {
            throw new Error(`Cricket API returned ${response.status}`);
        }

        const data = await response.json();
        return data.matches || [];
    }

    async function load() {
        if (refreshButton) refreshButton.disabled = true;

        container.innerHTML =
            '<p class="home-cricket-message">Loading cricket matches...</p>';

        try {
            let matches = await fetchMatches("live");
            let isLive = true;

            if (!matches.length) {
                matches = await fetchMatches("upcoming");
                isLive = false;
            }

            if (!matches.length) {
                container.innerHTML =
                    '<p class="home-cricket-message">No live or upcoming matches right now.</p>';
                return;
            }

            container.innerHTML = matches.slice(0, 4).map(match => `
                <article class="home-match-card">
                    <div class="home-match-top">
                        <span>${safe(match.name || match.match_type || "Cricket match")}</span>
                        <span class="${isLive ? "home-live-label" : "home-match-status"}">
                            ${isLive ? "LIVE" : "UPCOMING"}
                        </span>
                    </div>

                    ${team(match, 0)}
                    ${team(match, 1)}

                    <p class="home-match-status">
                        ${safe(match.status || (isLive ? "Match in progress" : "Match scheduled"))}
                    </p>
                </article>
            `).join("");

        } catch (error) {
            console.error("Home cricket widget:", error);

            container.innerHTML =
                '<p class="home-cricket-message">Cricket scores are temporarily unavailable. Please try again.</p>';
        } finally {
            if (refreshButton) refreshButton.disabled = false;
        }
    }

    refreshButton?.addEventListener("click", load);

    load();
    window.setInterval(load, 60000);
})();
