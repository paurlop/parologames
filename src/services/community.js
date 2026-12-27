// Valoraciones (1–5 estrellas, una por navegador) y buzón de ideas y fallos.
// Se guardan en SQLite o, si hay UPSTASH_REDIS_REST_URL/TOKEN, en Upstash Redis: en Render gratis el disco se borra
// en cada reinicio y SQLite perdería los datos.
import crypto from 'node:crypto';

export const FEEDBACK_KINDS = { idea: 'Idea', fallo: 'Fallo', otro: 'Otro' };
const FEEDBACK_KEEP = 1000;
const SUMMARY_TTL_MS = 60_000;

/** Upstash Redis por su API REST (sin dependencias). */
export function upstashClient({ url, token }, timeout = 4000) {
  async function call(path, body) {
    const res = await fetch(`${url}${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    if (!res.ok) throw Object.assign(new Error(`upstash ${res.status}`), { code: 'STORE_UNAVAILABLE' });
    return res.json();
  }
  return {
    async cmd(...args) { const r = await call('/', args); if (r.error) throw new Error(r.error); return r.result; },
    async pipeline(cmds) { const r = await call('/pipeline', cmds); return r.map((x) => { if (x.error) throw new Error(x.error); return x.result; }); },
  };
}

function sqliteStore(db) {
  const st = {
    upsert: db.prepare(`INSERT INTO ratings (game_id, voter, stars, at) VALUES (?, ?, ?, ?)
      ON CONFLICT (game_id, voter) DO UPDATE SET stars = excluded.stars, at = excluded.at`),
    sum: db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(stars), 0) AS s FROM ratings WHERE game_id = ?'),
    all: db.prepare('SELECT game_id, COUNT(*) AS n, SUM(stars) AS s FROM ratings GROUP BY game_id'),
    mine: db.prepare('SELECT stars FROM ratings WHERE game_id = ? AND voter = ?'),
    fbAdd: db.prepare('INSERT INTO feedback (at, kind, game, message, contact, ip_hash) VALUES (?, ?, ?, ?, ?, ?)'),
    fbList: db.prepare('SELECT at, kind, game, message, contact FROM feedback ORDER BY at DESC, id DESC LIMIT ?'),
    fbTrim: db.prepare('DELETE FROM feedback WHERE id NOT IN (SELECT id FROM feedback ORDER BY at DESC, id DESC LIMIT ?)'),
  };
  return {
    kind: 'sqlite',
    async rate(gameId, voter, stars) { st.upsert.run(gameId, voter, stars, Date.now()); },
    async all() {
      const out = {};
      for (const r of st.all.all()) out[r.game_id] = { n: Number(r.n), s: Number(r.s) };
      return out;
    },
    async one(gameId) { const r = st.sum.get(gameId); return { n: Number(r.n), s: Number(r.s) }; },
    async mine(gameId, voter) { return st.mine.get(gameId, voter)?.stars ?? null; },
    async addFeedback(f) { st.fbAdd.run(f.at, f.kind, f.game, f.message, f.contact, f.ipHash ?? null); st.fbTrim.run(FEEDBACK_KEEP); },
    async listFeedback(limit) { return st.fbList.all(limit).map((r) => ({ ...r, at: Number(r.at) })); },
  };
}

function redisStore(client) {
  // rating:<id> es un hash voter → estrellas; ratings:games guarda qué juegos tienen votos.
  return {
    kind: 'upstash',
    async rate(gameId, voter, stars) { await client.pipeline([['HSET', `rating:${gameId}`, voter, String(stars)], ['SADD', 'ratings:games', gameId]]); },
    async one(gameId) {
      const vals = (await client.cmd('HVALS', `rating:${gameId}`)) || [];
      return { n: vals.length, s: vals.reduce((a, v) => a + (Number(v) || 0), 0) };
    },
    async all() {
      const ids = ((await client.cmd('SMEMBERS', 'ratings:games')) || []).filter((x) => /^[a-f0-9]{16}$/.test(x)).slice(0, 200);
      if (!ids.length) return {};
      const res = await client.pipeline(ids.map((id) => ['HVALS', `rating:${id}`]));
      const out = {};
      ids.forEach((id, i) => { const v = res[i] || []; out[id] = { n: v.length, s: v.reduce((a, x) => a + (Number(x) || 0), 0) }; });
      return out;
    },
    async mine(gameId, voter) { const v = await client.cmd('HGET', `rating:${gameId}`, voter); return v ? Number(v) : null; },
    async addFeedback(f) {
      const item = JSON.stringify({ at: f.at, kind: f.kind, game: f.game, message: f.message, contact: f.contact });
      await client.pipeline([['LPUSH', 'feedback', item], ['LTRIM', 'feedback', '0', String(FEEDBACK_KEEP - 1)]]);
    },
    async listFeedback(limit) {
      const raw = (await client.cmd('LRANGE', 'feedback', '0', String(limit - 1))) || [];
      return raw.map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
    },
  };
}

const summarize = (x) => (x && x.n > 0 ? { count: x.n, avg: Math.round((x.s / x.n) * 10) / 10 } : { count: 0, avg: 0 });

/**
 * @param {{ db: import('node:sqlite').DatabaseSync, config: any }} deps
 */
export function createCommunity({ db, config }) {
  const store = config.upstash ? redisStore(upstashClient(config.upstash)) : sqliteStore(db);
  let cached = null;
  const voterKey = (id) => crypto.createHmac('sha256', config.ipHashSalt).update(`voter:${id}`).digest('hex').slice(0, 32);

  return {
    backend: store.kind,
    /** Resumen { [gameId]: {avg, count} } con caché corta; si el almacén falla devuelve vacío. */
    async summaries() {
      if (cached && cached.exp > Date.now()) return cached.value;
      try {
        const all = await store.all();
        const value = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, summarize(v)]));
        cached = { exp: Date.now() + SUMMARY_TTL_MS, value };
        return value;
      } catch {
        return cached?.value ?? {};
      }
    },
    async rate(gameId, voterId, stars) {
      const voter = voterKey(voterId);
      await store.rate(gameId, voter, stars);
      cached = null;
      return { ...summarize(await store.one(gameId)), mine: stars };
    },
    async ratingFor(gameId, voterId) {
      const [one, mine] = await Promise.all([store.one(gameId), voterId ? store.mine(gameId, voterKey(voterId)) : null]);
      return { ...summarize(one), mine };
    },
    async addFeedback(f) { await store.addFeedback({ ...f, at: Date.now() }); },
    async listFeedback(limit = 200) { return store.listFeedback(limit); },
  };
}
