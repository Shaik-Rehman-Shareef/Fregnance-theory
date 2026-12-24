/* ==========================================================================
   Fragrance Theory — app shell
   Router, header, drawers (bag / menu / search), animations.
   ========================================================================== */
(function (FT) {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const html = document.documentElement;
  const main = $('#app');
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reduceMQ.matches;
  const { icon, money, esc } = FT;

  /* ---------------------------------------------------------------------- */
  /* Static chrome                                                           */
  /* ---------------------------------------------------------------------- */
  function hydrateIcons(root = document) {
    $$('[data-icon]', root).forEach((el) => { el.outerHTML = icon(el.dataset.icon); });
    $$('[data-logo]', root).forEach((el) => { el.outerHTML = FT.logoMark(el.dataset.logo || ''); });
  }

  function buildChrome() {
    const count = (slug) => FT.byCollection(slug).length;

    $('[data-mega]').innerHTML = `
      <div class="container mega__inner">
        <div class="mega__cols">
          <p class="mega__label">Collections</p>
          <ul class="mega__list">${FT.collections.map((c) => `
            <li><a href="#/shop/${c.slug}"><span class="mega__name">${c.name}<sup>${count(c.slug)}</sup></span><span class="mega__tag">${c.tagline}</span></a></li>`).join('')}
          </ul>
          <a class="link-u mega__all" href="#/shop">Shop all ${FT.products.length} fragrances ${icon('arrowR')}</a>
        </div>
        <div class="mega__picks">
          <p class="mega__label">Most loved</p>
          <ul>${FT.products.filter((p) => p.badge === 'Bestseller').slice(0, 7).map((p) => `
            <li><a href="#/product/${p.slug}"><span class="mega__dot" style="--tone:${p.tone}"></span>${esc(p.name)}</a></li>`).join('')}
          </ul>
        </div>
        <a class="mega__feature" href="#/product/discovery-set">
          <span class="mega__feature-art">${FT.art(FT.giftPack)}</span>
          <span class="mega__feature-copy">
            <span class="eyebrow eyebrow--gold">Gifting</span>
            <span class="mega__feature-title">The Discovery Set</span>
            <span class="mega__feature-sub">Four 8 ml tester sprays — just ${money(FT.discoverySet.variants[0].price)}.</span>
            <span class="link-u">Shop now ${icon('arrowR')}</span>
          </span>
        </a>
      </div>`;

    $('[data-mobile-nav]').innerHTML = `
      <a class="m-nav__link" href="#/">Home</a>
      <div class="m-acc">
        <button class="m-nav__link m-acc__btn" type="button" aria-expanded="false" data-macc>Shop<span class="acc__ico"></span></button>
        <div class="m-acc__panel"><div>
          <a href="#/shop">All fragrances <span>${FT.products.length}</span></a>
          ${FT.collections.map((c) => `<a href="#/shop/${c.slug}">${c.name} <span>${count(c.slug)}</span></a>`).join('')}
        </div></div>
      </div>
      <a class="m-nav__link" href="#/product/discovery-set">Discovery Set</a>
      <a class="m-nav__link" href="#/product/attar-set">Attar Set</a>
      <a class="m-nav__link" href="#/about">Our Story</a>
      <a class="m-nav__link" href="#/contact">Contact</a>
      <div class="m-nav__minor">
        <a href="#/wishlist">${icon('heart')} Wishlist</a>
        <a href="#/account">${icon('user')} Account</a>
      </div>`;

    $('[data-footer-collections]').innerHTML = FT.collections.map((c) => `<li><a href="#/shop/${c.slug}">${c.name}</a></li>`).join('');
    $$('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));
    $$('[data-ig]').forEach((el) => { el.href = 'https://instagram.com/' + FT.config.instagram; });
  }

  /* ---------------------------------------------------------------------- */
  /* Reveal on scroll                                                        */
  /* ---------------------------------------------------------------------- */
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 })
    : null;

  FT.reveal = (root = document) => {
    $$('[data-stagger]', root).forEach((g) =>
      Array.from(g.children).forEach((c, i) => {
        if (!c.hasAttribute('data-reveal')) c.setAttribute('data-reveal', '');
        c.style.setProperty('--d', Math.min(i, 8) * 80 + 'ms');
      })
    );
    $$('[data-reveal]:not(.is-in)', root).forEach((el) => (io && !reduced() ? io.observe(el) : el.classList.add('is-in')));
    if (zoneIo) $$('[data-anim-zone]', root).forEach((el) => zoneIo.observe(el));
  };

  /* Animated zones (satin, waves, petals) pause while off screen, to keep scrolling smooth. */
  const zoneIo = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => entries.forEach((en) => en.target.classList.toggle('is-off', !en.isIntersecting)), { rootMargin: '120px 0px' })
    : null;

  /* ---------------------------------------------------------------------- */
  /* Rails                                                                   */
  /* ---------------------------------------------------------------------- */
  function rails(root) {
    $$('[data-rail]', root).forEach((r) => {
      const track = $('[data-rail-track]', r);
      const prev = $('[data-rail-prev]', r);
      const next = $('[data-rail-next]', r);
      const bar = $('[data-rail-bar]', r);
      const update = () => {
        const max = track.scrollWidth - track.clientWidth;
        const p = max > 0 ? track.scrollLeft / max : 0;
        bar.style.setProperty('--p', p.toFixed(4));
        bar.style.setProperty('--w', Math.min(1, track.clientWidth / Math.max(1, track.scrollWidth)).toFixed(4));
        prev.disabled = track.scrollLeft < 4;
        next.disabled = track.scrollLeft > max - 4;
        r.classList.toggle('is-static', max <= 4);
      };
      const step = () => {
        const c = track.querySelector('.card');
        return c ? (c.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0)) * Math.max(1, Math.floor(track.clientWidth / c.offsetWidth)) : track.clientWidth;
      };
      prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: reduced() ? 'auto' : 'smooth' }));
      next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: reduced() ? 'auto' : 'smooth' }));
      let raf = 0;
      track.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); }, { passive: true });

      // drag to scroll with a mouse
      let down = false, sx = 0, sl = 0, moved = false;
      track.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        down = true; moved = false; sx = e.clientX; sl = track.scrollLeft;
      });
      window.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - sx;
        if (Math.abs(dx) > 5) { moved = true; track.classList.add('is-dragging'); }
        if (moved) track.scrollLeft = sl - dx;
      });
      window.addEventListener('pointerup', () => { if (!down) return; down = false; setTimeout(() => track.classList.remove('is-dragging'), 0); });
      track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
      track.addEventListener('dragstart', (e) => e.preventDefault());

      r._update = update;
      update();
      window.addEventListener('resize', update);
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Nav indicator: rests under the current page, glides to the hovered link */
  /* ---------------------------------------------------------------------- */
  function navInk() {
    const ink = $('[data-nav-ink]');
    const nav = $('.nav');
    const header = $('[data-header]');
    if (!ink || !nav) return { sync() {} };
    const links = $$('.nav__link', nav);
    let active = null, shown = null;

    const place = (link, instant) => {
      if (!link || !link.offsetParent) { ink.classList.remove('is-on'); shown = null; return; }
      const hr = header.getBoundingClientRect();
      const r = link.getBoundingClientRect();
      const ico = $('.ico', link);
      const w = r.width - (ico ? ico.getBoundingClientRect().width + 4 : 0);
      const x = r.left - hr.left, y = r.top - hr.top + r.height / 2 + 16;
      const jump = instant || !shown;
      if (jump) ink.classList.add('is-instant');
      ink.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scaleX(${Math.max(1, w).toFixed(1)})`;
      if (jump) { void ink.offsetWidth; ink.classList.remove('is-instant'); }
      ink.classList.add('is-on');
      shown = link;
    };

    links.forEach((a) => {
      a.addEventListener('mouseenter', () => place(a));
      a.addEventListener('focus', () => place(a));
    });
    nav.addEventListener('mouseleave', () => place(active));
    nav.addEventListener('focusout', (e) => { if (!nav.contains(e.relatedTarget)) place(active); });
    window.addEventListener('resize', () => place(active, true));
    document.fonts && document.fonts.ready.then(() => place(active, true));

    return {
      sync() {
        active = links.find((a) => a.classList.contains('is-active')) || null;
        place(active);
      },
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Smooth wheel scrolling (desktop pointers). Touch, keyboard, scrollbar   */
  /* drags and sideways gestures stay native.                                */
  /* ---------------------------------------------------------------------- */
  FT.smooth = (() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const EASE = 0.12; // share of the remaining distance covered per 60fps frame
    let target = 0, y = 0, raf = 0, last = 0, running = false;
    const maxY = () => Math.max(0, html.scrollHeight - window.innerHeight);
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; };

    const tick = (now) => {
      const dt = Math.max(1, Math.min(64, now - last)); // rAF stamps can predate the wheel event
      last = now;
      if (html.classList.contains('is-locked')) return stop();
      y += (target - y) * (1 - Math.pow(1 - EASE, dt / 16.7));
      if (Math.abs(target - y) < 0.5) y = target;
      window.scrollTo(0, y);
      if (y === target) return stop();
      raf = requestAnimationFrame(tick);
    };

    // let inner scrollers (cart drawer, textareas, order summary) keep the wheel
    const innerTakes = (el, dy) => {
      for (; el && el !== document.body && el !== html; el = el.parentElement) {
        if (el.scrollHeight <= el.clientHeight + 1) continue;
        const oy = getComputedStyle(el).overflowY;
        if (oy !== 'auto' && oy !== 'scroll') continue;
        if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
      }
      return false;
    };

    window.addEventListener('wheel', (e) => {
      if (!fine.matches || reduced() || e.ctrlKey || e.shiftKey || e.defaultPrevented) return;
      if (html.classList.contains('is-locked')) return;
      let dy = e.deltaY, dx = e.deltaX;
      if (e.deltaMode === 1) { dy *= 36; dx *= 36; } else if (e.deltaMode === 2) { dy *= window.innerHeight; dx *= window.innerWidth; }
      if (!dy || Math.abs(dx) > Math.abs(dy)) return;
      if (innerTakes(e.target, dy)) return;
      e.preventDefault();
      if (!running) y = target = window.scrollY;
      target = Math.max(0, Math.min(maxY(), target + dy));
      if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); }
    }, { passive: false });

    // keys, scrollbar drags and touch take over immediately
    ['keydown', 'pointerdown', 'touchstart'].forEach((t) => window.addEventListener(t, () => running && stop(), { passive: true }));
    return { stop };
  })();

  /* ---------------------------------------------------------------------- */
  /* Overlays: cart / menu / search                                          */
  /* ---------------------------------------------------------------------- */
  const overlays = { cart: $('[data-drawer="cart"]'), menu: $('[data-drawer="menu"]'), search: $('[data-drawer="search"]') };
  let openName = null;
  let lastFocus = null;

  function lockScroll(on) {
    if (on) {
      html.style.setProperty('--sb', window.innerWidth - html.clientWidth + 'px');
      html.classList.add('is-locked');
    } else {
      html.classList.remove('is-locked');
      html.style.removeProperty('--sb');
    }
  }

  function openOverlay(name) {
    if (!overlays[name] || openName === name) return;
    if (openName) closeOverlay(true);
    else { lastFocus = document.activeElement; lockScroll(true); }
    openName = name;
    const el = overlays[name];
    el.removeAttribute('inert');
    el.setAttribute('aria-hidden', 'false');
    html.classList.add('has-overlay', 'has-' + name);
    html.classList.remove('header-hidden');
    if (name === 'cart') renderCart();
    if (name === 'search') {
      const input = $('[data-search-input]');
      renderSearch(input.value);
      setTimeout(() => input.focus({ preventScroll: true }), 80);
    } else {
      setTimeout(() => { const f = $('[data-close]', el); f && f.focus({ preventScroll: true }); }, 80);
    }
  }

  function closeOverlay(swapping) {
    if (!openName) return;
    const el = overlays[openName];
    el.setAttribute('inert', '');
    el.setAttribute('aria-hidden', 'true');
    html.classList.remove('has-' + openName);
    openName = null;
    if (!swapping) {
      html.classList.remove('has-overlay');
      lockScroll(false);
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    }
  }
  FT.openOverlay = openOverlay;
  FT.closeOverlay = closeOverlay;

  /* ---------------------------------------------------------------------- */
  /* Cart drawer                                                             */
  /* ---------------------------------------------------------------------- */
  FT.cartLine = (l) => `
    <li class="line" data-key="${esc(l.key)}">
      <a class="line__art" href="#/product/${l.product.slug}" style="--tone:${l.product.tone}">${FT.art(l.product, l.variant)}</a>
      <div class="line__info">
        <a class="line__name" href="#/product/${l.product.slug}">${esc(l.product.name)}</a>
        <p class="line__variant">${l.variant.label} · ${money(l.variant.price)}</p>
        <div class="line__row">
          <div class="qty qty--sm">
            <button type="button" data-line-qty="-1" aria-label="Decrease quantity">${icon('minus')}</button>
            <span class="qty__val" aria-live="polite">${l.qty}</span>
            <button type="button" data-line-qty="1" aria-label="Increase quantity" ${l.qty >= FT.store.maxQty ? 'disabled' : ''}>${icon('plus')}</button>
          </div>
          <span class="line__price">${money(l.total)}</span>
        </div>
      </div>
      <button class="line__remove" type="button" data-line-remove aria-label="Remove ${esc(l.product.name)}">${icon('close')}</button>
    </li>`;

  let lastPct = 0;
  FT.sampleBar = (sub) => {
    const t = FT.config.freeSampleAt;
    const pct = Math.min(100, (sub / t) * 100);
    const msg = sub >= t
      ? `${icon('gift')}<span>You’ve unlocked a <b>complimentary sample</b>.</span>`
      : `${icon('gift')}<span>Add <b>${money(t - sub)}</b> more for a complimentary sample.</span>`;
    return `<div class="sample${sub >= t ? ' is-done' : ''}"><p>${msg}</p><div class="sample__bar"><span data-sample style="width:${lastPct}%" data-pct="${pct}"></span></div></div>`;
  };
  FT.animateSample = (root) => {
    const bar = $('[data-sample]', root);
    if (!bar) return;
    const pct = parseFloat(bar.dataset.pct);
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = pct + '%'; }));
    lastPct = pct;
  };

  function renderCart() {
    const body = $('[data-cart-body]');
    const foot = $('[data-cart-foot]');
    const lines = FT.store.lines();
    const n = FT.store.count();
    $('[data-cart-count-inline]').textContent = n ? `(${n})` : '';
    if (!lines.length) {
      body.innerHTML = `
        <div class="cart-empty">
          <span class="cart-empty__art">${FT.bottle({ kind: 'perfume', tone: '#E7D6B8' })}</span>
          <h3>Your bag is empty</h3>
          <p>Find a scent that feels like you.</p>
          <a class="btn" href="#/shop">Explore fragrances ${icon('arrowR')}</a>
        </div>`;
      foot.innerHTML = '';
      foot.hidden = true;
      lastPct = 0;
      return;
    }
    const t = FT.store.totals();
    body.innerHTML = FT.sampleBar(t.sub) + `<ul class="lines">${lines.map(FT.cartLine).join('')}</ul>`;
    FT.animateSample(body);
    foot.hidden = false;
    foot.innerHTML = `
      <label class="check"><input type="checkbox" data-giftwrap ${FT.store.giftWrap() ? 'checked' : ''}><span class="check__box">${icon('check')}</span><span>Gift wrap with satin ribbon <em>+${money(FT.config.giftWrap)}</em></span></label>
      ${FT.couponBox()}
      <div class="sum">${FT.sumRows(t)}</div>
      <a class="btn btn--block" href="#/checkout">Checkout ${icon('lock')}</a>
      <a class="link-u drawer__viewbag" href="#/cart">View full bag</a>`;
  }

  function removeLine(li) {
    const key = li.dataset.key;
    if (reduced() || !li.animate) return FT.store.remove(key);
    if (li.dataset.removing) return;
    li.dataset.removing = '1';
    li.style.overflow = 'hidden';
    const h = li.offsetHeight;
    let done = false;
    const end = () => { if (done) return; done = true; FT.store.remove(key); };
    li.animate(
      [{ height: h + 'px', opacity: 1, transform: 'translateX(0)' }, { height: '0px', opacity: 0, transform: 'translateX(24px)', paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0, borderWidth: 0 }],
      { duration: 380, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }
    ).onfinish = end;
    setTimeout(end, 460);
  }

  /* ---------------------------------------------------------------------- */
  /* Counts, wish buttons                                                    */
  /* ---------------------------------------------------------------------- */
  function syncCounts() {
    const c = FT.store.count();
    const w = FT.store.wishlist().length;
    $$('[data-cart-count]').forEach((el) => {
      const prev = el.textContent;
      el.textContent = c;
      el.hidden = !c;
      if (String(prev) !== String(c) && c) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    });
    $$('[data-wish-count]').forEach((el) => { el.textContent = w; el.hidden = !w; });
  }

  function syncWish() {
    $$('[data-wish]').forEach((b) => {
      const on = FT.store.isWished(b.dataset.wish);
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on);
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Feedback: fly-to-bag, toasts, button state                              */
  /* ---------------------------------------------------------------------- */
  function bumpCart() {
    const b = $('.cart-btn');
    if (b && b.animate && !reduced()) {
      b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.3,.7,.4,1)' });
    }
  }

  // A tiny attar bottle tossed along a short arc into the bag: quick, then out of the way.
  FT.fly = (fromEl, tone, done) => {
    const cart = $('.cart-btn');
    const finish = () => { bumpCart(); done && done(); };
    if (reduced() || !cart || !fromEl || !fromEl.animate) return finish();
    const wasHidden = html.classList.contains('header-hidden');
    html.classList.remove('header-hidden');
    const a = fromEl.getBoundingClientRect();
    const b = cart.getBoundingClientRect();
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
    const x2 = b.left + b.width / 2, y2 = b.top + b.height / 2 + (wasHidden ? $('[data-header]').offsetHeight : 0);
    const x1 = x0 + (x2 - x0) * 0.42, y1 = Math.min(y0, y2) - 60; // control point: lifted just above the bag
    const dur = Math.round(Math.min(640, Math.max(440, 380 + Math.hypot(x2 - x0, y2 - y0) * 0.22)));
    const lean = x2 >= x0 ? 1 : -1;

    const frames = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const o = i / N;
      const t = o < 0.5 ? 2 * o * o : 1 - Math.pow(2 - 2 * o, 2) / 2; // ease in-out along the path
      const u = 1 - t;
      const x = u * u * x0 + 2 * u * t * x1 + t * t * x2;
      const y = u * u * y0 + 2 * u * t * y1 + t * t * y2;
      const s = o < 0.14 ? 0.6 + (o / 0.14) * 0.4 : o > 0.72 ? 1 - ((o - 0.72) / 0.28) * 0.45 : 1;
      const op = o < 0.08 ? o / 0.08 : o > 0.88 ? 1 - (o - 0.88) / 0.12 : 1;
      const r = lean * 14 * Math.sin(Math.PI * t);
      frames.push({ offset: o, opacity: +op.toFixed(3), transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${s.toFixed(3)})` });
    }

    const el = document.createElement('div');
    el.className = 'fly';
    el.innerHTML = FT.miniAttar(tone || '#C9993D');
    document.body.appendChild(el);
    let ended = false;
    const end = () => { if (ended) return; ended = true; el.remove(); finish(); };
    el.animate(frames, { duration: dur, easing: 'linear', fill: 'forwards' }).onfinish = end;
    setTimeout(end, dur + 150); // fallback if the tab is hidden and animations are paused
  };

  FT.feedback = (btn, text = 'Added') => {
    if (!btn) return;
    if (!btn.dataset.html) btn.dataset.html = btn.innerHTML;
    clearTimeout(btn._ftT);
    btn.classList.add('is-added');
    btn.innerHTML = `${icon('check')}<span>${text}</span>`;
    btn._ftT = setTimeout(() => { btn.classList.remove('is-added'); btn.innerHTML = btn.dataset.html; delete btn.dataset.html; }, 1700);
  };

  function pushToast(el) {
    const wrap = $('[data-toasts]');
    wrap.prepend(el);
    while (wrap.children.length > 3) wrap.lastElementChild.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-in')));
    setTimeout(() => { el.classList.remove('is-in'); el.classList.add('is-out'); setTimeout(() => el.remove(), 500); }, 3600);
  }

  FT.toast = (p, v) => {
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <span class="toast__art" style="--tone:${p.tone}">${FT.art(p, v)}</span>
      <span class="toast__txt"><b>Added to your bag</b><small>${esc(p.name)} · ${v.label}</small></span>
      <button class="toast__btn" type="button" data-open="cart">View bag</button>`;
    pushToast(el);
  };

  FT.notify = (text) => {
    const el = document.createElement('div');
    el.className = 'toast toast--note';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span class="toast__ico">${icon('feather')}</span><span class="toast__txt"><small>${esc(text)}</small></span>`;
    pushToast(el);
  };

  function quickAdd(btn) {
    const p = FT.getProduct(btn.dataset.add);
    if (!p) return;
    const v = FT.findVariant(p, btn.dataset.variant);
    FT.store.add(p.id, v.id, 1);
    FT.fly(btn, p.tone);
    FT.feedback(btn, 'Added');
    FT.toast(p, v);
  }

  function heartPop(btn, on) {
    if (on && btn.animate && !reduced()) {
      btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(.92)' }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' });
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Search                                                                  */
  /* ---------------------------------------------------------------------- */
  const POPULAR = ['Oud', 'White musk', 'Rose', 'Aventus', 'Vanilla', 'Jasmine', 'Sandalwood', 'Fresh'];
  function renderSearch(q) {
    const body = $('[data-search-body]');
    const term = q.trim();
    if (!term) {
      body.innerHTML = `
        <div class="search__idle">
          <div>
            <p class="search__label">Popular searches</p>
            <div class="chips chips--wrap">${POPULAR.map((s) => `<button class="chip" type="button" data-search-term="${s}">${s}</button>`).join('')}</div>
          </div>
          <div>
            <p class="search__label">Collections</p>
            <ul class="search__cols">${FT.collections.map((c) => `<li><a href="#/shop/${c.slug}">${c.name}<span>${FT.byCollection(c.slug).length}</span></a></li>`).join('')}</ul>
          </div>
        </div>`;
      return;
    }
    const res = FT.search(term);
    if (!res.length) {
      body.innerHTML = `<p class="search__none">No fragrances match “${esc(term)}”. Try a note like <em>rose</em>, <em>oud</em> or <em>musk</em>.</p>`;
      return;
    }
    body.innerHTML = `
      <p class="search__label">${res.length} result${res.length > 1 ? 's' : ''}</p>
      <ul class="search__results">${res.slice(0, 8).map((p, i) => `
        <li style="--i:${i}"><a class="s-item" href="#/product/${p.slug}">
          <span class="s-item__art" style="--tone:${p.tone}">${FT.art(p)}</span>
          <span class="s-item__txt"><b>${esc(p.name)}</b><small>${p.notes.join(' · ')}</small><em>${money(FT.defaultVariant(p).price)}</em></span>
        </a></li>`).join('')}
      </ul>
      ${res.length > 8 ? `<a class="link-u search__all" href="#/shop?q=${encodeURIComponent(term)}">View all ${res.length} results ${icon('arrowR')}</a>` : ''}`;
  }

  /* ---------------------------------------------------------------------- */
  /* Router                                                                  */
  /* ---------------------------------------------------------------------- */
  const ROUTES = [
    [/^\/?$/, 'home'],
    [/^\/shop\/?$/, 'shop'],
    [/^\/shop\/([\w-]+)\/?$/, 'shop', (m) => ({ collection: m[1] })],
    [/^\/product\/([\w-]+)\/?$/, 'product', (m) => ({ slug: m[1] })],
    [/^\/cart\/?$/, 'cart'],
    [/^\/checkout\/?$/, 'checkout'],
    [/^\/order\/([\w-]+)\/?$/, 'order', (m) => ({ id: m[1] })],
    [/^\/wishlist\/?$/, 'wishlist'],
    [/^\/about\/?$/, 'about'],
    [/^\/contact\/?$/, 'contact'],
    [/^\/account\/?$/, 'account'],
    [/^\/info\/([\w-]+)\/?$/, 'info', (m) => ({ key: m[1] })],
  ];

  function parse() {
    const raw = decodeURI(location.hash.replace(/^#/, '')) || '/';
    const [path, qs] = raw.split('?');
    const query = {};
    new URLSearchParams(qs || '').forEach((v, k) => (query[k] = v));
    for (const [re, name, fn] of ROUTES) {
      const m = path.match(re);
      if (m) return { name, params: Object.assign(fn ? fn(m) : {}, query), path };
    }
    return { name: 'notFound', params: {}, path };
  }

  let current = null;
  let token = 0;

  let ink = null;
  function setActiveNav(r) {
    const key = r.name === 'product' ? (FT.sets.some((s) => s.slug === r.params.slug) ? 'gift' : 'shop') : r.name;
    $$('[data-nav]').forEach((a) => a.classList.toggle('is-active', a.dataset.nav === key));
    ink && ink.sync();
  }

  async function navigate() {
    const r = parse();
    if (openName) closeOverlay();
    $$('[data-mega-item]').forEach((n) => { if (n.matches(':hover') || n.contains(document.activeElement)) n.classList.add('is-suppressed'); });
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-mega]')) document.activeElement.blur();

    if (current && current.name === r.name && current.view.update && current.view.update(r.params) !== false) {
      current.params = r.params;
      setActiveNav(r);
      return;
    }

    const my = ++token;
    if (current) {
      main.classList.add('is-leaving');
      await new Promise((res) => setTimeout(res, reduced() ? 0 : 240));
      if (my !== token) return;
      current.view.destroy && current.view.destroy();
    }

    const make = FT.views[r.name] || FT.views.notFound;
    const view = make(r.params) || FT.views.notFound();
    main.innerHTML = `<div class="view view--${r.name}">${view.html}</div>`;
    document.title = view.title;
    FT.smooth.stop();
    window.scrollTo(0, 0);
    main.classList.remove('is-leaving');
    current = { name: r.name, view, params: r.params };
    view.mount && view.mount(main);
    rails(main);
    FT.reveal(main);
    setActiveNav(r);
    html.classList.remove('header-hidden');
  }

  /* ---------------------------------------------------------------------- */
  /* Header behaviour                                                        */
  /* ---------------------------------------------------------------------- */
  function headerScroll() {
    const header = $('[data-header]');
    let lastY = window.scrollY;
    let ticking = false;
    const setH = () => html.style.setProperty('--hh', header.offsetHeight + 'px');
    setH();
    window.addEventListener('resize', setH);
    const onScroll = () => {
      ticking = false;
      const y = window.scrollY;
      header.classList.toggle('is-scrolled', y > 30);
      if (y > lastY + 6 && y > 380 && !openName) html.classList.add('header-hidden');
      else if (y < lastY - 6 || y < 380) html.classList.remove('header-hidden');
      lastY = y;
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
  }

  function megaMenu() {
    $$('[data-mega-item]').forEach((item) => {
      item.addEventListener('mouseleave', () => {
        item.classList.remove('is-suppressed');
        // a clicked link keeps focus; drop it so the menu closes as soon as the pointer leaves
        const a = document.activeElement;
        if (a && item.contains(a) && !a.matches(':focus-visible')) a.blur();
      });
      item.addEventListener('focusout', (e) => { if (!item.contains(e.relatedTarget)) item.classList.remove('is-suppressed'); });
    });
  }

  function announce() {
    // messages set in the admin replace the built-in ones
    const list = (FT.config.announcements || []).filter((t) => t && String(t).trim());
    const inner = $('.announce__inner');
    if (list.length && inner) {
      inner.innerHTML = list.map((t, k) => `<p class="announce__msg${k ? '' : ' is-active'}">${FT.esc(String(t))}</p>`).join('');
    }
    // admin preview: a banner so a draft is never mistaken for the live site
    if (FT.previewing && !$('.preview-bar')) {
      const bar = document.createElement('div');
      bar.className = 'preview-bar';
      bar.innerHTML = 'Previewing unpublished admin changes <button type="button">Exit preview</button>';
      bar.querySelector('button').addEventListener('click', () => {
        FT.api('/api/preview/exit', {}).catch(() => {}).then(() => location.reload());
      });
      document.body.appendChild(bar);
    }
    const msgs = $$('.announce__msg');
    if (msgs.length < 2) return;
    let i = 0;
    setInterval(() => {
      if (document.hidden) return;
      msgs[i].classList.remove('is-active');
      i = (i + 1) % msgs.length;
      msgs[i].classList.add('is-active');
    }, 4800);
  }

  /* ---------------------------------------------------------------------- */
  /* Global events                                                           */
  /* ---------------------------------------------------------------------- */
  /* coupon box (bag drawer, bag page, checkout) */
  function applyCoupon(box) {
    if (!box) return;
    const input = box.querySelector('input');
    const btn = box.querySelector('[data-coupon-apply]');
    if (FT.store.coupon()) { FT.couponMsg = { ok: true, msg: 'Code removed.', until: Date.now() + 600 }; FT.store.coupon(''); return; }
    if (!input.value.trim()) { input.focus(); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
    // the server checks the code; on success the store re-renders every summary with its message
    FT.store.coupon(input.value).then((r) => {
      if (r.ok) return;
      if (btn) { btn.disabled = false; btn.textContent = 'Apply'; }
      let p = box.querySelector('.coupon__msg');
      if (!p) { p = document.createElement('p'); p.setAttribute('role', 'status'); box.appendChild(p); }
      p.className = 'coupon__msg is-err'; p.textContent = r.msg;
      input.focus();
    });
  }

  /* collection cards: the bottles turn toward the cursor and a light follows it */
  function cardTilt() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches || reduced()) return;
    let card = null, raf = 0, ev = null;
    const paint = () => {
      raf = 0;
      if (!card || !ev) return;
      const r = card.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
      card.style.setProperty('--tx', ((x - 0.5) * 18).toFixed(2));
      card.style.setProperty('--ty', ((0.5 - y) * 12).toFixed(2));
      card.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    };
    const leave = (c) => {
      c.classList.remove('is-tilting');
      ['--tx', '--ty'].forEach((k) => c.style.setProperty(k, '0'));
    };
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const c = e.target.closest && e.target.closest('.col-card');
      if (c !== card) {
        if (card) leave(card);
        card = c;
        // ease into the first pose, then follow the cursor closely
        if (card) setTimeout(() => card && card === c && c.classList.add('is-tilting'), 350);
      }
      ev = e;
      if (card && !raf) raf = requestAnimationFrame(paint);
    }, { passive: true });
    document.addEventListener('pointerleave', () => { if (card) { leave(card); card = null; } });
  }

  function bindEvents() {
    cardTilt();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches && e.target.matches('.coupon__input')) { e.preventDefault(); applyCoupon(e.target.closest('[data-coupon]')); }
    });
    document.addEventListener('click', (e) => {
      const t = e.target;
      const cb = t.closest && t.closest('[data-coupon-apply]');
      if (cb) { e.preventDefault(); applyCoupon(cb.closest('[data-coupon]')); return; }

      const openB = t.closest('[data-open]');
      if (openB) { e.preventDefault(); openOverlay(openB.dataset.open); return; }

      const closeB = t.closest('[data-close]');
      if (closeB) { e.preventDefault(); closeOverlay(); return; }

      const addB = t.closest('[data-add]');
      if (addB) { e.preventDefault(); quickAdd(addB); return; }

      const wishB = t.closest('[data-wish]');
      if (wishB) { e.preventDefault(); heartPop(wishB, FT.store.toggleWish(wishB.dataset.wish)); return; }

      const qB = t.closest('[data-line-qty]');
      if (qB) {
        const li = qB.closest('[data-key]');
        const key = li.dataset.key;
        const line = FT.store.lines().find((l) => l.key === key);
        const d = qB.dataset.lineQty;
        if (!line) return;
        if (line.qty + Number(d) <= 0) { removeLine(li); return; }
        FT.store.setQty(key, line.qty + Number(d));
        const again = document.querySelector(`[data-key="${CSS.escape(key)}"] [data-line-qty="${d}"]`);
        again && !again.disabled && again.focus({ preventScroll: true });
        return;
      }

      const rmB = t.closest('[data-line-remove]');
      if (rmB) { removeLine(rmB.closest('[data-key]')); return; }

      const accB = t.closest('[data-acc]');
      if (accB) {
        const item = accB.closest('.acc');
        const on = !item.classList.contains('is-open');
        item.classList.toggle('is-open', on);
        accB.setAttribute('aria-expanded', on);
        return;
      }

      const maccB = t.closest('[data-macc]');
      if (maccB) {
        const item = maccB.closest('.m-acc');
        const on = !item.classList.contains('is-open');
        item.classList.toggle('is-open', on);
        maccB.setAttribute('aria-expanded', on);
        return;
      }

      const termB = t.closest('[data-search-term]');
      if (termB) {
        const input = $('[data-search-input]');
        input.value = termB.dataset.searchTerm;
        renderSearch(input.value);
        input.focus();
        return;
      }

      const skip = t.closest('[data-skip]');
      if (skip) { e.preventDefault(); main.focus(); return; }

      // any in-app link closes open overlays (even if hash doesn't change)
      const a = t.closest('a[href^="#/"]');
      if (a && openName && a.getAttribute('href') === location.hash) closeOverlay();
    });

    document.addEventListener('change', (e) => {
      if (e.target.matches('[data-giftwrap]')) {
        FT.store.giftWrap(e.target.checked);
        const note = document.querySelector('.gift-note');
        note && note.classList.toggle('is-open', e.target.checked);
      }
    });

    document.addEventListener('input', (e) => {
      if (e.target.matches('[data-gift-note]')) FT.store.note(e.target.value);
    });

    document.addEventListener('submit', (e) => {
      const f = e.target;
      if (f.matches('[data-newsletter]')) {
        e.preventDefault();
        const input = $('input', f);
        if (!input.checkValidity()) { f.classList.add('is-invalid'); input.focus(); return; }
        f.classList.remove('is-invalid');
        FT.api('/api/subscribe', { email: input.value.trim() })
          .then(() => f.classList.add('is-done'))
          .catch(() => { f.classList.add('is-invalid'); input.focus(); });
      }
      if (f.matches('[data-search-form]')) {
        e.preventDefault();
        const q = $('[data-search-input]').value.trim();
        if (!q) return;
        location.hash = '#/shop?q=' + encodeURIComponent(q);
      }
    });

    let st;
    $('[data-search-input]').addEventListener('input', (e) => {
      clearTimeout(st);
      st = setTimeout(() => renderSearch(e.target.value), 90);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openName) { closeOverlay(); return; }
      if (e.key === '/' && !openName && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); openOverlay('search'); return; }
      if (e.key === 'Tab' && openName) {
        const f = $$('a[href], button:not([disabled]), input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])', overlays[openName]).filter((x) => x.offsetParent !== null || x === document.activeElement);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    window.matchMedia('(min-width: 1000px)').addEventListener('change', (m) => { if (m.matches && openName === 'menu') closeOverlay(); });

    FT.store.on((type) => {
      syncCounts();
      if (type === 'wish') syncWish();
      if (type === 'cart' && openName === 'cart') renderCart();
      if (current && current.view.onStore) current.view.onStore(type);
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Boot                                                                    */
  /* ---------------------------------------------------------------------- */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  // the opening curtain is run by intro.js; never let page animations wait on it for long
  if (!$('[data-intro]')) html.classList.remove('is-intro');
  else setTimeout(() => html.classList.remove('is-intro'), 6000);

  hydrateIcons();
  buildChrome();
  ink = navInk();
  bindEvents();
  headerScroll();
  megaMenu();
  announce();
  syncCounts();
  FT.reveal(document.querySelector('.footer'));
  if (zoneIo) $$('.footer[data-anim-zone]').forEach((el) => zoneIo.observe(el));
  window.addEventListener('hashchange', navigate);
  navigate();
  // deep link: index.html?open=cart#/shop opens the bag (handy for emails / ads)
  const deep = new URLSearchParams(location.search).get('open');
  if (deep && overlays[deep]) setTimeout(() => openOverlay(deep), 400);
  requestAnimationFrame(() => html.classList.add('is-ready'));
})(window.FT = window.FT || {});
