// Game page: the game only loads when the player presses Jugar, inside a sandboxed frame on the games origin.
// Without JavaScript the Jugar button opens the game in a new tab instead.
(() => {
  'use strict';

  const play = document.querySelector('[data-play]');
  const screen = document.querySelector('[data-screen]');
  const off = document.querySelector('[data-off]');
  const bezel = document.querySelector('[data-player]');
  const status = document.querySelector('[data-status]');
  const led = document.querySelector('[data-led]');
  const fsButton = document.querySelector('[data-fullscreen]');
  const restart = document.querySelector('[data-restart]');
  const help = document.querySelector('[data-help]');
  const helpPanel = document.querySelector('[data-help-panel]');
  const dock = document.querySelector('[data-dock]');
  if (!play || !screen || !off || !bezel) return;

  const say = (text) => { if (status) status.textContent = text; };
  const label = off.querySelector('.shutter-label');
  const note = off.querySelector('[data-note]');
  const noteText = note?.textContent;
  let frame = null;
  let waiting = false;

  // The games live on another server, and on Render's free plan it sleeps after 15 minutes without visits. Opening the
  // frame while it sleeps can show a browser error, so we wake it when the page opens and wait for it before loading.
  const external = 'external' in play.dataset;
  const sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
  let lastOk = 0;
  async function ping(ms = 20000) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    try {
      const res = await fetch(new URL('/healthz', new URL(play.dataset.play, location.href)), { cache: 'no-store', credentials: 'omit', signal: stop.signal });
      if (!res.ok || (await res.text()) !== 'ok') return false;
      lastOk = Date.now();
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  let waking = null;
  function wakeServer() {
    waking ??= (async () => {
      const end = Date.now() + 120000;
      while (Date.now() < end) {
        if (await ping()) return true;
        await sleep(2500);
      }
      return false;
    })().finally(() => { waking = null; });
    return waking;
  }
  if (!external) {
    wakeServer();
    // While someone plays, keep it awake: games download more files between levels or races.
    setInterval(() => { if (frame && document.visibilityState === 'visible') ping(); }, 5 * 60000);
  }

  async function start() {
    if (frame || waiting) return;
    if (navigator.onLine === false) {
      say('Sin conexión. Comprueba tu red y vuelve a pulsar Jugar.');
      return;
    }
    let src;
    try {
      src = new URL(play.dataset.play, location.href);
    } catch {
      return;
    }
    if (src.protocol !== 'https:' && src.protocol !== 'http:') return;
    // Juegos alojados fuera (los de Unreal necesitan su propia página aislada, que un iframe no les da).
    if (external) { location.assign(src.href); return; }

    if (Date.now() - lastOk > 10 * 60000) {
      waiting = true;
      off.classList.add('is-waiting');
      if (label) label.textContent = 'Preparando…';
      const slowWake = setTimeout(() => {
        const text = 'El servidor de los juegos se está despertando. Tarda alrededor de un minuto.';
        if (note) note.textContent = text; else say(text);
      }, 1500);
      const awake = await wakeServer();
      clearTimeout(slowWake);
      waiting = false;
      off.classList.remove('is-waiting');
      if (label) label.textContent = awake ? 'Jugar' : 'Reintentar';
      if (note) note.textContent = awake ? noteText : 'No se ha podido conectar con el servidor de los juegos. Comprueba tu conexión y pulsa Reintentar.';
      else if (!awake) say('No se ha podido conectar con el servidor de los juegos. Pulsa Reintentar.');
      if (!awake) return;
    }

    // Signed in: bring the save from the account, or send this one, before the game reads it.
    if (window.paroloCloud) {
      waiting = true;
      off.classList.add('is-waiting');
      if (label) label.textContent = 'Preparando…';
      const go = await window.paroloCloud.before();
      waiting = false;
      off.classList.remove('is-waiting');
      if (label) label.textContent = 'Jugar';
      if (!go) return;
    }

    frame = document.createElement('iframe');
    frame.src = src.href;
    frame.title = `Juego: ${play.dataset.title || ''}`.trim();
    // Separate origin + sandbox: the game can run scripts and keep its own saves, but can never reach this page.
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock allow-modals');
    frame.setAttribute('allow', 'fullscreen; gamepad; autoplay');
    frame.setAttribute('referrerpolicy', 'strict-origin');
    frame.setAttribute('loading', 'eager');

    say('Cargando el juego…');
    const slow = setTimeout(() => say('Sigue cargando… los juegos grandes tardan un poco la primera vez.'), 8000);
    frame.addEventListener('load', () => {
      clearTimeout(slow);
      say('');
      frame.focus({ preventScroll: true });
    }, { once: true });

    off.hidden = true;
    screen.classList.add('is-on');
    led?.classList.add('is-on');
    screen.append(frame);
    if (fsButton && document.fullscreenEnabled) fsButton.hidden = false;
    if (restart) restart.hidden = false;
  }

  // Reiniciar: reload the game from scratch (saves kept in the browser stay).
  restart?.addEventListener('click', () => {
    if (!frame) return;
    say('Reiniciando…');
    frame.addEventListener('load', () => { say(''); frame.focus({ preventScroll: true }); }, { once: true });
    frame.src = frame.src;
  });

  // Controles: a small card with how to play, toggled from the dock.
  const setHelp = (open) => {
    if (!help || !helpPanel) return;
    helpPanel.hidden = !open;
    help.setAttribute('aria-expanded', String(open));
  };
  help?.addEventListener('click', () => setHelp(helpPanel.hidden));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && helpPanel && !helpPanel.hidden) { setHelp(false); help.focus(); } });
  document.addEventListener('click', (e) => {
    if (!helpPanel || helpPanel.hidden || !(e.target instanceof Node)) return;
    if (!helpPanel.contains(e.target) && !help.contains(e.target)) setHelp(false);
  });

  // In fullscreen the dock fades out while you play and comes back when the pointer moves.
  let idle = 0;
  const wake = () => {
    if (!dock || document.fullscreenElement !== bezel) return;
    dock.classList.remove('is-idle');
    clearTimeout(idle);
    idle = setTimeout(() => { if (helpPanel?.hidden !== false) dock.classList.add('is-idle'); }, 2500);
  };
  bezel.addEventListener('pointermove', wake, { passive: true });

  play.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    start();
  });

  // «Jugar» on the shelf links here with #jugar: load straight away, and drop the hash so a reload or a shared link does not.
  if (location.hash === '#jugar') {
    history.replaceState(history.state, '', location.pathname + location.search);
    bezel.scrollIntoView({ block: 'start', behavior: 'instant' });
    start();
  }
  window.addEventListener('pagehide', () => clearTimeout(idle));

  // In fullscreen the browser takes Esc for itself, so games that open their menu with Esc kicked you out.
  // Chrome and Edge let the page keep Esc (holding it still leaves fullscreen); elsewhere we explain how to come back.
  const canLockKeys = !!(navigator.keyboard && typeof navigator.keyboard.lock === 'function');
  const fsLabel = fsButton?.querySelector('span');
  let wantFs = false;

  function refocus() {
    if (frame && document.activeElement !== frame) frame.focus({ preventScroll: true });
  }

  fsButton?.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) {
        wantFs = false;
        await document.exitFullscreen();
      } else {
        wantFs = true;
        await bezel.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch {
      wantFs = false;
      say('Tu navegador no ha permitido la pantalla completa.');
    }
    refocus();
  });

  document.addEventListener('fullscreenchange', () => {
    const on = document.fullscreenElement === bezel;
    if (fsLabel) fsLabel.textContent = on ? 'Salir de pantalla completa' : 'Pantalla completa';
    if (on) wake(); else { clearTimeout(idle); dock?.classList.remove('is-idle'); }
    if (on) {
      if (canLockKeys) {
        navigator.keyboard.lock(['Escape']).then(
          () => say('Pantalla completa: mantén pulsado Esc para salir.'),
          () => say('Pulsa Esc para salir de la pantalla completa.'),
        );
      } else {
        say('Pulsa Esc para salir de la pantalla completa.');
      }
    } else {
      if (canLockKeys) navigator.keyboard.unlock();
      // Left by Esc instead of the button: the game keeps the keyboard, and one click brings fullscreen back.
      say(wantFs ? 'Has salido de la pantalla completa. Pulsa «Pantalla completa» para volver.' : '');
      wantFs = false;
    }
    setTimeout(refocus, 0);
  });

  // Keys that scroll the page while the game has lost focus go back to the game instead.
  const GAME_KEYS = new Set([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);
  document.addEventListener('keydown', (e) => {
    if (!frame || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName))) return;
    if (!GAME_KEYS.has(e.key)) return;
    e.preventDefault();
    refocus();
  });
})();
