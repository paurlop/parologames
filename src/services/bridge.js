// Página puente (origen de juegos): lee y escribe la partida que un juego guarda en el navegador, para que la ficha del sitio
// pueda copiarla a la cuenta. Va en un iframe oculto y solo contesta al sitio, y solo sobre las claves de su propio juego.

function bridge(cfg) {
  const mark = `nube.${cfg.id}`;
  const mine = (k) => cfg.keys.includes(k) || cfg.prefixes.some((p) => k.startsWith(p));
  const lsAll = () => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (mine(k)) out[k] = localStorage.getItem(k); }
    return out;
  };
  const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  // Unity guarda sus archivos en IndexedDB «/idbfs»; se crea igual que lo haría el juego si aún no existe.
  const openDb = () => {
    const r = indexedDB.open('/idbfs', 21);
    r.onupgradeneeded = () => {
      const s = r.result.objectStoreNames.contains('FILE_DATA') ? r.transaction.objectStore('FILE_DATA') : r.result.createObjectStore('FILE_DATA');
      if (!s.indexNames.contains('timestamp')) s.createIndex('timestamp', 'timestamp', { unique: false });
    };
    return done(r);
  };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
  const un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  async function files() {
    const db = await openDb();
    try {
      const st = db.transaction('FILE_DATA').objectStore('FILE_DATA');
      const [ks, vs] = await Promise.all([done(st.getAllKeys()), done(st.getAll())]);
      const out = {};
      ks.forEach((k, i) => { out[k] = vs[i].contents ? { m: vs[i].mode, b: b64(new Uint8Array(vs[i].contents)) } : { m: vs[i].mode }; });
      return Object.values(out).some((f) => 'b' in f) ? out : {};
    } finally { db.close(); }
  }
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  async function read() {
    const ls = lsAll();
    const fs = cfg.unity ? await files() : {};
    const empty = !Object.keys(ls).length && !Object.keys(fs).length;
    let m = null;
    try { m = JSON.parse(localStorage.getItem(mark)); } catch { /* sin marca */ }
    return { text: empty ? '' : JSON.stringify({ ls: sorted(ls), fs: sorted(fs) }), mark: m };
  }
  function putLs(next) {
    for (const k of Object.keys(lsAll())) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(next)) if (mine(k) && typeof v === 'string') localStorage.setItem(k, v);
  }
  async function write(text) {
    const d = JSON.parse(text);
    const old = lsAll();
    try {
      putLs(d.ls || {});
      if (cfg.unity) {
        const db = await openDb();
        try {
          const tx = db.transaction('FILE_DATA', 'readwrite');
          const st = tx.objectStore('FILE_DATA');
          st.clear();
          for (const [k, f] of Object.entries(d.fs || {})) st.put({ timestamp: new Date(), mode: f.m, ...('b' in f ? { contents: un64(f.b) } : {}) }, k);
          await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
        } finally { db.close(); }
      }
    } catch (e) { putLs(old); throw e; }
  }
  addEventListener('message', async (e) => {
    if (e.origin !== cfg.site || e.source !== parent || !e.data || e.data.nube !== 1) return;
    const { n, op, arg } = e.data;
    let res;
    try {
      if (op === 'read') res = await read();
      else if (op === 'write') { await write(arg.text); localStorage.setItem(mark, JSON.stringify(arg.mark)); res = true; }
      else if (op === 'mark') { localStorage.setItem(mark, JSON.stringify(arg)); res = true; }
      else return;
      parent.postMessage({ nube: 1, n, res }, cfg.site);
    } catch (err) { parent.postMessage({ nube: 1, n, err: String(err && err.name) }, cfg.site); }
  });
  parent.postMessage({ nube: 1, n: 0, res: 'ready' }, cfg.site);
}

export function bridgePage({ id, saves, siteOrigin }) {
  const cfg = JSON.stringify({ id, site: siteOrigin, ...saves }).replace(/</g, '\\u003c');
  return `<!doctype html><meta charset="utf-8"><title>Partidas</title><script>(${bridge})(${cfg})</script>`;
}
