import { html, safeUrl } from './_html.js';
import { layout } from './layout.js';
import { icon } from './icons.js';
import { shelf, emptyShelf, label, formatSize, formatDate, ratingChip, formatAvg } from './cartridge.js';
import { FEEDBACK_KINDS } from '../services/community.js';

/** GET / — the console boots: parolo wordmark on the screen, «Entrar» as the A button. */
export function renderSplash({ featured = null, latest = [], assetVersion, csp } = {}) {
  const newest = dedupe([featured, ...latest]).slice(0, 6);
  const [lead, ...rest] = newest;
  const body = html`<main id="main">
  <section class="vault" aria-labelledby="boot-title" data-vault>
    <div class="vault-wall" aria-hidden="true"></div>
    <div class="iris" data-boot>
      <span class="iris-glow" aria-hidden="true"></span>
      <div class="iris-bezel" aria-hidden="true">
        <span class="iris-ticks"></span>
        <span class="iris-led"></span>
        <span class="iris-screw s1"></span><span class="iris-screw s2"></span><span class="iris-screw s3"></span><span class="iris-screw s4"></span>
        <svg class="iris-type" viewBox="0 0 400 400">
          <defs>
            <path id="arc-top" d="M 66 200 A 134 134 0 0 1 200 66"/>
            <path id="arc-right" d="M 200 66 A 134 134 0 0 1 200 334"/>
            <path id="arc-bot" d="M 58 200 A 142 142 0 0 0 342 200"/>
          </defs>
          <text><textPath href="#arc-top" startOffset="58%" text-anchor="middle">SYS.01.00 // READY</textPath></text>
          <text><textPath href="#arc-right" startOffset="50%" text-anchor="middle">OPTICAL APERTURE // OPEN</textPath></text>
          <text><textPath href="#arc-bot" startOffset="50%" text-anchor="middle">INITIALIZING BOOT SEQUENCE</textPath></text>
        </svg>
      </div>
      <div class="iris-aperture">
        <div class="iris-core" aria-hidden="true"><span class="iris-flare"></span></div>
        <h1 class="iris-logo" id="boot-title" data-logo><span class="iris-parolo">parolo</span><span class="iris-games">games</span></h1>
        <div class="iris-blades" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
      </div>
    </div>
    <div class="vault-dock">
      <a class="pill pill-violet pill-xl" href="/juegos" data-enter>Entrar</a>
      <p class="hint" aria-hidden="true">o pulsa <kbd>Intro</kbd></p>
    </div>
    <p class="vault-note">${lead
      ? html`Último cartucho: <a href="/juegos/${encodeURIComponent(lead.slug)}">${lead.title}</a>`
      : 'Los primeros juegos llegan pronto.'}</p>
  </section>

  <section class="intro" aria-labelledby="intro-title">
    <h2 class="section-title section-title-center" id="intro-title">Juegos hechos para jugar ya</h2>
    <p class="intro-copy">parologames es la estantería de mis juegos. Cada uno se juega aquí mismo, en el navegador, sin instalar nada ni crear cuentas. Si te gusta, te lo llevas: todos se pueden descargar.</p>
    <p class="intro-actions"><a class="btn btn-action btn-lg" href="/juegos">${icon('play')}Ver los juegos</a></p>
  </section>

  ${lead
    ? html`<section class="arrivals" aria-labelledby="arrivals-title">
    <div class="arrivals-backdrop" aria-hidden="true">
      ${lead.coverUrl ? html`<img src="${safeUrl(lead.coverUrl)}" alt="" loading="lazy" decoding="async">` : html`<span class="arrivals-pattern"></span>`}
    </div>
    <h2 class="section-title section-title-center section-title-light" id="arrivals-title">Recién llegados</h2>
    <ol class="arrivals-list" role="list">
      ${newest.slice(0, 3).map((g, i) => arrivalCard(g, i))}
    </ol>
  </section>`
    : html`<section class="page">${emptyShelf()}</section>`}

  ${rest.length > 2
    ? html`<section class="page carta" aria-labelledby="carta-title">
    <h2 class="section-title section-title-center" id="carta-title">También en la estantería</h2>
    <ul class="carta-list" role="list">
      ${rest.slice(2).map((g) => html`<li class="carta-row">
        <a class="carta-link" href="/juegos/${encodeURIComponent(g.slug)}">
          <span class="carta-name">${g.title}</span>
          <span class="carta-size">${formatSize(g.downloadSize || g.webSize)}</span>
        </a>
        ${g.tagline ? html`<p class="carta-desc">${g.tagline}</p>` : ''}
      </li>`)}
    </ul>
    <p class="intro-actions"><a class="textlink" href="/juegos">Ver la estantería completa ${icon('right')}</a></p>
  </section>`
    : ''}
</main>`;
  return layout({
    title: '',
    description: 'parologames: juegos para jugar gratis en el navegador o descargar.',
    variant: 'splash',
    scripts: ['site.js'],
    assetVersion,
    csp,
    body,
  }).toString();
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((g) => g && !seen.has(g.id) && seen.add(g.id));
}

