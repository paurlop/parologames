// Public pages. Every feature is a module: it finds its markup, wires itself through the scope it receives and leaves
// nothing behind. All of them unmount on pagehide and mount again if the browser brings the page back from its cache.
// Every page works without this file.
(() => {
  'use strict';

  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const EASE = 'cubic-bezier(.22, 1, .36, 1)';
  const EASE_IO = 'cubic-bezier(.7, 0, .2, 1)';

  const $ = (sel, from = document) => from.querySelector(sel);
  const $$ = (sel, from = document) => [...from.querySelectorAll(sel)];
  const plainClick = (e) => !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  const inField = (t) => t instanceof HTMLElement && (t.isContentEditable || !!t.closest('input, textarea, select'));
  const fold = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text != null) n.textContent = text; return n; };

  const session = {
    set(key, value) { try { sessionStorage.setItem(key, value); } catch { /* private mode */ } },
  };
  const local = {
    get(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
  };

  /** Everything a module starts goes through its scope, so one call to end() stops it all. */
  function createScope() {
    const ac = new AbortController();
    const cleanups = [];
    const scope = {
      get ended() { return ac.signal.aborted; },
      on(target, type, fn, opts) { target?.addEventListener(type, fn, { ...opts, signal: ac.signal }); },
      after(ms, fn) { const id = setTimeout(fn, ms); cleanups.push(() => clearTimeout(id)); return id; },
      observe(callback, opts, ...targets) {
        const io = new IntersectionObserver(callback, opts);
        targets.forEach((t) => io.observe(t));
        cleanups.push(() => io.disconnect());
      },
      /** Runs fn at most once per frame with the latest arguments. */
      frame(fn) {
        let id = 0;
        let args = [];
        cleanups.push(() => cancelAnimationFrame(id));
        return (...a) => { args = a; if (!id) id = requestAnimationFrame(() => { id = 0; fn(...args); }); };
      },
      /** A Web Animation that is dropped with the scope. */
      animate(node, frames, opts) {
        const a = node.animate(frames, { easing: EASE, ...opts });
        cleanups.push(() => a.cancel());
        return a;
      },
      cleanup(fn) { cleanups.push(fn); },
      end() { ac.abort(); cleanups.splice(0).forEach((fn) => fn()); },
    };
    return scope;
  }

  // ---- Header: gets its glass once the page moves under it. ----
  function topbar(s) {
    const bar = $('[data-topbar]');
    if (!bar) return;
    const sync = s.frame(() => bar.classList.toggle('is-stuck', scrollY > 8));
    s.on(window, 'scroll', sync, { passive: true });
    sync();
  }

  // ---- Boot screen: «Entrar» opens the iris and goes through the lens; /juegos starts on the same picture. ----
  function vault(s) {
    const box = $('[data-vault]');
    const enter = $('[data-enter]');
    if (!box || !enter) return;
    const [lens, pan, optic, logo, dock] = ['[data-lens]', '[data-pan]', '[data-optic]', '[data-logo]', '[data-dock-enter]'].map((q) => $(q, box));
    const blades = $('.iris-set', box);
    const ring = $('.barrel-turn', box);
    const shade = $('[data-shade]', box);
    const markBooted = () => session.set('parolo:booted', '1');
    s.after(2400, markBooted);
    let leaving = false;

    s.on(enter, 'click', (e) => {
      if (!plainClick(e)) return;
      markBooted();
      if (calm.matches || leaving || scrollY > innerHeight * 0.4) return;
      e.preventDefault();
      leaving = true;
      root.classList.add('booted');
      session.set('parolo:enter', '1');
      const v = box.getBoundingClientRect();
      const o = optic.getBoundingClientRect();
      const x = o.left - v.left + o.width / 2;
      const y = o.top - v.top + o.height / 2;
      const r = o.width * 0.305;
      const far = Math.hypot(Math.max(x, v.width - x), Math.max(y, v.height - y)) + 20;
      const go = (node, frames, opts) => node && s.animate(node, frames, { duration: 900, easing: EASE_IO, fill: 'forwards', ...opts });
      go(logo, { opacity: 0, transform: 'scale(1.12)' }, { duration: 260, easing: EASE });
      go(dock, { opacity: 0, transform: 'translateY(24px)' }, { duration: 320, easing: EASE });
      go(blades, { transform: 'scale(2.4) rotate(70deg)' }, { duration: 760 });
      go(ring, { transform: 'rotate(48deg)' });
      go(optic, { transform: `translate(-50%, -50%) scale(${(far / r).toFixed(2)})` });
      go(optic, { opacity: [1, 1, 0] }, { easing: 'linear' });
      go(lens, { clipPath: [`circle(${r * 1.05}px at ${x}px ${y}px)`, `circle(${far * 1.1}px at ${x}px ${y}px)`] });
      go(pan, { transform: 'none', translate: '0 0' });
      go(shade, { opacity: 1 });
      s.after(860, () => { location.href = enter.href; });
    });

    s.on(document, 'keydown', (e) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('a, button, input, textarea, select')) return;
      e.preventDefault();
      enter.click();
    });
    // A tap on the lens skips the boot sequence.
    s.on(optic, 'click', () => { root.classList.add('booted'); markBooted(); });

    // The picture behind the glass drifts with the pointer, as it would through a real lens.
    if (finePointer.matches && !calm.matches) {
      const drift = s.frame((px, py) => { if (!leaving) pan.style.translate = `${(px * -26).toFixed(1)}px ${(py * -16).toFixed(1)}px`; });
      s.on(box, 'pointermove', (e) => drift(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5), { passive: true });
    }
  }

  // ---- Featured game: the bar along the bottom swaps it in place and moves on by itself. ----
  function hero(s) {
    const box = $('[data-hero]');
    if (!box) return;
    const stage = $('[data-hero-tone]', box);
    const scene = $('[data-scene]', box);
    const copy = $('[data-hero-copy]', box);
    const cart = $('[data-cartucho]', box);
    const labelImg = $('[data-label-img]', box);
    const video = $('[data-hero-video]', box);
    const cursor = $('[data-cursor]', box);
    const bar = $('[data-bar]', box);
    const pause = $('[data-hero-pause]', box);
    const picks = $$('[data-pick]', box);
    let at = Math.max(0, picks.findIndex((p) => p.classList.contains('is-on')));
    let turn = 0;
    let visible = true;
    let trailer = picks[at]?.dataset.trailer || video?.dataset.src || '';

    // The trailer runs inside the cartridge's label, muted, and only while the hero is on screen.
    const syncVideo = () => {
      if (!video) return;
      if (calm.matches || !trailer) {
        stage.classList.remove('is-playing');
        if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
        return;
      }
      if (!visible) { video.pause(); return; }
      if (video.getAttribute('src') !== trailer) { stage.classList.remove('is-playing'); video.src = trailer; }
      video.play().catch(() => {});
    };
    s.on(video, 'playing', () => stage.classList.add('is-playing'));
    s.cleanup(() => video?.pause());
    s.after(900, syncVideo);

    const setBackground = async (src, my, origin) => {
      if (!scene) return;
      const old = $$('.scene-img', scene);
      const drop = () => old.forEach((i) => i.remove());
      if (!src) { drop(); return; }
      const img = el('img', 'scene-img');
      img.alt = '';
      img.src = src;
      try { await img.decode(); } catch { /* shown as it loads */ }
      if (my !== turn || s.ended) return;
      scene.append(img);
      if (calm.matches) { drop(); return; }
      const r = scene.getBoundingClientRect();
      const a = origin
        ? s.animate(img, { clipPath: [`circle(0px at ${origin.x - r.left}px ${origin.y - r.top}px)`, `circle(${Math.ceil(Math.hypot(r.width, r.height))}px at ${origin.x - r.left}px ${origin.y - r.top}px)`] }, { duration: 1100, easing: EASE_IO })
        : s.animate(img, { opacity: [0, 1] }, { duration: 800, easing: 'ease' });
      a.finished.then(drop, () => {});
    };

    const fill = (d) => {
      $('[data-hero-badge]', box).textContent = d.badge;
      $('[data-hero-title]', box).textContent = d.title;
      $('[data-hero-sub]', box).textContent = d.sub;
      $('[data-hero-size]', box).textContent = d.size;
      $('[data-hero-genres]', box).replaceChildren(...(d.genres || '').split('|').filter(Boolean).map((g) => el('span', 'genre', g)));
      const dl = $('[data-hero-dl]', box);
      dl.hidden = !d.dl;
      $('span', dl).textContent = d.dl || 'Descargar';
    };

    const show = async (i, origin = null) => {
      if (i === at || !picks[i]) return;
      const my = ++turn;
      const pick = picks[i];
      const d = pick.dataset;
      at = i;
      picks.forEach((p, n) => {
        p.classList.toggle('is-on', n === i);
        if (n === i) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
      });
      cursor.style.transform = `translateX(${i * 100}%)`;
      stage.className = stage.className.replace(/\btone-\S+/, `tone-${d.tone}`);
      // The links change at once, even if the copy is still fading.
      const href = pick.getAttribute('href');
      $('[data-hero-play]', box).href = href;
      $('[data-hero-dl]', box).href = `${href}/descargar`;
      tick();
      setBackground(d.bg, my, origin);
      const parts = [...copy.children];
      if (!calm.matches) {
        const outs = [...parts.map((p, n) => s.animate(p, { opacity: 0, transform: 'translateY(-10px)' }, { duration: 170, delay: n * 14, easing: 'ease-in', fill: 'both' })),
          s.animate(cart, { opacity: 0, transform: 'translate(30px, -16px) rotate(2deg)' }, { duration: 210, easing: 'ease-in', fill: 'both' })];
        await Promise.all(outs.map((a) => a.finished)).catch(() => {});
        if (my !== turn || s.ended) return;
        outs.forEach((a) => a.cancel());
      }
      fill(d);
      labelImg.hidden = !d.bg;
      if (d.bg) labelImg.src = d.bg;
      $('[data-label-name]', box).textContent = d.title;
      trailer = d.trailer;
      stage.classList.remove('is-playing');
      s.after(500, () => { if (my === turn) syncVideo(); });
      if (calm.matches) return;
      parts.forEach((p, n) => s.animate(p, { opacity: [0, 1], transform: ['translateY(18px)', 'none'] }, { duration: 560, delay: n * 45, fill: 'backwards' }));
      s.animate(cart, { opacity: [0, 1], transform: ['translate(46px, 26px) rotate(3deg)', 'none'] }, { duration: 760, fill: 'backwards' });
    };

    // The bar is the clock: when its animation ends, the next game comes in. Holding it holds the change.
    let stopped = false;
    const hold = () => stage.classList.toggle('is-held', document.hidden || !visible || box.matches(':hover') || box.contains(document.activeElement));
    function tick() {
      stage.classList.remove('is-ticking');
      if (picks.length < 2 || stopped || calm.matches) return;
      void bar.offsetWidth; // restart the animation
      stage.classList.add('is-ticking');
      hold();
    }
    s.on(bar, 'animationend', () => show((at + 1) % picks.length));
    for (const type of ['pointerenter', 'pointerleave', 'focusin']) s.on(box, type, hold);
    s.on(box, 'focusout', () => requestAnimationFrame(hold));
    s.on(document, 'visibilitychange', hold);
    s.on(calm, 'change', () => { tick(); syncVideo(); });
    s.cleanup(() => stage.classList.remove('is-ticking', 'is-held'));

    if (picks.length > 1) {
      s.on(box, 'click', (e) => {
        const pick = e.target instanceof Element ? e.target.closest('[data-pick]') : null;
        if (!pick || !plainClick(e)) return;
        e.preventDefault();
        const r = pick.getBoundingClientRect();
        show(picks.indexOf(pick), { x: e.clientX || r.left + r.width / 2, y: e.clientY || r.top + r.height / 2 });
      });
      if (pause && !calm.matches) {
        pause.hidden = false;
        s.on(pause, 'click', () => {
          stopped = !stopped;
          pause.setAttribute('aria-pressed', String(stopped));
          tick();
        });
      }
      s.after(2500, () => picks.forEach((p) => { if (p.dataset.bg) new Image().src = p.dataset.bg; }));
    }
    s.observe(([en]) => { visible = en.isIntersecting; hold(); syncVideo(); }, { threshold: 0.15 }, box);

    if (cart && finePointer.matches && !calm.matches) {
      const turnCart = s.frame((x, y) => { cart.style.setProperty('--rx', x.toFixed(3)); cart.style.setProperty('--ry', y.toFixed(3)); });
      s.on(box, 'pointermove', (e) => turnCart(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });
    }
    tick();
  }

  // ---- «Seguir jugando»: the last game opened in this browser goes first. ----
  function resume() {
    const m = $('[data-player]') && location.pathname.match(/^\/juegos\/([a-z0-9-]+)\/?$/);
    const title = $('[data-game-title]')?.textContent.trim();
    if (m && title) local.set('parolo:last', { slug: m[1], title, at: Date.now() });
    const last = local.get('parolo:last');
    if (!last || !/^[a-z0-9-]+$/.test(last.slug || '') || !last.title) return;
    const slot = $(`[data-shelf] .cart-slot[data-slug="${last.slug}"]`);
    if (slot && !$('.cart-badge-resume', slot)) {
      $('[data-shelf] .cart-badge-resume')?.remove();
      slot.parentElement.prepend(slot);
      $('.cart-badge', slot)?.remove();
      $('.cart', slot).prepend(el('span', 'cart-badge cart-badge-resume', 'Seguir jugando'));
    }
    const note = $('[data-resume-note]');
    if (note) {
      const a = el('a', '', last.title);
      a.href = `/juegos/${last.slug}`;
      note.replaceChildren('Seguir jugando: ', a);
    }
  }

  // ---- Shelf: filters with FLIP (cards travel to their new place). The header search drives it too. ----
  const shelfBus = { query: null };
  function shelf(s) {
    const list = $('[data-shelf]');
    if (!list) return;
    const section = list.closest('section');
    const slots = $$('.cart-slot', list);
    const chips = $$('[data-filters] [data-filter]');
    const empty = $('[data-filter-empty]');
    const count = $('[data-shelf-count]');
    const input = $('[data-search-input]');
    const total = count?.textContent;
    const state = { key: '', q: '' };
    let turn = 0;

    const fits = (slot) => {
      const d = slot.dataset;
      const genres = (d.genres || '').split('|');
      if (state.key === 'desktop' && d.desktop !== '1') return false;
      if (state.key.startsWith('g:') && !genres.includes(state.key.slice(2))) return false;
      return !state.q || fold(`${d.title} ${genres.join(' ')} ${$('.poster-tag', slot)?.textContent || ''}`).includes(state.q);
    };

    const apply = async () => {
      const my = ++turn;
      const next = new Set(slots.filter(fits));
      chips.forEach((c) => {
        const on = c.dataset.filter === state.key;
        c.classList.toggle('is-on', on);
        c.setAttribute('aria-pressed', String(on));
      });
      if (count) count.textContent = state.key || state.q ? `${next.size} de ${slots.length}` : total;
      // The section keeps its height, so nothing below jumps while filtering.
      if (!section.style.minHeight) section.style.minHeight = `${section.offsetHeight}px`;
      const before = new Map(slots.filter((x) => !x.hidden).map((x) => [x, x.getBoundingClientRect()]));
      if (!calm.matches) {
        const leaving = [...before.keys()].filter((x) => !next.has(x))
          .map((x) => s.animate(x, { opacity: 0, transform: 'scale(.95)' }, { duration: 130, easing: 'ease-in', fill: 'forwards' }));
        if (leaving.length) {
          await Promise.all(leaving.map((a) => a.finished)).catch(() => {});
          leaving.forEach((a) => a.cancel());
          if (my !== turn || s.ended) return;
        }
      }
      slots.forEach((x) => { x.hidden = !next.has(x); });
      if (empty) empty.hidden = next.size > 0;
      if (calm.matches) return;
      for (const x of next) {
        const from = before.get(x);
        const to = x.getBoundingClientRect();
        if (!from) s.animate(x, { opacity: [0, 1], transform: ['scale(.94)', 'none'] }, { duration: 420 });
        else if (from.left !== to.left || from.top !== to.top) s.animate(x, { transform: [`translate(${from.left - to.left}px, ${from.top - to.top}px)`, 'none'] }, { duration: 520 });
      }
    };

    s.on($('[data-filters]'), 'click', (e) => {
      const chip = e.target instanceof Element ? e.target.closest('[data-filter]') : null;
      if (!chip) return;
      state.key = chip.classList.contains('is-on') ? '' : chip.dataset.filter;
      apply();
    });
    s.on($('[data-filter-reset]'), 'click', () => {
      state.key = ''; state.q = '';
      if (input) input.value = '';
      apply();
      chips[0]?.focus();
    });
    s.on(window, 'resize', s.frame(() => { if (!state.key && !state.q) section.style.minHeight = ''; }));
    shelfBus.query = (q) => { if (fold(q) !== state.q) { state.q = fold(q); apply(); } };
    s.cleanup(() => { shelfBus.query = null; });

    // Cards lean towards the pointer and catch the light where it is.
    if (finePointer.matches) {
      const lean = s.frame((cart, x, y) => {
        const r = cart.getBoundingClientRect();
        const px = (x - r.left) / r.width;
        const py = (y - r.top) / r.height;
        cart.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        cart.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        if (calm.matches) return;
        cart.style.setProperty('--rx', (px * 2 - 1).toFixed(3));
        cart.style.setProperty('--ry', (py * 2 - 1).toFixed(3));
      });
      slots.forEach((slot) => {
        const cart = $('.cart', slot);
        s.on(slot, 'pointermove', (e) => { cart.classList.add('is-tilting'); lean(cart, e.clientX, e.clientY); }, { passive: true });
        s.on(slot, 'pointerleave', () => requestAnimationFrame(() => {
          cart.classList.remove('is-tilting');
          cart.style.setProperty('--rx', '0');
          cart.style.setProperty('--ry', '0');
        }));
      });
    }

    // The clicked poster grows into the console's screen on the game page.
    s.on(list, 'click', (e) => {
      const poster = e.target instanceof Element ? e.target.closest('a.poster') : null;
      if (poster && plainClick(e)) $('.poster-art', poster).style.viewTransitionName = 'screen';
    });
    s.cleanup(() => $$('.poster-art', list).forEach((p) => { p.style.viewTransitionName = ''; }));
  }

  // ---- Quick look at a game. Without <dialog> the link just goes to the game page. ----
  function sheets(s) {
    if (typeof HTMLDialogElement !== 'function') return;
    s.on(document, 'click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      const opener = t?.closest('[data-sheet-open]');
      if (opener && plainClick(e)) {
        const sheet = document.getElementById(opener.dataset.sheetOpen);
        if (sheet) { e.preventDefault(); sheet.showModal(); }
        return;
      }
      if (t?.closest('[data-sheet-close]')) t.closest('dialog').close();
      else if (t?.matches('[data-sheet]')) t.close();
    });
    s.cleanup(() => $$('[data-sheet][open]').forEach((d) => d.close()));
  }

  // ---- Search: «/» or Ctrl/Cmd+K from anywhere; results as you type, arrows and Intro to choose. ----
  function search(s) {
    const form = $('[data-search]');
    const input = $('[data-search-input]');
    if (!form || !input) return;
    const panel = $('[data-search-panel]', form);
    const list = $('[data-search-list]', form);
    const none = $('[data-search-empty]', form);
    const status = $('[data-search-status]', form);
    let games = null;
    let found = [];
    let active = -1;

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'qs-list');
    input.setAttribute('aria-expanded', 'false');

    const load = async () => {
      if (games) return;
      try { games = await (await fetch('/buscar.json', { headers: { accept: 'application/json' } })).json(); } catch { games = null; }
    };
    const setOpen = (open) => { panel.hidden = !open; input.setAttribute('aria-expanded', String(open)); };
    const setActive = (i) => {
      active = i;
      [...list.children].forEach((o, n) => { o.classList.toggle('is-active', n === i); o.setAttribute('aria-selected', String(n === i)); });
      if (i >= 0) input.setAttribute('aria-activedescendant', `qs-${i}`); else input.removeAttribute('aria-activedescendant');
    };
    const render = () => {
      if (!games) return;
      const q = fold(input.value);
      found = games.filter((g) => !q || fold(`${g.title} ${(g.genres || []).join(' ')} ${g.tagline || ''}`).includes(q)).slice(0, 6);
      list.replaceChildren(...found.map((g, i) => {
        const li = el('li', `qs-opt${g.tone ? ` tone-${g.tone}` : ''}`);
        li.id = `qs-${i}`;
        li.setAttribute('role', 'option');
        if (g.cover) { const img = el('img'); img.alt = ''; img.src = g.cover; img.width = 42; img.height = 56; li.append(img); } else li.append(el('span', 'noart', [...g.title][0]));
        const text = el('span');
        text.append(el('b', '', g.title), el('small', '', (g.genres || []).slice(0, 2).join(', ') || 'Juego'));
        li.append(text);
        return li;
      }));
      none.hidden = found.length > 0;
      setActive(q && found.length ? 0 : -1);
      setOpen(true);
      status.textContent = q ? (found.length === 1 ? '1 juego encontrado' : `${found.length} juegos encontrados`) : '';
    };
    const go = (i) => { if (found[i]) location.href = `/juegos/${encodeURIComponent(found[i].slug)}`; };

    s.on(input, 'focus', async () => { await load(); if (document.activeElement === input) render(); });
    s.on(input, 'input', async () => { shelfBus.query?.(input.value); await load(); render(); });
    s.on(input, 'keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!found.length) return;
        e.preventDefault();
        if (panel.hidden) setOpen(true);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setActive((active + step + found.length) % found.length);
      } else if (e.key === 'Enter' && !panel.hidden && active >= 0) {
        e.preventDefault();
        go(active);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (input.value) { input.value = ''; shelfBus.query?.(''); render(); } else { setOpen(false); input.blur(); }
      }
    });
    s.on(list, 'pointermove', (e) => { const o = e.target.closest?.('.qs-opt'); if (o) setActive([...list.children].indexOf(o)); });
    s.on(list, 'mousedown', (e) => e.preventDefault()); // keep the focus in the box
    s.on(list, 'click', (e) => { const o = e.target.closest?.('.qs-opt'); if (o) go([...list.children].indexOf(o)); });
    s.on(form, 'focusout', (e) => { if (!form.contains(e.relatedTarget)) setOpen(false); });
    s.on(form, 'submit', (e) => {
      if (!shelfBus.query) return;
      e.preventDefault();
      setOpen(false);
      $('#estanteria')?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
    });
    s.on(document, 'keydown', (e) => {
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !inField(e.target);
      const k = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k';
      if ((!slash && !k) || e.defaultPrevented || $('dialog[open]')) return;
      e.preventDefault();
      input.focus();
      input.select();
    });
    const initial = new URLSearchParams(location.search).get('q');
    if (initial && shelfBus.query) {
      input.value = initial.slice(0, 60);
      shelfBus.query(input.value);
      $('#estanteria')?.scrollIntoView();
    }
    s.cleanup(() => setOpen(false));
  }

  // ---- The trailer behind the play button: muted, only on screen, never with reduced motion. ----
  function trailers(s) {
    const videos = $$('video[data-trailer]');
    if (!videos.length) return;
    s.observe((entries) => entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting && !calm.matches) target.play().catch(() => {}); else target.pause();
    }), {}, ...videos);
    const sync = () => videos.forEach((v) => { v.hidden = calm.matches; if (calm.matches) v.pause(); });
    s.on(calm, 'change', sync);
    sync();
    s.cleanup(() => videos.forEach((v) => v.pause()));
  }

  // ---- Share: the phone's own sheet, or copy the link. ----
  function share(s) {
    const btn = $('[data-share]');
    if (!btn || (!navigator.share && !navigator.clipboard)) return;
    const status = $('[data-share-status]');
    const url = $('link[rel="canonical"]')?.href || location.href.split('#')[0];
    const say = (t) => { status.textContent = t; s.after(3000, () => { status.textContent = ''; }); };
    btn.hidden = false;
    s.on(btn, 'click', async () => {
      const data = { title: btn.dataset.shareTitle, text: btn.dataset.shareText || btn.dataset.shareTitle, url };
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        try { await navigator.share(data); return; } catch (err) { if (err?.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(url); say('Enlace copiado'); } catch { say(url); }
    });
  }

  // ---- Screenshots, enlarged. ----
  function lightbox(s) {
    const box = $('[data-lightbox]');
    const shots = $$('[data-shot]');
    if (!box || !shots.length || typeof box.showModal !== 'function') return;
    const img = $('[data-lightbox-img]', box);
    const count = $('[data-lightbox-count]', box);
    let i = 0;
    const show = (n) => {
      i = (n + shots.length) % shots.length;
      img.src = shots[i].href;
      count.textContent = `${i + 1} / ${shots.length}`;
    };
    shots.forEach((a, n) => s.on(a, 'click', (e) => { if (plainClick(e)) { e.preventDefault(); show(n); box.showModal(); } }));
    s.on($('[data-lightbox-close]', box), 'click', () => box.close());
    s.on($('[data-lightbox-prev]', box), 'click', () => show(i - 1));
    s.on($('[data-lightbox-next]', box), 'click', () => show(i + 1));
    s.on(box, 'click', (e) => { if (e.target === box) box.close(); });
    s.on(box, 'keydown', (e) => { if (e.key === 'ArrowLeft') show(i - 1); else if (e.key === 'ArrowRight') show(i + 1); });
    s.on(box, 'close', () => shots[i]?.focus());
  }

  // ---- Ratings: one vote per browser (a random id in localStorage) that can be changed. ----
  function ratings(s) {
    const rate = $('[data-rate]');
    if (!rate) return;
    const slug = rate.dataset.rate;
    const group = $('.rate-input', rate);
    const btns = $$('[data-stars]', rate);
    const status = $('[data-rate-status]', rate);
    let voter = local.get('parolo:voter');
    if (typeof voter !== 'string' || !/^[a-f0-9]{32}$/.test(voter)) {
      voter = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
      local.set('parolo:voter', voter);
    }
    const votes = local.get('parolo:votes') || {};
    const paint = (n) => btns.forEach((b) => {
      const v = Number(b.dataset.stars);
      b.classList.toggle('on', v <= n);
      b.setAttribute('aria-checked', String(v === n));
      b.tabIndex = (n ? v === n : v === 1) ? 0 : -1;
    });
    const vote = async (stars) => {
      paint(stars);
      status.textContent = 'Guardando…';
      try {
        const res = await fetch(`/juegos/${slug}/valorar`, {
          method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ stars, voter }), credentials: 'same-origin',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'No se ha podido guardar.');
        votes[slug] = stars;
        local.set('parolo:votes', votes);
        $('[data-rate-avg]', rate).textContent = data.avg.toFixed(1).replace('.', ',');
        $('[data-rate-count]', rate).textContent = `${data.count} ${data.count === 1 ? 'voto' : 'votos'}`;
        $$('[data-rate-bar] span', rate).forEach((x, k) => x.classList.toggle('on', data.avg >= k + 0.75));
        status.textContent = `Le has dado ${stars} ${stars === 1 ? 'estrella' : 'estrellas'}. Puedes cambiarlo cuando quieras.`;
      } catch (err) {
        paint(votes[slug] || 0);
        status.textContent = err.message || 'No se ha podido guardar.';
      }
    };
    paint(votes[slug] || 0);
    $('[data-rate-mine]', rate).hidden = false;
    btns.forEach((b) => {
      s.on(b, 'pointerenter', (e) => { if (e.pointerType === 'mouse') paint(Number(b.dataset.stars)); });
      s.on(b, 'click', () => vote(Number(b.dataset.stars)));
    });
    s.on(group, 'pointerleave', () => paint(votes[slug] || 0));
    s.on(group, 'keydown', (e) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const n = Math.min(5, Math.max(1, (votes[slug] || 0) + step));
      btns[n - 1].focus();
      vote(n);
    });
  }

  // ---- Mailbox: counts, checks as you go, shows that it is sending and confirms in place. ----
  function mailbox(s) {
    const box = $('[data-mail]');
    const form = $('[data-mail-form]');
    if (!box || !form) return;
    const msg = form.elements.mensaje;
    const count = $('[data-count]', form);
    const send = $('[data-send]', form);
    const label = $('[data-send-label]', form);
    const formError = $('[data-form-error]', form);
    let touched = false;
    let busy = false;

    const setError = (key, text) => {
      const p = $(`[data-error="${key}"]`, form);
      if (p) { p.textContent = text || ''; p.hidden = !text; }
      if (key === 'message') { if (text) msg.setAttribute('aria-invalid', 'true'); else msg.removeAttribute('aria-invalid'); }
    };
    const check = () => {
      const n = msg.value.trim().length;
      const text = n === 0 ? 'Escribe un mensaje.' : n < 5 ? 'Cuéntame un poco más: al menos 5 letras.' : '';
      setError('message', text);
      return !text;
    };
    const sync = () => {
      count.textContent = `${msg.value.length} / 2000`;
      count.classList.toggle('is-near', msg.value.length > 1800);
    };
    const setBusy = (on) => {
      busy = on;
      form.classList.toggle('is-sending', on);
      send.setAttribute('aria-disabled', String(on));
      label.textContent = on ? 'Enviando…' : 'Enviar';
    };
    s.on(msg, 'input', () => { sync(); if (touched) check(); });
    s.on(msg, 'blur', () => { if (msg.value.trim()) { touched = true; check(); } });
    s.on(form, 'submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      touched = true;
      formError.hidden = true;
      if (!check()) { msg.focus(); return; }
      setBusy(true);
      try {
        const res = await fetch(form.action, { method: 'POST', headers: { accept: 'application/json' }, body: new URLSearchParams(new FormData(form)), credentials: 'same-origin' });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          const done = $('[data-sent-template]', box).content.cloneNode(true);
          form.hidden = true;
          box.append(done);
          const card = $('[data-sent]', box);
          card.focus();
          card.scrollIntoView({ block: 'nearest' });
          return;
        }
        if (data.errors) {
          Object.entries(data.errors).forEach(([k, v]) => setError(k, v));
          msg.focus();
        } else throw new Error(data.error);
      } catch (err) {
        formError.textContent = err?.message && !(err instanceof TypeError) ? err.message : 'No se ha podido enviar. Comprueba tu conexión y vuelve a intentarlo; tu mensaje sigue aquí.';
        formError.hidden = false;
      } finally {
        setBusy(false);
      }
    });
    s.on(box, 'click', (e) => {
      if (!(e.target instanceof Element) || !e.target.closest('[data-again]')) return;
      e.preventDefault();
      $('[data-sent]', box).remove();
      form.reset();
      touched = false;
      setError('message', '');
      form.hidden = false;
      sync();
      msg.focus();
    });
    sync();
  }

  // ---- Lifecycle ----
  const MODULES = [topbar, vault, hero, resume, shelf, sheets, search, trailers, share, lightbox, ratings, mailbox];
  let scopes = [];
  const mount = () => {
    if (scopes.length) return;
    scopes = MODULES.map((module) => {
      const scope = createScope();
      // One broken module must not take the others down.
      try { module(scope); } catch (err) { console.error(err); }
      return scope;
    });
  };
  const unmount = () => { scopes.splice(0).forEach((scope) => scope.end()); };
  mount();
  addEventListener('pagehide', unmount);
  addEventListener('pageshow', (e) => { if (e.persisted) { root.classList.remove('arriving'); mount(); } });
})();
