import { html, safeUrl } from './_html.js';
import { icon } from './icons.js';

function hash(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

// Admin thumbnails without art keep one of four flat inks.
const INKS = ['sun', 'brick', 'cobalt', 'fern'];
export const labelInk = (id) => INKS[hash(id) % INKS.length];

// The light each game throws on the page (see «Tonos» in parolo.css). Games without one get a stable pick from their id.
const TONES = ['pitch', 'amethyst', 'sky', 'ember'];
export const toneOf = (game) => (TONES.includes(game?.tone) ? game.tone : TONES[hash(game?.id ?? '') % TONES.length]);

export function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb < 10 ? mb.toFixed(1).replace('.', ',') : Math.round(mb)} MB`;
}

export function formatDate(value, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('es-ES', opts).format(d);
}

/** Without cover art we print the first letter of the title (skipping a "Demo:" prefix). */
export function monogram(title) {
  const clean = String(title).replace(/^demo:\s*/i, '');
  return [...clean.trim()][0] ?? '?';
}

export const gameHref = (game) => `/juegos/${encodeURIComponent(game.slug)}`;

/** «4,5» with a Spanish decimal comma. */
export const formatAvg = (n) => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');

/** Small read-only star rating, e.g. ★ 4,5 (12 votos). */
export function ratingChip(rating, { compact = false } = {}) {
  if (!rating || !rating.count) return '';
  const votes = `${rating.count} ${rating.count === 1 ? 'voto' : 'votos'}`;
  return html`<span class="rating-chip" role="img" aria-label="${formatAvg(rating.avg)} de 5 estrellas, ${votes}"><span class="rating-star" aria-hidden="true">★</span>${formatAvg(rating.avg)}${compact ? '' : html` <small>${votes}</small>`}</span>`;
}

export function coverArt(game, { eager = false, className = '' } = {}) {
  return game.coverUrl
    ? html`<img class="${className}" src="${safeUrl(game.coverUrl)}" alt="" width="900" height="1200" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} decoding="async">`
    : html`<span class="noart ${className}" aria-hidden="true">${monogram(game.title)}</span>`;
}

const POSTER_TITLE = {
  h2: (t) => html`<h2 class="poster-title">${t}</h2>`,
  h3: (t) => html`<h3 class="poster-title">${t}</h3>`,
};

/** One game on the shelf: a 3:4 poster (the link to its page) standing on a strip with its size and quick actions. */
export function cartridge(game, { eager = false, headingLevel = 3, rating = null } = {}) {
  const genres = game.genres || [];
  const href = gameHref(game);
  const size = formatSize(game.webSize);
  return html`<li class="cart-slot" data-slug="${game.slug}" data-title="${String(game.title).toLowerCase()}" data-genres="${genres.join('|')}"${game.hasSeparateDownload ? html` data-desktop="1"` : ''}>
  <article class="cart tone-${toneOf(game)}">
    ${game.recentlyUpdated ? html`<span class="cart-badge">Actualizado</span>` : ''}
    <a class="poster" href="${href}" data-cart="${game.id}" data-tilt>
      <span class="poster-art">${coverArt(game, { eager })}</span>
      <span class="poster-sheen" aria-hidden="true"></span>
      <span class="poster-info">
        ${(POSTER_TITLE[headingLevel === 2 ? 'h2' : 'h3'])(game.title)}
        ${game.tagline ? html`<span class="poster-tag">${game.tagline}</span>` : ''}
        ${(genres.length || rating?.count) ? html`<span class="poster-meta">${genres.slice(0, 2).map((g) => html`<span class="genre">${g}</span>`)}${ratingChip(rating, { compact: true })}</span>` : ''}
      </span>
    </a>
    <div class="cart-edge">
      <a class="edge-play" href="${href}#jugar">${icon('play')}<span>Jugar</span><span class="visually-hidden"> a ${game.title}</span></a>
      ${size ? html`<span class="edge-size"><span class="visually-hidden">Pesa </span>${size}</span>` : ''}
      ${(game.hasDownload || (game.webSize && !game.externalUrl)) ? html`<a class="edge-btn" href="${href}/descargar" download aria-label="Descargar ${game.title}${game.hasSeparateDownload ? ' para escritorio' : ''}" title="${game.hasSeparateDownload ? 'Descargar versión de escritorio' : 'Descargar'}">${icon('download')}</a>` : ''}
      <a class="edge-btn" href="${href}" data-sheet-open="ficha-${game.id}" aria-label="Detalles de ${game.title}" title="Detalles y controles">${icon('info')}</a>
    </div>
  </article>
