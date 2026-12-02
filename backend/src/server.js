const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const { createStore, EVENT_FIELDS, SCHEDULE_FIELDS } = require('./db');
const { sendContactEmail } = require('./mailer');

const app = express();
const store = createStore();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1); // Render / Netlify proxies
app.use(helmet());
app.use(express.json({ limit: '50kb' }));

const origins = (process.env.CORS_ORIGIN || '*').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.includes('*') ? true : origins }));

/* ------------------------------ helpers ------------------------------ */
const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const pick = (body, fields, max = {}) =>
  Object.fromEntries(fields.map((f) => [f, str(body[f], max[f] || (f === 'description' ? 2000 : 200))]));
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_TOKEN;
  const given = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!expected) return res.status(503).json({ error: 'ADMIN_TOKEN is not configured on the server.' });
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

const REQUIRED = {
  events: ['title', 'date', 'time', 'location'],
  schedule: ['date', 'serviceType', 'serviceTime', 'location'],
};
const FIELDS = { events: EVENT_FIELDS, schedule: SCHEDULE_FIELDS };

function validateItem(name, body) {
  const item = pick(body, FIELDS[name]);
  const missing = REQUIRED[name].filter((f) => !item[f]);
  if (missing.length) return { error: `Missing required field(s): ${missing.join(', ')}` };
  if (!isDate(item.date)) return { error: 'date must be in YYYY-MM-DD format' };
  return { item };
}

/* ------------------------------ public ------------------------------ */
app.get('/api/health', (req, res) => res.json({ ok: true, storage: store.kind }));

app.get('/api/events', wrap(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=30');
  res.json(await store.list('events'));
}));

app.get('/api/schedule', wrap(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=30');
  res.json(await store.list('schedule'));
}));

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages. Please try again later.' },
});

app.post('/api/contact', contactLimiter, wrap(async (req, res) => {
  const { name, email, interest, message, website } = req.body || {};
  if (website) return res.json({ ok: true }); // honeypot: silently drop bots
  const data = {
    name: str(name, 100),
    email: str(email, 150),
    interest: str(interest, 100),
    message: str(message, 3000),
  };
  if (!data.name || !data.message) return res.status(400).json({ error: 'Name and message are required.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return res.status(400).json({ error: 'A valid email is required.' });

  await store.create('messages', data);
  let emailed = false;
  try {
    emailed = await sendContactEmail(data);
  } catch (err) {
    console.error('Email notification failed:', err.message); // message is still saved
  }
  res.status(201).json({ ok: true, emailed });
}));

/* ------------------------------ admin ------------------------------ */
app.get('/api/admin/check', requireAdmin, (req, res) => res.json({ ok: true }));

for (const name of ['events', 'schedule']) {
  app.post(`/api/${name}`, requireAdmin, wrap(async (req, res) => {
    const { item, error } = validateItem(name, req.body || {});
    if (error) return res.status(400).json({ error });
    res.status(201).json(await store.create(name, item));
  }));
  app.put(`/api/${name}/:id`, requireAdmin, wrap(async (req, res) => {
    const { item, error } = validateItem(name, req.body || {});
    if (error) return res.status(400).json({ error });
    const row = await store.update(name, req.params.id, item);
    row ? res.json(row) : res.status(404).json({ error: 'Not found' });
  }));
  app.delete(`/api/${name}/:id`, requireAdmin, wrap(async (req, res) => {
    (await store.remove(name, req.params.id)) ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' });
  }));
}

app.get('/api/messages', requireAdmin, wrap(async (req, res) => res.json(await store.list('messages'))));
app.delete('/api/messages/:id', requireAdmin, wrap(async (req, res) => {
  (await store.remove('messages', req.params.id)) ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' });
}));

/* ------------------------------ errors ------------------------------ */
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

store.init().then(() => {
  app.listen(PORT, () => console.log(`ICOC API on :${PORT} (storage: ${store.kind})`));
}).catch((err) => {
  console.error('Failed to initialise storage:', err);
  process.exit(1);
});
