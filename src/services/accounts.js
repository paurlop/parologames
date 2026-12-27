// Cuentas de jugadores (entrar con Google) y sus partidas guardadas.
// De cada persona se guarda lo mínimo: un identificador derivado del de Google, el nombre de pila y sus partidas. Sin correo.
// Como las valoraciones, vive en SQLite o en Upstash Redis si está configurado (en Render gratis el disco se borra).
import crypto from 'node:crypto';
import { upstashClient } from './community.js';
import { transaction } from '../db.js';

export const SESSION_DAYS = 180;
/** Tamaño máximo de una partida ya comprimida, en caracteres. */
export const SAVE_MAX = 2_000_000;
const GAME_RE = /^[a-f0-9]{16}$/;
const TOKEN_RE = /^([a-f0-9]{32})_([A-Za-z0-9_-]{43})$/;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

const metaOf = (r) => (r && Number(r.v) > 0
  ? { v: Number(r.v), h: r.h, n: Number(r.n), at: Number(r.at), dev: r.dev || '', before: r.at0 ? { at: Number(r.at0), n: Number(r.n0), dev: r.dev0 || '' } : null }
  : null);

function sqliteStore(db) {
  const q = (s) => db.prepare(s);
  const st = {
    putAcc: q('INSERT INTO accounts (uid, name, at) VALUES (?, ?, ?) ON CONFLICT (uid) DO UPDATE SET name = excluded.name'),
    putSes: q('INSERT INTO account_sessions (hash, uid, exp) VALUES (?, ?, ?)'),
    oldSes: q('DELETE FROM account_sessions WHERE exp < ?'),
    ses: q('SELECT s.exp, a.name, a.at FROM account_sessions s JOIN accounts a ON a.uid = s.uid WHERE s.hash = ? AND s.uid = ?'),
    delSes: q('DELETE FROM account_sessions WHERE hash = ? AND uid = ?'),
    delAllSes: q('DELETE FROM account_sessions WHERE uid = ?'),
    meta: q('SELECT v, h, n, at, dev, at0, n0, dev0 FROM saves WHERE uid = ? AND game = ?'),
    data: q('SELECT data FROM saves WHERE uid = ? AND game = ?'),
    all: q('SELECT game, v, h, n, at, dev, at0, n0, dev0 FROM saves WHERE uid = ?'),
    ins: q('INSERT INTO saves (uid, game, v, data, h, n, at, dev) VALUES (?, ?, 1, ?, ?, ?, ?, ?)'),
    keep: q('UPDATE saves SET data0 = data, h0 = h, n0 = n, at0 = at, dev0 = dev WHERE uid = ? AND game = ?'),
    upd: q('UPDATE saves SET v = v + 1, data = ?, h = ?, n = ?, at = ?, dev = ? WHERE uid = ? AND game = ?'),
    before: q('UPDATE saves SET data0 = ?, h0 = ?, n0 = ?, at0 = ?, dev0 = ? WHERE uid = ? AND game = ?'),
    swap: q('UPDATE saves SET v = v + 1, data = data0, h = h0, n = n0, at = at0, dev = dev0, data0 = data, h0 = h, n0 = n, at0 = at, dev0 = dev WHERE uid = ? AND game = ? AND data0 IS NOT NULL'),
    del: q('DELETE FROM saves WHERE uid = ? AND game = ?'),
    delAll: q('DELETE FROM saves WHERE uid = ?'),
    delAcc: q('DELETE FROM accounts WHERE uid = ?'),
  };
  return {
    kind: 'sqlite',
    async login(uid, name, hash, exp) { transaction(db, () => { st.putAcc.run(uid, name, Date.now()); st.oldSes.run(Date.now()); st.putSes.run(hash, uid, exp); }); },
    async session(uid, hash) { const r = st.ses.get(hash, uid); return r ? { exp: Number(r.exp), name: r.name, at: Number(r.at) } : null; },
    async logout(uid, hash) { if (hash) st.delSes.run(hash, uid); else st.delAllSes.run(uid); },
    async meta(uid, game) { return metaOf(st.meta.get(uid, game)); },
    async data(uid, game) { return st.data.get(uid, game)?.data ?? null; },
    async list(uid) { return Object.fromEntries(st.all.all(uid).map((r) => [r.game, metaOf(r)])); },
    async save(uid, game, base, s, keep) {
      return transaction(db, () => {
        const cur = Number(st.meta.get(uid, game)?.v ?? 0);
        if (cur !== base) return { ok: false, v: cur };
        if (!cur) st.ins.run(uid, game, s.data, s.h, s.n, s.at, s.dev);
        else { if (keep) st.keep.run(uid, game); st.upd.run(s.data, s.h, s.n, s.at, s.dev, uid, game); }
        return { ok: true, v: cur + 1 };
      });
    },
    async before(uid, game, s) { return Number(st.before.run(s.data, s.h, s.n, s.at, s.dev, uid, game).changes) === 1; },
    async swap(uid, game) { return Number(st.swap.run(uid, game).changes) === 1; },
    async remove(uid, game) { st.del.run(uid, game); },
    async wipe(uid) { transaction(db, () => { st.delAll.run(uid); st.delAllSes.run(uid); st.delAcc.run(uid); }); },
  };
}

