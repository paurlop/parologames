// Public pages: boot screen interactions and the cartridge → console transition. Everything here is optional sugar;
// every page works without JavaScript.
(() => {
  'use strict';

  const store = {
    get(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem(key, value); } catch { /* private mode: ignore */ } },
  };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- Splash ----
  const enter = document.querySelector('[data-enter]');
  if (enter) {
    const root = document.documentElement;
    const screen = document.querySelector('[data-boot]');
    const bezel = document.querySelector('.bezel-boot');
    const logo = document.querySelector('[data-logo]');
    const dpad = document.querySelector('[data-dpad]');
    const markBooted = () => store.set('parolo:booted', '1');
    setTimeout(markBooted, 2000);

    // A tap on the screen skips the boot sequence.
    screen?.addEventListener('click', () => {
      root.classList.add('booted');
      markBooted();
    });

    // Intro presses the A button; the arrows press the d-pad and nudge the logo one pixel step.
    const DIRS = { ArrowUp: ['up', 0, -1], ArrowDown: ['down', 0, 1], ArrowLeft: ['left', -1, 0], ArrowRight: ['right', 1, 0] };
    let nudge = [0, 0];
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('a, button, input, textarea, select')) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        enter.click();
        return;
      }
      const dir = DIRS[e.key];
      if (!dir || !dpad || window.scrollY > 40) return;
      e.preventDefault();
      dpad.classList.add(`is-${dir[0]}`);
      if (logo && !calm.matches) {
        nudge = [Math.max(-3, Math.min(3, nudge[0] + dir[1])), Math.max(-3, Math.min(3, nudge[1] + dir[2]))];
        logo.style.setProperty('--nx', `${nudge[0] * 4}px`);
        logo.style.setProperty('--ny', `${nudge[1] * 4}px`);
      }
    });
    document.addEventListener('keyup', (e) => {
      const dir = DIRS[e.key];
      if (dir && dpad) dpad.classList.remove(`is-${dir[0]}`);
    });

    // Pointer: the screen glass catches the light and the console turns a degree or two.
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (bezel && screen && finePointer.matches) {
      let frame = 0;
      let last = null;
      const apply = () => {
        frame = 0;
        if (!last) return;
        const x = last.clientX / window.innerWidth - 0.5;
        const y = last.clientY / window.innerHeight - 0.5;
        screen.style.setProperty('--gx', `${Math.round(30 + x * 50)}%`);
        if (!calm.matches) {
          bezel.style.setProperty('--ry', `${(x * 3).toFixed(2)}deg`);
          bezel.style.setProperty('--rx', `${(-y * 2.4).toFixed(2)}deg`);
        }
      };
      window.addEventListener('pointermove', (e) => {
        last = e;
        if (!frame) frame = requestAnimationFrame(apply);
      }, { passive: true });
      document.addEventListener('pointerleave', () => {
        bezel.style.setProperty('--rx', '0deg');
        bezel.style.setProperty('--ry', '0deg');
      });
    }
  }

  // ---- Vault: pressing Entrar opens the iris all the way before leaving. ----
  const vault = document.querySelector('[data-vault]');
  const entrar = document.querySelector('[data-enter]');
  if (vault && entrar) {
    entrar.addEventListener('click', (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || calm.matches) return;
      e.preventDefault();
      document.documentElement.classList.add('booted');
      vault.classList.add('is-entering');
      setTimeout(() => { location.href = entrar.href; }, 420);
    });
  }

  // ---- Catalogue hero: the switcher swaps the featured game in place and advances on its own every few seconds. ----
  const hero = document.querySelector('[data-hero]');
  if (hero) {
    const $ = (sel) => hero.querySelector(sel);
    const picks = [...hero.querySelectorAll('[data-pick]')];
    const video = $('[data-hero-video]');
    const bg = $('[data-hero-bg]');
    const ROTATE_MS = 9000;
    const setText = (el, text) => { if (!el) return; el.textContent = text; el.hidden = !text; };

    // The trailer plays muted behind the copy; with reduced motion only the still image is shown.
    const loadVideo = (src) => {
      if (!video) return;
      hero.classList.remove('is-playing');
      if (!src || calm.matches) { video.removeAttribute('src'); video.load(); return; }
      video.src = src;
      video.play().catch(() => {});
    };
    video?.addEventListener('playing', () => hero.classList.add('is-playing'));
    loadVideo(video?.dataset.src || '');

    const swap = (pick) => {
      const d = pick.dataset;
      setText($('[data-hero-title]'), d.title);
      setText($('[data-hero-sub]'), d.sub);
      const gEl = $('[data-hero-genres]');
      if (gEl) {
        const list = (d.genres || '').split('|').filter(Boolean);
        gEl.replaceChildren(...list.map((g) => { const s = document.createElement('span'); s.className = 'hero-genre'; s.textContent = g; return s; }));
        gEl.hidden = !list.length;
      }
      const play = $('[data-hero-play]');
      if (play) play.href = d.href;
      const dl = $('[data-hero-dl]');
      if (dl) {
        dl.hidden = !d.dl;
        dl.href = `${d.href}/descargar`;
        const t = dl.querySelector('span');
        if (t) t.textContent = d.dl || 'Descargar';
      }
      if (bg) {
        if (d.bg) { bg.src = d.bg; bg.hidden = false; } else { bg.removeAttribute('src'); bg.hidden = true; }
      }
      const box = $('.hero-box-case');
      if (box) {
        box.replaceChildren();
        if (d.cover) {
          const img = new Image();
          img.src = d.cover; img.alt = ''; img.width = 600; img.height = 800; img.decoding = 'async';
          box.append(img);
        } else {
          const m = document.createElement('span');
          m.className = 'hero-box-mono';
          m.textContent = [...d.title.trim()][0] || '?';
          box.append(m);
        }
      }
      loadVideo(d.trailer);
      picks.forEach((p) => {
        const on = p === pick;
        p.classList.toggle('is-on', on);
        if (on) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
      });
    };
    const show = (pick) => {
      if (!pick || pick.classList.contains('is-on')) return;
      if (calm.matches) { swap(pick); return; }
      hero.classList.add('is-swapping');
      setTimeout(() => { swap(pick); hero.classList.remove('is-swapping'); restart(); }, 280);
    };

    // Auto-advance: the active card's bar fills up, then the next game comes in. Paused while the pointer or focus is
    // inside the hero, when the tab is hidden, and never with reduced motion.
    let timer = 0;
    const paused = () => calm.matches || document.hidden || hero.matches(':hover') || hero.contains(document.activeElement);
    const restart = () => {
      clearTimeout(timer);
      hero.classList.remove('is-ticking');
      if (picks.length < 2 || paused()) return;
      void hero.offsetWidth; // restart the CSS progress animation
      hero.style.setProperty('--rotate', `${ROTATE_MS}ms`);
      hero.classList.add('is-ticking');
      timer = setTimeout(() => {
        const i = picks.findIndex((p) => p.classList.contains('is-on'));
        show(picks[(i + 1) % picks.length]);
      }, ROTATE_MS);
    };
    hero.addEventListener('click', (e) => {
      const pick = e.target instanceof Element ? e.target.closest('[data-pick]') : null;
      if (!pick || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      show(pick);
    });
    hero.addEventListener('pointerenter', restart);
    hero.addEventListener('pointerleave', () => setTimeout(restart, 0));
    hero.addEventListener('focusin', restart);
    hero.addEventListener('focusout', () => setTimeout(restart, 0));
    document.addEventListener('visibilitychange', restart);
    calm.addEventListener?.('change', restart);
    restart();
  }

  // ---- Shelf → game page: the clicked cartridge is pushed in, and its label morphs into the console's label. ----
  document.addEventListener('click', (e) => {
    const cart = e.target instanceof Element ? e.target.closest('a.cart, a.poster') : null;
    if (!cart || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    cart.classList.add('is-inserting');
    const lbl = cart.querySelector('.label, .poster-art');
    if (lbl) lbl.style.viewTransitionName = 'cart-label';
  });
  const local = {
    get(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
  };

  // ---- Trailers: muted loops that respect reduced motion and stop when off screen. ----
  const videos = [...document.querySelectorAll('video[data-trailer]')];
  if (videos.length) {
    const sync = () => videos.forEach((v) => { if (calm.matches) { v.pause(); v.removeAttribute('autoplay'); } });
    sync();
    calm.addEventListener?.('change', sync);
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => entries.forEach((en) => {
        const v = en.target;
        if (!v.getAttribute('src') || calm.matches) return;
        if (en.isIntersecting) v.play().catch(() => {}); else v.pause();
      }));
      videos.forEach((v) => io.observe(v));
    }
  }

  // ---- «Seguir jugando»: the last game opened in this browser goes first. ----
  const playerEl = document.querySelector('[data-player]');
  const shareBtn = document.querySelector('[data-share]');
  if (playerEl) {
    const m = location.pathname.match(/^\/juegos\/([a-z0-9-]+)\/?$/);
    const title = document.querySelector('.display-game')?.textContent.trim();
    if (m && title) local.set('parolo:last', { slug: m[1], title, at: Date.now() });
  }
  const last = local.get('parolo:last');
  if (last && /^[a-z0-9-]+$/.test(last.slug || '')) {
    const slot = document.querySelector(`[data-shelf] .cart-slot[data-slug="${last.slug}"]`);
    if (slot) {
      slot.parentElement.prepend(slot);
      slot.classList.add('is-resume');
      const badge = document.createElement('span');
      badge.className = 'cart-badge cart-badge-resume';
      badge.textContent = 'Seguir jugando';
      slot.querySelector('.cart-badge')?.remove();
      slot.prepend(badge);
    }
    const note = document.querySelector('.vault-note');
    if (note && last.title) {
      const a = document.createElement('a');
      a.href = `/juegos/${last.slug}`;
      a.textContent = last.title;
      note.replaceChildren('Seguir jugando: ', a);
    }
  }

  // ---- Shelf filters (genre / how it is played) and the quick search in the top bar. ----
  const searchForm = document.querySelector('[data-search]');
  const searchInput = document.querySelector('[data-search-input]');
  const shelfSlots = [...document.querySelectorAll('[data-shelf] .cart-slot')];
  const filters = document.querySelector('[data-filters]');
  const fold = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (shelfSlots.length) {
    const empty = document.querySelector('[data-filter-empty]');
    const state = { key: '', q: '' };
    const apply = () => {
      let shown = 0;
      const q = fold(state.q).trim();
      for (const s of shelfSlots) {
        const genres = (s.dataset.genres || '').split('|');
        const byKey = !state.key || state.key === 'web' || (state.key === 'desktop' ? s.dataset.desktop === '1' : genres.includes(state.key.slice(2)));
        const byQ = !q || fold(`${s.dataset.title} ${genres.join(' ')} ${s.querySelector('.poster-tag')?.textContent || ''}`).includes(q);
        const ok = byKey && byQ;
        s.hidden = !ok;
        if (ok) shown++;
      }
      if (empty) empty.hidden = shown > 0;
      filters?.querySelectorAll('[data-filter]').forEach((b) => {
        const on = b.dataset.filter === state.key;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    };
    if (filters) {
      filters.hidden = false;
      filters.addEventListener('click', (e) => {
        const b = e.target instanceof Element ? e.target.closest('[data-filter]') : null;
        if (!b) return;
        const key = b.dataset.filter;
        state.key = b.classList.contains('is-on') && key ? '' : key;
        apply();
      });
    }
    document.querySelector('[data-filter-reset]')?.addEventListener('click', () => {
      state.key = ''; state.q = '';
      if (searchInput) searchInput.value = '';
      apply();
    });
    if (searchForm && searchInput) {
      const initial = new URLSearchParams(location.search).get('q') || '';
      if (initial) { searchInput.value = initial.slice(0, 60); state.q = searchInput.value; apply(); }
      searchInput.addEventListener('input', () => { state.q = searchInput.value; apply(); });
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        state.q = searchInput.value; apply();
        document.querySelector('.shelf-sec')?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
      });
    }
  }
  // «/» jumps to the search box from anywhere (outside text fields).
  if (searchInput) {
    document.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select'))) return;
      e.preventDefault();
      searchInput.focus();
    });
  }

  // ---- Share: native sheet on phones, copy the link elsewhere. ----
  if (shareBtn) {
    const status = document.querySelector('[data-share-status]');
    const say = (t) => { if (status) { status.textContent = t; setTimeout(() => { status.textContent = ''; }, 3000); } };
    const url = document.querySelector('link[rel="canonical"]')?.href || location.href;
    if (navigator.share || navigator.clipboard) shareBtn.hidden = false;
    shareBtn.addEventListener('click', async () => {
      const data = { title: shareBtn.dataset.shareTitle, text: shareBtn.dataset.shareText || shareBtn.dataset.shareTitle, url };
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        try { await navigator.share(data); return; } catch (err) { if (err && err.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(url); say('Enlace copiado'); } catch { say(url); }
    });
  }

  // ---- Screenshot lightbox. ----
  const box = document.querySelector('[data-lightbox]');
  if (box && typeof box.showModal === 'function') {
    const shots = [...document.querySelectorAll('[data-shot]')];
    const img = box.querySelector('[data-lightbox-img]');
    const count = box.querySelector('[data-lightbox-count]');
    let i = 0;
    const show = (n) => {
      i = (n + shots.length) % shots.length;
      img.src = shots[i].href;
      count.textContent = `${i + 1} / ${shots.length}`;
    };
    shots.forEach((a, n) => a.addEventListener('click', (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); show(n); box.showModal();
    }));
    box.querySelector('[data-lightbox-close]')?.addEventListener('click', () => box.close());
    box.querySelector('[data-lightbox-prev]')?.addEventListener('click', () => show(i - 1));
    box.querySelector('[data-lightbox-next]')?.addEventListener('click', () => show(i + 1));
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(i - 1);
      else if (e.key === 'ArrowRight') show(i + 1);
    });
    box.addEventListener('close', () => shots[i]?.focus());
  }

  // ---- Ratings: one vote per browser (a random id kept in localStorage), changeable. ----
  const rate = document.querySelector('[data-rate]');
  if (rate && window.fetch) {
    const slug = rate.dataset.rate;
    const mine = rate.querySelector('[data-rate-mine]');
    const btns = [...rate.querySelectorAll('[data-stars]')];
    const status = rate.querySelector('[data-rate-status]');
    let voter = local.get('parolo:voter');
    if (typeof voter !== 'string' || !/^[a-f0-9]{32}$/.test(voter)) {
      const b = new Uint8Array(16); crypto.getRandomValues(b);
      voter = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
      local.set('parolo:voter', voter);
    }
    const votes = local.get('parolo:votes') || {};
    const paint = (n) => btns.forEach((b) => {
      const v = Number(b.dataset.stars);
      b.classList.toggle('on', v <= n);
      b.setAttribute('aria-checked', String(v === n));
      b.tabIndex = (n ? v === n : v === 1) ? 0 : -1;
    });
    paint(votes[slug] || 0);
    mine.hidden = false;
    btns.forEach((b) => b.addEventListener('mouseenter', () => paint(Number(b.dataset.stars))));
    rate.querySelector('.rate-input').addEventListener('mouseleave', () => paint(votes[slug] || 0));
    rate.querySelector('.rate-input').addEventListener('keydown', (e) => {
      const cur = votes[slug] || 0;
      const next = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? Math.min(5, cur + 1) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? Math.max(1, cur - 1) : 0;
      if (next) { e.preventDefault(); btns[next - 1].focus(); btns[next - 1].click(); }
    });
    const fmt = (n) => n.toFixed(1).replace('.', ',');
    btns.forEach((b) => b.addEventListener('click', async () => {
      const stars = Number(b.dataset.stars);
      paint(stars);
      status.textContent = 'Guardando…';
      try {
        const res = await fetch(`/juegos/${slug}/valorar`, {
          method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ stars, voter }), credentials: 'same-origin',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'No se ha podido guardar.');
        votes[slug] = stars; local.set('parolo:votes', votes);
        rate.querySelector('[data-rate-avg]').textContent = fmt(data.avg);
        rate.querySelector('[data-rate-count]').textContent = `${data.count} ${data.count === 1 ? 'voto' : 'votos'}`;
        rate.querySelectorAll('[data-rate-bar] span').forEach((s, k) => s.classList.toggle('on', data.avg >= k + 1 - 0.25));
        status.textContent = `¡Gracias! Le has dado ${stars} ${stars === 1 ? 'estrella' : 'estrellas'}. Puedes cambiarlo cuando quieras.`;
      } catch (err) {
        paint(votes[slug] || 0);
        status.textContent = err.message || 'No se ha podido guardar.';
      }
    }));
  }

  // Back/forward cache: undo the press and the name so two labels never share it.
  window.addEventListener('pageshow', () => {
    document.querySelectorAll('a.cart').forEach((c) => {
      c.classList.remove('is-inserting');
      const l = c.querySelector('.label');
      if (l) l.style.viewTransitionName = '';
    });
  });
})();
