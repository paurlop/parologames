import { html, raw } from './_html.js';
import { icon } from './icons.js';

export const SITE_NAME = 'parologames';

const asset = (path, v) => `/static/${path}${v ? `?v=${encodeURIComponent(v)}` : ''}`;

// Runs before first paint. «js»: scripts are on. «booted»: the lens already opened in this tab. «arriving»: we come from
// pressing Entrar, so the shelf page finishes the choreography the boot screen started.
const HEAD_STATE = "(function(c){c.add('js');try{var s=sessionStorage;if(s.getItem('parolo:booted'))c.add('booted');if(s.getItem('parolo:enter')){s.removeItem('parolo:enter');c.add('arriving')}}catch(e){}})(document.documentElement.classList)";

/**
 * Full document shell shared by every page.
 * @param {object} o
 * @param {string} o.title            page title (already human text, escaped here)
 * @param {string} [o.description]
 * @param {'splash'|'site'|'admin'} [o.variant]
 * @param {string[]} [o.scripts]      file names under public/js
 * @param {boolean} [o.noindex]
 * @param {string} [o.assetVersion]
 * @param {{nonce?: string}} [o.csp]
 * @param {*} o.body                  SafeHtml for <body> content
 */
export function layout({ title, description, variant = 'site', scripts = [], noindex = false, assetVersion, csp = {}, body, header = true, image = '', url = '', active = '', preload = '', tone = '', account = null, pageTitle = '', schema = null, verification = '' }) {
  const v = assetVersion;
  const fullTitle = pageTitle || (title ? `${title} · ${SITE_NAME}` : SITE_NAME);
  return html`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${fullTitle}</title>
${description ? html`<meta name="description" content="${description}">` : ''}
${verification ? html`<meta name="google-site-verification" content="${verification}">` : ''}
${schema ? html`<script type="application/ld+json">${raw(JSON.stringify(schema).replace(/</g, '\\u003c'))}</script>` : ''}
${noindex ? html`<meta name="robots" content="noindex, nofollow">` : ''}
${variant === 'admin'
  ? html`<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#c9cacd" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#25272c" media="(prefers-color-scheme: dark)">`
  : html`<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#090a0f">`}
<link rel="preload" href="${asset('fonts/archivo.woff2')}" as="font" type="font/woff2" crossorigin>
${variant !== 'admin' ? html`<link rel="preload" href="${asset('fonts/space-grotesk.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${asset('fonts/martian-mono.woff2')}" as="font" type="font/woff2" crossorigin>` : ''}
${preload ? html`<link rel="preload" href="${preload}" as="image" fetchpriority="high">` : ''}
${variant !== 'admin' && csp.nonce ? html`<script nonce="${csp.nonce}">${raw(HEAD_STATE)}</script>` : ''}
<link rel="stylesheet" href="${asset(variant === 'admin' ? 'css/site.css' : 'css/parolo.css', v)}">
<link rel="icon" href="${asset('favicon.svg', v)}" type="image/svg+xml">
${description ? html`<meta property="og:title" content="${title || SITE_NAME}"><meta property="og:description" content="${description}"><meta property="og:type" content="website"><meta property="og:site_name" content="${SITE_NAME}">` : ''}
${url ? html`<meta property="og:url" content="${url}"><link rel="canonical" href="${url}">` : ''}
${image ? html`<meta property="og:image" content="${image}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${image}">` : ''}
</head>
<body class="v-${variant}${tone ? ` tone-${tone}` : ''}">
<a class="skip" href="#main">Saltar al contenido</a>
${header && variant !== 'splash' ? siteHeader(variant, active, account) : ''}
${body}
${variant !== 'admin' ? siteFooter(account) : ''}
${scripts.map((s) => html`<script src="${asset(`js/${s}`, v)}" nonce="${csp.nonce ?? ''}" defer></script>`)}
</body>
</html>`;
}

const NAV = [['/juegos', 'Juegos', 'juegos'], ['/proximamente', 'Próximamente', 'proximamente'], ['/buzon', 'Buzón', 'buzon']];

const wordmark = html`<span class="wm-parolo">parolo</span><span class="wm-games">games</span>`;

function siteHeader(variant, active = '', account = null) {
  return html`<header class="topbar" data-topbar>
  <div class="topbar-in">
  <a class="wordmark" href="/" aria-label="parologames, inicio">${wordmark}</a>
  ${variant === 'site'
    ? html`<nav class="topnav" aria-label="Principal">${NAV.map(([href, text, key]) => html`<a class="topbar-link${key === active ? ' is-on' : ''}" href="${href}"${key === active ? html` aria-current="page"` : ''}>${text}</a>`)}</nav>
  <form class="quick-search" role="search" action="/juegos" method="get" data-search>
    <label class="visually-hidden" for="q">Buscar juegos</label>
    ${icon('search')}
    <input id="q" name="q" type="search" placeholder="Buscar juegos" autocomplete="off" spellcheck="false" maxlength="60" enterkeyhint="search" data-search-input>
    <kbd class="quick-search-key" aria-hidden="true" data-search-key>/</kbd>
    <div class="qs-panel" data-search-panel hidden>
      <ul class="qs-list" id="qs-list" role="listbox" aria-label="Juegos encontrados" data-search-list></ul>
      <p class="qs-empty" data-search-empty hidden>Ningún juego encaja con esa búsqueda.</p>
    </div>
    <span class="visually-hidden" role="status" aria-live="polite" data-search-status></span>
  </form>${account ? html`<a class="topbar-account${active === 'cuenta' ? ' is-on' : ''}" href="${account.signedIn ? '/cuenta' : '/entrar'}">${icon('user')}<span>${account.signedIn ? 'Mi cuenta' : 'Entrar'}</span></a>` : ''}`
    : html`<span class="led" aria-hidden="true"></span>`}
  </div>
</header>`;
}

function siteFooter(account) {
  return html`<footer class="foot">
  <div class="foot-in">
    <p class="foot-lead">${account ? 'Juega sin cuenta. Sin anuncios.' : 'Sin cuentas. Sin anuncios.'}</p>
    <p class="foot-text">Juegos para jugar en el navegador o descargar. Si algo falla o se te ocurre una idea, <a class="textlink" href="/buzon">escribe al buzón</a>.</p>
    <nav class="foot-nav" aria-label="Pie de página">${NAV.map(([href, text]) => html`<a href="${href}">${text}</a>`)}<a href="/privacidad">Privacidad</a></nav>
    <p class="foot-mark" aria-hidden="true">${wordmark}</p>
    <p class="foot-small">© ${new Date().getFullYear()} parologames</p>
  </div>
</footer>`;
}
