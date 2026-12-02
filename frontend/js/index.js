/* ------------------------------------------------------------ RENDER COMING UP SECTION (Home Page) ------------------------------------------------------------*/

const comingUpGrid = document.getElementById('comingUpGrid');

const renderComingUpEvents = async () => {
    if (!comingUpGrid) return;

    // Pull the next 3 upcoming events from the shared Google Sheets database
    const upcomingEvents = await getUpcomingEvents();
    const nextThreeEvents = upcomingEvents.slice(0, 3);

    if (nextThreeEvents.length === 0) {
        comingUpGrid.innerHTML = `<p style="grid-column: 1/-1; color: #666;">No upcoming events at the moment.</p>`;
        return;
    }

    comingUpGrid.innerHTML = nextThreeEvents.map(event => {
        const { dayLabel, dayNumber, monthLabel } = formatEventDate(event.date);

        return `
            <div class="coming-up-card">
                <div class="coming-up-header">
                    <span class="cu-sun">${dayLabel}</span>
                    <span class="cu-date">${dayNumber}</span>
                    <span class="cu-month">${monthLabel}</span>
                </div>
                <div class="coming-up-body">
                    <h4>${escapeHTML(event.title)}</h4>
                    <p>${escapeHTML(event.time)} - ${escapeHTML(event.location)}</p>
                    <a href="pages/events.html" class="cu-action-btn">Learn more</a>
                </div>
            </div>
        `;
    }).join('');
};

renderComingUpEvents();