// Valoraciones, buzón, próximamente, notas de versión y medios del catálogo.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startTestApp, createOwner, login, uploadGame } from './helpers.js';

const VOTER = 'a'.repeat(32);

describe('community: ratings, mailbox, upcoming and release notes', () => {
  let app; let game;
  before(async () => {
    app = await startTestApp({ BUZON_PASSWORD: 'buzon-secreto-123' });
    await createOwner(app);
    const { client, csrf } = await login(app);
    const row = await uploadGame(app, client, csrf, { title: 'Comunidad' });
    const today = new Date().toISOString().slice(0, 10);
    // Una captura y una nota de versión de hoy, como las que escribe build-catalog.
    const shot = 'ab'.repeat(16) + '.jpg';
    fs.mkdirSync(app.config.paths.media, { recursive: true });
    fs.writeFileSync(path.join(app.config.paths.media, shot), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]));
    app.db.prepare('UPDATE games SET meta_json = ? WHERE id = ?').run(JSON.stringify({
      genres: ['Acción'], tone: 'ember" onload="x', controls: [{ keys: ['W', '<b>'], action: 'Moverse' }, { keys: [], action: 'nada' }], shots: [shot, '../../etc/passwd'], changelog: [{ date: today, title: 'Hoy', items: ['Algo nuevo <b>de verdad</b>'] }, { date: 'ayer', items: ['mal'] }],
    }), row.id);
    app.ctx.games.invalidate();
    game = { ...row, shot };
  });
  after(() => app.close());

  const post = (p, body, headers = {}) => fetch(app.site + p, {
    method: 'POST', redirect: 'manual',
    headers: { origin: app.siteOrigin, 'content-type': 'application/json', accept: 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

  test('controls and tone come sanitised; the search index only lists published games', async () => {
    const body = await (await fetch(`${app.site}/juegos/${game.slug}`)).text();
    assert.match(body, /<kbd>W<\/kbd><kbd>&lt;b&gt;<\/kbd>/);
    assert.ok(!body.includes('>nada<'));
    assert.match(body, /class="game tone-(pitch|amethyst|sky|ember)"/);
    const r = await fetch(`${app.site}/buscar.json`);
    assert.equal(r.status, 200);
    const list = await r.json();
    assert.deepEqual(list.map((g) => g.slug), [game.slug]);
    assert.equal(list[0].tone, null);
    assert.deepEqual(list[0].genres, ['Acción']);
  });

  test('a game hosted elsewhere plays at its own https address and offers no download', async () => {
    const add = (id, title, external) => app.ctx.games.insertPrepared({
      id, title, tagline: '', description: '', coverFile: null, buildDir: `${id}/vcatalog`, webZipFile: null, webZipSize: null,
      webSize: 500 * 1024 * 1024, createdAt: 1, meta: { external, requires: 'Chrome o Edge' },
    });
    add('e'.repeat(16), 'Fuera', 'https://juego.example.com/');
    add('f'.repeat(16), 'Malo', 'javascript:alert(1)');
    try {
      const body = await (await fetch(`${app.site}/juegos/fuera`)).text();
      assert.match(body, /data-play="https:\/\/juego\.example\.com\/"[^>]* data-external/);
      assert.match(body, /500 MB\. Chrome o Edge/);
      assert.ok(!(await (await fetch(`${app.site}/juegos`)).text()).includes('/juegos/fuera/descargar'));
      assert.ok(!body.includes('/juegos/fuera/descargar'));
      const bad = await (await fetch(`${app.site}/juegos/malo`)).text();
      assert.ok(!bad.includes('javascript:') && !bad.includes('data-external'));
    } finally {
      app.db.prepare("DELETE FROM games WHERE slug IN ('fuera','malo')").run();
      app.ctx.games.invalidate();
    }
  });

  test('game page shows genres, the «Actualizado» badge, escaped release notes and the gallery', async () => {
    const body = await (await fetch(`${app.site}/juegos/${game.slug}`)).text();
    assert.match(body, /class="genre">Acción</);
    assert.match(body, /Actualizado/);
    assert.match(body, /Algo nuevo &lt;b&gt;de verdad&lt;\/b&gt;/);
    assert.doesNotMatch(body, /etc\/passwd/);
    assert.match(body, new RegExp(`/media/extra/${game.shot}`));
    assert.match(body, /property="og:image" content="http:\/\/127\.0\.0\.1:\d+\/media\/extra\//);
    const shelf = await (await fetch(`${app.site}/juegos`)).text();
    assert.match(shelf, /class="cart-badge">Actualizado</);
    assert.match(shelf, /data-genres="Acción"/);
  });

  test('media route serves catalogue files and rejects bad names', async () => {
    const ok = await fetch(`${app.site}/media/extra/${game.shot}`);
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('cache-control'), /immutable/);
    assert.equal((await fetch(`${app.site}/media/extra/..%2Fparolo.db`)).status, 404);
    assert.equal((await fetch(`${app.site}/media/extra/${'cd'.repeat(16)}.jpg`)).status, 404);
  });

  test('ratings: one vote per browser, changeable, averaged; validated and same-origin only', async () => {
    let r = await post(`/juegos/${game.slug}/valorar`, { stars: 5, voter: VOTER });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { count: 1, avg: 5, mine: 5 });
    r = await post(`/juegos/${game.slug}/valorar`, { stars: 3, voter: VOTER });
    assert.deepEqual(await r.json(), { count: 1, avg: 3, mine: 3 });
    r = await post(`/juegos/${game.slug}/valorar`, { stars: 4, voter: 'b'.repeat(32) });
    assert.deepEqual(await r.json(), { count: 2, avg: 3.5, mine: 4 });
    assert.equal((await post(`/juegos/${game.slug}/valorar`, { stars: 6, voter: VOTER })).status, 400);
    assert.equal((await post(`/juegos/${game.slug}/valorar`, { stars: 3, voter: 'nope' })).status, 400);
    assert.equal((await post(`/juegos/${game.slug}/valorar`, { stars: 3, voter: VOTER }, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await post('/juegos/no-existe/valorar', { stars: 3, voter: VOTER })).status, 404);
    const page = await (await fetch(`${app.site}/juegos/${game.slug}`)).text();
    assert.match(page, /data-rate-avg>3,5</);
    assert.match(page, /2 votos/);
  });

  test('mailbox: form posts without JS, validates, ignores bots, and the inbox needs the password', async () => {
    const form = (fields, headers = {}) => fetch(`${app.site}/buzon`, {
      method: 'POST', redirect: 'manual',
      headers: { origin: app.siteOrigin, 'content-type': 'application/x-www-form-urlencoded', ...headers },
      body: new URLSearchParams(fields),
    });
    const ok = await form({ tipo: 'fallo', juego: game.slug, mensaje: 'Se cuelga en la pantalla 2 <script>', contacto: 'Ana' });
    assert.equal(ok.status, 303);
    assert.equal(ok.headers.get('location'), '/buzon?enviado=1');
    const bad = await form({ tipo: 'fallo', mensaje: 'no' });
    assert.equal(bad.status, 400);
    assert.match(await bad.text(), /Escribe al menos unas palabras/);
    const bot = await form({ tipo: 'idea', mensaje: 'Compra seguidores baratos', sitio: 'http://spam.example' });
    assert.equal(bot.status, 303);
    assert.equal((await form({ tipo: 'idea', mensaje: 'Desde otra web' }, { origin: 'https://evil.example' })).status, 403);

    assert.equal((await fetch(`${app.site}/buzon/mensajes`)).status, 401);
    const wrong = await fetch(`${app.site}/buzon/mensajes`, { headers: { authorization: `Basic ${Buffer.from('x:mal').toString('base64')}` } });
    assert.equal(wrong.status, 401);
    const inbox = await fetch(`${app.site}/buzon/mensajes`, { headers: { authorization: `Basic ${Buffer.from('pau:buzon-secreto-123').toString('base64')}` } });
    assert.equal(inbox.status, 200);
    assert.equal(inbox.headers.get('cache-control'), 'no-store');
    const html = await inbox.text();
    assert.match(html, /Se cuelga en la pantalla 2 &lt;script&gt;/);
    assert.match(html, /De: Ana/);
    assert.doesNotMatch(html, /seguidores/);
  });

  test('upcoming page renders its empty state; other public POSTs stay 405', async () => {
    const r = await fetch(`${app.site}/proximamente`);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Nada anunciado todavía/);
    assert.equal((await fetch(`${app.site}/proximamente`, { method: 'POST' })).status, 405);
    app.ctx.games.setUpcoming([{ title: 'Uno <i>', phase: 'desarrollo' }, { title: 'Dos', phase: 'inventada', progress: 40 }]);
    const body = await (await fetch(`${app.site}/proximamente`)).text();
    assert.match(body, /Uno &lt;i&gt;/);
    assert.equal(body.match(/aria-current="step">En desarrollo</g).length, 1);
    assert.equal(body.match(/<progress/g).length, 1);
    app.ctx.games.setUpcoming([]);
  });
});

describe('community: mailbox inbox is off without BUZON_PASSWORD', () => {
  let app;
  before(async () => { app = await startTestApp(); });
  after(() => app.close());
  test('/buzon/mensajes is 404', async () => {
    assert.equal((await fetch(`${app.site}/buzon/mensajes`)).status, 404);
    assert.equal((await fetch(`${app.site}/buzon`)).status, 200);
  });
});
