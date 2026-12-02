/*
*SHARED EVENTS DATABASE (GOOGLE SHEETS) & EVENTS RENDERER
*Edit events in Google Sheets — automatically updates pages.
*/



/*------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ */

const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQUMtNdl1Pt6LmrLiYO4O73dhHq-6qblx5EWvFsTvdLyDz4hLemD6UUlkoB7Y_O7YOB5jUDsQOsgryH/pub?gid=0&single=true&output=csv";

// Fallback data if Google Sheets is unreachable
let eventsDatabase = [];

// Parses CSV text while handling quoted commas/newlines
const parseCSV = (csvText) => {
    const rows = [];
    let currentRow = [];
    let currentValue = "";
    let insideQuotes = false;

    for (let i = 0; i < csvText.length; i++) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];

        if (char === '"' && insideQuotes && nextChar === '"') {
            currentValue += '"';
            i++;
        } else if (char === '"') {
            insideQuotes = !insideQuotes;
        } else if (char === "," && !insideQuotes) {
            currentRow.push(currentValue.trim());
            currentValue = "";
        } else if ((char === "\n" || char === "\r") && !insideQuotes) {
            if (char === "\r" && nextChar === "\n") i++;
            if (currentValue.length > 0 || currentRow.length > 0) {
                currentRow.push(currentValue.trim());
                rows.push(currentRow);
                currentRow = [];
                currentValue = "";
            }
        } else {
            currentValue += char;
        }
    }

    if (currentValue.length > 0 || currentRow.length > 0) {
        currentRow.push(currentValue.trim());
        rows.push(currentRow);
    }

    if (rows.length < 2) return [];

    const headers = rows[0].map(h => h.toLowerCase().replace(/^\uFEFF/, ""));
    return rows
        .slice(1)
        .filter(row => row.some(cell => cell !== ""))
        .map((row, index) => {
            const obj = {};
            headers.forEach((header, idx) => {
                obj[header] = row[idx] || "";
            });
            return {
                id: obj.id || `event-${index + 1}`,
                title: obj.title || "",
                date: obj.date || "",
                time: obj.time || "",
                location: obj.location || "",
                description: obj.description || "",
                preacher: obj.preacher || ""
            };
        })
        .filter(event =>
            event.title.trim() !== "" &&
            event.date.trim() !== "" &&
            event.time.trim() !== "" &&
            event.location.trim() !== ""
        );
};

// Escape text before inserting into innerHTML
const escapeHTML = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Fetch JSON from the backend API (base URL comes from js/config.js)
const apiGet = async (path) => {
    const base = (window.ICOC_CONFIG && window.ICOC_CONFIG.API_BASE) || "";
    const response = await fetch(`${base}/api${path}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};

const loadEventsFromSheet = async () => {
    // 1) Backend API (primary source)
    try {
        const apiEvents = await apiGet("/events");
        if (Array.isArray(apiEvents)) {
            eventsDatabase = apiEvents;
            return eventsDatabase;
        }
    } catch (error) {
        console.warn("Backend unreachable, falling back to Google Sheets:", error);
    }

    // 2) Fallback: Google Sheets
    if (!SHEET_CSV_URL || SHEET_CSV_URL.includes("PASTE_YOUR")) {
        return eventsDatabase;
    }

    try {
        const separator = SHEET_CSV_URL.includes("?") ? "&" : "?";
        const response = await fetch(`${SHEET_CSV_URL}${separator}t=${Date.now()}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const csvText = await response.text();
        if (csvText.trim().startsWith("<!DOCTYPE") || csvText.includes("<html")) {
            throw new Error("Received HTML instead of CSV. Check your published CSV URL.");
        }

        const parsedEvents = parseCSV(csvText);
        if (parsedEvents.length > 0) {
            eventsDatabase = parsedEvents;
        }
    } catch (error) {
        console.warn("Could not load events from Google Sheets, using fallback data:", error);
    }

    return eventsDatabase;
};

// Shared helper to parse YYYY-MM-DD (or YYYY/MM/DD) into a local Date
const parseLocalDate = (dateString) => {
    const normalized = String(dateString || "").trim().replace(/\//g, "-");
    const [year, month, day] = normalized.split("-");
    if (!year || !month || !day) return null;
    return new Date(Number(year), Number(month) - 1, Number(day));
};

// Shared helper to format YYYY-MM-DD into card labels
const formatEventDate = (dateString) => {
    const dateObj = parseLocalDate(dateString);
    const normalized = String(dateString || "").trim().replace(/\//g, "-");
    const [, , day] = normalized.split("-");

    return {
        dayLabel: dateObj.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
        dayNumber: String(day).padStart(2, "0"),
        monthLabel: dateObj.toLocaleDateString("en-US", { month: "long" }).toUpperCase()
    };
};

// Shared helper to filter out past events and sort chronologically
const getUpcomingEvents = async () => {
    const events = await loadEventsFromSheet();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return [...events]
        .filter(event => {
            const eventDate = parseLocalDate(event.date);
            return eventDate && eventDate >= today;
        })
        .sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date));
};



/* ------------------------------------------------------------ RENDER ALL EVENTS (Events Page) ------------------------------------------------------------ */

const eventsGrid = document.getElementById("eventsGrid");

const renderEvents = async () => {
    if (!eventsGrid) return;

    const upcomingEvents = await getUpcomingEvents();

    if (upcomingEvents.length === 0) {
        eventsGrid.innerHTML = `<div class="no-events">No upcoming events scheduled at the moment. Check back soon!</div>`;
        return;
    }

    eventsGrid.innerHTML = upcomingEvents.map(event => {
        const { dayLabel, dayNumber, monthLabel } = formatEventDate(event.date);

        return `
            <article class="event-card">
                <div class="event-date-box">
                    <span class="day-label">${dayLabel}</span>
                    <span class="day-number">${dayNumber}</span>
                    <span class="month-label">${monthLabel}</span>
                </div>
                <div class="event-body">
                    <h2 class="event-title">${escapeHTML(event.title)}</h2>
                    <p class="event-meta">${escapeHTML(event.time)} — ${escapeHTML(event.location)}</p>
                    <div class="event-action">
                        <a href="contacts.html?event=${encodeURIComponent(event.title)}" class="btn-outline-teal">Ask about this</a>
                    </div>
                </div>
            </article>
        `;
    }).join("");
};

renderEvents();