</li>`;
}

/** Key caps and what they do. */
export function controlsList(controls) {
  return html`<dl class="keys">${controls.map((c) => html`<div class="keys-row"><dt>${c.keys.map((k) => html`<kbd>${k}</kbd>`)}</dt><dd>${c.action}</dd></div>`)}</dl>`;
}

/** Quick look: the same facts as the game page in a dialog. Closed dialogs never load their images (lazy + display:none). */
export function gameSheet(game) {
  const href = gameHref(game);
  const id = `ficha-${game.id}`;
  const [first] = String(game.description || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const size = formatSize(game.webSize);
  const dl = formatSize(game.downloadSize || game.webSize);
  return html`<dialog class="sheet tone-${toneOf(game)}" id="${id}" aria-labelledby="${id}-t" data-sheet>
  <div class="sheet-in">
    <div class="sheet-art">${coverArt(game)}</div>
    <div class="sheet-body">
      <h2 class="sheet-title" id="${id}-t">${game.title}</h2>
      ${(first || game.tagline) ? html`<p class="sheet-lede">${first || game.tagline}</p>` : ''}
      <dl class="specs">
        ${size ? html`<div><dt>Para jugar</dt><dd>${size}</dd></div>` : ''}
        ${game.hasSeparateDownload ? html`<div><dt>Escritorio</dt><dd>${dl}</dd></div>` : ''}
        ${game.lastUpdate ? html`<div><dt>Última versión</dt><dd>${formatDate(`${game.lastUpdate}T12:00:00Z`, { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>` : ''}
      </dl>
      ${game.controls?.length ? html`<h3 class="sheet-h">Controles</h3>${controlsList(game.controls)}` : ''}
      ${game.shots?.length ? html`<h3 class="sheet-h">Capturas</h3>
      <ul class="sheet-shots" role="list">${game.shots.slice(0, 4).map((s) => html`<li><img src="${safeUrl(s)}" alt="" width="1280" height="720" loading="lazy" decoding="async"></li>`)}</ul>` : ''}
    </div>
    <div class="sheet-foot">
      <a class="btn btn-tone" href="${href}#jugar">${icon('play')}Jugar ahora</a>
      ${game.externalUrl && !game.hasDownload ? '' : html`<a class="btn btn-glass" href="${href}/descargar" download>${icon('download')}Descargar</a>`}
      <a class="textlink sheet-more" href="${href}">Ver la ficha completa</a>
    </div>
    <button class="sheet-close" type="button" aria-label="Cerrar" data-sheet-close>${icon('close')}</button>
  </div>
</dialog>`;
}

export function shelf(games, { eagerCount = 0, headingLevel = 3, ratings = {} } = {}) {
  return html`<ul class="shelf" role="list" data-shelf>
  ${games.map((g, i) => cartridge(g, { eager: i < eagerCount, headingLevel, rating: ratings[g.id] }))}
</ul>
${games.map((g) => gameSheet(g))}`;
}

export function emptyShelf({ admin = false } = {}) {
  return html`<div class="empty">
  <div class="empty-slot" aria-hidden="true"><span></span></div>
  <div class="empty-copy">
    <h2 class="empty-title">La estantería está vacía</h2>
    <p>${admin
      ? 'Sube tu primer juego y aparecerá aquí como un cartucho nuevo.'
      : 'Todavía no hay juegos publicados. Vuelve pronto.'}</p>
  </div>
</div>`;
}
