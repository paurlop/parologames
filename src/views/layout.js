import { html } from './_html.js';
import { icon } from './icons.js';

export const SITE_NAME = 'parologames';

const asset = (path, v) => `/static/${path}${v ? `?v=${encodeURIComponent(v)}` : ''}`;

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
export function layout({ title, description, variant = 'site', scripts = [], noindex = false, assetVersion, csp = {}, body, header = true, image = '', url = '', active = '' }) {
  const v = assetVersion;
  const fullTitle = title ? `${title} · ${SITE_NAME}` : SITE_NAME;
  return html`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${fullTitle}</title>
${description ? html`<meta name="description" content="${description}">` : ''}
${noindex ? html`<meta name="robots" content="noindex, nofollow">` : ''}
${variant === 'admin'
  ? html`<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#c9cacd" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#25272c" media="(prefers-color-scheme: dark)">`
  : html`<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#090a0f">`}
<link rel="preload" href="${asset('fonts/archivo.woff2')}" as="font" type="font/woff2" crossorigin>
${variant === 'site' ? html`<link rel="preload" href="${asset('fonts/space-grotesk.woff2')}" as="font" type="font/woff2" crossorigin>` : ''}
${variant === 'splash' ? html`<link rel="preload" href="${asset('fonts/archivo-italic.woff2')}" as="font" type="font/woff2" crossorigin>` : ''}
${variant === 'splash' && csp.nonce
  ? html`<script nonce="${csp.nonce}">try{if(sessionStorage.getItem('parolo:booted'))document.documentElement.classList.add('booted')}catch(e){}</script>`
  : ''}
<link rel="stylesheet" href="${asset('css/site.css', v)}">
${variant !== 'admin' ? html`<link rel="stylesheet" href="${asset('css/titanio.css', v)}">` : ''}
<link rel="icon" href="${asset('favicon.svg', v)}" type="image/svg+xml">
${description ? html`<meta property="og:title" content="${title || SITE_NAME}"><meta property="og:description" content="${description}"><meta property="og:type" content="website"><meta property="og:site_name" content="${SITE_NAME}">` : ''}
${url ? html`<meta property="og:url" content="${url}"><link rel="canonical" href="${url}">` : ''}
${image ? html`<meta property="og:image" content="${image}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${image}">` : ''}
</head>
<body class="v-${variant}">
<a class="skip" href="#main">Saltar al contenido</a>
${header && variant !== 'splash' ? siteHeader(variant, active) : ''}
${body}
${variant !== 'admin' ? siteFooter() : ''}
${scripts.map((s) => html`<script src="${asset(`js/${s}`, v)}" nonce="${csp.nonce ?? ''}" defer></script>`)}
</body>
</html>`;
}

const NAV = [['/juegos', 'Juegos', 'juegos'], ['/proximamente', 'Próximamente', 'proximamente'], ['/buzon', 'Buzón', 'buzon']];

function siteHeader(variant, active = '') {
  return html`<header class="topbar">
  <a class="wordmark" href="/" aria-label="parologames, inicio"><span class="wm-parolo">parolo</span><span class="wm-games">games</span></a>
  ${variant === 'site'
    ? html`<nav class="topnav" aria-label="Principal">${NAV.map(([href, text, key]) => html`<a class="topbar-link${key === active ? ' is-on' : ''}" href="${href}"${key === active ? html` aria-current="page"` : ''}>${text}</a>`)}</nav>
  <form class="quick-search" role="search" action="/juegos" method="get" data-search>
    <label class="visually-hidden" for="q">Buscar juegos</label>
    ${icon('search')}
    <input id="q" name="q" type="search" placeholder="Buscar juegos" autocomplete="off" spellcheck="false" maxlength="60" enterkeyhint="search" data-search-input>
    <kbd class="quick-search-key" aria-hidden="true">/</kbd>
  </form>`
    : html`<span class="led" aria-hidden="true"></span>`}
</header>`;
}

function siteFooter() {
  return html`<footer class="foot">
  <p class="foot-mark"><span class="wm-parolo">parolo</span><span class="wm-games">games</span></p>
  <p>Juegos para jugar en el navegador o descargar. Sin cuentas, sin anuncios. <a class="textlink" href="/buzon">Mándame una idea o un fallo</a>.</p>
  <p class="foot-small">© ${new Date().getFullYear()} parologames</p>
</footer>`;
}
