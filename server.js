// Qeda demo app: one file, one dependency (pg).
// - Without DATABASE_URL it runs in memory (and says so on the page).
// - With a PostgreSQL attached on Qeda, DATABASE_URL is injected and the
//   visit counter + guestbook survive redeploys and restarts.
// Variables: PORT (set by Qeda), DATABASE_URL, APP_NAME, ACCENT_COLOR, APP_LANG (fr|en).
const http = require('node:http');
const os = require('node:os');
const { Pool } = require('pg');

const PORT = Number(process.env.PORT) || 3000;
const APP_NAME = (process.env.APP_NAME || 'Qeda Demo').slice(0, 60);
const ACCENT = /^#[0-9a-fA-F]{3,8}$/.test(process.env.ACCENT_COLOR || '') ? process.env.ACCENT_COLOR : '#5b3df5';
const LANG = process.env.APP_LANG === 'en' ? 'en' : 'fr';
const STARTED = Date.now();
const MAX_ENTRIES = 200;

const T = {
  fr: {
    tagline: 'Cette application a été déployée sur Qeda depuis GitHub.',
    served: 'Servie par', uptime: 'En ligne depuis', node: 'Node.js', visits: 'Visites',
    db: 'Base de données', dbOn: 'PostgreSQL connecté', dbOff: 'Pas de base : données en mémoire (perdues au redémarrage)',
    book: 'Livre d’or', name: 'Votre nom', message: 'Un petit mot', sign: 'Signer', empty: 'Personne n’a encore signé. Soyez le premier !',
    tip: 'Astuce : changez APP_NAME ou ACCENT_COLOR dans les variables du projet, puis redéployez.',
  },
  en: {
    tagline: 'This app was deployed on Qeda straight from GitHub.',
    served: 'Served by', uptime: 'Up for', node: 'Node.js', visits: 'Visits',
    db: 'Database', dbOn: 'PostgreSQL connected', dbOff: 'No database: data kept in memory (lost on restart)',
    book: 'Guestbook', name: 'Your name', message: 'A short message', sign: 'Sign', empty: 'Nobody has signed yet. Be the first!',
    tip: 'Tip: change APP_NAME or ACCENT_COLOR in the project variables, then redeploy.',
  },
}[LANG];

// ── storage: PostgreSQL when available, memory otherwise ─────────────────────
const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 5000 })
  : null;
const mem = { visits: 0, entries: [] };
let dbReady = false;
let dbVersion = '';

