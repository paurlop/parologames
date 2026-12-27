// Cuentas con Google y partidas guardadas, en SQLite y contra un Redis de verdad con la API de Upstash.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, createOwner, login, uploadGame, Client } from './helpers.js';
import { startFakeGoogle } from './fake-google.js';
import { startFakeUpstash, hasRedis } from './fake-upstash.js';
import { loadConfig } from '../src/config.js';

const H = (c) => c.repeat(64);
const data = (t) => `j${Buffer.from(t).toString('base64')}`;

for (const backend of ['sqlite', 'upstash']) {
  describe(`accounts (${backend})`, { skip: backend === 'upstash' && !hasRedis }, () => {
    let app; let g; let game; let up;
    before(async () => {
      g = await startFakeGoogle();
      if (backend === 'upstash') up = await startFakeUpstash();
      app = await startTestApp({ GOOGLE_CLIENT_ID: 'cliente', GOOGLE_CLIENT_SECRET: 'secreto', GOOGLE_FAKE: g.url, ...(up ? { UPSTASH_REDIS_REST_URL: up.url, UPSTASH_REDIS_REST_TOKEN: 't'.repeat(40) } : {}) });
      assert.equal(app.ctx.accounts.backend, backend);
      await createOwner(app);
      const { client, csrf } = await login(app);
      game = await uploadGame(app, client, csrf, { title: 'Con partida' });
      app.db.prepare('UPDATE games SET meta_json = ? WHERE id = ?').run(JSON.stringify({ saves: { keys: ['a'], prefixes: ['b_'] } }), game.id);
      app.ctx.games.invalidate();
    });
    after(async () => { await app.close(); await g.close(); await up?.close(); });

    async function enter(sub = '1001', name = 'Ana', back = '') {
      g.who = { sub, given_name: name };
      const c = new Client(app.site, app.siteOrigin);
      const a = await c.get(`/entrar/google${back ? `?volver=${encodeURIComponent(back)}` : ''}`);
      const b = await fetch(a.headers.get('location'), { redirect: 'manual' });
      const u = new URL(b.headers.get('location'));
      c.last = await c.get(u.pathname + u.search);
      return c;
    }
    const api = (p = '') => `/api/partidas/${game.slug}${p}`;
    const put = (c, body, p) => c.request(api(p), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const get = async (c, p) => (await c.get(api(p))).json();

    test('sign in asks for the minimum and creates a session', async () => {
      const c = await enter('1', 'Bea', '/juegos/con-partida');
      assert.equal(g.seen.scope, 'openid profile');
      assert.equal(g.seen.code_challenge_method, 'S256');
      assert.equal(c.last.headers.get('location'), '/juegos/con-partida');
      const set = c.last.headers.getSetCookie().find((x) => x.startsWith('parolo_c='));
      assert.match(set, /HttpOnly/); assert.match(set, /SameSite=Lax/);
      const page = await (await c.get('/cuenta')).text();
      assert.match(page, /Hola, Bea/);
      assert.match(page, /Mi cuenta/);
    });

    test('never redirects outside the site', async () => {
      for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '/entrar']) assert.equal((await enter('1', 'Bea', bad)).last.headers.get('location'), '/cuenta', bad);
    });

    test('rejects a wrong state, and tokens with wrong claims', async () => {
      const c = new Client(app.site, app.siteOrigin);
      await c.get('/entrar/google');
      assert.match((await c.get('/entrar/google/vuelta?code=x&state=otro')).headers.get('location'), /^\/entrar\?error=1/);
      for (const bad of [{ aud: 'otro' }, { nonce: 'otro' }, { iss: 'https://evil.com' }, { exp: 1 }, { sub: '' }]) {
        g.claims = bad;
        const x = await enter();
        assert.match(x.last.headers.get('location'), /^\/entrar\?error=1/, JSON.stringify(bad));
        assert.ok(!x.cookies.has('parolo_c'));
      }
      g.claims = {};
    });

    test('names from Google are escaped and trimmed', async () => {
      const c = await enter('2', '<img src=x onerror=1>'.repeat(5));
      const page = await (await c.get('/cuenta')).text();
      assert.ok(!page.includes('<img src=x'));
    });

    test('saves: versions, conflicts, previous copy and isolation between accounts', async () => {
      const c = await enter('10', 'Leo');
      assert.equal((await get(c)).v, 0);
      assert.equal((await (await put(c, { data: data('uno'), h: H('1'), base: 0 })).json()).v, 1);
      const phone = await enter('10', 'Leo');
      const m = await get(phone, '?datos=1');
      assert.deepEqual([m.v, m.h, m.data], [1, H('1'), data('uno')]);
      assert.equal((await put(phone, { data: data('dos'), h: H('2'), base: 1 })).status, 200);
      const clash = await put(c, { data: data('tres'), h: H('3'), base: 1 });
      assert.equal(clash.status, 409);
      assert.equal((await clash.json()).v, 2);
      assert.equal((await put(c, { data: data('tres'), h: H('3'), base: 2, keep: true })).status, 200);
      assert.equal((await phone.postForm(`/cuenta/partidas/${game.slug}/recuperar`, {})).headers.get('location'), '/cuenta?hecho=recuperar');
      let now = await get(c, '?datos=1');
      assert.deepEqual([now.v, now.data], [4, data('dos')]);
      assert.equal((await put(c, { data: data('cuatro'), h: H('4') }, '/anterior')).status, 200);
      await c.postForm(`/cuenta/partidas/${game.slug}/recuperar`, {});
      now = await get(c, '?datos=1');
      assert.deepEqual([now.v, now.data], [5, data('cuatro')]);
      const other = await enter('11', 'Eva');
      assert.equal((await get(other)).v, 0);
      const mine = await (await c.get('/cuenta/datos.json')).json();
      assert.equal(mine.partidas[0].datos, data('cuatro'));
      await c.postForm(`/cuenta/partidas/${game.slug}/borrar`, {});
      assert.equal((await get(c)).v, 0);
    });

    test('bad saves, other sites and visitors without session are refused', async () => {
      const c = await enter('12', 'Iu');
      for (const b of [{ data: 'x<script>', h: H('1'), base: 0 }, { data: data('a'), h: 'corto', base: 0 }, { data: data('a'), h: H('1'), base: -1 }, {}]) assert.equal((await put(c, b)).status, 400);
      assert.equal((await put(c, { data: `j${'A'.repeat(2_000_001)}`, h: H('1'), base: 0 })).status, 413 - 13);
      assert.equal((await put(c, { data: `j${'A'.repeat(2_100_000)}`, h: H('1'), base: 0 })).status, 413);
      const evil = await c.request(api(), { method: 'POST', origin: 'https://evil.com', headers: { 'content-type': 'application/json' }, body: '{}' });
      assert.equal(evil.status, 403);
      assert.equal((await c.request('/cuenta/borrar', { method: 'POST', origin: 'https://evil.com' })).status, 403);
      const nobody = new Client(app.site, app.siteOrigin);
      assert.equal((await nobody.get(api())).status, 401);
      assert.equal((await nobody.get('/cuenta')).headers.get('location'), '/entrar');
      nobody.cookies.set('parolo_c', `${'a'.repeat(32)}_${'b'.repeat(43)}`);
      assert.equal((await nobody.get(api())).status, 401);
      assert.equal((await c.get('/api/partidas/no-existe')).status, 404);
    });

    test('sign out here, everywhere, and delete the account', async () => {
      const [a, b, d] = [await enter('20', 'Pol'), await enter('20', 'Pol'), await enter('20', 'Pol')];
      const stolen = new Client(app.site, app.siteOrigin); stolen.cookies = new Map(a.cookies);
      await a.postForm('/cuenta/salir', {});
      assert.equal((await stolen.get(api())).status, 401);
      assert.equal((await b.get(api())).status, 200);
      await put(b, { data: data('x'), h: H('5'), base: 0 });
      await b.postForm('/cuenta/salir-de-todos', {});
      assert.equal((await d.get(api())).status, 401);
      const e = await enter('20', 'Pol');
      assert.equal((await get(e)).v, 1);
      const keep = new Map(e.cookies); const uid = keep.get('parolo_c').split('_')[0];
      await e.postForm('/cuenta/borrar', {});
      const ghost = new Client(app.site, app.siteOrigin); ghost.cookies = keep;
      assert.equal((await ghost.get(api())).status, 401);
      assert.equal((await get(await enter('20', 'Pol'))).v, 0);
      if (up) {
        await (await enter('20', 'Pol')).postForm('/cuenta/borrar', {});
        assert.deepEqual((await up.send(['KEYS', `*${uid}*`])), []);
      }
    });

    test('codes from Google never reach the log', async () => {
      await enter();
      assert.ok(!app.logs.join('').includes('code='));
    });

    test('the bridge page only exists for games with saves and only talks to the site', async () => {
      const ok = await fetch(`${app.games}/nube/${game.id}`);
      const t = await ok.text();
      assert.equal(ok.status, 200);
      assert.ok(t.includes(`"site":"${app.siteOrigin}"`));
      assert.match(ok.headers.get('content-security-policy'), new RegExp(`frame-ancestors ${app.siteOrigin}`));
      assert.equal((await fetch(`${app.games}/nube/${'0'.repeat(16)}`)).status, 404);
    });
  });
}

describe('accounts switched off', () => {
  test('without keys there is no trace of accounts', async () => {
    const app = await startTestApp();
    try {
      assert.equal((await fetch(`${app.site}/entrar`)).status, 404);
      assert.equal((await fetch(`${app.site}/cuenta/borrar`, { method: 'POST', headers: { origin: app.siteOrigin } })).status, 405);
      assert.ok(!(await (await fetch(`${app.site}/juegos`)).text()).includes('/entrar'));
      assert.equal((await fetch(`${app.site}/privacidad`)).status, 200);
    } finally { await app.close(); }
  });
  test('production needs Upstash and ignores the fake Google', () => {
    const env = { NODE_ENV: 'production', SITE_ORIGIN: 'https://a.example', GAMES_ORIGIN: 'https://b.example', IP_HASH_SALT: 'x'.repeat(40), DATA_DIR: '/tmp/x', GOOGLE_CLIENT_ID: 'i', GOOGLE_CLIENT_SECRET: 's', GOOGLE_FAKE: 'http://evil' };
    assert.equal(loadConfig(env).google, null);
    const c = loadConfig({ ...env, UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't'.repeat(40) });
    assert.match(c.google.tokenUrl, /^https:\/\/oauth2\.googleapis\.com/);
  });
});
