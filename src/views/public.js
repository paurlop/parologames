import { html, safeUrl } from './_html.js';
import { layout } from './layout.js';
import { icon } from './icons.js';
import { irisSvg, barrelSvg, engravingSvg } from './optics.js';
import { shelf, emptyShelf, coverArt, controlsList, toneOf, gameHref, monogram, formatSize, formatDate, ratingChip, formatAvg } from './cartridge.js';
import { FEEDBACK_KINDS } from '../services/community.js';
import { PHASES } from '../services/games.js';

function dedupe(list) {
  const seen = new Set();
  return list.filter((g) => g && !seen.has(g.id) && seen.add(g.id));
}

/** The panoramic art behind the featured game. The boot screen and /juegos draw the very same box, so one opens into the other. */
function scene(game, { live = false } = {}) {
  const src = game?.heroShot ? safeUrl(game.heroShot) : '';
  return html`<div class="scene" aria-hidden="true"${live ? html` data-scene` : ''}>
    ${src ? html`<img class="scene-img is-on" src="${src}" alt="" width="1920" height="1080" fetchpriority="high" decoding="async">` : ''}
  </div>`;
}

/** GET / — the lens: the featured game seen through the aperture; «Entrar» opens it until it fills the screen. */
export function renderSplash({ featured = null, latest = [], siteOrigin = '', verification = '', assetVersion, csp, account } = {}) {
  const newest = dedupe([featured, ...latest]).slice(0, 7);
  const [lead, ...rest] = newest;
  const arrivals = newest.slice(0, 3);
  const others = rest.slice(2);
  const body = html`<main id="main">
  <section class="vault${lead ? ` tone-${toneOf(lead)}` : ''}" aria-labelledby="boot-title" data-vault>
    <div class="vault-axis" aria-hidden="true"></div>
    <div class="vault-glow" aria-hidden="true"></div>
    <div class="vault-lens" aria-hidden="true" data-lens><div class="vault-pan" data-pan>${scene(lead)}<div class="scene-shade" data-shade></div></div></div>
    <div class="optic" data-optic>
      <div class="barrel" aria-hidden="true">
        <span class="barrel-knurl"></span>
        <span class="barrel-ring"></span>
        ${barrelSvg()}
        <span class="barrel-front"></span>
        ${engravingSvg()}
        <span class="barrel-node"></span>
      </div>
      <div class="iris" aria-hidden="true">${irisSvg()}<span class="iris-coat"></span></div>
      <h1 class="iris-logo" id="boot-title" data-logo><span class="iris-parolo">parolo</span> <span class="iris-games">games</span></h1>
    </div>
    <div class="vault-dock" data-dock-enter>
      <a class="btn btn-tone btn-xl" href="/juegos" data-enter>Entrar</a>
      <p class="hint" aria-hidden="true">o pulsa <kbd>Intro</kbd></p>
      <p class="vault-note" data-resume-note>${lead
        ? html`En la lente: <a href="${gameHref(lead)}">${lead.title}</a>`
        : 'Los primeros juegos llegan pronto.'}</p>
    </div>
  </section>

  <section class="wrap intro" aria-labelledby="intro-title">
    <h2 class="display" id="intro-title">Juegos hechos para jugar ya</h2>
    <div class="intro-copy">
      <p>Esta es la estantería de mis juegos. Cada uno se juega aquí mismo, en el navegador, sin instalar nada ni crear cuentas. Si te gusta, te lo llevas: todos se pueden descargar.</p>
      <p><a class="textlink" href="/juegos">Ver la estantería completa</a></p>
    </div>
  </section>

  ${lead
    ? html`<section class="wrap arrivals" aria-labelledby="arrivals-title">
    <h2 class="h-sec" id="arrivals-title">Recién llegados</h2>
    <ol class="arrivals-grid" role="list">${arrivals.map((g) => arrivalCard(g))}</ol>
  </section>`
    : html`<section class="wrap">${emptyShelf()}</section>`}

  ${others.length
    ? html`<section class="wrap spines-sec" aria-labelledby="spines-title">
    <h2 class="h-sec" id="spines-title">También en la estantería</h2>
    <ul class="spines" role="list">${others.map((g) => spine(g))}</ul>
  </section>`
    : ''}
</main>`;
  return layout({
    title: '',
    pageTitle: 'parologames: juegos gratis para jugar en el navegador',
    description: `parologames: juegos gratis para jugar en el navegador o descargar${newest.length ? `. ${newest.map((g) => g.title).join(', ')}` : ''}.`,
    url: siteOrigin ? `${siteOrigin}/` : '',
    image: siteOrigin && lead?.heroShot ? `${siteOrigin}${lead.heroShot}` : '',
    verification,
    schema: siteOrigin ? { '@context': 'https://schema.org', '@type': 'WebSite', name: 'parologames', alternateName: ['parolo games', 'Parolo Games'], url: `${siteOrigin}/`, inLanguage: 'es' } : null,
    variant: 'splash',
    scripts: ['site.js'],
    preload: lead?.heroShot ? safeUrl(lead.heroShot) : '',
    assetVersion,
    csp,
    account,
    body,
  }).toString();
}