async function initDb() {
  if (!pool) return;
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS visits (id INT PRIMARY KEY, n BIGINT NOT NULL)`);
      await pool.query(`INSERT INTO visits (id, n) VALUES (1, 0) ON CONFLICT (id) DO NOTHING`);
      await pool.query(`CREATE TABLE IF NOT EXISTS guestbook (
        id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      dbVersion = (await pool.query('SHOW server_version')).rows[0].server_version;
      dbReady = true;
      console.log(`database ready (PostgreSQL ${dbVersion})`);
      return;
    } catch (err) {
      // The database may still be starting next to the app: retry for ~1 minute.
      console.log(`database not ready yet (attempt ${attempt}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.log('database unreachable: running in memory');
}

async function countVisit() {
  if (dbReady) {
    const r = await pool.query('UPDATE visits SET n = n + 1 WHERE id = 1 RETURNING n');
    return Number(r.rows[0].n);
  }
  return ++mem.visits;
}

async function listEntries() {
  if (dbReady) {
    const r = await pool.query('SELECT name, message, created_at FROM guestbook ORDER BY id DESC LIMIT 10');
    return r.rows;
  }
  return mem.entries.slice(0, 10);
}

async function addEntry(name, message) {
  if (dbReady) {
    await pool.query('INSERT INTO guestbook (name, message) VALUES ($1, $2)', [name, message]);
    // Public demo: keep the table small.
    await pool.query(`DELETE FROM guestbook WHERE id <= (SELECT max(id) FROM guestbook) - ${MAX_ENTRIES}`);
    return;
  }
  mem.entries.unshift({ name, message, created_at: new Date() });
  mem.entries.length = Math.min(mem.entries.length, MAX_ENTRIES);
}

// ── page ─────────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function duration(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} j ${h} h` : h ? `${h} h ${m} min` : m ? `${m} min` : `${s} s`;
}

function page({ visits, entries }) {
  const when = (d) => new Date(d).toLocaleString(LANG === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
  const rows = entries.length
    ? entries.map((e) => `<li><strong>${esc(e.name)}</strong><span>${esc(e.message)}</span><time>${when(e.created_at)}</time></li>`).join('')
    : `<li class="empty">${T.empty}</li>`;
  return `<!doctype html>
<html lang="${LANG}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(APP_NAME)}</title>
<style>
  :root { --accent: ${ACCENT}; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #0f1020; color: #f4f4f8;
         min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
  main { width: 100%; max-width: 720px; }
  .hero { background: linear-gradient(135deg, var(--accent), #12132a 85%); border-radius: 20px; padding: 36px; }
  .badge { display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase;
           background: rgba(255,255,255,.15); padding: 6px 10px; border-radius: 999px; }
  h1 { font-size: 40px; margin: 16px 0 8px; }
  .hero p { margin: 0; opacity: .85; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 16px 0; }
  .card { background: #181a33; border: 1px solid #262950; border-radius: 14px; padding: 16px; }
  .card small { display: block; color: #9a9cc0; font-size: 12px; margin-bottom: 6px; }
  .card b { font-size: 18px; word-break: break-all; }
  form { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0; }
  input { flex: 1 1 160px; background: #0f1020; color: inherit; border: 1px solid #33366a; border-radius: 10px; padding: 10px 12px; font: inherit; }
  button { background: var(--accent); color: #fff; border: 0; border-radius: 10px; padding: 10px 18px; font: inherit; font-weight: 700; cursor: pointer; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { display: grid; grid-template-columns: auto 1fr auto; gap: 12px; padding: 10px 0; border-top: 1px solid #262950; align-items: baseline; }
  li span { color: #c9cae0; } li time { color: #7d7fa3; font-size: 12px; } li.empty { display: block; color: #9a9cc0; }
  .tip { color: #7d7fa3; font-size: 13px; margin-top: 16px; text-align: center; }
</style></head>
<body><main>
  <section class="hero"><span class="badge">Qeda</span><h1>${esc(APP_NAME)}</h1><p>${T.tagline}</p></section>
  <div class="grid">
    <div class="card"><small>${T.visits}</small><b>${visits}</b></div>
    <div class="card"><small>${T.served}</small><b>${esc(os.hostname())}</b></div>
    <div class="card"><small>${T.uptime}</small><b>${duration(Date.now() - STARTED)}</b></div>
    <div class="card"><small>${T.node}</small><b>${process.version}</b></div>
  </div>
  <div class="card" style="border-left: 4px solid ${dbReady ? '#22c55e' : '#f59e0b'}"><small>${T.db}</small>
    <b>${dbReady ? `${T.dbOn} (${esc(dbVersion)})` : T.dbOff}</b></div>
  <div class="card" style="margin-top:12px"><small>${T.book}</small>
    <form method="post" action="/sign">
      <input name="name" maxlength="40" placeholder="${T.name}" required>
      <input name="message" maxlength="140" placeholder="${T.message}" required>
      <button type="submit">${T.sign}</button>
    </form>
    <ul>${rows}</ul>
  </div>
  <p class="tip">${T.tip}</p>
</main></body></html>`;
}

// ── server ───────────────────────────────────────────────────────────────────
function readForm(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    req.on('data', (c) => {
      if (tooLarge) return;   // keep draining so the 413 reaches the client
      body += c;
      if (body.length > limit) { tooLarge = true; reject(Object.assign(new Error('too large'), { status: 413 })); }
    });
    req.on('end', () => { if (!tooLarge) resolve(new URLSearchParams(body)); });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    } else if (req.method === 'GET' && url.pathname === '/api/info') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
        app: APP_NAME, host: os.hostname(), uptime_s: Math.floor((Date.now() - STARTED) / 1000),
        node: process.version, database: dbReady ? `postgres ${dbVersion}` : 'memory',
      }));
    } else if (req.method === 'POST' && url.pathname === '/sign') {
      const f = await readForm(req);
      const name = (f.get('name') || '').trim().slice(0, 40);
      const message = (f.get('message') || '').trim().slice(0, 140);
      if (name && message) await addEntry(name, message);
      res.writeHead(303, { location: '/' }).end();
    } else if (req.method === 'GET' && url.pathname === '/') {
      const [visits, entries] = [await countVisit(), await listEntries()];
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(page({ visits, entries }));
    } else {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    }
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    if (!res.headersSent) res.writeHead(status, { 'content-type': 'text/plain' });
    res.end(status === 413 ? 'too large' : 'error');
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`${APP_NAME} listening on :${PORT} (${pool ? 'postgres' : 'memory'})`));
initDb();

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => { server.close(); if (pool) pool.end().catch(() => {}); setTimeout(() => process.exit(0), 500).unref(); });
}
