// Rutas públicas: lectura (GET/HEAD) y dos escrituras anónimas, valorar un juego y el buzón.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import express, { Router } from 'express';
import { renderSplash, renderCatalog, renderGame, renderUpcoming, renderBuzon, renderBuzonInbox, renderPrivacy } from '../views/index.js';
import { render, httpError } from '../render.js';
import { SLUG_RE, MEDIA_FILE_RE } from '../services/games.js';
import { sameOrigin as onlySameOrigin } from '../security/same-origin.js';
import { FEEDBACK_KINDS } from '../services/community.js';

const VOTER_RE = /^[a-f0-9]{32}$/;

/**
 * @param {ReturnType<import('../context.js').getContext>} ctx
 * @param {ReturnType<import('../security/limits.js').createLimiters>} limiters
 */
export function publicRouter(ctx, limiters) {
  const { games, config, community } = ctx;
  const r = Router();

  // Las escrituras anónimas solo se aceptan desde la propia web: así nadie puede votar ni escribir desde otra página.
  const sameOrigin = onlySameOrigin(config);
  const wantsJson = (req) => (req.get('accept') || '').includes('application/json') || req.is('application/json');

  r.get('/', (req, res) => {
    render(res, renderSplash, { featured: games.featured(), latest: games.latestPublished(4), siteOrigin: config.siteOrigin, verification: config.googleVerification });
  });

  r.get('/juegos', async (req, res, next) => {
    const raw = req.query.pagina;
    let page = 1;
    if (raw !== undefined) {
      if (typeof raw !== 'string' || !/^[1-9]\d{0,4}$/.test(raw)) return next(httpError(404));
      page = Number(raw);
    }
    const result = games.listPublished(page);
    if (page > result.totalPages) return next(httpError(404));
    const ratings = await community.summaries();
    render(res, renderCatalog, { games: result.games, page, totalPages: result.totalPages, total: result.total, ratings, upcomingCount: games.upcoming().length, siteOrigin: config.siteOrigin });
  });

  // Índice para el buscador de la cabecera (los mismos datos que ya enseña la estantería).
  r.get('/buscar.json', (req, res) => {
    res.set('Cache-Control', 'public, max-age=300').json(games.listPublished(1).games.map((g) => ({
      slug: g.slug, title: g.title, tagline: g.tagline, genres: g.genres, cover: g.coverUrl, tone: g.tone, desktop: g.hasSeparateDownload,
    })));
  });

  r.get('/juegos/:slug', async (req, res, next) => {
    const found = SLUG_RE.test(req.params.slug) ? games.publishedBySlug(req.params.slug) : null;
    if (!found) return next(httpError(404));
    const { game } = found;
    const rating = (await community.summaries())[game.id] ?? { avg: 0, count: 0 };
    render(res, renderGame, { game, playUrl: game.externalUrl ?? `${config.gamesOrigin}/play/${game.id}/`, bridgeUrl: `${config.gamesOrigin}/nube/${game.id}`, rating, siteOrigin: config.siteOrigin });
  });

  r.post('/juegos/:slug/valorar', limiters.rating, sameOrigin, express.json({ limit: '1kb', type: 'application/json' }), async (req, res, next) => {
    const found = SLUG_RE.test(req.params.slug) ? games.publishedBySlug(req.params.slug) : null;
    if (!found) return next(httpError(404));
    const stars = Number(req.body?.stars);
    const voter = String(req.body?.voter ?? '');
    res.set('Cache-Control', 'no-store');
    if (!Number.isInteger(stars) || stars < 1 || stars > 5 || !VOTER_RE.test(voter)) return res.status(400).json({ error: 'Valoración no válida' });
    try {
      res.json(await community.rate(found.game.id, voter, stars));
    } catch (err) {
      ctx.logger.warn('rating.store_failed', { reqId: res.locals.reqId, err: { message: err.message } });
      res.status(503).json({ error: 'No se ha podido guardar. Prueba otra vez en un rato.' });
    }
  });

  r.get('/proximamente', (req, res) => {
    render(res, renderUpcoming, { upcoming: games.upcoming(), games: games.listPublished(1).games });
  });

  const allGames = () => games.listPublished(1).games.map((g) => ({ slug: g.slug, title: g.title }));

  r.get('/buzon', (req, res) => {
    const pick = typeof req.query.juego === 'string' && SLUG_RE.test(req.query.juego) ? req.query.juego : '';
    render(res, renderBuzon, { games: allGames(), values: { game: pick, kind: 'idea' }, sent: req.query.enviado === '1' });
  });

  r.post('/buzon', limiters.feedback, sameOrigin,
    express.urlencoded({ extended: false, limit: '8kb', parameterLimit: 10 }), express.json({ limit: '8kb' }),
    async (req, res) => {
      const b = req.body ?? {};
      const text = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
      const values = { kind: text(b.tipo, 10), game: text(b.juego, 80), message: text(b.mensaje, 2000), contact: text(b.contacto, 120) };
      const list = allGames();
      const errors = {};
      if (!FEEDBACK_KINDS[values.kind]) errors.kind = 'Elige si es una idea, un fallo u otra cosa.';
      if (values.game && !list.some((g) => g.slug === values.game)) values.game = '';
      if (values.message.length < 5) errors.message = 'Escribe al menos unas palabras.';
      // Campo trampa: las personas no lo ven; si viene relleno, es un robot. Se le contesta como si nada.
      const bot = text(b.sitio, 200) !== '';
      const json = wantsJson(req);
      res.set('Cache-Control', 'no-store');
      if (Object.keys(errors).length) {
        if (json) return res.status(400).json({ errors });
        return render(res, renderBuzon, { games: list, values, errors }, 400);
      }
      if (!bot) {
        try {
          await community.addFeedback({ kind: values.kind, game: values.game, message: values.message, contact: values.contact });
        } catch (err) {
          ctx.logger.warn('feedback.store_failed', { reqId: res.locals.reqId, err: { message: err.message } });
          if (json) return res.status(503).json({ error: 'No se ha podido enviar. Prueba otra vez en un rato.' });
          return render(res, renderBuzon, { games: list, values, errors: { form: 'No se ha podido enviar. Prueba otra vez en un rato.' } }, 503);
        }
      }
      if (json) return res.json({ ok: true });
      res.redirect(303, '/buzon?enviado=1');
    });

  // Mensajes del buzón: solo con BUZON_PASSWORD (autenticación básica sobre HTTPS).
  const sha = (s) => crypto.createHash('sha256').update(s).digest();
  r.get('/buzon/mensajes', limiters.buzonLogin, async (req, res, next) => {
    if (!config.buzonPassword) return next(httpError(404));
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    const m = /^Basic ([A-Za-z0-9+/=]{1,400})$/.exec(req.get('authorization') || '');
    const pass = m ? Buffer.from(m[1], 'base64').toString('utf8').split(':').slice(1).join(':') : '';
    if (!m || !crypto.timingSafeEqual(sha(pass), sha(config.buzonPassword))) {
      res.set('WWW-Authenticate', 'Basic realm="Buzon de parologames", charset="UTF-8"');
      return res.status(401).type('text/plain; charset=utf-8').send('Hace falta la contraseña del buzón.');
    }
    let items = [];
    let failed = false;
    try { items = await community.listFeedback(300); } catch { failed = true; }
    const titles = Object.fromEntries(allGames().map((g) => [g.slug, g.title]));
    render(res, renderBuzonInbox, { items, titles, failed, backend: community.backend });
  });

  r.get('/juegos/:slug/descargar', limiters.download, async (req, res, next) => {
    const found = SLUG_RE.test(req.params.slug) ? games.publishedBySlug(req.params.slug) : null;
    if (!found || !found.downloadPath) return next(httpError(404));
    let stat;
    try { stat = await fs.promises.stat(found.downloadPath); } catch { return next(httpError(404)); }
    if (!stat.isFile()) return next(httpError(404));
    const slug = found.game.slug;
    // La descarga aparte suele ser la versión de escritorio: se nota en el nombre del archivo.
    const name = found.game.hasSeparateDownload ? `${slug}-escritorio` : slug;
    res.set({
      'Content-Type': 'application/zip',
      'Content-Length': String(stat.size),
      'Content-Disposition': `attachment; filename="${name}.zip"; filename*=UTF-8''${encodeURIComponent(name)}.zip`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=300',
      'Last-Modified': stat.mtime.toUTCString(),
    });
    if (req.method === 'HEAD') return res.end();
    try {
      await pipeline(fs.createReadStream(found.downloadPath), res);
    } catch (err) {
      if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') ctx.logger.warn('download.stream_error', { reqId: res.locals.reqId, err: { message: err.message, code: err.code } });
      if (!res.headersSent) return next(err);
      res.destroy();
    }
  });

  // Portadas: públicas si el juego está publicado; las de juegos ocultos solo con sesión de propietario.
  r.get('/media/portadas/:file', (req, res, next) => {
    const file = req.params.file;
    const status = games.coverStatus(file);
    if (!status) return next(httpError(404));
    if (status !== 'published') {
      if (!ctx.sessions.get(ctx.sessions.readToken(req))) return next(httpError(404));
      res.set('Cache-Control', 'private, no-store');
    } else {
      res.set('Cache-Control', 'public, max-age=31536000, immutable'); // nombre aleatorio por versión
    }
    res.sendFile(games.coverPath(file), { dotfiles: 'deny', lastModified: true, headers: { 'X-Content-Type-Options': 'nosniff' } }, (err) => {
      if (err && !res.headersSent) next(httpError(404));
    });
  });

  // Capturas y tráilers del catálogo (nombre por hash del contenido). sendFile atiende peticiones Range (vídeo en Safari).
  r.get('/media/extra/:file', (req, res, next) => {
    const file = req.params.file;
    const p = MEDIA_FILE_RE.test(file) ? games.mediaPath(file) : null;
    if (!p) return next(httpError(404));
    res.sendFile(p, {
      dotfiles: 'deny', lastModified: true, acceptRanges: true,
      headers: { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' },
    }, (err) => { if (err && !res.headersSent) next(httpError(404)); });
  });

  r.get('/privacidad', (req, res) => { render(res, renderPrivacy, {}); });

  // Lista de páginas para los buscadores.
  r.get('/sitemap.xml', (req, res) => {
    const list = [];
    for (let p = 1, last = 1; p <= last; p++) { const l = games.listPublished(p); last = l.totalPages; list.push(...l.games); }
    const urls = [['/'], ['/juegos'], ...list.map((g) => [`/juegos/${g.slug}`, g.changelog?.[0]?.date]), ['/proximamente'], ['/buzon'], ['/privacidad']];
    res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `<url><loc>${config.siteOrigin}${u}</loc>${d ? `<lastmod>${d.slice(0, 10)}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);
  });

  r.get('/robots.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').set('Cache-Control', 'public, max-age=86400')
      .send('User-agent: *\nAllow: /\nDisallow: /juegos/*/descargar\nDisallow: /buzon/mensajes\nDisallow: /cuenta\nDisallow: /entrar/\n' + `\nSitemap: ${config.siteOrigin}/sitemap.xml\n`);
  });

  r.get('/favicon.ico', (req, res) => {
    res.redirect(301, `/static/favicon.svg?v=${res.locals.assetVersion}`);
  });

  return r;
}