/** One "featured dish": a printed card floating over the fixed backdrop, offset left/right in turn. */
function arrivalCard(game, i) {
  const href = `/juegos/${encodeURIComponent(game.slug)}`;
  const size = formatSize(game.webSize);
  return html`<li class="arrival${i % 2 ? ' arrival-right' : ''}">
  <a class="arrival-art" href="${href}" tabindex="-1" aria-hidden="true">${label(game)}</a>
  <div class="arrival-body">
    <h3 class="arrival-title"><a href="${href}">${game.title}</a></h3>
    ${game.tagline ? html`<p class="arrival-tag">${game.tagline}</p>` : ''}
    <div class="arrival-foot">
      <span class="arrival-size">${size ? html`${size}<small> para jugar</small>` : 'Gratis'}</span>
      <a class="btn btn-action" href="${href}">${icon('play')}Jugar</a>
    </div>
  </div>
</li>`;
}

/** GET /juegos — the full shelf, newest first, paginated. */
export function renderCatalog({ games = [], page = 1, totalPages = 1, total, ratings = {}, upcomingCount = 0, assetVersion, csp } = {}) {
  const count = Number.isFinite(total) ? total : games.length;
  const featured = page === 1 ? games.find((g) => g.featured) : null;
  const body = html`<main id="main" class="page page-catalog${featured ? ' has-feature' : ''}">
  ${featured ? featureSlot(featured, games) : ''}
  <section class="shelf-sec" aria-labelledby="shelf-title">
    <header class="shelf-head">
      <div>
        <p class="shelf-kicker">${featured ? 'Toda la estantería' : 'Catálogo'}</p>
        <h1 class="shelf-h" id="shelf-title">Juegos</h1>
        <p class="page-sub">Juega en el navegador o descarga la versión de escritorio.</p>
      </div>
      <p class="count-pill"><span class="count-num">${String(count).padStart(2, '0')}</span> ${count === 1 ? 'juego' : 'juegos'}</p>
    </header>
    ${games.length > 1 ? filterBar(games) : ''}
    ${games.length ? shelf(games, { eagerCount: 5, headingLevel: 2, ratings }) : emptyShelf()}
    <p class="filter-empty" data-filter-empty hidden>Ningún juego encaja con esa búsqueda. <button class="textlink" type="button" data-filter-reset>Ver todos</button></p>
    ${totalPages > 1 ? pager(page, totalPages) : ''}
    ${upcomingCount ? html`<p class="shelf-more"><a class="textlink" href="/proximamente">Ver lo que viene: ${upcomingCount} ${upcomingCount === 1 ? 'juego' : 'juegos'} en desarrollo ${icon('right')}</a></p>` : ''}
  </section>
</main>`;
  return layout({
    title: page > 1 ? `Juegos, página ${page}` : 'Juegos',
    active: 'juegos',
    description: 'Todos los juegos de parologames, para jugar en el navegador o descargar.',
    scripts: ['site.js'],
    assetVersion,
    csp,
    body,
  }).toString();
}

