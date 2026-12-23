const CRICKET_API = "http://127.0.0.1:8000/api/cricket/matches";

let currentFilter = "live";
let allMatches = [];

const matchesContainer = document.getElementById("matchesContainer");

async function fetchCricketMatches(status = "live") {
    matchesContainer.innerHTML =
        '<p class="matches-loading">Loading cricket matches...</p>';

    try {
        const response = await fetch(`${CRICKET_API}?status=${status}`);

        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }

        const data = await response.json();

        allMatches = data.matches || [];

        updateStatistics(allMatches);
        showFilter();
    } catch (error) {
        console.error("Cricket API error:", error);

        matchesContainer.innerHTML =
            '<p class="matches-error">Scores unavailable. Check the cricket service configuration.</p>';

        document.getElementById("matchSubtitle").textContent =
            "Live data unavailable.";
    }
}

function updateStatistics(matches) {
    for(const status of ["live","upcoming","completed"]) {
        document.getElementById(status+"Count").textContent = matches.filter(m=>m.match_status===status).length;
    }
}
function showFilter(){
    const matches=currentFilter==="all"?allMatches:allMatches.filter(m=>m.match_status===currentFilter);
    renderMatches(matches);
    document.getElementById("matchSubtitle").textContent=matches.length+" matches found";
}
document.querySelectorAll(".match-tab").forEach(tab=>tab.onclick=()=>{
    currentFilter=tab.dataset.status;
    document.querySelectorAll(".match-tab").forEach(b=>b.classList.toggle("active",b===tab));
    if (!document.querySelector(".matches-error,.matches-loading")) showFilter();
});

function formatScore(score) {
    if (!score) return "—";

    return `${score.r ?? 0}/${score.w ?? 0}`;
}

function formatOvers(score) {
    if (!score || score.o === undefined) return "";

    return `${score.o} overs`;
}

function getTeamDetails(match, index) {
    const teamName = match.teams?.[index] || `Team ${index + 1}`;

    const teamInfo = match.team_info?.find(team =>
        team.name === teamName
    );

    const score = match.score?.[index];

    return {
        name: teamName,
        logo: teamInfo?.img || "",
        score: score ? formatScore(score) : "Yet to bat",
        overs: score ? formatOvers(score) : ""
    };
}

function safeCricketLogoURL(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    try {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol)) return "";
        if (url.username || url.password) return "";
        return url.href;
    } catch {
        return "";
    }
}

function renderTeam(team) {
    const logoURL = safeCricketLogoURL(team.logo);
    const logo = logoURL
        ? `<img class="team-logo" src="${escapeHTML(logoURL)}" alt="" onerror="this.style.display='none'">`
        : "";

    return `
        <div class="match-team">
            <div class="team-details">
                ${logo}
                <span class="team-name">${escapeHTML(team.name)}</span>
            </div>
            <div class="team-score">
                ${escapeHTML(team.score)}
                <span class="team-overs">${escapeHTML(team.overs)}</span>
            </div>
        </div>
    `;
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function renderMatches(matches) {
    if (!matches.length) {
        matchesContainer.innerHTML =
            '<p class="matches-empty">No matches available in this category right now.</p>';
        return;
    }

    matchesContainer.innerHTML = matches.map(match => {
        const firstTeam = getTeamDetails(match, 0);
        const secondTeam = getTeamDetails(match, 1);

        const isLive = match.match_status === "live";

        const statusLabel = isLive
            ? '<span class="live-dot"></span> LIVE'
            : match.match_status;

        const date = match.date
            ? new Date(match.date).toLocaleDateString("en-IN")
            : "Date unavailable";

        return `
            <article class="match-card">
                <div class="match-card-top">
                    <span class="match-name">
                        ${escapeHTML(match.name || match.match_type || "Cricket Match")}
                    </span>
                    <span class="match-status ${isLive ? "live" : ""}">
                        ${statusLabel}
                    </span>
                </div>

                ${renderTeam(firstTeam)}
                <hr class="match-divider">
                ${renderTeam(secondTeam)}

                <p class="match-result">
                    ${escapeHTML(match.status || "Match details unavailable")}
                </p>

                <p class="match-venue">
                    📍 ${escapeHTML(match.venue || "Venue unavailable")}
                    · ${escapeHTML(date)}
                </p>
            </article>
        `;
    }).join("");
}

document.getElementById("refreshMatches").addEventListener("click", () => {
    fetchCricketMatches("all");
});

fetchCricketMatches("all");
