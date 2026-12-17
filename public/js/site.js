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

  // ---- Catalogue hero: «Cambiar cartucho» swaps the featured game without leaving the page. ----
  const hero = document.querySelector('[data-hero]');
  if (hero) {
    const $ = (sel) => hero.querySelector(sel);
    const setText = (el, text) => { if (!el) return; el.textContent = text; el.hidden = !text; };
    hero.addEventListener('click', (e) => {
      const pick = e.target instanceof Element ? e.target.closest('[data-pick]') : null;
      if (!pick || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      if (pick.classList.contains('is-on')) return;
      const d = pick.dataset;
      const swap = () => {
        setText($('[data-hero-word]'), d.title);
        setText($('[data-hero-title]'), d.title);
        setText($('[data-hero-tag]'), d.tag);
        setText($('[data-hero-sub]'), d.sub);
        const play = $('[data-hero-play]');
        if (play) play.href = d.href;
        const dl = $('[data-hero-dl]');
        if (dl) {
          dl.hidden = !d.dl;
          dl.href = `${d.href}/descargar`;
          const t = dl.querySelector('span');
          if (t) t.textContent = d.dl || 'Descargar';
        }
        const label = $('.hero-cart-label');
        if (label) {
          label.replaceChildren();
          if (d.cover) {
            const img = new Image();
            img.src = d.cover; img.alt = ''; img.width = 600; img.height = 800; img.decoding = 'async';
            label.append(img);
          } else {
            const m = document.createElement('span');
            m.className = 'hero-cart-mono';
            m.textContent = [...d.title.trim()][0] || '?';
            label.append(m);
          }
        }
        const screen = $('[data-hero-screen]');
        const video = $('[data-hero-video]');
        if (screen && video) {
          screen.hidden = !d.trailer;
          $('[data-hero-stage]')?.classList.toggle('has-trailer', !!d.trailer);
          if (d.trailer) {
            video.poster = d.poster || '';
            video.src = d.trailer;
            if (!calm.matches) video.play().catch(() => {});
          } else {
            video.removeAttribute('src'); video.load();
          }
        }
        hero.querySelectorAll('[data-pick]').forEach((p) => {
          const on = p === pick;
          p.classList.toggle('is-on', on);
          if (on) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
        });
      };
      if (calm.matches) { swap(); return; }
      hero.classList.add('is-swapping');
      setTimeout(() => { swap(); hero.classList.remove('is-swapping'); }, 260);
    });
  }

  // ---- Shelf → game page: the clicked cartridge is pushed in, and its label morphs into the console's label. ----
  document.addEventListener('click', (e) => {
    const cart = e.target instanceof Element ? e.target.closest('a.cart') : null;
    if (!cart || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    cart.classList.add('is-inserting');
    const lbl = cart.querySelector('.label');
    if (lbl) lbl.style.viewTransitionName = 'cart-label';
  });
  const local = {
    get(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
  };

  // ---- Trailers: muted loops that respect reduced motion and stop when off screen. ----
  const videos = [...document.querySelectorAll('video[data-hero-video], video[data-trailer]')];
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

  // ---- Shelf filters (genre / how it is played). ----
  const filters = document.querySelector('[data-filters]');
  if (filters) {
    filters.hidden = false;
    const slots = [...document.querySelectorAll('[data-shelf] .cart-slot')];
    const empty = document.querySelector('[data-filter-empty]');
    const apply = (key) => {
      let shown = 0;
      for (const s of slots) {
        const genres = (s.dataset.genres || '').split('|');
        const ok = !key || key === 'web' || (key === 'desktop' ? s.dataset.desktop === '1' : genres.includes(key.slice(2)));
        s.hidden = !ok;
        if (ok) shown++;
      }
      if (empty) empty.hidden = shown > 0;
      filters.querySelectorAll('[data-filter]').forEach((b) => {
        const on = b.dataset.filter === key;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    };
    filters.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-filter]') : null;
      if (!b) return;
      const key = b.dataset.filter;
      apply(b.classList.contains('is-on') && key ? '' : key);
    });
    document.querySelector('[data-filter-reset]')?.addEventListener('click', () => apply(''));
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
