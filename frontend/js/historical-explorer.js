
"use strict";

/* ==========================================
   NEWSSPHERE — HISTORICAL EXPLORER
   Historical Archive: 1900–2026
========================================== */

const HISTORICAL_API =
    "http://127.0.0.1:8000/api/historical-events";

let activeDetail = 0;
const historicalState = {
    selectedYear: 1900,
    selectedDecade: 1900,
    events: [],
    searchTerm: "",
    requestId: 0
};

const historicalElements = {
    decadeContainer: document.getElementById("historicalDecades"),
    yearExplorer: document.getElementById("historicalYearExplorer"),
    yearLabel: document.getElementById("historicalYearLabel"),
    yearSlider: document.getElementById("historicalYearSlider"),
    eventsYear: document.getElementById("eventsYear"),
    eventsContainer: document.getElementById("historicalEvents"),
    eventDetails: document.getElementById("historicalEventDetails"),
    search: document.getElementById("historicalSearch"),
    previous: document.getElementById("previousDecade"),
    next: document.getElementById("nextDecade")
};

function historyEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function historySafeURL(value) {
    try {
        const url = new URL(value);

        return ["https:", "http:"].includes(url.protocol)
            ? url.href
            : "";
    } catch {
        return "";
    }
}

function getDecade(year) {
    return Math.floor(year / 10) * 10;
}

function getDecadeLabel(decade) {
    return `${decade}s`;
}

/* ==========================================
   DECADE NAVIGATION
========================================== */

function renderDecades() {
    const container = historicalElements.decadeContainer;

    if (!container) return;

    container.innerHTML = "";

    for (let decade = 1900; decade <= 2020; decade += 10) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "decade-button";
        button.textContent = getDecadeLabel(decade);

        button.classList.toggle(
            "active",
            decade === historicalState.selectedDecade
        );

        button.addEventListener("click", () => {
            historicalState.selectedDecade = decade;

            const year = Math.max(
                decade,
                Math.min(
                    historicalState.selectedYear,
                    Math.min(decade + 9, 2026)
                )
            );

            selectHistoricalYear(year);
        });

        container.appendChild(button);
    }
}

/* ==========================================
   YEAR NAVIGATION
========================================== */

function renderYears() {
    const container = historicalElements.yearExplorer;

    if (!container) return;

    container.innerHTML = "";

    const start = historicalState.selectedDecade;
    const end = Math.min(start + 9, 2026);

    for (let year = start; year <= end; year++) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "historical-year";
        button.textContent = year;

        button.classList.toggle(
            "active",
            year === historicalState.selectedYear
        );

        button.addEventListener("click", () => {
            selectHistoricalYear(year);
        });

        container.appendChild(button);
    }
}

/* ==========================================
   UPDATE YEAR DISPLAY
========================================== */

function updateHistoricalDisplay() {
    const year = historicalState.selectedYear;

    if (historicalElements.yearLabel) {
        historicalElements.yearLabel.textContent = year;
    }

    if (historicalElements.eventsYear) {
        historicalElements.eventsYear.textContent = year;
    }

    if (historicalElements.yearSlider) {
        historicalElements.yearSlider.value = year;
    }

    historicalState.selectedDecade = getDecade(year);

    renderDecades();
    renderYears();
}

/* ==========================================
   FETCH HISTORICAL EVENTS
========================================== */

async function fetchHistoricalEvents(year) {
    activeDetail++;
    historicalState.events = [];
    const requestId = ++historicalState.requestId;

    const container = historicalElements.eventsContainer;

    if (container) {
        container.innerHTML =
            '<p class="history-loading">Loading historical events...</p>';
    }

    if (historicalElements.eventDetails) {
        historicalElements.eventDetails.innerHTML = `
            <div class="historical-empty-state">
                <h3>Select an event</h3>
                <p>Explore its history and significance.</p>
            </div>
        `;
    }

    try {
        const response = await fetch(
            `${HISTORICAL_API}/events?year=${year}&limit=100`
        );

        if (!response.ok) {
            throw new Error(`API request failed: ${response.status}`);
        }

        const data = await response.json();

        if (requestId !== historicalState.requestId) return;

        historicalState.events = Array.isArray(data.events)
            ? data.events
            : [];

        renderHistoricalEvents();
        container?.querySelector("[data-event-id]")?.click();

    } catch (error) {
        console.error("Historical Events Error:", error);

        if (requestId !== historicalState.requestId) return;

        if (container) {
            container.innerHTML = `
                <div class="history-error">
                    <h3>Unable to load history</h3>
                    <p>Check whether the NewsSphere backend is running.</p>
                    <button type="button" id="retryHistoricalEvents">
                        Try again
                    </button>
                </div>
            `;

            document
                .getElementById("retryHistoricalEvents")
                ?.addEventListener("click", () => {
                    fetchHistoricalEvents(year);
                });
        }
    }
}

