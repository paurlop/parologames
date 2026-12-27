// Cuentas de jugadores: entrar con Google, Mi cuenta y la API de partidas guardadas. Solo existe si hay claves de Google.
import express, { Router } from 'express';
import { renderEnter, renderAccount } from '../views/index.js';
import { render, httpError } from '../render.js';
import { SLUG_RE } from '../services/games.js';
import { createGoogle } from '../services/google.js';
import { SAVE_MAX, SESSION_DAYS } from '../services/accounts.js';
import { parseCookies, serializeCookie, appendSetCookie } from '../security/cookies.js';
import { sameOrigin } from '../security/same-origin.js';

const BACK_RE = /^\/(?!\/)[A-Za-z0-9/_-]{0,100}$/;
const DATA_RE = /^[gj][A-Za-z0-9+/]+={0,2}$/;
const HASH_RE = /^[a-f0-9]{64}$/;

const deviceOf = (ua = '') => (/iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
  : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '');

export function accountsRouter(ctx, limiters) {
  const { accounts, config, games } = ctx;
  const google = createGoogle(config);
  const r = Router();
  const own = sameOrigin(config);
  const tmpCookie = config.isProd ? '__Host-parolo_g' : 'parolo_g';
  const cookie = (name, value, maxAge) => serializeCookie(name, value, { maxAge, secure: config.isProd, sameSite: 'Lax' });
  const token = (req) => parseCookies(req.headers.cookie)[accounts.cookieName];
  const back = (v) => (typeof v === 'string' && BACK_RE.test(v) && !v.startsWith('/entrar') ? v : '/cuenta');
  const gameOf = (slug) => (SLUG_RE.test(slug) ? games.publishedBySlug(slug)?.game : null);

  r.use(['/entrar', '/cuenta', '/api'], (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  // ---- Entrar ----
  r.get('/entrar', async (req, res) => {
    const to = back(req.query.volver);
    if (await accounts.session(token(req)).catch(() => null)) return res.redirect(303, to);
    render(res, renderEnter, { back: to, error: req.query.error === '1' });
  });

  r.get('/entrar/google', limiters.enter, (req, res) => {
    const { url, keep } = google.start();
    const value = Buffer.from(JSON.stringify({ ...keep, b: back(req.query.volver) })).toString('base64url');
    appendSetCookie(res, cookie(tmpCookie, value, 600));
    res.redirect(303, url);
  });

  r.get('/entrar/google/vuelta', limiters.enter, async (req, res) => {
    let keep = null;
    try { keep = JSON.parse(Buffer.from(parseCookies(req.headers.cookie)[tmpCookie] || '', 'base64url').toString('utf8')); } catch { /* sin cookie */ }
    appendSetCookie(res, cookie(tmpCookie, '', 0));
    const to = back(keep?.b);
    const fail = `/entrar?error=1&volver=${encodeURIComponent(to)}`;
    const { code, state } = req.query;
    if (!keep?.s || typeof code !== 'string' || code.length > 2000 || state !== keep.s) return res.redirect(303, fail);
    try {
      const who = await google.finish(code, keep);
      appendSetCookie(res, cookie(accounts.cookieName, await accounts.login(who.sub, who.name), SESSION_DAYS * 86_400));
      res.redirect(303, to);
    } catch (err) {
      ctx.logger.warn('account.login_failed', { reqId: res.locals.reqId, err: { message: err.message } });
      res.redirect(303, fail);
    }
  });

  // ---- Sesión obligatoria a partir de aquí ----
  const session = (api) => async (req, res, next) => {
    try { req.account = await accounts.session(token(req)); } catch (err) {
      ctx.logger.warn('account.store_failed', { reqId: res.locals.reqId, err: { message: err.message } });
      if (api) return res.status(503).json({ error: 'store' });
      return next(httpError(503));
    }
    if (req.account) return next();
    if (token(req)) appendSetCookie(res, cookie(accounts.cookieName, '', 0));
    if (api) return res.status(401).json({ error: 'session' });
    res.redirect(303, '/entrar');
  };
  const out = (res) => appendSetCookie(res, cookie(accounts.cookieName, '', 0));

  r.get('/cuenta', session(false), async (req, res) => {
    const saves = await accounts.list(req.account.uid);
    const list = games.listPublished(1).games.map((g) => ({ slug: g.slug, title: g.title, cover: g.coverUrl, tone: g.tone, cloud: Boolean(g.saves), save: saves[g.id] ?? null }))
      .sort((x, y) => (y.save?.at ?? 0) - (x.save?.at ?? 0) || y.cloud - x.cloud);
    render(res, renderAccount, { name: req.account.name, since: req.account.since, list, done: String(req.query.hecho || '') });
  });

  // Copia de todo lo que hay guardado de esta persona.
  r.get('/cuenta/datos.json', limiters.enter, session(false), async (req, res) => {
    const saves = await accounts.list(req.account.uid);
    const partidas = [];
    for (const g of games.listPublished(1).games) if (saves[g.id]) partidas.push({ juego: g.title, guardada: new Date(saves[g.id].at).toISOString(), dispositivo: saves[g.id].dev, datos: await accounts.data(req.account.uid, g.id) });
    res.set('Content-Disposition', 'attachment; filename="parologames-mis-datos.json"');
    res.json({ nombre: req.account.name, identificador: req.account.uid, cuentaCreada: new Date(req.account.since).toISOString(), partidas });
  });

  r.post('/cuenta/salir', own, async (req, res) => { await accounts.logout(token(req)); out(res); res.redirect(303, '/juegos'); });
  r.post('/cuenta/salir-de-todos', own, session(false), async (req, res) => { await accounts.logout(token(req), true); out(res); res.redirect(303, '/entrar'); });
  r.post('/cuenta/borrar', own, session(false), async (req, res) => { await accounts.wipe(req.account.uid); out(res); res.redirect(303, '/juegos'); });
  r.post('/cuenta/partidas/:slug/:what', own, session(false), async (req, res, next) => {
    const game = gameOf(req.params.slug);
    if (!game) return next(httpError(404));
    if (req.params.what === 'borrar') await accounts.remove(req.account.uid, game.id);
    else if (req.params.what === 'recuperar') await accounts.swap(req.account.uid, game.id);
    else return next(httpError(404));
    res.redirect(303, `/cuenta?hecho=${req.params.what}`);
  });

  // ---- API de partidas (la usa la ficha del juego) ----
  const api = [limiters.saves, session(true)];
  const safe = (fn) => async (req, res) => {
    const game = gameOf(req.params.slug);
    if (!game?.saves) return res.status(404).json({ error: 'game' });
    try { await fn(req, res, game); } catch (err) {
      ctx.logger.warn('save.store_failed', { reqId: res.locals.reqId, err: { message: err.message } });
      if (!res.headersSent) res.status(503).json({ error: 'store' });
    }
  };
  const body = [express.json({ limit: SAVE_MAX + 2000, type: 'application/json' })];
  const read = (req, res) => {
    const { data, h } = req.body ?? {};
    if (typeof data !== 'string' || data.length > SAVE_MAX || !DATA_RE.test(data) || typeof h !== 'string' || !HASH_RE.test(h)) { res.status(400).json({ error: 'save' }); return null; }
    return { data, h, n: data.length, at: Date.now(), dev: deviceOf(req.get('user-agent')) };
  };

  r.get('/api/partidas/:slug', ...api, safe(async (req, res, game) => {
    const m = await accounts.meta(req.account.uid, game.id);
    const full = m && req.query.datos === '1';
    res.json({ tag: req.account.tag, v: m?.v ?? 0, h: m?.h, at: m?.at, dev: m?.dev, ...(full ? { data: await accounts.data(req.account.uid, game.id) } : {}) });
  }));

  r.post('/api/partidas/:slug', own, ...api, ...body, safe(async (req, res, game) => {
    const s = read(req, res);
    if (!s) return;
    const base = Number(req.body.base);
    if (!Number.isInteger(base) || base < 0) return res.status(400).json({ error: 'base' });
    const done = await accounts.save(req.account.uid, game.id, base, s, req.body.keep === true);
    res.status(done.ok ? 200 : 409).json({ v: done.v, at: s.at });
  }));

  // La partida que se descarta al elegir se guarda como copia anterior, por si acaso.
  r.post('/api/partidas/:slug/anterior', own, ...api, ...body, safe(async (req, res, game) => {
    const s = read(req, res);
    if (s) res.json({ ok: await accounts.before(req.account.uid, game.id, s) });
  }));

  return r;
}
