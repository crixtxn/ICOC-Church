/*------------------------------------------------------------ GOOGLE SHEET CONFIG ------------------------------------------------------------*/
const SHEET_ID = "18OYHgL_igw3jtu2DF1wromvpfoR-2p_xq_mNyHAK-pM";
const SCHEDULE_TAB_NAME = "Schedule";
const SCHEDULE_SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SCHEDULE_TAB_NAME)}`;


/*------------------------------------------------------------ SCHEDULE DATA (Optional hardcoded fallback dates) ------------------------------------------------------------*/
const scheduleDatabase = {};


/*------------------------------------------------------------ ELEMENT SELECTORS ------------------------------------------------------------*/
const monthYearElement = document.getElementById('monthYear');
const datesElement = document.getElementById('dates');

const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const todayBtn = document.getElementById('todayBtn');

// Right panel elements
const selectedDateEl = document.getElementById('selectedDate');
const serviceTypeEl = document.getElementById('serviceType');
const serviceTimeEl = document.getElementById('serviceTime');
const locationTextEl = document.getElementById('locationText');
const preacherNameEl = document.getElementById('preacherName');
const descriptionSectionEl = document.getElementById('descriptionSection');
const eventDescriptionEl = document.getElementById('eventDescription');


/*------------------------------------------------------------ CURRENT DATE & STATE ------------------------------------------------------------*/
const today = new Date();
let currentDate = new Date(today.getFullYear(), today.getMonth(), 1);

const formatToKey = (dateObj) => {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const todayKey = formatToKey(today);
let selectedDateStr = todayKey;


/*------------------------------------------------------------ HELPER FUNCTIONS ------------------------------------------------------------*/
const normalizeDateKey = (dateValue) => {
    if (!dateValue) return "";
    const str = String(dateValue).trim();

    // Handle Google Sheets Date(YYYY,M,D) format (note: month is 0-indexed in GViz)
    const gvizMatch = str.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)/);
    if (gvizMatch) {
        const year = gvizMatch[1];
        const month = String(Number(gvizMatch[2]) + 1).padStart(2, '0');
        const day = String(Number(gvizMatch[3])).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    // Handle standard YYYY-MM-DD or YYYY/M/D strings
    const parts = str.replace(/\//g, "-").split("-");
    if (parts.length !== 3) return "";
    const [year, month, day] = parts;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

// Fetch rows directly from the 2nd tab ("Schedule")
const loadScheduleTabFromSheet = async () => {
    // Primary source: backend API
    try {
        const apiRows = await apiGet("/schedule");
        if (Array.isArray(apiRows)) return apiRows;
    } catch (error) {
        console.warn("Backend unreachable, falling back to Google Sheets:", error);
    }

    try {
        const response = await fetch(SCHEDULE_SHEET_URL);
        const rawText = await response.text();

        // Strip Google Visualization wrapper: /*O_o*/ google.visualization.Query.setResponse({...});
        const jsonString = rawText.substring(
            rawText.indexOf("{"),
            rawText.lastIndexOf("}") + 1
        );
        const data = JSON.parse(jsonString);
        const table = data.table;

        if (!table || !table.rows) return [];

        // Map column labels (id, date, serviceType, serviceTime, location, preacher, description)
        const headers = table.cols.map(col => (col.label || "").trim());

        return table.rows.map(row => {
            const item = {};
            (row.c || []).forEach((cell, idx) => {
                const key = headers[idx] || `col_${idx}`;
                // Prefer formatted value (.f) for time/text, fallback to raw value (.v)
                item[key] = cell ? (cell.f ?? cell.v ?? "") : "";
            });
            return item;
        });
    } catch (error) {
        console.error("Failed to load Schedule tab from Google Sheets:", error);
        return [];
    }
};

const syncSheetSchedule = async () => {
    let sheetEvents = [];

    if (typeof loadEventsFromSheet === "function") {
        sheetEvents = await loadEventsFromSheet();
    }

    // 1. From Tab 1 (Events) -> mark source as 'event'
    sheetEvents.forEach(event => {
        const dateKey = normalizeDateKey(event.date);
        const title = String(event.title || "").trim();
        const time = String(event.time || "").trim();
        const location = String(event.location || "").trim();

        if (!dateKey || !title || !time || !location) return;

        scheduleDatabase[dateKey] = {
            type: title,
            category: "event",
            time,
            location,
            preacher: event.preacher?.trim() || "N/A",
            description: String(event.description || "").trim()
        };
    });

    // 2. From Tab 2 ("Schedule") -> mark source as 'service'
    const scheduleRows = await loadScheduleTabFromSheet();
    scheduleRows.forEach(row => {
        const dateKey = normalizeDateKey(row.date);
        const serviceType = String(row.serviceType || "").trim();
        const serviceTime = String(row.serviceTime || "").trim();
        const location = String(row.location || "").trim();

        if (!dateKey || !serviceType || !serviceTime || !location) return;

        scheduleDatabase[dateKey] = {
            type: serviceType,
            category: "service",
            time: serviceTime,
            location,
            preacher: row.preacher?.trim() || "N/A",
            description: String(row.description || "").trim()
        };
    });
};

const formatFullDate = (dateObj) => {
    return dateObj.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric"
    });
};

// Checks Google Sheet entries first, then falls back to recurring weekly schedule
const getEventForDate = (dateObj, dateKey) => {
    return scheduleDatabase[dateKey] || null;
};

const updateDetailsPanel = (dateObj, dateKey) => {
    selectedDateEl.textContent = formatFullDate(dateObj);
    const event = getEventForDate(dateObj, dateKey);

    if (event) {
        serviceTypeEl.textContent = event.type;
        serviceTimeEl.textContent = event.time ? `🕒 ${event.time}` : "";
        locationTextEl.textContent = event.location || "TBA";
        preacherNameEl.textContent = event.preacher && event.preacher.trim() !== "" ? event.preacher : "N/A";

        if (event.description && event.description.trim() !== "") {
            eventDescriptionEl.textContent = event.description;
            descriptionSectionEl.style.display = "block";
        } else {
            descriptionSectionEl.style.display = "none";
        }
    } else {
        serviceTypeEl.textContent = "No Scheduled Service";
        serviceTimeEl.textContent = "";
        locationTextEl.textContent = "—";
        preacherNameEl.textContent = "N/A";
        descriptionSectionEl.style.display = "none";
    }
};


/*------------------------------------------------------------ UPDATE CALENDAR ------------------------------------------------------------*/
const updateCalendar = () => {
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth();

    const firstDay = new Date(currentYear, currentMonth, 1);
    const lastDay = new Date(currentYear, currentMonth + 1, 0);

    const firstDayIndex = firstDay.getDay();
    const totalDays = lastDay.getDate();

    monthYearElement.textContent = currentDate.toLocaleString('default', {
        month: 'long',
        year: 'numeric'
    });

    let datesHtml = '';

    // Previous month spacers
    const previousMonthLastDate = new Date(currentYear, currentMonth, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
        const day = previousMonthLastDate - i;
        datesHtml += `<div class="date inactive">${day}</div>`;
    }

    // Current month dates
    for (let i = 1; i <= totalDays; i++) {
        const dateObj = new Date(currentYear, currentMonth, i);
        const dateKey = formatToKey(dateObj);
        const event = getEventForDate(dateObj, dateKey);
        const hasEvent = event !== null;

        let classList = ['date'];
        if (dateKey === selectedDateStr) classList.push('selected');
        if (dateKey === todayKey) classList.push('today');

        if (hasEvent) {
            classList.push('has-event');

            // Safe fallback if dotColor or category is missing
            const rawColor = String(event.dotColor || "").trim().toLowerCase();
            const validColors = ["red", "blue", "orange", "green"];

            if (validColors.includes(rawColor)) {
                classList.push(`dot-${rawColor}`);
            } else if (event.category === "event") {
                classList.push("dot-blue");
            } else {
                classList.push("dot-red");
            }
        }

        datesHtml += `
            <div class="${classList.join(' ')}" data-date="${dateKey}" data-time="${dateObj.toISOString()}">
                ${i}
            </div>
        `;
    }

    // Next month spacers
    const totalCells = firstDayIndex + totalDays;
    const remainingDays = totalCells <= 35 ? 35 - totalCells : 42 - totalCells;

    for (let i = 1; i <= remainingDays; i++) {
        datesHtml += `<div class="date inactive">${i}</div>`;
    }

    datesElement.innerHTML = datesHtml;
    attachDateClickListeners();
};


/*------------------------------------------------------------ EVENT LISTENERS ------------------------------------------------------------*/
const attachDateClickListeners = () => {
    const dateElements = datesElement.querySelectorAll('.date:not(.inactive)');

    dateElements.forEach(dateEl => {
        dateEl.addEventListener('click', () => {
            datesElement.querySelectorAll('.date').forEach(el => el.classList.remove('selected'));
            dateEl.classList.add('selected');

            selectedDateStr = dateEl.getAttribute('data-date');
            const dateObj = new Date(dateEl.getAttribute('data-time'));

            updateDetailsPanel(dateObj, selectedDateStr);
        });
    });
};

prevBtn.addEventListener('click', () => {
    currentDate.setDate(1);
    currentDate.setMonth(currentDate.getMonth() - 1);
    updateCalendar();
});

nextBtn.addEventListener('click', () => {
    currentDate.setDate(1);
    currentDate.setMonth(currentDate.getMonth() + 1);
    updateCalendar();
});

todayBtn.addEventListener('click', () => {
    currentDate = new Date(today.getFullYear(), today.getMonth(), 1);
    selectedDateStr = todayKey;
    updateCalendar();
    updateDetailsPanel(today, todayKey);
});


/*------------------------------------------------------------ INITIALIZE ------------------------------------------------------------*/
const initSchedule = async () => {
    updateCalendar();
    updateDetailsPanel(today, selectedDateStr);

    await syncSheetSchedule();
    updateCalendar();

    const [year, month, day] = selectedDateStr.split('-').map(Number);
    updateDetailsPanel(new Date(year, month - 1, day), selectedDateStr);
};

initSchedule();