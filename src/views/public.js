import { html, safeUrl } from './_html.js';
import { layout } from './layout.js';
import { icon } from './icons.js';
import { shelf, emptyShelf, label, formatSize, formatDate } from './cartridge.js';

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
export function renderCatalog({ games = [], page = 1, totalPages = 1, total, assetVersion, csp } = {}) {
  const count = Number.isFinite(total) ? total : games.length;
  const featured = page === 1 ? games.find((g) => g.featured) : null;
  const body = html`<main id="main" class="page">
  <header class="page-head page-head-shelf${featured ? ' page-head-hero' : ''}">
    <div>
      <h1 class="display">Juegos</h1>
      <p class="page-sub">Elige un cartucho para jugar en el navegador o descargarlo.</p>
    </div>
    <p class="count-pill"><span class="count-num">${String(count).padStart(2, '0')}</span> ${count === 1 ? 'cartucho' : 'cartuchos'}</p>
  </header>
  ${featured ? featureSlot(featured, games) : ''}
  ${featured && games.length ? html`<h2 class="section-title shelf-title">Toda la estantería</h2>` : ''}
  ${games.length ? shelf(games, { eagerCount: 4, headingLevel: featured ? 3 : 2 }) : emptyShelf()}
  ${totalPages > 1 ? pager(page, totalPages) : ''}
</main>`;
  return layout({
    title: page > 1 ? `Juegos, página ${page}` : 'Juegos',
    description: 'Todos los juegos de parologames, para jugar en el navegador o descargar.',
    scripts: ['site.js'],
    assetVersion,
    csp,
    body,
  }).toString();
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
    sub: lede(game.description),
  };
}

/** The featured game as an editorial hero: the title set huge behind a floating glass cartridge, and a cartridge switcher. */
function featureSlot(game, games = []) {
  const d = heroData(game);
  const picks = [game, ...games.filter((g) => g.id !== game.id)].slice(0, 4);
  return html`<section class="feature" aria-labelledby="feature-title" data-hero>
  <p class="hero-word" aria-hidden="true" data-hero-word>${game.title}</p>
  <div class="hero-stage" aria-hidden="true">
    <div class="hero-cart" data-hero-cart>
      <span class="hero-cart-grip"></span>
      <div class="hero-cart-label">
        ${game.coverUrl
          ? html`<img src="${safeUrl(game.coverUrl)}" alt="" width="600" height="800" fetchpriority="high" decoding="async" data-hero-img>`
          : html`<span class="hero-cart-mono" data-hero-mono>${[...String(game.title).trim()][0] ?? '?'}</span>`}
      </div>
      <span class="hero-cart-foot">parolo</span>
    </div>
  </div>
  <div class="hero-copy">
    <h2 class="hero-name" id="feature-title" data-hero-title>${game.title}</h2>
    ${game.tagline ? html`<p class="hero-headline" data-hero-tag>${game.tagline}</p>` : html`<p class="hero-headline" data-hero-tag hidden></p>`}
    ${d.sub ? html`<p class="hero-sub" data-hero-sub>${d.sub}</p>` : html`<p class="hero-sub" data-hero-sub hidden></p>`}
    <p class="hero-actions">
      <a class="pill pill-white" href="${d.href}" data-hero-play>${icon('play')}Jugar ahora</a>
      ${d.canDl ? html`<a class="pill pill-glass" href="${d.href}/descargar" download data-hero-dl>${icon('download')}<span>${d.dlLabel}</span></a>` : ''}
    </p>
  </div>
  ${picks.length > 1
    ? html`<div class="hero-switch" role="group" aria-label="Cambiar cartucho">
    <p class="hero-switch-title">Cambiar cartucho</p>
    <ul class="hero-thumbs" role="list">
      ${picks.map((g, i) => {
        const x = heroData(g);
        return html`<li><a class="hero-thumb${i === 0 ? ' is-on' : ''}" href="${x.href}" aria-label="${g.title}"${i === 0 ? html` aria-current="true"` : ''}
          data-pick data-title="${g.title}" data-tag="${g.tagline || ''}" data-sub="${x.sub}" data-href="${x.href}" data-cover="${g.coverUrl ? safeUrl(g.coverUrl) : ''}" data-dl="${x.canDl ? x.dlLabel : ''}">
          ${g.coverUrl ? html`<img src="${safeUrl(g.coverUrl)}" alt="" width="60" height="80" loading="lazy" decoding="async">` : html`<span>${[...String(g.title).trim()][0] ?? '?'}</span>`}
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
export function renderGame({ game, playUrl, assetVersion, csp } = {}) {
  const dl = `/juegos/${encodeURIComponent(game.slug)}/descargar`;
  const size = formatSize(game.downloadSize || game.webSize);
  const paragraphs = String(game.description || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const body = html`<main id="main" class="page game">
  <a class="textlink back" href="/juegos">${icon('back')}Volver a la estantería</a>
  <header class="game-head">
    <div>
      <h1 class="display display-game">${game.title}</h1>
      ${game.tagline ? html`<p class="page-sub">${game.tagline}</p>` : ''}
    </div>
  </header>

  <section class="player" aria-label="Jugar a ${game.title}">
    <div class="bezel bezel-game" data-player>
      <p class="bezel-print" aria-hidden="true"><span class="led" data-led></span><span class="bezel-line"></span>PAROLO<span class="bezel-line"></span></p>
      <div class="screen screen-game" data-screen>
        <div class="screen-off" data-off>
          ${game.coverUrl ? html`<img class="screen-cover" src="${safeUrl(game.coverUrl)}" alt="" width="600" height="800" fetchpriority="high" decoding="async">` : ''}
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
      <p class="player-meta">${[game.hasSeparateDownload ? 'Versión web y de escritorio' : 'Versión web', game.webSize ? `${formatSize(game.webSize)} para jugar` : '', game.updatedAt ? `Actualizado el ${formatDate(game.updatedAt)}` : ''].filter(Boolean).join(' · ')}</p>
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
        ${game.updatedAt ? html`<div><dt>Actualizado</dt><dd><time datetime="${new Date(game.updatedAt).toISOString()}">${formatDate(game.updatedAt)}</time></dd></div>` : ''}
      </dl>
    </div>
  </section>
</main>`;
  return layout({
    title: game.title,
    description: game.tagline || `Juega a ${game.title} en parologames.`,
    scripts: ['site.js', 'player.js'],
    assetVersion,
    csp,
    body,
  }).toString();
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