/** A new arrival: its panorama, wide, with the play button on it. */
function arrivalCard(game) {
  const href = gameHref(game);
  const size = formatSize(game.webSize);
  const art = game.heroShot || game.coverUrl;
  return html`<li class="arrival tone-${toneOf(game)}">
  <div class="arrival-art">${art ? html`<img src="${safeUrl(art)}" alt="" width="1920" height="1080" loading="lazy" decoding="async">` : html`<span class="noart" aria-hidden="true">${monogram(game.title)}</span>`}</div>
  <div class="arrival-body">
    <h3 class="arrival-title"><a href="${href}">${game.title}</a></h3>
    ${game.tagline ? html`<p class="arrival-tag">${game.tagline}</p>` : ''}
    <p class="arrival-foot"><a class="btn btn-tone btn-sm" href="${href}#jugar">${icon('play')}Jugar<span class="visually-hidden"> a ${game.title}</span></a>${size ? html`<span class="num">${size}</span>` : ''}</p>
  </div>
</li>`;
}

/** The rest of the shelf, seen edge-on: one cartridge spine per game. */
function spine(game) {
  const size = formatSize(game.webSize);
  return html`<li><a class="spine tone-${toneOf(game)}" href="${gameHref(game)}">
    <span class="spine-title">${game.title}</span>
    ${game.tagline ? html`<span class="spine-tag">${game.tagline}</span>` : ''}
    ${size ? html`<span class="num">${size}</span>` : ''}
  </a></li>`;
}