/* ==========================================
   RENDER HISTORICAL EVENTS
========================================== */

function renderHistoricalEvents() {
    const container = historicalElements.eventsContainer;

    if (!container) return;

    const term = historicalState.searchTerm.toLowerCase().trim();

    const filteredEvents = historicalState.events.filter(event => {
        const searchableText = [
            event.title,
            event.summary,
            event.category,
            event.location,
            event.country
        ].join(" ").toLowerCase();

        return searchableText.includes(term);
    });

    if (!filteredEvents.length) {
        container.innerHTML = `
            <div class="historical-empty-state">
                <h3>No events found</h3>
                <p>No matching historical events are available for this year.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = filteredEvents.map(event => `
        <button
            type="button"
            class="historical-event-card"
            data-event-id="${Number(event.id)}"
        >
            <span class="event-date">
                ${historyEscape(event.event_date)}
            </span>

            <span class="event-card-content">
                <strong>${historyEscape(event.title)}</strong>

                <span>${historyEscape(event.summary)}</span>

                <small>
                    ${historyEscape(event.category || "History")}
                    ${event.location ? " · " + historyEscape(event.location) : ""}
                </small>
            </span>

            <span class="event-arrow">→</span>
        </button>
    `).join("");

    container.querySelectorAll("[data-event-id]").forEach(button => {
        button.addEventListener("click", () => {
            const eventId = Number(button.dataset.eventId);

            loadHistoricalEventDetails(eventId);

            container.querySelectorAll(".historical-event-card")
                .forEach(card => card.classList.remove("selected"));

            button.classList.add("selected");
        });
    });
}

/* ==========================================
   LOAD EVENT DETAILS
========================================== */

async function loadHistoricalEventDetails(eventId) {
    const ticket = ++activeDetail;
    const details = historicalElements.eventDetails;

    if (!details) return;

    details.innerHTML = `
        <div class="history-loading">Loading event details...</div>
    `;

    try {
        const response = await fetch(
            `${HISTORICAL_API}/events/${eventId}`
        );

        if (!response.ok) {
            throw new Error(`Event request failed: ${response.status}`);
        }

        const event = await response.json();

        if (ticket === activeDetail) renderHistoricalEventDetails(event);

    } catch (error) {
        if (ticket !== activeDetail) return;
        console.error("Event Details Error:", error);

        details.innerHTML = `
            <div class="history-error">
                <h3>Unable to load event details</h3>
                <p>Please try selecting the event again.</p>
            </div>
        `;
    }
}

/* ==========================================
   NORMALIZE HISTORICAL SOURCES
   Supports both strings and objects.
========================================== */

function normalizeHistoricalSources(sources) {
    if (!Array.isArray(sources)) {
        return [];
    }

    return sources
        .map(source => {
            if (typeof source === "string") {
                return {
                    title: source,
                    url: source
                };
            }

            if (source && typeof source === "object") {
                return {
                    title:
                        source.title ||
                        source.name ||
                        source.url ||
                        "Historical Reference",

                    url: source.url || ""
                };
            }

            return null;
        })
        .filter(source => {
            return source && historySafeURL(source.url);
        });
}

/* ==========================================
   RENDER EVENT DETAILS
========================================== */

function renderHistoricalEventDetails(event) {
    const details = historicalElements.eventDetails;

    if (!details) return;

    const imageURL = historySafeURL(event.image_url);

    // FIX: Backend sources are objects containing title and url.
    const validSources = normalizeHistoricalSources(event.sources);

    details.innerHTML = `
        <article class="historical-detail-content">

            ${imageURL ? `
                <img
                    class="historical-detail-image"
                    src="${historyEscape(imageURL)}"
                    alt="${historyEscape(event.title)}"
                    loading="lazy"
                >
            ` : ""}

            <p class="eyebrow">HISTORICAL EVENT</p>

            <h2>${historyEscape(event.title)}</h2>

            <div class="historical-detail-meta">
                <span>${historyEscape(event.event_date)}</span>
                <span>${historyEscape(event.category)}</span>
            </div>

            ${event.location ? `
                <p class="historical-location">
                    Location: ${historyEscape(event.location)}
                    ${event.country ? ", " + historyEscape(event.country) : ""}
                </p>
            ` : ""}

            <section>
                <h3>Overview</h3>

                <p>
                    ${historyEscape(event.description || event.summary)}
                </p>
            </section>

            ${event.significance ? `
                <section>
                    <h3>Historical Significance</h3>

                    <p>
                        ${historyEscape(event.significance)}
                    </p>
                </section>
            ` : ""}

            ${Array.isArray(event.tags) && event.tags.length ? `
                <div class="historical-tags">
                    ${event.tags.map(tag => `
                        <span>${historyEscape(tag)}</span>
                    `).join("")}
                </div>
            ` : ""}

            <!-- SOURCES & REFERENCES -->
            <section class="historical-sources">

                <h3>Sources & References</h3>

                ${validSources.length ? `
                    <ul>
                        ${validSources.map(source => `
                            <li>
                                <a
                                    href="${historyEscape(historySafeURL(source.url))}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    ${historyEscape(source.title)}
                                </a>
                            </li>
                        `).join("")}
                    </ul>
                ` : `
                    <p>No sources available.</p>
                `}

            </section>

            <span class="verification-status">
                ${historyEscape(event.verification_status || "Unverified")}
            </span>

        </article>
    `;
}

/* ==========================================
   SELECT HISTORICAL YEAR
========================================== */

function selectHistoricalYear(year) {
    const selectedYear = Number(year);

    if (
        !Number.isInteger(selectedYear) ||
        selectedYear < 1900 ||
        selectedYear > 2026
    ) {
        return;
    }

    historicalState.selectedYear = selectedYear;
    historicalState.searchTerm = "";

    if (historicalElements.search) {
        historicalElements.search.value = "";
    }

    updateHistoricalDisplay();
    fetchHistoricalEvents(selectedYear);
}

/* ==========================================
   INITIALIZE HISTORICAL EXPLORER
========================================== */

function initializeHistoricalExplorer() {
    if (
        !historicalElements.yearExplorer ||
        !historicalElements.eventsContainer
    ) {
        console.warn("Historical Explorer HTML elements not found.");
        return;
    }

    historicalElements.previous?.addEventListener("click", () => {
        const nextYear = Math.max(
            1900,
            historicalState.selectedDecade - 10
        );

        selectHistoricalYear(nextYear);
    });

    historicalElements.next?.addEventListener("click", () => {
        const nextYear = Math.min(
            2020,
            historicalState.selectedDecade + 10
        );

        selectHistoricalYear(nextYear);
    });

    historicalElements.yearSlider?.addEventListener("input", event => {
        selectHistoricalYear(Number(event.target.value));
    });

    historicalElements.search?.addEventListener("input", event => {
        historicalState.searchTerm = event.target.value;
        renderHistoricalEvents();
    });

    updateHistoricalDisplay();

    const heading = document.querySelector('.historical-heading h2');
    if (heading) {
        heading.textContent = 'Year Highlights';
        heading.nextElementSibling.textContent = 'Selected headlines from India and around the world · 1900–2026. Editorial selection, not a popularity ranking.';
    }
    selectHistoricalYear(2026);

    console.log("NewsSphere Historical Explorer initialized.");
}

/* ==========================================
   DOM READY
========================================== */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeHistoricalExplorer
    );
} else {
    initializeHistoricalExplorer();
}