// partida:<uid>:<juego> es un hash {v, data, h, n, at, dev} más la copia anterior {data0, h0, n0, at0, dev0}.
// Se escribe con un script para que dos dispositivos a la vez no se pisen.
const LUA_SAVE = `local c = redis.call('HGET', KEYS[1], 'v') or '0'
if c ~= ARGV[1] then return {0, c} end
if ARGV[2] == '1' and c ~= '0' then
  for _, f in ipairs({'data','h','n','at','dev'}) do redis.call('HSET', KEYS[1], f .. '0', redis.call('HGET', KEYS[1], f) or '') end
end
local v = tostring(tonumber(c) + 1)
redis.call('HSET', KEYS[1], 'v', v, 'data', ARGV[3], 'h', ARGV[4], 'n', ARGV[5], 'at', ARGV[6], 'dev', ARGV[7])
redis.call('SADD', KEYS[2], ARGV[8])
return {1, v}`;
const LUA_BEFORE = `if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
redis.call('HSET', KEYS[1], 'data0', ARGV[1], 'h0', ARGV[2], 'n0', ARGV[3], 'at0', ARGV[4], 'dev0', ARGV[5])
return 1`;
const LUA_SWAP = `if redis.call('HEXISTS', KEYS[1], 'data0') == 0 then return 0 end
for _, f in ipairs({'data','h','n','at','dev'}) do
  local a, b = redis.call('HGET', KEYS[1], f) or '', redis.call('HGET', KEYS[1], f .. '0') or ''
  redis.call('HSET', KEYS[1], f, b, f .. '0', a)
end
redis.call('HINCRBY', KEYS[1], 'v', 1)
return 1`;

