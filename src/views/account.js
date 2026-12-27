import { html, safeUrl } from './_html.js';
import { layout } from './layout.js';
import { icon } from './icons.js';
import { formatDate } from './cartridge.js';

const googleG = html`<svg class="g-mark" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

/** GET /entrar */
export function renderEnter({ back = '/cuenta', error = false, assetVersion, csp, account } = {}) {
  const body = html`<main id="main" class="page">
  <div class="wrap mail">
    <header class="mail-head">
      <h1 class="display">Entrar</h1>
      <p class="lede">Guarda tus partidas y síguelas en cualquier móvil u ordenador.</p>
      <ul class="mail-tips">
        <li>Es opcional: puedes jugar a todo sin cuenta.</li>
        <li>Si ya tienes una partida en este navegador, se copia a tu cuenta al abrir el juego.</li>
        <li>No se guarda tu correo ni tu contraseña.</li>
      </ul>
    </header>
    <div class="mail-box enter-box">
      ${error ? html`<p class="notice notice-error" role="alert">No se ha podido entrar con Google. Prueba otra vez.</p>` : ''}
      <a class="btn btn-google btn-lg" href="/entrar/google?volver=${encodeURIComponent(back)}">${googleG}Continuar con Google</a>
      <p class="muted">La primera vez se crea la cuenta sola. Al entrar aceptas lo que explica la página de <a class="textlink" href="/privacidad">privacidad</a>.</p>
    </div>
  </div>
</main>`;
  return layout({ title: 'Entrar', noindex: true, scripts: ['site.js'], assetVersion, csp, account, body }).toString();
}

const when = (ms) => { const d = new Date(ms); return html`<time datetime="${d.toISOString()}">${formatDate(d.toISOString())}</time>`; };
const DONE = { borrar: 'Partida borrada de tu cuenta.', recuperar: 'Copia anterior recuperada. Se cargará al abrir el juego.' };

/** GET /cuenta */
export function renderAccount({ name = '', since, list = [], done = '', assetVersion, csp, account } = {}) {
  const post = (action, label, extra = '') => html`<form method="post" action="${action}"><button class="btn btn-glass btn-sm" type="submit">${label}</button>${extra}</form>`;
  const body = html`<main id="main" class="page">
  <header class="wrap page-head">
    <h1 class="display">Hola, ${name}</h1>
    <p class="lede">Tus partidas se guardan solas mientras juegas. Entra con la misma cuenta en otro dispositivo para seguirlas.</p>
  </header>
  <section class="wrap" aria-labelledby="saves-title">
    <h2 class="h-sec" id="saves-title">Partidas guardadas</h2>
    ${DONE[done] ? html`<p class="notice" role="status">${DONE[done]}</p>` : ''}
    <ul class="saves" role="list">${list.map((g) => html`<li class="save">
      ${g.cover ? html`<img class="save-art" src="${safeUrl(g.cover)}" alt="" width="72" height="96" loading="lazy" decoding="async">` : html`<span class="save-art"></span>`}
      <div class="save-body">
        <h3 class="save-title"><a href="/juegos/${g.slug}">${g.title}</a></h3>
        <p class="muted">${!g.cloud ? 'Este juego guarda solo en el navegador.' : g.save ? html`Guardada el ${when(g.save.at)}${g.save.dev ? ` desde ${g.save.dev}` : ''}` : 'Todavía no hay partida. Ábrelo y se guardará aquí.'}</p>
      </div>
      ${g.save ? html`<div class="save-actions">
        ${g.save.before ? html`<details class="confirm"><summary class="btn btn-glass btn-sm">Recuperar copia</summary><div class="confirm-in"><p>Vuelve a la partida del ${when(g.save.before.at)}${g.save.before.dev ? ` (${g.save.before.dev})` : ''}. La actual queda como copia.</p>${post(`/cuenta/partidas/${g.slug}/recuperar`, 'Recuperarla')}</div></details>` : ''}
        <details class="confirm"><summary class="btn btn-glass btn-sm">Borrar</summary><div class="confirm-in"><p>Se borra de tu cuenta. La que haya en este navegador no se toca.</p>${post(`/cuenta/partidas/${g.slug}/borrar`, 'Borrar partida')}</div></details>
      </div>` : ''}
    </li>`)}</ul>
  </section>
  <section class="wrap account-end" aria-labelledby="acc-title">
    <h2 class="h-sec" id="acc-title">Tu cuenta</h2>
    <p class="muted">Creada el ${when(since)} con Google. Aquí se explica <a class="textlink" href="/privacidad">qué se guarda</a>.</p>
    <div class="account-actions">
      ${post('/cuenta/salir', 'Cerrar sesión')}
      ${post('/cuenta/salir-de-todos', 'Cerrar en todos los dispositivos')}
      <a class="btn btn-glass btn-sm" href="/cuenta/datos.json" download>${icon('download')}Descargar mis datos</a>
      <details class="confirm"><summary class="btn btn-glass btn-sm is-danger">Borrar mi cuenta</summary><div class="confirm-in"><p>Se borran tu nombre y todas tus partidas guardadas. No se puede deshacer.</p>${post('/cuenta/borrar', 'Borrar cuenta y partidas')}</div></details>
    </div>
  </section>