/** Genre and platform chips. Hidden until site.js wires them (the shelf shows everything without JS). */
function filterBar(games) {
  const count = new Map();
  for (const g of games) for (const x of g.genres || []) count.set(x, (count.get(x) || 0) + 1);
  const genres = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || a.localeCompare(b, 'es'));
  const desktop = games.some((g) => g.hasSeparateDownload);
  if (!genres.length && !desktop) return '';
  return html`<div class="filters" role="group" aria-label="Filtrar la estantería" data-filters hidden>
  <button class="chip is-on" type="button" aria-pressed="true" data-filter="">Todos</button>
  ${genres.map((g) => html`<button class="chip" type="button" aria-pressed="false" data-filter="g:${g}">${g}</button>`)}
  <span class="chip-sep" aria-hidden="true"></span>
  <button class="chip" type="button" aria-pressed="false" data-filter="web">En el navegador</button>
  ${desktop ? html`<button class="chip" type="button" aria-pressed="false" data-filter="desktop">Versión de escritorio</button>` : ''}
</div>`;
}

// First sentence of the description, for the hero's subtext.
function lede(text) {
  const t = String(text || '').trim().split(/\n+/)[0] || '';
  const m = t.match(/^.{20,220}?[.!?](\s|$)/);
  return (m ? m[0] : t.slice(0, 200)).trim();
}

function heroData(game) {
  const href = `/juegos/${encodeURIComponent(game.slug)}`;
  const canDl = !!(game.hasDownload || game.webSize);
  return {
    href,
    canDl,
    dlLabel: game.hasSeparateDownload ? 'Descargar versión de escritorio' : 'Descargar',
    sub: lede(game.description) || game.tagline || '',
    bg: game.heroShot ? safeUrl(game.heroShot) : '',
    genres: (game.genres || []).slice(0, 3),
  };
}

const firstLetter = (t) => [...String(t).trim()][0] ?? '?';

/** The featured game, full bleed: its art as a panoramic backdrop, the copy on the left, the boxed game floating on the right
 *  and a compact switcher (with an auto-advance progress bar) at the bottom right. */
function featureSlot(game, games = []) {
  const d = heroData(game);
  const picks = [game, ...games.filter((g) => g.id !== game.id)].slice(0, 4);
  return html`<section class="feature" aria-labelledby="feature-title" data-hero>
  <div class="hero-bg" aria-hidden="true">
    ${d.bg ? html`<img class="hero-bg-img" src="${d.bg}" alt="" width="1280" height="720" fetchpriority="high" decoding="async" data-hero-bg>` : html`<img class="hero-bg-img" alt="" hidden data-hero-bg>`}
    <video class="hero-bg-video" muted loop playsinline preload="none" data-hero-video${game.trailer ? html` data-src="${safeUrl(game.trailer)}"` : ''}></video>
  </div>
  <div class="hero-inner">
    <div class="hero-copy">
      <p class="hero-badge"><span class="hero-badge-dot" aria-hidden="true"></span>Juego destacado</p>
      <h2 class="hero-title" id="feature-title" data-hero-title>${game.title}</h2>
      <p class="hero-genres" data-hero-genres${d.genres.length ? '' : html` hidden`}>${d.genres.map((g) => html`<span class="hero-genre">${g}</span>`)}</p>
      <p class="hero-sub" data-hero-sub${d.sub ? '' : html` hidden`}>${d.sub}</p>
      <p class="hero-actions">
        <a class="pill pill-accent" href="${d.href}" data-hero-play>${icon('play')}Jugar ahora</a>
        ${d.canDl ? html`<a class="pill pill-glass" href="${d.href}/descargar" download data-hero-dl>${icon('download')}<span>${d.dlLabel}</span></a>` : ''}
      </p>
    </div>
    <div class="hero-box" aria-hidden="true" data-hero-cart>
      <div class="hero-box-case">
        ${game.coverUrl
          ? html`<img src="${safeUrl(game.coverUrl)}" alt="" width="600" height="800" decoding="async" data-hero-img>`
          : html`<span class="hero-box-mono">${firstLetter(game.title)}</span>`}
      </div>
    </div>
  </div>
  ${picks.length > 1
    ? html`<div class="hero-switch" role="group" aria-label="Cambiar de juego destacado">
    <ul class="hero-cards" role="list">
      ${picks.map((g, i) => {
        const x = heroData(g);
        return html`<li><a class="hero-card${i === 0 ? ' is-on' : ''}" href="${x.href}"${i === 0 ? html` aria-current="true"` : ''}
          data-pick data-title="${g.title}" data-sub="${x.sub}" data-href="${x.href}" data-cover="${g.coverUrl ? safeUrl(g.coverUrl) : ''}" data-dl="${x.canDl ? x.dlLabel : ''}" data-trailer="${g.trailer ? safeUrl(g.trailer) : ''}" data-bg="${x.bg}" data-genres="${x.genres.join('|')}">
          <span class="hero-card-art">${g.coverUrl ? html`<img src="${safeUrl(g.coverUrl)}" alt="" width="60" height="80" decoding="async">` : firstLetter(g.title)}</span>
          <span class="hero-card-text"><span class="hero-card-title">${g.title}</span><span class="hero-card-genre">${x.genres[0] || 'Juego'}</span></span>
          <span class="hero-card-bar" aria-hidden="true"><span></span></span>
        </a></li>`;
      })}
    </ul>
  </div>`
    : ''}
</section>`;
}

