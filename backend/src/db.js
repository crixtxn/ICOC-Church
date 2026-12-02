// Storage layer: Postgres when DATABASE_URL is set, otherwise a local JSON file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const uid = () => crypto.randomUUID();
const EVENT_FIELDS = ['title', 'date', 'time', 'location', 'description', 'preacher'];
const SCHEDULE_FIELDS = ['date', 'serviceType', 'serviceTime', 'location', 'preacher', 'description'];
const TABLES = {
  events: { table: 'events', fields: EVENT_FIELDS },
  schedule: { table: 'schedule', fields: SCHEDULE_FIELDS },
};

/* ----------------------------- JSON FILE ----------------------------- */
function createFileStore() {
  const dir = path.join(__dirname, '..', 'data');
  const file = path.join(dir, 'db.json');
  let data = { events: [], schedule: [], messages: [] };
  const save = () => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  };
  return {
    kind: 'file',
    async init() {
      if (fs.existsSync(file)) data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    },
    async list(name) {
      const rows = [...data[name]];
      return name === 'messages'
        ? rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : rows.sort((a, b) => a.date.localeCompare(b.date));
    },
    async create(name, item) {
      const row = { id: uid(), ...item, createdAt: new Date().toISOString() };
      data[name].push(row);
      save();
      return row;
    },
    async update(name, id, item) {
      const i = data[name].findIndex((r) => r.id === id);
      if (i < 0) return null;
      data[name][i] = { ...data[name][i], ...item, id };
      save();
      return data[name][i];
    },
    async remove(name, id) {
      const before = data[name].length;
      data[name] = data[name].filter((r) => r.id !== id);
      save();
      return data[name].length < before;
    },
    async replaceAll(name, items) {
      data[name] = items.map((i) => ({ id: uid(), ...i, createdAt: new Date().toISOString() }));
      save();
    },
  };
}

/* ----------------------------- POSTGRES ----------------------------- */
function createPgStore(url) {
  const { Pool } = require('pg');
  const ssl = /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false };
  const pool = new Pool({ connectionString: url, ssl });
  const col = (f) => `"${f}"`;

  const rowOut = (r) => {
    const { created_at, ...rest } = r;
    return { ...rest, createdAt: created_at };
  };

  return {
    kind: 'postgres',
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS events (
          id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL,
          location TEXT NOT NULL, description TEXT DEFAULT '', preacher TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT now());
        CREATE TABLE IF NOT EXISTS schedule (
          id TEXT PRIMARY KEY, date TEXT NOT NULL, "serviceType" TEXT NOT NULL, "serviceTime" TEXT NOT NULL,
          location TEXT NOT NULL, preacher TEXT DEFAULT '', description TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT now());
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, interest TEXT DEFAULT '',
          message TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
      `);
    },
    async list(name) {
      const order = name === 'messages' ? 'created_at DESC' : 'date ASC';
      const { rows } = await pool.query(`SELECT * FROM ${name} ORDER BY ${order}`);
      return rows.map(rowOut);
    },
    async create(name, item) {
      const fields = name === 'messages' ? ['name', 'email', 'interest', 'message'] : TABLES[name].fields;
      const id = uid();
      const { rows } = await pool.query(
        `INSERT INTO ${name} (id, ${fields.map(col).join(',')}) VALUES ($1, ${fields.map((_, i) => `$${i + 2}`).join(',')}) RETURNING *`,
        [id, ...fields.map((f) => item[f] ?? '')]
      );
      return rowOut(rows[0]);
    },
    async update(name, id, item) {
      const fields = TABLES[name].fields;
      const { rows } = await pool.query(
        `UPDATE ${name} SET ${fields.map((f, i) => `${col(f)}=$${i + 2}`).join(',')} WHERE id=$1 RETURNING *`,
        [id, ...fields.map((f) => item[f] ?? '')]
      );
      return rows[0] ? rowOut(rows[0]) : null;
    },
    async remove(name, id) {
      const r = await pool.query(`DELETE FROM ${name} WHERE id=$1`, [id]);
      return r.rowCount > 0;
    },
    async replaceAll(name, items) {
      await pool.query(`DELETE FROM ${name}`);
      for (const it of items) await this.create(name, it);
    },
  };
}

module.exports = {
  EVENT_FIELDS,
  SCHEDULE_FIELDS,
  createStore: () => (process.env.DATABASE_URL ? createPgStore(process.env.DATABASE_URL) : createFileStore()),
};