</main>`;
  return layout({ title: 'Mi cuenta', noindex: true, active: 'cuenta', scripts: ['site.js'], assetVersion, csp, account, body }).toString();
}

/** GET /privacidad */
export function renderPrivacy({ assetVersion, csp, account } = {}) {
  const body = html`<main id="main" class="page">
  <header class="wrap page-head">
    <h1 class="display">Privacidad</h1>
    <p class="lede">Qué datos guarda parologames y cómo borrarlos.</p>
  </header>
  <div class="wrap prose">
    <h2>Si juegas sin cuenta</h2>
    <p>La partida se queda en tu navegador. La web no usa publicidad ni herramientas para seguirte. Si valoras un juego, se guarda la nota con un número al azar de tu navegador, para que cada uno vote una vez. Si escribes al buzón, se guarda lo que escribes.</p>
    ${account ? html`<h2>Si entras con Google</h2>
    <p>Google comparte tu perfil básico: un identificador, tu nombre y tu foto. De eso solo se guarda:</p>
    <ul>
      <li>un código calculado a partir de tu identificador de Google, para reconocerte al volver;</li>
      <li>tu nombre de pila, para saludarte;</li>
      <li>tus partidas, con la fecha y el tipo de dispositivo (por ejemplo, «Android»).</li>
    </ul>
    <p>No se pide tu correo, y la web no recibe tu contraseña. Estos datos sirven solo para guardar tus partidas y no se venden ni se comparten con nadie para otra cosa.</p>
    <h2>Dónde están y cuánto tiempo</h2>
    <p>La web funciona en Render y los datos de las cuentas se guardan en una base de datos de Upstash. Se conservan hasta que los borres.</p>
    <h2>Cookies</h2>
    <p>Al entrar se crea una cookie para mantener tu sesión hasta 180 días, y otra de unos minutos mientras pasas por Google. No hay más.</p>
    <h2>Ver o borrar tus datos</h2>
    <p>En <a class="textlink" href="/cuenta">Mi cuenta</a> puedes descargarlos, borrar una partida o borrar la cuenta entera al momento. También puedes quitar el acceso desde los ajustes de tu cuenta de Google.</p>` : ''}
    <h2>Registros técnicos</h2>
    <p>El servidor anota las visitas con la dirección de internet convertida en un código, para detectar fallos y abusos. Parolia se juega en GitHub Pages, y algunos juegos cargan imágenes de Wikimedia; esos servicios tienen sus propias normas.</p>
    <h2>Dudas</h2>
    <p>Escribe al <a class="textlink" href="/buzon">buzón</a> y deja cómo contactarte si quieres respuesta.</p>
  </div>
</main>`;
  return layout({ title: 'Privacidad', description: 'Qué datos guarda parologames y cómo borrarlos.', scripts: ['site.js'], assetVersion, csp, account, body }).toString();
}
