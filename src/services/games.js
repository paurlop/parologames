// CRUD de juegos con sentencias preparadas y transacciones, caché del catálogo público
// y gestión de archivos (build versionado, portada, descargas).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { transaction } from '../db.js';
import { extractBuild, validateCover, validateZipMagic, UploadError } from './uploads.js';
import { writeZipFromDir } from './zip-writer.js';

export const PER_PAGE = 24;
export const ID_RE = /^[a-f0-9]{16}$/;
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
export const COVER_FILE_RE = /^[a-f0-9]{32}\.(png|jpg|webp)$/;
const DOWNLOAD_FILE_RE = /^[a-f0-9]{32}\.zip$/;
export const MEDIA_FILE_RE = /^[a-f0-9]{32}\.(png|jpg|webp|mp4)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Días que un juego lleva la etiqueta «Actualizado» después de su última nota de versión. */
export const UPDATED_DAYS = 14;
const BUILD_DIR_RE = /^[a-f0-9]{16}\/v[a-z0-9]{6,20}$/;
const MB = 1024 * 1024;

export const newId = () => crypto.randomBytes(8).toString('hex');
const randomName = (ext) => `${crypto.randomBytes(16).toString('hex')}.${ext}`;
const newVersion = () => `v${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;

/** Slug ASCII en minúsculas con guiones a partir del título. */
export function slugify(title) {
  const s = String(title)
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return s || 'juego';
}

const SELECT_COLS = `id, slug, title, tagline, description, cover_file, build_dir, download_file, download_size,
  web_zip_file, web_zip_size, web_size, status, featured, created_at, updated_at, meta_json`;

const mediaUrl = (f) => (typeof f === 'string' && MEDIA_FILE_RE.test(f) ? `/media/extra/${f}` : null);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Tono de luz de cada juego: tiñe su ficha, su cartucho y el escaparate (ver public/css/parolo.css). */
export const TONES = ['pitch', 'amethyst', 'sky', 'ember'];
/** Fases de un juego en desarrollo, en orden. */
export const PHASES = ['idea', 'prototipo', 'desarrollo', 'pruebas'];

/** Dirección https de un juego alojado fuera de parologames, o null. */
function httpsUrl(v) {
  try { const u = new URL(String(v)); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; }
}

/** Datos extra del juego (capturas, tráiler, géneros, notas de versión), saneados. */
export function parseMeta(json) {
  let m = {};
  try { m = JSON.parse(json || '{}') || {}; } catch { m = {}; }
  const genres = (Array.isArray(m.genres) ? m.genres : []).map((g) => str(g, 30)).filter(Boolean).slice(0, 6);
  const shots = (Array.isArray(m.shots) ? m.shots : []).map(mediaUrl).filter(Boolean).slice(0, 12);
  const changelog = (Array.isArray(m.changelog) ? m.changelog : [])
    .filter((e) => e && DATE_RE.test(e.date))
    .map((e) => ({ date: e.date, title: str(e.title, 80), items: (Array.isArray(e.items) ? e.items : []).map((i) => str(i, 300)).filter(Boolean).slice(0, 20) }))
    .filter((e) => e.items.length)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 60);
  // Imagen panorámica para el escaparate: la indicada en el catálogo o, si no hay, la primera captura.
  const heroShot = mediaUrl(m.hero) || shots[0] || null;
  const controls = (Array.isArray(m.controls) ? m.controls : []).map((c) => ({
    keys: (Array.isArray(c?.keys) ? c.keys : []).map((k) => str(k, 14)).filter(Boolean).slice(0, 6),
    action: str(c?.action, 80),
  })).filter((c) => c.keys.length && c.action).slice(0, 14);
  const tone = TONES.includes(m.tone) ? m.tone : null;
  // Dónde guarda el juego la partida en el navegador, para poder copiarla a la cuenta: claves, prefijos y, en Unity, su IndexedDB.
  const names = (a) => (Array.isArray(a) ? a : []).map((k) => str(k, 60)).filter(Boolean).slice(0, 20);
  const sv = m.saves && typeof m.saves === 'object' ? { keys: names(m.saves.keys), prefixes: names(m.saves.prefixes), unity: m.saves.unity === true } : null;
  const saves = sv && (sv.keys.length || sv.prefixes.length || sv.unity) ? sv : null;
  return { genres, shots, heroShot, trailer: mediaUrl(m.trailer), changelog, controls, tone, externalUrl: httpsUrl(m.external), onlineOnly: m.onlineOnly === true, saves, requires: str(m.requires, 140) };
}

/** Objeto `game` para las vistas: nunca contiene rutas de disco. */
export function toView(row) {
  if (!row) return null;
  const separate = Boolean(row.download_file), meta = parseMeta(row.meta_json);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    tagline: row.tagline,
    description: row.description,
    coverUrl: row.cover_file ? `/media/portadas/${row.cover_file}` : null,
    hasDownload: separate || Boolean(row.web_zip_file),
    // Hay botón de descarga salvo en los juegos de fuera y en los que solo funcionan servidos desde una web («onlineOnly»).
    downloadable: separate || Boolean(row.web_zip_file) || Boolean(row.web_size && !meta.externalUrl && !meta.onlineOnly),
    hasSeparateDownload: separate,
    downloadSize: separate ? Number(row.download_size) : (row.web_zip_file ? Number(row.web_zip_size) : 0),
    webSize: Number(row.web_size),
    status: row.status,
    featured: Boolean(row.featured),
    createdAt: new Date(Number(row.created_at)).toISOString(),
    updatedAt: new Date(Number(row.updated_at)).toISOString(),
    ...withUpdated(meta),
  };
}

function withUpdated(meta) {
  const last = meta.changelog[0]?.date ?? null;
  const age = last ? (Date.now() - Date.parse(`${last}T12:00:00Z`)) / 86_400_000 : Infinity;
  return { ...meta, lastUpdate: last, recentlyUpdated: age >= -1 && age <= UPDATED_DAYS };
}

function createCache(ttlMs) {
  const map = new Map();
  return {
    get(key, compute) {
      if (ttlMs <= 0) return compute();
      const hit = map.get(key);
      const now = Date.now();
      if (hit && hit.exp > now) return hit.value;
      const value = compute();
      if (map.size > 500) map.clear();
      map.set(key, { exp: now + ttlMs, value });
      return value;
    },
    clear() { map.clear(); },
  };
}

async function rmQuiet(p, logger) {
  if (!p) return;
  try { await fs.promises.rm(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch (err) {
    logger?.warn('files.remove_failed', { err: { message: err.message, code: err.code } });
  }
}

/**
 * @param {{ db: import('node:sqlite').DatabaseSync, config: any, logger: any }} deps
 */
export function createGameService({ db, config, logger }) {
  const P = config.paths;
  const cache = createCache(config.cacheTtlMs);
  const st = {
    countPublished: db.prepare("SELECT COUNT(*) AS n FROM games WHERE status = 'published'"),
    pagePublished: db.prepare(`SELECT ${SELECT_COLS} FROM games WHERE status = 'published' ORDER BY created_at DESC, id LIMIT ? OFFSET ?`),
    featured: db.prepare(`SELECT ${SELECT_COLS} FROM games WHERE status = 'published' ORDER BY featured DESC, created_at DESC, id LIMIT 1`),
    bySlugPublished: db.prepare(`SELECT ${SELECT_COLS} FROM games WHERE slug = ? AND status = 'published'`),
    byIdPublished: db.prepare(`SELECT ${SELECT_COLS} FROM games WHERE id = ? AND status = 'published'`),
    byId: db.prepare(`SELECT ${SELECT_COLS} FROM games WHERE id = ?`),
    all: db.prepare(`SELECT ${SELECT_COLS} FROM games ORDER BY created_at DESC, id`),
    slugExists: db.prepare('SELECT 1 AS x FROM games WHERE slug = ?'),
    coverOwner: db.prepare('SELECT status FROM games WHERE cover_file = ?'),
    insert: db.prepare(`INSERT INTO games (id, slug, title, tagline, description, cover_file, build_dir, download_file, download_size,
      web_zip_file, web_zip_size, web_size, status, featured, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    setMeta: db.prepare('UPDATE games SET meta_json = ? WHERE id = ?'),
    kvGet: db.prepare('SELECT value FROM site_kv WHERE key = ?'),
    kvSet: db.prepare('INSERT INTO site_kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'),
    update: db.prepare(`UPDATE games SET title = ?, tagline = ?, description = ?, cover_file = ?, build_dir = ?, download_file = ?,
      download_size = ?, web_zip_file = ?, web_zip_size = ?, web_size = ?, status = ?, featured = ?, updated_at = ? WHERE id = ?`),
    unfeatureOthers: db.prepare('UPDATE games SET featured = 0 WHERE featured = 1 AND id <> ?'),
    setStatus: db.prepare('UPDATE games SET status = ?, updated_at = ? WHERE id = ?'),
    del: db.prepare('DELETE FROM games WHERE id = ?'),
    reqGet: db.prepare('SELECT game_id, created_at FROM upload_requests WHERE idempotency_key = ?'),
    reqReserve: db.prepare('INSERT INTO upload_requests (idempotency_key, game_id, created_at) VALUES (?, NULL, ?) ON CONFLICT DO NOTHING'),
    reqComplete: db.prepare('UPDATE upload_requests SET game_id = ? WHERE idempotency_key = ?'),
    reqRelease: db.prepare('DELETE FROM upload_requests WHERE idempotency_key = ? AND game_id IS NULL'),
    reqPurge: db.prepare('DELETE FROM upload_requests WHERE created_at < ?'),
  };

  const uniqueSlug = (title) => {
    const base = slugify(title);
    if (!st.slugExists.get(base)) return base;
    for (let i = 2; i < 1000; i++) {
      const s = `${base.slice(0, 55)}-${i}`;
      if (!st.slugExists.get(s)) return s;
    }
    return `${base.slice(0, 50)}-${crypto.randomBytes(3).toString('hex')}`;
  };

  /** Rutas absolutas internas (comprobadas) a partir de valores de la BD. */
  const abs = {
    build: (dir) => (dir && BUILD_DIR_RE.test(dir) ? path.join(P.games, ...dir.split('/')) : null),
    cover: (f) => (f && COVER_FILE_RE.test(f) ? path.join(P.covers, f) : null),
    download: (f) => (f && DOWNLOAD_FILE_RE.test(f) ? path.join(P.downloads, f) : null),
  };

  /** Prepara build, ZIP web, portada y descarga a partir de archivos temporales. */
  async function stageFiles(id, { buildTmp, coverTmp, downloadTmp }, created) {
    const out = {};
    if (coverTmp) {
      const ext = await validateCover(coverTmp);
      out.cover_file = randomName(ext);
      const dest = path.join(P.covers, out.cover_file);
      await fs.promises.rename(coverTmp, dest);
      created.push(dest);
    }
    if (downloadTmp) {
      await validateZipMagic(downloadTmp, 'download');
      out.download_file = randomName('zip');
      const dest = path.join(P.downloads, out.download_file);
      out.download_size = (await fs.promises.stat(downloadTmp)).size;
      await fs.promises.rename(downloadTmp, dest);
      created.push(dest);
    }
    if (buildTmp) {
      const version = newVersion();
      out.build_dir = `${id}/${version}`;
      const gameDir = path.join(P.games, id);
      await fs.promises.mkdir(gameDir, { recursive: true });
      const dest = path.join(gameDir, version);
      created.push(dest);
      const { totalBytes } = await extractBuild(buildTmp, dest, { maxTotalBytes: config.maxBuildMb * 3 * MB });
      out.web_size = totalBytes;
      out.web_zip_file = randomName('zip');
      const zipDest = path.join(P.downloads, out.web_zip_file);
      created.push(zipDest);
      out.web_zip_size = (await writeZipFromDir(dest, zipDest)).size;
    }
    return out;
  }

  const service = {
    invalidate() { cache.clear(); },

    listPublished(page = 1) {
      return cache.get(`page:${page}`, () => {
        const total = Number(st.countPublished.get().n);
        const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
        const games = st.pagePublished.all(PER_PAGE, (page - 1) * PER_PAGE).map(toView);
        return { games, total, totalPages, page };
      });
    },
    latestPublished(n = 4) {
      return cache.get(`latest:${n}`, () => st.pagePublished.all(n, 0).map(toView));
    },
    featured() {
      return cache.get('featured', () => toView(st.featured.get()));
    },
    publishedBySlug(slug) {
      if (!SLUG_RE.test(slug)) return null;
      return cache.get(`slug:${slug}`, () => {
        const row = st.bySlugPublished.get(slug);
        return row ? { game: toView(row), downloadPath: abs.download(row.download_file) ?? abs.download(row.web_zip_file) } : null;
      });
    },
    /** Para el origen de juegos: directorio del build publicado (interno, nunca a vistas). */
    publishedBuildDir(id) {
      if (!ID_RE.test(id)) return null;
      return cache.get(`build:${id}`, () => abs.build(st.byIdPublished.get(id)?.build_dir));
    },
    /** 'published' | 'hidden' | null */
    coverStatus(file) {
      if (!COVER_FILE_RE.test(file)) return null;
      return cache.get(`cover:${file}`, () => st.coverOwner.get(file)?.status ?? null);
    },
    coverPath: (file) => abs.cover(file),
    /** Capturas y tráilers del catálogo: nombre por hash, públicos. */
    mediaPath: (file) => (MEDIA_FILE_RE.test(file) ? path.join(P.media, file) : null),

    /** Juegos en desarrollo para /proximamente (los escribe build-catalog). */
    upcoming() {
      return cache.get('upcoming', () => {
        let list = [];
        try { list = JSON.parse(st.kvGet.get('upcoming')?.value || '[]'); } catch { list = []; }
        return (Array.isArray(list) ? list : []).filter((u) => u && str(u.title, 80)).slice(0, 24).map((u) => ({
          title: str(u.title, 80), tagline: str(u.tagline, 200), description: str(u.description, 2000),
          engine: str(u.engine, 40), status: str(u.status, 60), imageUrl: mediaUrl(u.image),
          phase: PHASES.includes(u.phase) ? u.phase : null,
          progress: Number.isInteger(u.progress) && u.progress >= 0 && u.progress <= 100 ? u.progress : null,
        }));
      });
    },
    setUpcoming(list) { st.kvSet.run('upcoming', JSON.stringify(list ?? [])); cache.clear(); },

    adminList() { return st.all.all().map(toView); },
    adminGet(id) { return ID_RE.test(id) ? toView(st.byId.get(id)) : null; },

    // --- Idempotencia ------------------------------------------------------------------
    /** @returns {{ state: 'new' } | { state: 'done', gameId: string|null } | { state: 'pending' }} */
    reserveRequest(key) {
      const r = st.reqReserve.run(key, Date.now());
      if (Number(r.changes) === 1) return { state: 'new' };
      const row = st.reqGet.get(key);
      if (!row) return { state: 'new' };
      return row.game_id ? { state: 'done', gameId: row.game_id } : { state: 'pending' };
    },
    releaseRequest(key) { st.reqRelease.run(key); },
    purgeRequests() { return Number(st.reqPurge.run(Date.now() - 7 * 24 * 3600_000).changes); },

    // --- Escrituras -----------------------------------------------------------------------
    /**
     * Crea un juego a partir de campos validados y archivos temporales.
     * @returns {Promise<string>} id
     */
    async create(fields, files, idempotencyKey) {
      const id = newId();
      const created = [];
      try {
        if (!files.buildTmp) throw new UploadError('build', 'Sube el ZIP con el build web del juego.');
        const staged = await stageFiles(id, files, created);
        const now = Date.now();
        transaction(db, () => {
          if (fields.featured) st.unfeatureOthers.run(id);
          st.insert.run(id, uniqueSlug(fields.title), fields.title, fields.tagline, fields.description, staged.cover_file ?? null,
            staged.build_dir, staged.download_file ?? null, staged.download_size ?? null, staged.web_zip_file, staged.web_zip_size,
            staged.web_size, fields.status, fields.featured ? 1 : 0, now, now);
          if (idempotencyKey) st.reqComplete.run(id, idempotencyKey);
        });
        created.length = 0; // confirmado: ya no son temporales
        return id;
      } finally {
        cache.clear();
        for (const p of created) await rmQuiet(p, logger);
        if (created.length) await rmQuiet(path.join(P.games, id), logger);
      }
    },

    /** Actualiza un juego. Los archivos nuevos sustituyen a los antiguos tras el commit. */
    async update(id, fields, files, { removeDownload = false, idempotencyKey } = {}) {
      const current = ID_RE.test(id) ? st.byId.get(id) : null;
      if (!current) return false;
      const created = [];
      const toDelete = [];
      try {
        const staged = await stageFiles(id, files, created);
        const next = { ...current, ...staged };
        if (staged.cover_file && current.cover_file) toDelete.push(abs.cover(current.cover_file));
        if (staged.build_dir) {
          toDelete.push(abs.build(current.build_dir));
          if (current.web_zip_file) toDelete.push(abs.download(current.web_zip_file));
        }
        if (staged.download_file && current.download_file) toDelete.push(abs.download(current.download_file));
        if (removeDownload && !staged.download_file && current.download_file) {
          toDelete.push(abs.download(current.download_file));
          next.download_file = null; next.download_size = null;
        }
        transaction(db, () => {
          if (fields.featured) st.unfeatureOthers.run(id);
          st.update.run(fields.title, fields.tagline, fields.description, next.cover_file, next.build_dir, next.download_file,
            next.download_size, next.web_zip_file, next.web_zip_size, next.web_size, fields.status, fields.featured ? 1 : 0, Date.now(), id);
          if (idempotencyKey) st.reqComplete.run(id, idempotencyKey);
        });
        created.length = 0;
      } catch (err) {
        toDelete.length = 0;
        throw err;
      } finally {
        cache.clear();
        for (const p of created) await rmQuiet(p, logger);
        for (const p of toDelete) await rmQuiet(p, logger);
      }
      return true;
    },

    setStatus(id, status) {
      if (!ID_RE.test(id)) return false;
      const ok = Number(st.setStatus.run(status, Date.now(), id).changes) === 1;
      cache.clear();
      return ok;
    },

    async remove(id) {
      const row = ID_RE.test(id) ? st.byId.get(id) : null;
      if (!row) return false;
      transaction(db, () => { st.del.run(id); });
      cache.clear();
      await rmQuiet(path.join(P.games, id), logger);
      await rmQuiet(abs.cover(row.cover_file), logger);
      await rmQuiet(abs.download(row.download_file), logger);
      await rmQuiet(abs.download(row.web_zip_file), logger);
      return true;
    },

    /**
     * Inserta un juego cuyos archivos ya están en su sitio (seed-demo).
     */
    insertPrepared({ id, title, tagline, description, coverFile, buildDir, downloadFile = null, downloadSize = null, webZipFile, webZipSize, webSize, status = 'published', featured = false, createdAt, meta = null }) {
      const now = createdAt ?? Date.now();
      transaction(db, () => {
        if (featured) st.unfeatureOthers.run(id);
        st.insert.run(id, uniqueSlug(title), title, tagline, description, coverFile, buildDir, downloadFile, downloadSize, webZipFile, webZipSize, webSize, status, featured ? 1 : 0, now, now);
        if (meta) st.setMeta.run(JSON.stringify(meta), id);
      });
      cache.clear();
    },

    /** Borra archivos huérfanos (versiones antiguas, temporales que quedaron por un fallo). */
    async sweepOrphans() {
      const rows = st.all.all();
      const builds = new Set(rows.map((r) => r.build_dir));
      const files = new Set(rows.flatMap((r) => [r.cover_file, r.download_file, r.web_zip_file]).filter(Boolean));
      let removed = 0;
      const ls = async (d) => { try { return await fs.promises.readdir(d, { withFileTypes: true }); } catch { return []; } };
      for (const g of await ls(P.games)) {
        if (!g.isDirectory() || !ID_RE.test(g.name)) continue;
        const versions = await ls(path.join(P.games, g.name));
        const live = versions.filter((v) => builds.has(`${g.name}/${v.name}`));
        for (const v of versions) {
          if (!builds.has(`${g.name}/${v.name}`)) { await rmQuiet(path.join(P.games, g.name, v.name), logger); removed++; }
        }
        if (live.length === 0) await rmQuiet(path.join(P.games, g.name), logger);
      }
      for (const [dir, re] of [[P.covers, COVER_FILE_RE], [P.downloads, DOWNLOAD_FILE_RE]]) {
        for (const f of await ls(dir)) {
          if (f.isFile() && re.test(f.name) && !files.has(f.name)) { await rmQuiet(path.join(dir, f.name), logger); removed++; }
        }
      }
      return removed;
    },
  };
  return service;
}
