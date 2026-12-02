// One-time import of the existing Google Sheet events into the new database.
// Usage: node scripts/import-from-sheet.js [CSV_URL]
const { createStore } = require('../src/db');
const DEFAULT_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQUMtNdl1Pt6LmrLiYO4O73dhHq-6qblx5EWvFsTvdLyDz4hLemD6UUlkoB7Y_O7YOB5jUDsQOsgryH/pub?gid=0&single=true&output=csv';

function parseCSV(text) {
  const rows = []; let row = []; let v = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (c === '"' && q && n === '"') { v += '"'; i++; }
    else if (c === '"') q = !q;
    else if (c === ',' && !q) { row.push(v.trim()); v = ''; }
    else if ((c === '\n' || c === '\r') && !q) {
      if (c === '\r' && n === '\n') i++;
      if (v || row.length) { row.push(v.trim()); rows.push(row); row = []; v = ''; }
    } else v += c;
  }
  if (v || row.length) { row.push(v.trim()); rows.push(row); }
  return rows;
}

(async () => {
  const url = process.argv[2] || DEFAULT_URL;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = parseCSV(await res.text());
  const headers = rows[0].map((h) => h.toLowerCase().replace(/^﻿/, ''));
  const events = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] || ''])))
    .filter((e) => e.title && e.date && e.time && e.location)
    .map((e) => ({ title: e.title, date: e.date.replace(/\//g, '-'), time: e.time, location: e.location, description: e.description || '', preacher: e.preacher || '' }));
  const store = createStore();
  await store.init();
  await store.replaceAll('events', events);
  console.log(`Imported ${events.length} event(s) into ${store.kind} storage.`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