function redisStore(client) {
  const F = ['v', 'h', 'n', 'at', 'dev', 'at0', 'n0', 'dev0'];
  const toMeta = (a) => metaOf(Object.fromEntries(F.map((k, i) => [k, a?.[i]])));
  const kS = (u) => `sesiones:${u}`, kA = (u) => `cuenta:${u}`, kG = (u) => `juegos:${u}`, kP = (u, g) => `partida:${u}:${g}`;
  const games = async (uid) => ((await client.cmd('SMEMBERS', kG(uid))) || []).filter((g) => GAME_RE.test(g));
  return {
    kind: 'upstash',
    async login(uid, name, hash, exp) {
      const [, , all] = await client.pipeline([['HSETNX', kA(uid), 'at', String(Date.now())], ['HSET', kA(uid), 'name', name], ['HGETALL', kS(uid)]]);
      const old = [];
      for (let i = 0; i + 1 < (all || []).length; i += 2) if (Number(all[i + 1]) < Date.now()) old.push(all[i]);
      await client.pipeline([['HSET', kS(uid), hash, String(exp)], ...(old.length ? [['HDEL', kS(uid), ...old]] : [])]);
    },
    async session(uid, hash) {
      const [exp, a] = await client.pipeline([['HGET', kS(uid), hash], ['HMGET', kA(uid), 'name', 'at']]);
      return exp && a?.[1] ? { exp: Number(exp), name: a[0] || '', at: Number(a[1]) } : null;
    },
    async logout(uid, hash) { if (hash) await client.cmd('HDEL', kS(uid), hash); else await client.cmd('DEL', kS(uid)); },
    async meta(uid, game) { return toMeta(await client.cmd('HMGET', kP(uid, game), ...F)); },
    async data(uid, game) { return client.cmd('HGET', kP(uid, game), 'data'); },
    async list(uid) {
      const ids = await games(uid);
      if (!ids.length) return {};
      const res = await client.pipeline(ids.map((g) => ['HMGET', kP(uid, g), ...F]));
      return Object.fromEntries(ids.map((g, i) => [g, toMeta(res[i])]).filter(([, m]) => m));
    },
    async save(uid, game, base, s, keep) {
      const [ok, v] = await client.cmd('EVAL', LUA_SAVE, '2', kP(uid, game), kG(uid), String(base), keep ? '1' : '0', s.data, s.h, String(s.n), String(s.at), s.dev, game);
      return { ok: Number(ok) === 1, v: Number(v) };
    },
    async before(uid, game, s) { return Number(await client.cmd('EVAL', LUA_BEFORE, '1', kP(uid, game), s.data, s.h, String(s.n), String(s.at), s.dev)) === 1; },
    async swap(uid, game) { return Number(await client.cmd('EVAL', LUA_SWAP, '1', kP(uid, game))) === 1; },
    async remove(uid, game) { await client.pipeline([['DEL', kP(uid, game)], ['SREM', kG(uid), game]]); },
    async wipe(uid) { const ids = await games(uid); await client.cmd('DEL', kS(uid), kA(uid), kG(uid), ...ids.map((g) => kP(uid, g))); },
  };
}

/** @param {{ db: import('node:sqlite').DatabaseSync, config: any }} deps */
export function createAccounts({ db, config }) {
  if (!config.google) return { enabled: false };
  const store = config.upstash ? redisStore(upstashClient(config.upstash, 10_000)) : sqliteStore(db);
  const parse = (token) => { const m = TOKEN_RE.exec(token || ''); return m ? { uid: m[1], hash: sha(m[2]) } : null; };
  return {
    enabled: true,
    backend: store.kind,
    cookieName: config.isProd ? '__Host-parolo_c' : 'parolo_c',
    /** Crea (o reutiliza) la cuenta de ese usuario de Google y abre sesión. Devuelve el valor de la cookie. */
    async login(sub, name) {
      const uid = sha(`google:${sub}`).slice(0, 32);
      const secret = crypto.randomBytes(32).toString('base64url');
      await store.login(uid, name, sha(secret), Date.now() + SESSION_DAYS * 86_400_000);
      return `${uid}_${secret}`;
    },
    async session(token) {
      const t = parse(token);
      if (!t) return null;
      const s = await store.session(t.uid, t.hash);
      return s && s.exp > Date.now() ? { uid: t.uid, name: s.name, since: s.at, tag: sha(`tag:${t.uid}`).slice(0, 12) } : null;
    },
    async logout(token, everywhere = false) { const t = parse(token); if (t) await store.logout(t.uid, everywhere ? null : t.hash); },
    meta: store.meta, data: store.data, list: store.list, save: store.save, before: store.before, swap: store.swap, remove: store.remove, wipe: store.wipe,
  };
}