/** GET /juegos — the full shelf, newest first, paginated. */
export function renderCatalog({ games = [], page = 1, totalPages = 1, total, ratings = {}, upcomingCount = 0, siteOrigin = '', assetVersion, csp, account } = {}) {
  const count = Number.isFinite(total) ? total : games.length;
  const featured = page === 1 ? games.find((g) => g.featured) : null;
  const body = html`<main id="main" class="catalog${featured ? ' has-feature' : ''}">
  ${featured ? featureSlot(featured, games) : ''}
  <section class="wrap shelf-sec" id="estanteria" aria-labelledby="shelf-title">
    <header class="shelf-head">
      <h1 class="display" id="shelf-title">Juegos</h1>
      <p class="shelf-count num" role="status" aria-live="polite" data-shelf-count data-total="${count}">${count} ${count === 1 ? 'juego' : 'juegos'}</p>
    </header>
    ${games.length > 1 ? filterBar(games) : ''}
    ${games.length ? shelf(games, { eagerCount: featured ? 0 : 4, headingLevel: 2, ratings }) : emptyShelf()}
    <p class="filter-empty" data-filter-empty hidden>Ningún juego encaja con esa búsqueda. <button class="textlink" type="button" data-filter-reset>Ver todos</button></p>
    ${totalPages > 1 ? pager(page, totalPages) : ''}
    ${upcomingCount ? html`<p class="shelf-more"><a class="textlink" href="/proximamente">Ver ${upcomingCount === 1 ? 'el juego que está' : `los ${upcomingCount} juegos que están`} en desarrollo</a></p>` : ''}
  </section>
</main>`;
  return layout({
    title: page > 1 ? `Juegos, página ${page}` : 'Juegos',
    active: 'juegos',
    description: 'Todos los juegos de parologames, para jugar en el navegador o descargar.',
    url: siteOrigin ? `${siteOrigin}/juegos${page > 1 ? `?pagina=${page}` : ''}` : '',
    scripts: ['site.js'],
    preload: featured?.heroShot ? safeUrl(featured.heroShot) : '',
    assetVersion,
    csp,
    account,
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
  return html`<div class="filters" role="group" aria-label="Filtrar la estantería" data-filters>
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
  const m = t.match(/^.{20,170}?[.!?](\s|$)/);
  return (m ? m[0] : '').trim();
}

function heroData(game) {
  return {
    href: gameHref(game),
    dl: game.downloadable ? (game.hasSeparateDownload ? 'Descargar versión de escritorio' : 'Descargar') : '',
    sub: game.tagline || lede(game.description),
    bg: game.heroShot ? safeUrl(game.heroShot) : '',
    genres: (game.genres || []).slice(0, 3),
    size: formatSize(game.webSize),
    badge: game.featured ? 'Juego destacado' : game.recentlyUpdated ? 'Actualizado' : 'En la estantería',
    tone: toneOf(game),
  };
}

/** The featured game, full bleed: panorama behind, copy on the left, its cartridge on the right with the trailer running in
 *  the label, and a bar with every game along the bottom. */
function featureSlot(game, games = []) {
  const d = heroData(game);
  const picks = [game, ...games.filter((g) => g.id !== game.id)].slice(0, 4);
  return html`<section class="feature" aria-labelledby="feature-title" data-hero>
  <div class="hero tone-${d.tone}" data-hero-tone>
  ${scene(game, { live: true })}
  <div class="scene-shade" aria-hidden="true"></div>
  <div class="wrap hero-in">
    <div class="hero-copy" data-hero-copy>
      <p class="hero-badge" data-hero-badge>${d.badge}</p>
      <h2 class="hero-title" id="feature-title" data-hero-title>${game.title}</h2>
      <p class="hero-sub" data-hero-sub>${d.sub}</p>
      <p class="hero-meta"><span class="hero-genres" data-hero-genres>${d.genres.map((g) => html`<span class="genre">${g}</span>`)}</span><span class="num" data-hero-size>${d.size}</span></p>
      <p class="hero-actions">
        <a class="btn btn-tone btn-lg" href="${d.href}" data-hero-play>${icon('play')}Jugar ahora</a>
        <a class="btn btn-glass btn-lg" href="${d.href}/descargar" download data-hero-dl${d.dl ? '' : html` hidden`}>${icon('download')}<span>${d.dl || 'Descargar'}</span></a>
      </p>
    </div>
    <div class="cartucho" aria-hidden="true" data-cartucho>
      <div class="cartucho-body">
        <span class="cartucho-grip"></span>
        <div class="cartucho-label">
          ${d.bg ? html`<img src="${d.bg}" alt="" width="1920" height="1080" decoding="async" data-label-img>` : html`<img alt="" hidden data-label-img>`}
          <video muted loop playsinline preload="none" data-hero-video${game.trailer ? html` data-src="${safeUrl(game.trailer)}"` : ''}></video>
        </div>
        <p class="cartucho-band"><span class="cartucho-name" data-label-name>${game.title}</span><span class="cartucho-mark">parolo</span></p>
      </div>
      <span class="cartucho-pins"></span>
    </div>
  </div>
  ${picks.length > 1
    ? html`<div class="wrap picks-wrap" data-picks>
    <div class="picks picks-${picks.length}" role="group" aria-label="Cambiar de juego destacado">
      <span class="picks-cursor" aria-hidden="true" data-cursor><span class="picks-bar" data-bar></span></span>
      ${picks.map((g, i) => {
        const x = heroData(g);
        return html`<a class="pick tone-${x.tone}${i === 0 ? ' is-on' : ''}" href="${x.href}"${i === 0 ? html` aria-current="true"` : ''}
          data-pick data-title="${g.title}" data-sub="${x.sub}" data-dl="${x.dl}" data-trailer="${g.trailer ? safeUrl(g.trailer) : ''}" data-bg="${x.bg}" data-genres="${x.genres.join('|')}" data-size="${x.size}" data-badge="${x.badge}" data-tone="${x.tone}">
          <span class="pick-art">${coverArt(g, { eager: true })}</span>
          <span class="pick-text"><span class="pick-title">${g.title}</span><span class="pick-genre">${x.genres[0] || 'Juego'}</span></span>
        </a>`;
      })}
    </div>
    <button class="picks-toggle" type="button" aria-pressed="false" data-hero-pause hidden>${icon('pause')}<span class="visually-hidden">Parar el cambio automático</span></button>
  </div>`
    : ''}
  </div>
</section>`;
}

function pager(page, totalPages) {
  const link = (p) => (p === 1 ? '/juegos' : `/juegos?pagina=${p}`);
  return html`<nav class="pager" aria-label="Páginas">
  ${page > 1
    ? html`<a class="btn btn-glass" href="${link(page - 1)}" rel="prev">${icon('left')}Anterior</a>`
    : html`<span class="btn btn-glass is-disabled" aria-disabled="true">${icon('left')}Anterior</span>`}
  <span class="pager-pos">Página ${page} de ${totalPages}</span>
  ${page < totalPages
    ? html`<a class="btn btn-glass" href="${link(page + 1)}" rel="next">Siguiente${icon('right')}</a>`
    : html`<span class="btn btn-glass is-disabled" aria-disabled="true">Siguiente${icon('right')}</span>`}
</nav>`;
}

/** GET /juegos/:slug — the cartridge goes into the console. */
export function renderGame({ game, playUrl, bridgeUrl = '', rating = { avg: 0, count: 0 }, siteOrigin = '', assetVersion, csp, account } = {}) {
  const canCloud = Boolean(account && game.saves && bridgeUrl);
  const cloud = canCloud && account.signedIn;
  const dl = `${gameHref(game)}/descargar`;
  const web = formatSize(game.webSize);
  const size = formatSize(game.downloadSize || game.webSize);
  const updated = game.lastUpdate ? `${game.lastUpdate}T12:00:00Z` : game.updatedAt;
  const paragraphs = String(game.description || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const body = html`<main id="main" class="game tone-${toneOf(game)}">
  <div class="game-glow" aria-hidden="true"></div>
  <header class="wrap game-head">
    <div>
      <a class="textlink back" href="/juegos">${icon('back')}Volver a la estantería</a>
      <h1 class="display display-game" data-game-title>${game.title}</h1>
      ${game.tagline ? html`<p class="lede">${game.tagline}</p>` : ''}
      ${(game.recentlyUpdated || rating.count || game.genres?.length) ? html`<p class="game-meta">
        ${(game.genres || []).map((g) => html`<span class="genre">${g}</span>`)}
        ${ratingChip(rating)}
        ${game.recentlyUpdated ? html`<a class="cart-badge cart-badge-inline" href="#novedades">Actualizado</a>` : ''}
      </p>` : ''}
    </div>
    <div class="game-share">
      <button class="btn btn-glass" type="button" data-share data-share-title="${game.title}" data-share-text="${game.tagline || ''}" hidden>${icon('share')}<span>Compartir</span></button>
      <span class="share-status" role="status" aria-live="polite" data-share-status></span>
    </div>
  </header>

  <section class="wrap player" id="jugar" aria-label="Jugar a ${game.title}">
    <div class="deck" data-player>
      <div class="screen" data-screen>
        <div class="screen-off" data-off>
          ${game.coverUrl ? html`<img class="screen-cover" src="${safeUrl(game.coverUrl)}" alt="" width="900" height="1200" decoding="async">` : ''}
          ${game.heroShot ? html`<img class="screen-wide" src="${safeUrl(game.heroShot)}" alt="" width="1920" height="1080" fetchpriority="high" decoding="async">` : ''}
          ${game.trailer ? html`<video class="screen-trailer" src="${safeUrl(game.trailer)}" muted loop playsinline preload="metadata" aria-hidden="true" data-trailer></video>` : ''}
          <a class="shutter" href="${safeUrl(playUrl)}" target="_blank" rel="noopener" data-play="${safeUrl(playUrl)}" data-title="${game.title}"${game.externalUrl ? html` data-external` : ''}>
            <span class="shutter-cap" aria-hidden="true">${icon('play')}</span>
            <span class="shutter-label">Jugar</span>
          </a>
          ${web ? html`<p class="screen-note num" data-note>Se carga al pulsar: ${web}${game.requires ? `. ${game.requires}` : ''}</p>` : ''}
        </div>
      </div>
      <div class="dock" role="toolbar" aria-label="Controles del juego" data-dock>
        <span class="deck-led" aria-hidden="true" data-led></span>
        <button class="dock-btn" type="button" data-restart hidden>${icon('restart')}<span>Reiniciar</span></button>
        <button class="dock-btn" type="button" data-help aria-expanded="false" aria-controls="dock-help">${icon('keys')}<span>Controles</span></button>
        <button class="dock-btn" type="button" data-fullscreen hidden>${icon('fullscreen')}<span>Pantalla completa</span></button>
        <span class="dock-status" role="status" aria-live="polite" data-status></span>
      </div>
      <div class="dock-help" id="dock-help" data-help-panel hidden>
        <h2 class="dock-help-title">Controles</h2>
        ${game.controls?.length ? controlsList(game.controls) : html`<p>Casi todos los juegos se mueven con <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> o las flechas.</p>`}
        <p class="dock-help-note">Si no responde al teclado, haz clic dentro del juego. En pantalla completa, mantén pulsado <kbd>Esc</kbd> para salir.</p>
      </div>
    </div>
    ${cloud ? html`<p class="cloud" role="status" data-cloud data-slug="${game.slug}" data-bridge="${safeUrl(bridgeUrl)}">${icon('check')}<span data-cloud-text>Tu partida se guardará en tu cuenta</span></p>
    <dialog class="cloud-ask" data-cloud-ask aria-labelledby="ask-title">
      <form method="dialog">
        <h2 class="h-sec" id="ask-title" data-ask-title></h2>
        <p class="muted" data-ask-text></p>
        <button class="ask-opt" value="cloud"><strong data-ask-cloud-name></strong><span data-ask-cloud></span></button>
        <button class="ask-opt" value="local"><strong data-ask-local-name></strong><span data-ask-local></span></button>
      </form>
    </dialog>` : canCloud ? html`<p class="cloud"><span><a class="textlink" href="/entrar?volver=${encodeURIComponent(gameHref(game))}">Entra con Google</a> para guardar tu partida y seguirla en otro dispositivo.</span></p>` : ''}
    <div class="player-bar">
      <dl class="specs">
        ${web ? html`<div><dt>Para jugar</dt><dd>${web}</dd></div>` : ''}
        ${game.hasSeparateDownload ? html`<div><dt>Escritorio</dt><dd>${size}</dd></div>` : ''}
        ${updated ? html`<div><dt>Última versión</dt><dd><time datetime="${updated.slice(0, 10)}">${formatDate(updated)}</time></dd></div>` : ''}
      </dl>
      ${!game.downloadable ? '' : html`<a class="btn btn-glass" href="${dl}" download>${icon('download')}${game.hasSeparateDownload ? 'Descargar versión de escritorio' : 'Descargar'}</a>`}
    </div>
  </section>

  <section class="wrap about" aria-label="Sobre el juego">
    <div class="about-copy">
      <h2 class="h-sec">De qué va</h2>
      ${paragraphs.length ? paragraphs.map((p) => html`<p>${p}</p>`) : html`<p class="muted">Este juego todavía no tiene descripción.</p>`}
    </div>
    ${game.controls?.length ? html`<div class="lcd">
      <h2 class="lcd-title">Controles</h2>
      ${controlsList(game.controls)}
      <p class="lcd-foot">${cloud ? 'La partida se guarda en tu cuenta.' : 'La partida se guarda en este navegador.'}</p>
    </div>` : ''}
  </section>

  ${game.shots?.length ? gallery(game) : ''}

  <div class="wrap game-columns">
    ${game.changelog?.length ? changelog(game) : ''}
    ${ratingPanel(game, rating)}
  </div>

  <aside class="wrap" aria-label="Buzón">
    <div class="mail-cta">
      <p><strong>¿Has encontrado un fallo o se te ocurre algo?</strong> Cuéntamelo; no hace falta cuenta.</p>
      <a class="btn btn-glass" href="/buzon?juego=${encodeURIComponent(game.slug)}">${icon('mail')}Escribir al buzón</a>
    </div>
  </aside>
</main>`;
  const ogImage = game.shots?.[0] || game.coverUrl;
  return layout({
    title: game.title,
    description: game.tagline || `Juega a ${game.title} en parologames.`,
    image: siteOrigin && ogImage ? `${siteOrigin}${ogImage}` : '',
    url: siteOrigin ? `${siteOrigin}${gameHref(game)}` : '',
    schema: siteOrigin ? {
      '@context': 'https://schema.org', '@type': 'VideoGame', name: game.title, url: `${siteOrigin}${gameHref(game)}`, inLanguage: 'es',
      ...(game.tagline ? { description: game.tagline } : {}), ...(ogImage ? { image: `${siteOrigin}${ogImage}` } : {}), ...(game.genres?.length ? { genre: game.genres } : {}),
      isAccessibleForFree: true, publisher: { '@type': 'Organization', name: 'parologames', url: `${siteOrigin}/` },
    } : null,
    active: 'juegos',
    scripts: cloud ? ['site.js', 'cloud.js', 'player.js'] : ['site.js', 'player.js'],
    assetVersion,
    csp,
    account,
    body,
  }).toString();
}

/** Screenshot strip; each thumbnail links to the full image, and site.js opens it in a lightbox instead. */
function gallery(game) {
  return html`<section class="wrap gallery" aria-labelledby="gallery-title">
  <h2 class="h-sec" id="gallery-title">Capturas</h2>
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
  <h2 class="h-sec" id="log-title">Novedades</h2>
  <ol class="log" role="list">${first.map(entry)}</ol>
  ${rest.length ? html`<details class="log-more"><summary>Ver ${rest.length} ${rest.length === 1 ? 'versión anterior' : 'versiones anteriores'}</summary><ol class="log" role="list">${rest.map(entry)}</ol></details>` : ''}
</section>`;
}

/** Average plus the visitor's own vote (the stars appear with JS; one vote per browser, changeable). */
function ratingPanel(game, rating) {
  return html`<section class="rate panel" aria-labelledby="rate-title" data-rate="${game.slug}">
  <h2 class="h-sec" id="rate-title">Valoraciones</h2>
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

const PHASE_LABEL = { idea: 'Idea', prototipo: 'Prototipo', desarrollo: 'En desarrollo', pruebas: 'En pruebas' };

/** Where a game in progress stands. A percentage only shows if the owner wrote one. */
function phaseTrack(u) {
  const at = PHASES.indexOf(u.phase);
  if (at < 0 && u.progress == null) return '';
  return html`${at >= 0 ? html`<ol class="phases" aria-label="Fase del desarrollo">${PHASES.map((p, i) => html`<li class="phase${i < at ? ' is-done' : i === at ? ' is-now' : ''}"${i === at ? html` aria-current="step"` : ''}>${PHASE_LABEL[p]}</li>`)}</ol>` : ''}
    ${u.progress != null ? html`<p class="build-progress"><progress max="100" value="${u.progress}" aria-label="Avance"></progress><span class="num">${u.progress} %</span></p>` : ''}`;
}

/** The latest release notes across the shelf, one per game and date. */
function latestNotes(games, max = 5) {
  return games.flatMap((g) => (g.changelog || []).map((e) => ({ g, e })))
    .sort((a, b) => (a.e.date < b.e.date ? 1 : a.e.date > b.e.date ? -1 : 0)).slice(0, max);
}

/** GET /proximamente — games in progress, plus what has just changed in the ones you can already play. */
export function renderUpcoming({ upcoming = [], games = [], assetVersion, csp, account } = {}) {
  const notes = latestNotes(games);
  const body = html`<main id="main" class="page">
  <header class="wrap page-head">
    <h1 class="display">Próximamente</h1>
    <p class="lede">Lo que estoy construyendo ahora. Todavía no se puede jugar.</p>
  </header>
  <section class="wrap" aria-label="Juegos en desarrollo">
  ${upcoming.length
    ? html`<ul class="builds" role="list">${upcoming.map((u) => html`<li class="build">
      <div class="build-art${u.imageUrl ? '' : ' is-sealed'}">${u.imageUrl
        ? html`<img src="${safeUrl(u.imageUrl)}" alt="" width="1280" height="720" loading="lazy" decoding="async">`
        : html`<span class="sealed">${irisSvg('sealed-iris')}</span>`}</div>
      <div class="build-body">
        <h2 class="build-title">${u.title}</h2>
        ${u.tagline ? html`<p class="build-tag">${u.tagline}</p>` : ''}
        ${u.description ? String(u.description).split(/\n{2,}/).map((p) => html`<p class="muted">${p}</p>`) : ''}
        ${phaseTrack(u)}
        ${(u.engine || u.status) ? html`<dl class="specs">${u.engine ? html`<div><dt>Motor</dt><dd>${u.engine}</dd></div>` : ''}${u.status ? html`<div><dt>Estado</dt><dd>${u.status}</dd></div>` : ''}</dl>` : ''}
      </div>
    </li>`)}</ul>`
    : html`<div class="build build-empty">
      <div class="build-art is-sealed"><span class="sealed">${irisSvg('sealed-iris')}</span></div>
      <div class="build-body">
        <h2 class="build-title">Nada anunciado todavía</h2>
        <p class="muted">Cuando haya un juego nuevo en camino aparecerá aquí. Mientras, <a class="textlink" href="/juegos">la estantería</a> tiene juegos listos para jugar.</p>
      </div>
    </div>`}
  </section>
  ${notes.length ? html`<section class="wrap notes" aria-labelledby="notes-title">
    <h2 class="h-sec" id="notes-title">Lo último en los juegos publicados</h2>
    <ol class="notes-list" role="list">${notes.map(({ g, e }) => html`<li><a class="note tone-${toneOf(g)}" href="${gameHref(g)}#novedades">
      <time class="num" datetime="${e.date}">${formatDate(`${e.date}T12:00:00Z`, { day: 'numeric', month: 'short' })}</time>
      <span class="note-game">${g.title}</span>
      <span class="note-text">${e.title || e.items[0]}</span>
    </a></li>`)}</ol>
  </section>` : ''}
  <aside class="wrap" aria-label="Buzón"><div class="mail-cta">
    <p><strong>¿Qué te gustaría jugar aquí?</strong> Las ideas del buzón las leo todas.</p>
    <a class="btn btn-glass" href="/buzon">${icon('bulb')}Mandar una idea</a>
  </div></aside>
</main>`;
  return layout({ title: 'Próximamente', description: 'Los juegos que vienen a parologames.', active: 'proximamente', scripts: ['site.js'], assetVersion, csp, account, body }).toString();
}

const KIND_UI = {
  idea: ['bulb', 'Algo que añadirías o cambiarías'],
  fallo: ['bug', 'Algo no funciona como debería'],
  otro: ['chat', 'Cualquier otra cosa'],
};

const sentCard = html`<div class="sent" role="status" tabindex="-1" data-sent>
  <span class="sent-mark" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="20"/><path d="m15 24.5 6.5 6.5L33.5 18"/></svg></span>
  <h2 class="sent-title">Mensaje enviado</h2>
  <p>Gracias por escribir. Si dejaste cómo contactarte, puede que te responda.</p>
  <p class="sent-actions"><a class="btn btn-tone" href="/juegos">Volver a los juegos</a><a class="btn btn-glass" href="/buzon" data-again>Escribir otro</a></p>
</div>`;

/** GET /buzon — ideas and bug reports, no account. Works without JS (plain form POST); site.js adds live validation and sending states. */
export function renderBuzon({ games = [], values = {}, errors = {}, sent = false, assetVersion, csp, account } = {}) {
  const err = (k) => html`<p class="field-error" id="err-${k}" data-error="${k}"${errors[k] ? '' : html` hidden`}>${errors[k] || ''}</p>`;
  const len = String(values.message || '').length;
  const body = html`<main id="main" class="page">
  <div class="wrap mail">
    <header class="mail-head">
      <h1 class="display">Buzón</h1>
      <p class="lede">Ideas, fallos o lo que quieras contarme sobre los juegos. Lo leo todo.</p>
      <ul class="mail-tips">
        <li>Si es un fallo, dime qué estabas haciendo y en qué navegador.</li>
        <li>No hace falta cuenta ni correo.</li>
        <li>Solo se guarda lo que escribes aquí.</li>
      </ul>
    </header>
    <div class="mail-box" data-mail>
    ${sent ? sentCard : html`<form class="mail-form" method="post" action="/buzon" novalidate data-mail-form>
      <p class="notice notice-error" role="alert" data-form-error${errors.form ? '' : html` hidden`}>${errors.form || ''}</p>
      <fieldset class="field">
        <legend class="field-label">¿Qué quieres contarme?</legend>
        <div class="kinds">
          ${Object.entries(FEEDBACK_KINDS).map(([k, text]) => html`<label class="kind"><input type="radio" name="tipo" value="${k}"${(values.kind || 'idea') === k ? html` checked` : ''}><span class="kind-in">${icon(KIND_UI[k]?.[0])}<span class="kind-name">${text}</span><span class="kind-hint">${KIND_UI[k]?.[1] ?? ''}</span></span></label>`)}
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
        <textarea id="b-msg" name="mensaje" rows="7" maxlength="2000" required aria-describedby="err-message msg-count"${errors.message ? html` aria-invalid="true"` : ''} placeholder="Por ejemplo: en Blitz Kart, el kart se queda atascado en la curva del volcán…">${values.message || ''}</textarea>
        <div class="field-foot">${err('message')}<p class="num field-count" id="msg-count" data-count>${len} / 2000</p></div>
      </div>
      <div class="field">
        <label class="field-label" for="b-contact">Tu nombre o cómo contactarte (opcional)</label>
        <input id="b-contact" name="contacto" maxlength="120" autocomplete="off" value="${values.contact || ''}">
      </div>
      <div class="hp" aria-hidden="true"><label for="b-sitio">No rellenes esto</label><input id="b-sitio" name="sitio" tabindex="-1" autocomplete="off"></div>
      <button class="btn btn-tone btn-lg" type="submit" data-send><span data-send-label>Enviar</span></button>
    </form>
    <template data-sent-template>${sentCard}</template>`}
    </div>
  </div>
</main>`;
  return layout({ title: 'Buzón', description: 'Manda ideas o avisa de fallos en los juegos de parologames.', active: 'buzon', scripts: ['site.js'], assetVersion, csp, account, body }).toString();
}

/** GET /buzon/mensajes — the owner's inbox (behind BUZON_PASSWORD). */
export function renderBuzonInbox({ items = [], titles = {}, failed = false, backend = 'sqlite', assetVersion, csp, account } = {}) {
  const fmt = (t) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(t));
  const body = html`<main id="main" class="page">
  <div class="wrap">
  <header class="page-head">
    <div>
      <h1 class="display">Mensajes del buzón</h1>
      <p class="lede">${items.length} ${items.length === 1 ? 'mensaje' : 'mensajes'}, del más nuevo al más antiguo.${backend === 'sqlite' ? ' Guardados en el disco del servidor: en Render gratis se borran al reiniciarse.' : ''}</p>
    </div>
  </header>
  ${failed ? html`<p class="notice notice-error" role="alert">No se han podido leer los mensajes. Prueba otra vez en un rato.</p>` : ''}
  ${items.length ? html`<ol class="inbox" role="list">${items.map((m) => html`<li class="inbox-item">
    <p class="inbox-meta"><span class="inbox-kind kind-${m.kind}">${FEEDBACK_KINDS[m.kind] ?? m.kind}</span>${m.game ? html`<span>${titles[m.game] ?? m.game}</span>` : html`<span>La web</span>`}<time>${fmt(m.at)}</time></p>
    <p class="inbox-msg">${m.message}</p>
    ${m.contact ? html`<p class="inbox-contact">De: ${m.contact}</p>` : ''}
  </li>`)}</ol>` : (failed ? '' : html`<p class="muted">Todavía no ha llegado ningún mensaje.</p>`)}
</div></main>`;
  return layout({ title: 'Mensajes del buzón', noindex: true, scripts: [], assetVersion, csp, account, body }).toString();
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
export function renderError({ status = 500, assetVersion, csp, account } = {}) {
  const [title, text] = ERRORS[status] ?? ERRORS[status >= 500 ? 500 : 400];
  const body = html`<main id="main" class="page error-page">
  <div class="wrap error-in">
    <div class="build-art is-sealed error-art" aria-hidden="true"><span class="sealed">${irisSvg('sealed-iris')}</span><span class="error-code">${String(status)}</span></div>
    <div class="error-copy">
      <h1 class="display">${title}</h1>
      <p class="lede">${text}</p>
      <p class="error-actions"><a class="btn btn-tone" href="/juegos">Ir a la estantería</a><a class="btn btn-glass" href="/">Volver al inicio</a></p>
    </div>
  </div>
</main>`;
  return layout({ title, scripts: ['site.js'], noindex: true, assetVersion, csp, account, body }).toString();
}
