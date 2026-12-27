#!/usr/bin/env node
// Construye una base de datos nueva a partir de games-dist/catalog.json (despliegues de solo lectura, p. ej. Render
// gratis, donde el disco se borra en cada reinicio). Cada juego pasa por la misma validación de ZIP y portada que el
// panel. Los ids salen del slug, así que el servicio de la web y el de los juegos generan exactamente lo mismo.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolveDataDir, dataPaths } from '../src/config.js';
import { openDb } from '../src/db.js';
import { createGameService, slugify } from '../src/services/games.js';
import { extractBuild, detectImageType } from '../src/services/uploads.js';
import { writeZipFromDir } from '../src/services/zip-writer.js';
import { createLogger } from '../src/log.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'games-dist');
const MAX_BUILD_BYTES = 300 * 1024 * 1024;

const MAX_MEDIA_BYTES = 12 * 1024 * 1024;

/** Copia una captura (PNG/JPG/WebP) o un tráiler (MP4) a data/media con nombre por hash. */
function copyMedia(src, mediaDir) {
  const buf = fs.readFileSync(src);
  if (buf.length > MAX_MEDIA_BYTES) throw new Error(`${path.basename(src)}: pesa más de 12 MB`);
  let ext = detectImageType(buf);
  if (!ext && buf.length > 12 && buf.toString('latin1', 4, 8) === 'ftyp') ext = 'mp4';
  if (!ext) throw new Error(`${path.basename(src)}: tiene que ser PNG, JPG, WebP o MP4`);
  const name = `${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32)}.${ext}`;
  fs.writeFileSync(path.join(mediaDir, name), buf);
  return name;
}

const dirSize = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((e) => e.isFile()).reduce((n, e) => n + fs.statSync(path.join(e.parentPath, e.name)).size, 0);

async function main() {
  const catalog = JSON.parse(fs.readFileSync(path.join(DIST, 'catalog.json'), 'utf8'));
  const dataDir = resolveDataDir(process.env);
  const paths = dataPaths(dataDir);
  if (fs.existsSync(paths.db)) throw new Error(`${paths.db} ya existe: build-catalog solo crea datos desde cero`);
  for (const d of [paths.games, paths.covers, paths.downloads, paths.tmp, paths.media]) fs.mkdirSync(d, { recursive: true });
  const db = openDb(paths.db);
  const games = createGameService({ db, config: { paths, cacheTtlMs: 0 }, logger: createLogger({ level: 'warn' }) });
  try {
    for (const [i, g] of catalog.entries()) {
      const file = (name) => path.join(DIST, path.basename(name));
      const id = crypto.createHash('sha256').update(slugify(g.title)).digest('hex').slice(0, 16);
      const buildDir = path.join(paths.games, id, 'vcatalog');
      fs.mkdirSync(path.dirname(buildDir), { recursive: true });
      // «external»: el juego vive en otra dirección https y aquí solo tiene su ficha (webMb es lo que se descarga al jugar).
      if (g.external) {
        if (!/^https:\/\//.test(g.external)) throw new Error(`${g.title}: external tiene que ser una dirección https`);
      } else await extractBuild(file(g.zip), buildDir, { maxTotalBytes: MAX_BUILD_BYTES });

      let coverFile = null;
      if (g.cover) {
        const buf = fs.readFileSync(file(g.cover));
        const type = detectImageType(buf);
        if (!type) throw new Error(`${g.cover}: la portada no es PNG, JPG ni WebP`);
        coverFile = `${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32)}.${type}`;
        fs.writeFileSync(path.join(paths.covers, coverFile), buf);
      }

      const webZipFile = g.external || g.onlineOnly ? null : `${id}${'0'.repeat(16)}.zip`;
      const webZipSize = webZipFile ? (await writeZipFromDir(buildDir, path.join(paths.downloads, webZipFile))).size : null;

      // Descarga aparte (por ejemplo, la versión de escritorio): un ZIP de games-dist que se ofrece en lugar del de la versión web.
      let downloadFile = null, downloadSize = null;
      if (g.download) {
        const buf = fs.readFileSync(file(g.download));
        if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error(`${g.download}: la descarga aparte tiene que ser un ZIP`);
        downloadFile = `${id}${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16)}.zip`;
        fs.writeFileSync(path.join(paths.downloads, downloadFile), buf);
        downloadSize = buf.length;
      }
      const file2 = (name) => path.join(DIST, path.basename(String(name)));
      const meta = {
        genres: Array.isArray(g.genres) ? g.genres : [],
        shots: (Array.isArray(g.screenshots) ? g.screenshots : []).map((s) => copyMedia(file2(s), paths.media)),
        trailer: g.trailer ? copyMedia(file2(g.trailer), paths.media) : null,
        hero: g.hero ? copyMedia(file2(g.hero), paths.media) : null,
        changelog: Array.isArray(g.changelog) ? g.changelog : [],
        tone: g.tone ?? null,
        controls: Array.isArray(g.controls) ? g.controls : [],
        external: g.external ?? null,
        onlineOnly: Boolean(g.onlineOnly),
        requires: g.requires ?? '',
        saves: g.saves ?? null,
      };
      games.insertPrepared({
        meta,
        id, title: g.title, tagline: g.tagline ?? '', description: g.description ?? '', coverFile,
        buildDir: `${id}/vcatalog`, downloadFile, downloadSize, webZipFile, webZipSize, webSize: g.external ? Math.round((Number(g.webMb) || 0) * 1024 * 1024) : dirSize(buildDir),
        status: g.status === 'hidden' ? 'hidden' : 'published', featured: Boolean(g.featured),
        // Newest first on the shelf follows the catalogue order: the first entry is the newest.
        createdAt: Date.now() - i * 1000,
      });
      process.stdout.write(`Añadido «${g.title}»\n`);
    }
    // Juegos en desarrollo (/proximamente): games-dist/proximamente.json, opcional.
    const upFile = path.join(DIST, 'proximamente.json');
    if (fs.existsSync(upFile)) {
      const list = JSON.parse(fs.readFileSync(upFile, 'utf8'));
      games.setUpcoming((Array.isArray(list) ? list : []).map((u) => ({ ...u, image: u.image ? copyMedia(path.join(DIST, path.basename(u.image)), paths.media) : null })));
    }
  } finally {
    db.close();
  }
}

main().catch((err) => { process.stderr.write(`Error: ${err.message}\n`); process.exit(1); });
