// Copies the game's save between this browser and the player's account. Only loaded when someone is signed in.
// The save lives in the games origin, so it is read and written through a small hidden page there (src/services/bridge.js).
(() => {
  'use strict';

  const box = document.querySelector('[data-cloud]');
  if (!box) return;
  const { slug, bridge } = box.dataset;
  const text = box.querySelector('[data-cloud-text]');
  const dialog = document.querySelector('[data-cloud-ask]');
  const origin = new URL(bridge).origin;
  const api = `/api/partidas/${slug}`;
  const CHECK = 20000; // how often the save is looked at while playing
  const EVERY = 120000; // and how often, at most, it is uploaded

  const say = (t, bad = false) => { text.textContent = t; box.classList.toggle('is-bad', bad); };
  const clock = () => new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  const size = (n) => (n < 1024 ? '1 KB' : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);

  // ---- The hidden page ----
  let win = null;
  let seq = 0;
  let opened = null;
  const calls = new Map();
  addEventListener('message', (e) => {
    if (e.origin !== origin || e.source !== win || e.data?.nube !== 1) return;
    const c = calls.get(e.data.n);
    if (!c) return;
    calls.delete(e.data.n);
    if ('err' in e.data) c.no(new Error(e.data.err)); else c.ok(e.data.res);
  });
  const wait = (n, ms) => new Promise((ok, no) => {
    const t = setTimeout(() => { calls.delete(n); no(new Error('timeout')); }, ms);
    calls.set(n, { ok: (v) => { clearTimeout(t); ok(v); }, no: (v) => { clearTimeout(t); no(v); } });
  });
  function open() {
    opened ??= (async () => {
      const f = document.createElement('iframe');
      f.hidden = true;
      f.title = 'Copia de la partida';
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      f.src = bridge;
      const ready = wait(0, 15000);
      document.body.append(f);
      win = f.contentWindow;
      try { await ready; } catch (e) { f.remove(); opened = null; throw e; }
    })();
    return opened;
  }
  const ask = (op, arg) => { const n = ++seq; const r = wait(n, 15000); win.postMessage({ nube: 1, n, op, arg }, origin); return r; };

  // ---- Packing ----
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const hash = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
  async function pack(t) {
    const raw = new TextEncoder().encode(t);
    return typeof CompressionStream === 'function' ? `g${b64(await through(raw, new CompressionStream('gzip')))}` : `j${b64(raw)}`;
  }
  async function unpack(d) {
    const raw = Uint8Array.from(atob(d.slice(1)), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(d[0] === 'g' ? await through(raw, new DecompressionStream('gzip')) : raw);
  }

  // ---- The account ----
  class Http extends Error { constructor(s) { super(`http ${s}`); this.status = s; } }
  async function call(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(20000),
      headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new Http(res.status);
    return res.json();
  }

  let tag = '';
  let live = false; // uploads are allowed
  let lastHash = '';
  let lastUp = 0;
  let busy = false;

  async function upload(local, h, base, keep) {
    const r = await call(api, { data: await pack(local.text), h, base, keep });
    await ask('mark', { tag, v: r.v, h });
    lastHash = h;
    say(`Guardada en tu cuenta a las ${clock()}`);
  }
  async function download(cloud) {
    const full = await call(`${api}?datos=1`);
    const t = await unpack(full.data);
    if (await hash(t) !== full.h) throw new Error('damaged');
    await ask('write', { text: t, mark: { tag, v: full.v, h: full.h } });
    lastHash = full.h;
    say(`Partida recuperada de tu cuenta${cloud.dev ? ` (${cloud.dev})` : ''}`);
  }

  /** Two different saves: the player decides. The other one is kept in the account, so nothing is lost. */
  function choose(cloud, local) {
    const set = (k, t) => { dialog.querySelector(`[data-ask-${k}]`).textContent = t; };
    set('title', cloud ? 'Tienes dos partidas distintas' : 'Hay una partida de otra cuenta');
    set('text', cloud ? '¿Con cuál quieres seguir? La otra se guarda como copia en tu cuenta.' : 'Alguien ha jugado antes en este navegador con otra cuenta. ¿Qué quieres hacer?');
    set('cloud-name', cloud ? 'La de tu cuenta' : 'Empezar de cero');
    set('local-name', cloud ? 'La de este navegador' : 'Seguir con esa partida');
    const when = cloud && new Date(cloud.at).toLocaleString('es', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    set('cloud', !cloud ? 'La otra se quita de este navegador' : `Guardada el ${when}${cloud.dev ? `, desde ${cloud.dev}` : ''}`);
    set('local', `La que hay ahora en este dispositivo (${size(local.text.length)})`);
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((ok) => { dialog.addEventListener('close', () => ok(dialog.returnValue), { once: true }); });
  }

  /** Runs before the game loads. Never blocks the game: if the account cannot be reached, you play with what is in the browser. */
  async function before() {
    live = false;
    say('Buscando tu partida…');
    try {
      await open();
      const [local, cloud] = await Promise.all([ask('read'), call(api)]);
      tag = cloud.tag;
      const h = local.text ? await hash(local.text) : '';
      const m = local.mark?.tag === tag ? local.mark : null;
      const foreign = local.mark && !m;
      lastHash = h;
      if (!cloud.v) {
        if (local.text && !foreign) await upload(local, h, 0, false);
        else if (local.text) {
          // The save here belongs to whoever used this browser before: this person says whether to keep it or start afresh.
          const pick = await choose(null, local);
          if (pick === 'local') await upload(local, h, 0, false);
          else if (pick === 'cloud') { await ask('write', { text: '{"ls":{},"fs":{}}', mark: { tag, v: 0, h: '' } }); lastHash = ''; say('Tu partida se guardará en tu cuenta'); }
          else { say('No se está guardando en tu cuenta: no elegiste partida.', true); return false; }
        } else say('Tu partida se guardará en tu cuenta');
      } else if (!local.text) await download(cloud);
      else if (h === cloud.h) { await ask('mark', { tag, v: cloud.v, h }); say('Tu partida está al día'); }
      else if (m && m.v === cloud.v) await upload(local, h, cloud.v, false);
      else if (local.mark && local.mark.h === h) await download(cloud); // nothing new here: it was already copied to its account
      else {
        const pick = await choose(cloud, local);
        if (pick === 'cloud') {
          await call(`${api}/anterior`, { data: await pack(local.text), h });
          await download(cloud);
        } else if (pick === 'local') await upload(local, h, cloud.v, true);
        else { say('No se está guardando en tu cuenta: no elegiste partida.', true); return false; }
      }
      live = true;
    } catch (e) {
      say(e.status === 401 ? 'Tu sesión ha caducado. Entra otra vez para guardar en tu cuenta.'
        : e.status === 413 || e.status === 400 ? 'La partida es demasiado grande para copiarla. Se guarda solo en este navegador.'
          : 'No se ha podido conectar con tu cuenta. La partida se guarda en este navegador.', true);
    }
    return true;
  }

  async function check(now = false) {
    // A tab left open in the background stays quiet, so it never gets ahead of the device you are really playing on.
    if (!live || busy || (!now && (document.visibilityState === 'hidden' || Date.now() - lastUp < EVERY))) return;
    busy = true;
    try {
      const local = await ask('read');
      const h = local.text ? await hash(local.text) : '';
      if (h && h !== lastHash) { await upload(local, h, local.mark?.tag === tag ? local.mark.v : 0, false); lastUp = Date.now(); }
    } catch (e) {
      if (e.status === 409) { live = false; say('Has seguido esta partida en otro dispositivo. Recarga la página para elegir cuál conservas.', true); }
      else if (e.status === 401) { live = false; say('Tu sesión ha caducado. Entra otra vez para guardar en tu cuenta.', true); }
      else if (e.status === 413 || e.status === 400) { live = false; say('La partida es demasiado grande para copiarla. Se guarda solo en este navegador.', true); }
      else { lastUp = Date.now() - EVERY / 2; say('Sin conexión con tu cuenta. Se volverá a intentar.', true); }
    } finally { busy = false; }
  }
  setInterval(() => check(), CHECK);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') check(true); });

  window.paroloCloud = { before, check };
})();