function pager(page, totalPages) {
  const link = (p) => (p === 1 ? '/juegos' : `/juegos?pagina=${p}`);
  return html`<nav class="pager" aria-label="Páginas">
  ${page > 1
    ? html`<a class="btn" href="${link(page - 1)}" rel="prev">${icon('left')}Anterior</a>`
    : html`<span class="btn is-disabled" aria-disabled="true">${icon('left')}Anterior</span>`}
  <span class="pager-pos">Página ${page} de ${totalPages}</span>
  ${page < totalPages
    ? html`<a class="btn" href="${link(page + 1)}" rel="next">Siguiente${icon('right')}</a>`
    : html`<span class="btn is-disabled" aria-disabled="true">Siguiente${icon('right')}</span>`}
</nav>`;
}

/** GET /juegos/:slug — the cartridge goes into the console. */
export function renderGame({ game, playUrl, rating = { avg: 0, count: 0 }, siteOrigin = '', assetVersion, csp } = {}) {
  const dl = `/juegos/${encodeURIComponent(game.slug)}/descargar`;
  const size = formatSize(game.downloadSize || game.webSize);
  const paragraphs = String(game.description || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const body = html`<main id="main" class="page game">
  <a class="textlink back" href="/juegos">${icon('back')}Volver a la estantería</a>
  <header class="game-head">
    <div>
      ${(game.recentlyUpdated || rating.count || game.genres?.length) ? html`<p class="game-kicker">
        ${game.recentlyUpdated ? html`<a class="cart-badge cart-badge-inline" href="#novedades">Actualizado</a>` : ''}
        ${(game.genres || []).map((g) => html`<span class="genre">${g}</span>`)}
        ${ratingChip(rating)}
      </p>` : ''}
      <h1 class="display display-game">${game.title}</h1>
      ${game.tagline ? html`<p class="page-sub">${game.tagline}</p>` : ''}
    </div>
    <div class="game-head-actions">
      <button class="pill pill-glass" type="button" data-share data-share-title="${game.title}" data-share-text="${game.tagline || ''}" hidden>${icon('share')}<span>Compartir</span></button>
      <span class="share-status" role="status" aria-live="polite" data-share-status></span>
    </div>
  </header>

  <section class="player" aria-label="Jugar a ${game.title}">
    <div class="bezel bezel-game" data-player>
      <p class="bezel-print" aria-hidden="true"><span class="led" data-led></span><span class="bezel-line"></span>PAROLO<span class="bezel-line"></span></p>
      <div class="screen screen-game" data-screen>
        <div class="screen-off" data-off>
          ${game.coverUrl ? html`<img class="screen-cover" src="${safeUrl(game.coverUrl)}" alt="" width="600" height="800" fetchpriority="high" decoding="async">` : ''}
          ${game.trailer ? html`<video class="screen-trailer" src="${safeUrl(game.trailer)}" ${game.shots?.[0] ? html`poster="${safeUrl(game.shots[0])}"` : ''} muted loop playsinline autoplay preload="metadata" aria-hidden="true" data-trailer></video>` : ''}
          <a class="abtn abtn-lg" href="${safeUrl(playUrl)}" target="_blank" rel="noopener" data-play="${safeUrl(playUrl)}" data-title="${game.title}">
            <span class="abtn-cap" aria-hidden="true">${icon('play')}</span>
            <span class="abtn-label">Jugar</span>
          </a>
          <p class="screen-note" data-note>Se carga al pulsar Jugar${game.webSize ? ` · ${formatSize(game.webSize)}` : ''}</p>
        </div>
      </div>
      <div class="dock" role="toolbar" aria-label="Controles del juego" data-dock>
        <button class="dock-btn" type="button" data-restart hidden>${icon('restart')}<span>Reiniciar</span></button>
        <button class="dock-btn" type="button" data-help aria-expanded="false" aria-controls="dock-help">${icon('keys')}<span>Controles</span></button>
        <button class="dock-btn" type="button" data-fullscreen hidden>${icon('fullscreen')}<span>Pantalla completa</span></button>
      </div>
      <div class="dock-help" id="dock-help" data-help-panel hidden>
        <p class="dock-help-title">Cómo se juega</p>
        <ul>
          <li>Haz clic dentro del juego para que reciba el teclado.</li>
          <li>Casi todos se mueven con <kbd>WASD</kbd> o las flechas; mira la pantalla de inicio de cada juego.</li>
          <li>En pantalla completa, mantén pulsado <kbd>Esc</kbd> para salir.</li>
          <li>Tu partida se guarda en este navegador.</li>
        </ul>
      </div>
    </div>
    <div class="player-bar">
      <p class="player-meta">${[game.hasSeparateDownload ? 'Versión web y de escritorio' : 'Versión web', game.webSize ? `${formatSize(game.webSize)} para jugar` : '', game.lastUpdate ? `Última versión: ${formatDate(`${game.lastUpdate}T12:00:00Z`)}` : (game.updatedAt ? `Actualizado el ${formatDate(game.updatedAt)}` : '')].filter(Boolean).join(' · ')}</p>
      <span class="player-status" role="status" aria-live="polite" data-status></span>
      <a class="pill pill-violet" href="${dl}" download>${icon('download')}${game.hasSeparateDownload ? 'Descargar versión de escritorio' : 'Descargar'}${size ? html` <span class="btn-meta">${size}</span>` : ''}</a>
    </div>
  </section>

  <section class="game-info" aria-label="Sobre el juego">
    <div class="game-cart" data-cart-target="${game.id}">
      <span class="cart-grip" aria-hidden="true"></span>
      ${label(game, { large: true })}
      <span class="cart-foot" aria-hidden="true">parolo</span>
    </div>
    <div class="game-copy">
      ${paragraphs.length ? paragraphs.map((p) => html`<p>${p}</p>`) : html`<p class="muted">Este juego todavía no tiene descripción.</p>`}
      <dl class="facts">
        <div><dt>Se juega en</dt><dd>El navegador, sin instalar nada</dd></div>
        <div><dt>Descarga</dt><dd>${game.hasDownload ? 'Versión para descargar' : 'Versión web en ZIP'}${size ? ` · ${size}` : ''}</dd></div>
        ${game.lastUpdate ? html`<div><dt>Última versión</dt><dd><time datetime="${game.lastUpdate}">${formatDate(`${game.lastUpdate}T12:00:00Z`)}</time></dd></div>` : ''}
      </dl>
    </div>
  </section>

  ${game.shots?.length ? gallery(game) : ''}

  <div class="game-columns">
    ${game.changelog?.length ? changelog(game) : ''}
    ${ratingPanel(game, rating)}
  </div>

  <aside class="buzon-cta" aria-label="Buzón">
    <span class="buzon-cta-icon" aria-hidden="true">${icon('mail')}</span>
    <p><strong>¿Has encontrado un fallo o se te ocurre algo?</strong> Cuéntamelo en el buzón; no hace falta cuenta.</p>
    <a class="pill pill-glass" href="/buzon?juego=${encodeURIComponent(game.slug)}">Escribir al buzón</a>
  </aside>
</main>`;
  const ogImage = game.shots?.[0] || game.coverUrl;
  return layout({
    title: game.title,
    description: game.tagline || `Juega a ${game.title} en parologames.`,
    image: siteOrigin && ogImage ? `${siteOrigin}${ogImage}` : '',
    url: siteOrigin ? `${siteOrigin}/juegos/${encodeURIComponent(game.slug)}` : '',
    active: 'juegos',
    scripts: ['site.js', 'player.js'],
    assetVersion,
    csp,
    body,
  }).toString();
}

/** Screenshot strip; each thumbnail links to the full image, and site.js opens it in a lightbox instead. */
function gallery(game) {
  return html`<section class="gallery" aria-labelledby="gallery-title">
  <h2 class="section-title" id="gallery-title">Capturas</h2>
  <ul class="gallery-list" role="list" data-gallery>
    ${game.shots.map((s, i) => html`<li><a class="shot" href="${safeUrl(s)}" data-shot="${i}" aria-label="Captura ${i + 1} de ${game.shots.length}, ampliar">
      <img src="${safeUrl(s)}" alt="" width="1280" height="720" loading="lazy" decoding="async">
    </a></li>`)}
  </ul>
  <dialog class="lightbox" aria-label="Capturas de ${game.title}" data-lightbox>
    <img class="lightbox-img" alt="" data-lightbox-img>
    <p class="lightbox-count" data-lightbox-count></p>
    <button class="lightbox-btn lightbox-close" type="button" aria-label="Cerrar" data-lightbox-close>${icon('close')}</button>
    ${game.shots.length > 1 ? html`<button class="lightbox-btn lightbox-prev" type="button" aria-label="Anterior" data-lightbox-prev>${icon('left')}</button>
    <button class="lightbox-btn lightbox-next" type="button" aria-label="Siguiente" data-lightbox-next>${icon('right')}</button>` : ''}
  </dialog>
</section>`;
}

/** Release notes, newest first: the three latest open, the rest folded. */
function changelog(game) {
  const entry = (e) => html`<li class="log-entry">
    <p class="log-date"><time datetime="${e.date}">${formatDate(`${e.date}T12:00:00Z`)}</time></p>
    ${e.title ? html`<h3 class="log-title">${e.title}</h3>` : ''}
    <ul class="log-items">${e.items.map((i) => html`<li>${i}</li>`)}</ul>
  </li>`;
  const [first, rest] = [game.changelog.slice(0, 3), game.changelog.slice(3)];
  return html`<section class="changelog" id="novedades" aria-labelledby="log-title">
  <h2 class="section-title" id="log-title">Novedades</h2>
  <ol class="log" role="list">${first.map(entry)}</ol>
  ${rest.length ? html`<details class="log-more"><summary>Ver ${rest.length} ${rest.length === 1 ? 'versión anterior' : 'versiones anteriores'}</summary><ol class="log" role="list">${rest.map(entry)}</ol></details>` : ''}
</section>`;
}

/** Average plus the visitor's own vote (the stars appear with JS; one vote per browser, changeable). */
function ratingPanel(game, rating) {
  return html`<section class="rate" aria-labelledby="rate-title" data-rate="${game.slug}">
  <h2 class="section-title" id="rate-title">Valoraciones</h2>
  <div class="rate-summary">
    <p class="rate-avg" data-rate-avg>${rating.count ? formatAvg(rating.avg) : '–'}</p>
    <div>
      <p class="rate-stars" aria-hidden="true" data-rate-bar>${[1, 2, 3, 4, 5].map((n) => html`<span class="${rating.count && rating.avg >= n - 0.25 ? 'on' : ''}">★</span>`)}</p>
      <p class="rate-count" data-rate-count>${rating.count ? `${rating.count} ${rating.count === 1 ? 'voto' : 'votos'}` : 'Todavía no hay votos.'}</p>
    </div>
  </div>
  <div class="rate-mine" data-rate-mine hidden>
    <p class="rate-label" id="rate-mine-label">Tu valoración</p>
    <div class="rate-input" role="radiogroup" aria-labelledby="rate-mine-label">
      ${[1, 2, 3, 4, 5].map((n) => html`<button class="rate-btn" type="button" role="radio" aria-checked="false" aria-label="${n} ${n === 1 ? 'estrella' : 'estrellas'}" data-stars="${n}">★</button>`)}
    </div>
    <p class="rate-status" role="status" aria-live="polite" data-rate-status>Sin cuenta: tu voto se guarda en este navegador y puedes cambiarlo.</p>
  </div>
</section>`;
}

/** GET /proximamente — games in progress. */
export function renderUpcoming({ upcoming = [], assetVersion, csp } = {}) {
  const body = html`<main id="main" class="page">
  <header class="page-head">
    <div>
      <h1 class="display">Próximamente</h1>
      <p class="page-sub">Juegos en los que estoy trabajando. Todavía no se pueden jugar.</p>
    </div>
  </header>
  ${upcoming.length
    ? html`<ul class="upcoming" role="list">${upcoming.map((u) => html`<li class="upcoming-card">
      <div class="upcoming-art">${u.imageUrl ? html`<img src="${safeUrl(u.imageUrl)}" alt="" width="1280" height="720" loading="lazy" decoding="async">` : html`<span class="upcoming-mono" aria-hidden="true">${[...u.title][0] ?? '?'}</span>`}<span class="upcoming-tag">En desarrollo</span></div>
      <div class="upcoming-body">
        <h2 class="upcoming-title">${u.title}</h2>
        ${u.tagline ? html`<p class="upcoming-line">${u.tagline}</p>` : ''}
        ${u.description ? String(u.description).split(/\n{2,}/).map((p) => html`<p>${p}</p>`) : ''}
        ${(u.engine || u.status) ? html`<p class="upcoming-facts">${[u.engine && `Hecho con ${u.engine}`, u.status].filter(Boolean).join(' · ')}</p>` : ''}
      </div>
    </li>`)}</ul>`
    : html`<div class="empty">
    <div class="empty-slot" aria-hidden="true"><span></span></div>
    <div class="empty-copy">
      <h2 class="empty-title">Nada anunciado todavía</h2>
      <p>Cuando haya un juego nuevo en camino aparecerá aquí. Mientras, <a class="textlink" href="/juegos">la estantería</a> tiene cuatro listos para jugar.</p>
    </div>
  </div>`}
</main>`;
  return layout({ title: 'Próximamente', description: 'Los juegos que vienen a parologames.', active: 'proximamente', scripts: ['site.js'], assetVersion, csp, body }).toString();
}

/** GET /buzon — ideas and bug reports, no account. Works without JS (plain form POST). */
export function renderBuzon({ games = [], values = {}, errors = {}, sent = false, assetVersion, csp } = {}) {
  const err = (k) => (errors[k] ? html`<p class="field-error" id="err-${k}">${errors[k]}</p>` : '');
  const body = html`<main id="main" class="page buzon">
  <header class="page-head">
    <div>
      <h1 class="display">Buzón</h1>
      <p class="page-sub">Ideas, fallos o lo que quieras contarme sobre los juegos. Lo leo todo.</p>
    </div>
  </header>
  ${sent ? html`<div class="notice notice-ok" role="status"><span aria-hidden="true">${icon('check')}</span><div><p><strong>Mensaje enviado. ¡Gracias!</strong></p><p>Si dejaste cómo contactarte, puede que te responda.</p><p><a class="textlink" href="/buzon">Escribir otro</a> · <a class="textlink" href="/juegos">Volver a los juegos</a></p></div></div>` : html`
  <form class="buzon-form" method="post" action="/buzon" novalidate>
    ${errors.form ? html`<p class="notice notice-error" role="alert">${errors.form}</p>` : ''}
    <fieldset class="field">
      <legend class="field-label">¿Qué es?</legend>
      <div class="seg">
        ${Object.entries(FEEDBACK_KINDS).map(([k, label]) => html`<label class="seg-opt"><input type="radio" name="tipo" value="${k}"${(values.kind || 'idea') === k ? html` checked` : ''}><span>${label}</span></label>`)}
      </div>
      ${err('kind')}
    </fieldset>
    <div class="field">
      <label class="field-label" for="b-juego">Juego</label>
      <select id="b-juego" name="juego">
        <option value="">La web en general</option>
        ${games.map((g) => html`<option value="${g.slug}"${values.game === g.slug ? html` selected` : ''}>${g.title}</option>`)}
      </select>
    </div>
    <div class="field">
      <label class="field-label" for="b-msg">Mensaje</label>
      <textarea id="b-msg" name="mensaje" rows="7" maxlength="2000" required${errors.message ? html` aria-invalid="true" aria-describedby="err-message"` : ''} placeholder="Por ejemplo: en Blitz Kart, el kart se queda atascado en la curva del volcán…">${values.message || ''}</textarea>
      ${err('message')}
    </div>
    <div class="field">
      <label class="field-label" for="b-contact">Tu nombre o cómo contactarte <span class="muted">(opcional)</span></label>
      <input id="b-contact" name="contacto" maxlength="120" autocomplete="off" value="${values.contact || ''}">
      <p class="field-help">Si quieres que te responda. No lo publico en ningún sitio.</p>
    </div>
    <div class="hp" aria-hidden="true"><label for="b-sitio">No rellenes esto</label><input id="b-sitio" name="sitio" tabindex="-1" autocomplete="off"></div>
    <p class="buzon-actions"><button class="pill pill-violet" type="submit">${icon('mail')}Enviar</button><span class="muted">Solo se guarda lo que escribes aquí.</span></p>
  </form>`}
</main>`;
  return layout({ title: 'Buzón', description: 'Manda ideas o avisa de fallos en los juegos de parologames.', active: 'buzon', scripts: ['site.js'], assetVersion, csp, body }).toString();
}

/** GET /buzon/mensajes — the owner's inbox (behind BUZON_PASSWORD). */
export function renderBuzonInbox({ items = [], titles = {}, failed = false, backend = 'sqlite', assetVersion, csp } = {}) {
  const fmt = (t) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(t));
  const body = html`<main id="main" class="page buzon">
  <header class="page-head">
    <div>
      <h1 class="display">Mensajes del buzón</h1>
      <p class="page-sub">${items.length} ${items.length === 1 ? 'mensaje' : 'mensajes'}, del más nuevo al más antiguo.${backend === 'sqlite' ? ' Guardados en el disco del servidor: en Render gratis se borran al reiniciarse.' : ''}</p>
    </div>
  </header>
  ${failed ? html`<p class="notice notice-error" role="alert">No se han podido leer los mensajes. Prueba otra vez en un rato.</p>` : ''}
  ${items.length ? html`<ol class="inbox" role="list">${items.map((m) => html`<li class="inbox-item">
    <p class="inbox-meta"><span class="inbox-kind kind-${m.kind}">${FEEDBACK_KINDS[m.kind] ?? m.kind}</span>${m.game ? html`<span>${titles[m.game] ?? m.game}</span>` : html`<span>La web</span>`}<time>${fmt(m.at)}</time></p>
    <p class="inbox-msg">${m.message}</p>
    ${m.contact ? html`<p class="inbox-contact">De: ${m.contact}</p>` : ''}
  </li>`)}</ol>` : (failed ? '' : html`<p class="muted">Todavía no ha llegado ningún mensaje.</p>`)}
</main>`;
  return layout({ title: 'Mensajes del buzón', noindex: true, scripts: [], assetVersion, csp, body }).toString();
}

const ERRORS = {
  400: ['Petición no válida', 'Algo en la petición no cuadra. Vuelve atrás e inténtalo de nuevo.'],
  403: ['Acceso denegado', 'No tienes permiso para ver esto. Si la sesión ha caducado, vuelve a entrar.'],
  404: ['Este cartucho no existe', 'La página que buscas no está en la estantería. Puede que el juego se haya retirado o que el enlace esté mal escrito.'],
  413: ['Archivo demasiado grande', 'El archivo supera el tamaño permitido. Reduce su tamaño e inténtalo de nuevo.'],
  429: ['Demasiadas peticiones', 'Has hecho muchas peticiones seguidas. Espera un minuto y vuelve a intentarlo.'],
  500: ['Algo ha fallado', 'Ha ocurrido un error en el servidor. Ya ha quedado registrado; prueba otra vez en unos minutos.'],
  503: ['En mantenimiento', 'La web está ocupada o en mantenimiento. Vuelve a intentarlo en unos minutos.'],
};

/** Any error page. Never receives internal details. */
export function renderError({ status = 500, assetVersion, csp } = {}) {
  const [title, text] = ERRORS[status] ?? ERRORS[status >= 500 ? 500 : 400];
  const body = html`<main id="main" class="page error-page">
  <div class="bezel bezel-error">
    <div class="screen screen-error">
      <p class="error-code" aria-hidden="true">${String(status)}</p>
      <p class="error-glitch" aria-hidden="true">ERROR DE CARTUCHO</p>
    </div>
  </div>
  <div class="error-copy">
    <h1 class="display display-sm">${title}</h1>
    <p>${text}</p>
    <p class="error-actions"><a class="btn btn-action" href="/juegos">Ir a la estantería</a><a class="textlink" href="/">Volver al inicio</a></p>
  </div>
</main>`;
  return layout({ title, scripts: [], noindex: true, assetVersion, csp, body }).toString();
}
