/* ==========================================================================
   Fragrance Theory — page views
   Each view returns { title, html, mount?, update?, onStore?, destroy? }.
   ========================================================================== */
(function (FT) {
  'use strict';

  const V = (FT.views = {});
  const { icon, money, esc } = FT;
  const $ = (s, r) => r.querySelector(s);
  const $$ = (s, r) => Array.from(r.querySelectorAll(s));
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const colName = (p) => { const c = FT.getCollection(p.collection); return c ? c.name : 'Gifting'; };
  const plainName = (c) => c.name.replace(/^The /, '');

  /* ---------------------------------------------------------------------- */
  /* Shared partials                                                         */
  /* ---------------------------------------------------------------------- */
  function secHead(title, sub, eyebrow) {
    return `
      <header class="sec-head" data-reveal>
        ${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}
        <div class="sec-head__row"><span class="sec-head__line"></span><h2 class="sec-head__title">${title}</h2><span class="sec-head__line"></span></div>
        ${sub ? `<p class="sec-head__sub">${sub}</p>` : ''}
      </header>`;
  }

  function card(p, i = 0) {
    const v = FT.defaultVariant(p);
    const on = FT.store.isWished(p.id);
    return `
      <article class="card" style="--tone:${p.tone};--d:${(i % 4) * 70}ms" data-reveal>
        <a class="card__media" href="#/product/${p.slug}" aria-label="${esc(p.name)}">
          ${p.soldOut ? `<span class="tag tag--out">Sold out</span>` : p.onSale ? `<span class="tag tag--sale">${esc(p.onSale)}</span>` : p.badge ? `<span class="tag">${p.badge}</span>` : ''}
          <span class="card__glow" aria-hidden="true"></span>
          <span class="card__art">${FT.art(p)}</span>
        </a>
        <button class="card__wish wish-btn${on ? ' is-on' : ''}" type="button" data-wish="${p.id}" aria-pressed="${on}" aria-label="Save ${esc(p.name)}">${icon('heart')}</button>
        <div class="card__body">
          <p class="card__meta">${p.inspired ? 'Inspired by' : colName(p).replace(/^The /, '')}</p>
          <h3 class="card__name"><a href="#/product/${p.slug}">${esc(p.name)}</a></h3>
          <p class="card__notes">${p.notes.join(' · ')}</p>
          <p class="card__price">${v.compareAt ? `<s>${money(v.compareAt)}</s> ` : ''}${money(v.price)} <small>${v.short}</small></p>
          ${p.soldOut
            ? `<button class="btn btn--line btn--sm card__add" type="button" disabled>Sold out</button>`
            : `<button class="btn btn--line btn--sm card__add" type="button" data-add="${p.id}" data-variant="${v.id}">Add to cart</button>`}
        </div>
      </article>`;
  }
  FT.card = card;

  function rail(items, opts = {}) {
    return `
      <div class="rail" data-rail>
        <div class="rail__track" data-rail-track ${opts.id ? `id="${opts.id}"` : ''}>${items.map(card).join('')}</div>
        <div class="rail__ctrl">
          <div class="rail__bar" data-rail-bar><span></span></div>
          <div class="rail__btns">
            <button class="round-btn" type="button" data-rail-prev aria-label="Previous">${icon('arrowL')}</button>
            <button class="round-btn" type="button" data-rail-next aria-label="Next">${icon('arrowR')}</button>
          </div>
        </div>
      </div>`;
  }

  function crumbs(parts) {
    return `<nav class="crumbs" aria-label="Breadcrumb">${parts
      .map((p, i) => (i === parts.length - 1 ? `<span aria-current="page">${p[0]}</span>` : `<a href="${p[1]}">${p[0]}</a><span class="crumbs__sep">/</span>`))
      .join('')}</nav>`;
  }

  function pageHead(title, sub, extra = '', cls = '', intro = '') {
    return `
      <section class="page-head ${cls}">
        <div class="page-head__bg" aria-hidden="true"></div>
        <div class="container page-head__inner">
          ${extra}
          <h1 class="page-head__title" data-head-title>${title}</h1>
          ${sub ? `<p class="page-head__sub" data-head-sub>${sub}</p>` : ''}
          ${intro ? `<p class="page-head__intro" data-head-intro>${intro}</p>` : ''}
        </div>
      </section>`;
  }

  /* A framed photograph (sets, packaging) */
  const photoFrame = (src, alt = '', cls = '') =>
    `<figure class="frame ${cls}"><img src="${src}" alt="${esc(alt)}" loading="lazy" decoding="async"></figure>`;

  /* Sizes & prices: every bottle at its own size, straight from the price chart */
  function sizeChart() {
    const row = (kind, title, sub) => `
      <div class="sizes__group" data-reveal>
        <div class="sizes__head"><h3 class="sizes__title">${title}</h3><p class="sizes__sub">${sub}</p></div>
        <ul class="sizes__list sizes__list--${kind}">
          ${FT.sizes[kind].map((s) => `
            <li class="sizes__item">
              <a class="sizes__link" href="#/shop" aria-label="${title} ${s.ml} ml — ${money(s.price)}">
                <span class="sizes__art">${FT.photo(s.id, null)}</span>
                <span class="sizes__ml">${s.ml}<small>ml</small></span>
                <span class="sizes__price">${money(s.price)}</span>
              </a>
            </li>`).join('')}
        </ul>
      </div>`;
    return `
      <div class="sizes">
        ${row('attar', 'Attars', 'Pure perfume oil · alcohol-free')}
        ${row('perfume', 'Eau de Parfum', 'Spray · long-lasting')}
      </div>
      <p class="sizes__note" data-reveal>${icon('drop')} Not sure yet? Every scent comes in an 8 ml tester spray inside <a class="link-u" href="#/product/discovery-set">The Discovery Set</a> — four for ${money(FT.discoverySet.variants[0].price)}.</p>`;
  }

  const empty = (title, text, cta = ['Explore fragrances', '#/shop']) => `
    <div class="empty-state" data-reveal>
      <span class="empty-state__art">${FT.bottle({ kind: 'perfume', tone: '#E7D6B8' })}</span>
      <h2>${title}</h2>
      <p>${text}</p>
      <a class="btn" href="${cta[1]}">${cta[0]} ${icon('arrowR')}</a>
    </div>`;

  /* ---------------------------------------------------------------------- */
  /* Home                                                                    */
  /* ---------------------------------------------------------------------- */
  V.home = () => {
    const bestOrder = ['creed-aventus', 'white-musk', 'mfk-br-540', 'oud-al-madeena', 'dior-sauvage', 'kacha-gulab-rose', 'lattafa-khamrah', 't-f-wood-oud'];
    const best = bestOrder.map(FT.getProduct).filter(Boolean);
    const sets = {
      best,
      new: FT.products.filter((p) => p.badge === 'New').concat(FT.products.filter((p) => p.collection === 'the-femme-edit').slice(0, 4)),
      attar: FT.products.filter((p) => p.kind === 'attar').slice(0, 10),
      iconic: FT.byCollection('the-iconic-collection').slice(0, 10),
    };
    const order = ['the-iconic-collection', 'the-femme-edit', 'the-oud-legacy', 'the-musk-atelier', 'the-seasonal-edit', 'the-everyday-signatures'];
    const pick = { 'the-iconic-collection': [8, 21, 14], 'the-femme-edit': [1, 7, 0], 'the-oud-legacy': [3, 1, 0], 'the-musk-atelier': [1, 0, 3], 'the-seasonal-edit': [1, 0, 2], 'the-everyday-signatures': [3, 0, 4] };

    const colCard = (slug, n) => {
      const c = FT.getCollection(slug);
      const items = FT.byCollection(slug);
      const bottles = pick[slug].map((ix, k) => {
        const p = items[ix] || items[k];
        return `<span class="col-card__b col-card__b--${k + 1}">${FT.art(p)}</span>`;
      }).join('');
      const size = n === 0 ? ' col-card--big' : n === 5 ? ' col-card--wide' : '';
      return `
        <a class="col-card${size}${c.dark ? ' col-card--dark' : ''}${c.gold ? ' col-card--gold' : ''}" href="#/shop/${slug}" style="--bg:${c.bg};${c.grad ? `--grad:${c.grad};` : ''}--d:${n * 80}ms" data-reveal>
          <span class="col-card__art" aria-hidden="true">${bottles}</span>
          <span class="col-card__light" aria-hidden="true"></span>
          <span class="col-card__text">
            <span class="col-card__num">0${n + 1}</span>
            <span class="col-card__name">${c.name}</span>
            <span class="col-card__tag">${c.tagline}</span>
            <span class="col-card__cta">${items.length} fragrances ${icon('arrowR')}</span>
          </span>
        </a>`;
    };

    // Featured on the hero platform, one attar at a time, among its raw ingredients
    const featured = ['oud-al-madeena', 'kacha-gulab-rose', 'mogra-jasmine', 'white-musk'].map(FT.getProduct).filter(Boolean);
    const pad = (n) => String(n).padStart(2, '0');
    // real ingredient photographs (Wikimedia Commons, credited in README), cut out
    const pic = (n) => `<img src="assets/img/stage/${n}.png" alt="" loading="eager" decoding="async">`;
    const showcase = () => `
      <div class="showcase" data-showcase>
        <div class="stage" aria-hidden="true" data-stage>
          <span class="stage__halo"></span>
          <span class="stage__glow"></span>
          <span class="stage__petals">
            ${[1, 2, 3, 4].map((i) => `<span class="float float--${i}">${pic('petal')}</span>`).join('')}
          </span>
          <img class="stage__plinth" src="assets/img/stage/plinth.png" alt="" width="1300" height="470" decoding="async">
          <span class="ing ing--anise">${pic('anise')}</span>
          <span class="ing ing--cinnamon2">${pic('cinnamon-2')}</span>
          <span class="ing ing--petal1">${pic('petal')}</span>
          <span class="ing ing--saffron">${pic('saffron')}</span>
          <span class="stage__foot stage__foot--l"></span>
          <span class="stage__foot stage__foot--r"></span>
          <span class="stage__foot stage__foot--h"></span>
          <span class="stage__side stage__side--l">${FT.photo('a6', null)}</span>
          <span class="stage__side stage__side--r">${FT.photo('a12', null)}</span>
          <a class="stage__hero" href="#/product/${featured[0].slug}" tabindex="-1" data-sc-link>
            ${featured.map((p, i) => `<span class="showcase__item${i ? '' : ' is-active'}" style="--tone:${p.tone}" data-sc-item><span class="showcase__halo"></span>${FT.photo('a8', p.tone)}</span>`).join('')}
          </a>
          <span class="ing ing--jasmine">${pic('jasmine')}</span>
          <span class="ing ing--agarwood">${pic('agarwood')}</span>
          <span class="ing ing--cinnamon">${pic('cinnamon')}</span>
          <span class="ing ing--clove">${pic('clove')}</span>
          <span class="ing ing--petal2">${pic('petal')}</span>
        </div>
        <div class="showcase__card">
          <div class="showcase__infos">
            ${featured.map((p, i) => {
              const c = FT.getCollection(p.collection);
              const from = Math.min(...p.variants.map((v) => v.price));
              return `
              <div class="showcase__info${i ? '' : ' is-active'}" data-sc-info data-href="#/product/${p.slug}">
                <p class="showcase__meta"><span>${pad(i + 1)} / ${pad(featured.length)}</span><span>${p.inspired ? 'Inspired by' : c.short}</span></p>
                <p class="showcase__name">${esc(p.name)}</p>
                <p class="showcase__notes">${p.notes.join(' · ')}</p>
                <div class="showcase__row"><span class="showcase__price"><small>From</small>${money(from)}</span><a class="link-u" href="#/product/${p.slug}">Discover ${icon('arrowR')}</a></div>
              </div>`;
            }).join('')}
          </div>
          <div class="showcase__dots">${featured.map((p, i) => `<button class="showcase__dot${i ? '' : ' is-active'}" type="button" data-sc-dot aria-label="Show ${esc(p.name)}"${i ? '' : ' aria-current="true"'}><i></i></button>`).join('')}</div>
        </div>
      </div>`;

    const insta = [
      ['#2F4A6B', 'perfume'], ['#ECE4D6', 'attar'], ['#B86C24', 'perfume'],
      ['#6C2D23', 'attar'], ['#C9993D', 'gift'], ['#AEC19A', 'perfume'],
    ];

    return {
      title: 'Fragrance Theory — Elegance in every drop',
      html: `
      <div class="hero-pin" data-hero-pin>
      <section class="hero" data-anim-zone>
        <div class="hero__bg" aria-hidden="true">${FT.satin('hero')}</div>
        <div class="container hero__inner">
          <div class="hero__copy">
            <p class="eyebrow eyebrow--rule hero__eyebrow">Welcome to Fragrance Theory</p>
            <h1 class="hero__title">
              <span class="hero__line"><span>Discover Your</span></span>
              <span class="hero__line"><span>Signature Scent</span></span>
            </h1>
            <span class="hero__rule" aria-hidden="true"></span>
            <p class="hero__sub">Luxury fragrances crafted to leave a lasting impression.</p>
            <div class="hero__cta">
              <a class="btn" href="#/shop">Shop now ${icon('arrowR')}</a>
              <a class="link-u" href="#/product/discovery-set">The Discovery Set</a>
            </div>
            <ul class="hero__facts">
              <li><b>${FT.products.length}</b><span>Fragrances</span></li>
              <li><b>${FT.collections.length}</b><span>Collections</span></li>
              <li><b>Free</b><span>Pan-India shipping</span></li>
            </ul>
          </div>
          ${showcase()}
        </div>
        ${FT.wave('bottom', 'var(--bg-2)')}
      </section>
      </div>

      <section class="perks" aria-label="Why Fragrance Theory">
        <ul class="container perks__list" data-stagger>
          <li>${icon('diamond')}<span>Premium Quality</span></li>
          <li>${icon('feather')}<span>Long-Lasting Fragrance</span></li>
          <li>${icon('gift')}<span>Elegant Packaging</span></li>
          <li>${icon('truck')}<span>Pan India Shipping</span></li>
          <li>${icon('shield')}<span>Secure Payments</span></li>
        </ul>
      </section>

      <section class="section">
        <div class="container">
          ${secHead('Shop by Collection', 'Six edits. One for every version of you.')}
          <div class="bento">${order.map(colCard).join('')}</div>
        </div>
      </section>

      <section class="section section--tint section--wavy">
        ${FT.wave('top')}
        <div class="container">
          <div class="rail-head">
            ${secHead('Most Loved', 'The scents our customers come back for.')}
            <div class="tabs" role="tablist" aria-label="Product groups" data-tabs>
              <button class="tabs__btn is-active" role="tab" aria-selected="true" data-tab="best">Bestsellers</button>
              <button class="tabs__btn" role="tab" aria-selected="false" data-tab="new">New In</button>
              <button class="tabs__btn" role="tab" aria-selected="false" data-tab="attar">Attars</button>
              <button class="tabs__btn" role="tab" aria-selected="false" data-tab="iconic">Iconic</button>
              <span class="tabs__ink" aria-hidden="true"></span>
            </div>
          </div>
          ${rail(sets.best)}
          <div class="center-cta"><a class="btn btn--line" href="#/shop">View all fragrances ${icon('arrowR')}</a></div>
        </div>
      </section>

      <section class="section sizes-sec section--wavy" data-anim-zone>
        ${FT.waveLines()}
        <div class="container">
          ${secHead('Find Your Size', 'Every bottle, every size — one simple price list.')}
          ${sizeChart()}
        </div>
      </section>

      <section class="gift" data-anim-zone>
        ${FT.wave('top')}${FT.wave('bottom')}
        <div class="gift__glow" aria-hidden="true"></div>
        <div class="container">
          <header class="gift__head" data-reveal>
            <p class="eyebrow eyebrow--gold">Sets &amp; Gifting</p>
            <h2 class="display">Two ways to discover</h2>
            <p class="gift__lede">A timeless fragrance, a lasting impression.</p>
          </header>
          <div class="sets">
            <article class="set-card" data-reveal>
              <a class="set-card__media" href="#/product/discovery-set" aria-label="The Discovery Set">
                <span class="set-card__pair">
                  ${photoFrame(FT.setPhotos.noir[0], 'The Discovery Set in the Noir marble box', 'set-card__ph set-card__ph--a')}
                  ${photoFrame(FT.setPhotos.azure[0], 'The Discovery Set in the Azure marble box', 'set-card__ph set-card__ph--b')}
                </span>
              </a>
              <div class="set-card__body">
                <p class="set-card__kicker">Noir or Azure box</p>
                <h3 class="set-card__title">The Discovery Set</h3>
                <p class="set-card__text">Four 8 ml tester sprays of the scents you choose, in a marble-finish box with a window lid.</p>
                <div class="set-card__buy">
                  <p class="gift__price">${money(FT.discoverySet.variants[0].price)}</p>
                  <a class="btn btn--gold" href="#/product/discovery-set">Shop the set ${icon('arrowR')}</a>
                </div>
              </div>
            </article>
            <article class="set-card" data-reveal style="--d:120ms">
              <a class="set-card__media set-card__media--trio" href="#/product/attar-set" aria-label="The Attar Set">
                ${FT.setArt('attar')}
              </a>
              <div class="set-card__body">
                <p class="set-card__kicker">6 · 8 · 12 ml</p>
                <h3 class="set-card__title">The Attar Set</h3>
                <p class="set-card__text">All three of our gold dome-cap attars, each filled with a scent of your choice. Concentrated and alcohol-free.</p>
                <div class="set-card__buy">
                  <p class="gift__price">${money(FT.attarSet.variants[0].price)}</p>
                  <a class="btn btn--gold" href="#/product/attar-set">Shop the set ${icon('arrowR')}</a>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section class="section ritual section--wavy" data-anim-zone>
        ${FT.waveLines()}
        <div class="container ritual__inner">
          <div class="ritual__intro" data-reveal>
            <p class="eyebrow">The Ritual</p>
            <h2 class="display">How to wear<br><em>an attar</em></h2>
            <p>Concentrated and oil-based, an attar is made for skin. A single drop is often all it takes.</p>
            <a class="link-u" href="#/shop/the-musk-atelier">Start with a musk ${icon('arrowR')}</a>
          </div>
          <ol class="ritual__steps" data-stagger>
            <li><span class="ritual__num">I</span><div><h3>Warm the skin</h3><p>Apply after a shower, when your pulse points are warm — wrists, behind the ears, the base of the throat.</p></div></li>
            <li><span class="ritual__num">II</span><div><h3>Press, never rub</h3><p>Dab gently and let it settle. Rubbing bruises the heart notes before they have a chance to bloom.</p></div></li>
            <li><span class="ritual__num">III</span><div><h3>Layer with intent</h3><p>A soft musk beneath a floral or an oud deepens the trail and carries it well into the evening.</p></div></li>
          </ol>
        </div>
      </section>

      <section class="lifestyle" data-anim-zone>
        ${FT.wave('top')}${FT.wave('bottom')}
        <div class="lifestyle__bg" aria-hidden="true">${FT.satin('band')}</div>
        <div class="container lifestyle__inner" data-reveal>
          <h2 class="lifestyle__title">More Than a Fragrance…<em>It’s a Lifestyle.</em></h2>
          <ul class="lifestyle__list">
            <li>${icon('bottle')}<span>Crafted with Care</span></li>
            <li>${icon('flower')}<span>Inspired by Elegance</span></li>
            <li>${icon('infinity')}<span>Made for You</span></li>
          </ul>
          <a class="btn" href="#/shop">Explore our collection ${icon('arrowR')}</a>
        </div>
      </section>

      <section class="section insta">
        <div class="container">
          <div class="insta__head" data-reveal>
            <div>
              <p class="eyebrow">On Instagram</p>
              <h2 class="display display--sm">@${FT.config.instagram}</h2>
            </div>
            <a class="btn btn--line" href="https://instagram.com/${FT.config.instagram}" target="_blank" rel="noopener">${icon('instagram')} Follow us</a>
          </div>
          <div class="insta__grid" data-stagger>
            ${insta.map(([t, k], i) => `
              <a class="insta__tile" href="https://instagram.com/${FT.config.instagram}" target="_blank" rel="noopener" style="--tone:${t}" aria-label="Instagram post ${i + 1}">
                <span class="insta__art">${FT.bottle({ kind: k, tone: t })}</span>
                <span class="insta__hover">${icon('instagram')}</span>
              </a>`).join('')}
          </div>
        </div>
      </section>`,

      mount(root) {
        FT.paintSatin(root);

        // Hero showcase: one scent at a time; the progress bar's animationend advances it,
        // so hover / focus / off-screen pause it for free via animation-play-state.
        const sc = $('[data-showcase]', root);
        if (sc) {
          const items = $$('[data-sc-item]', sc), infos = $$('[data-sc-info]', sc), dots = $$('[data-sc-dot]', sc);
          const link = $('[data-sc-link]', sc);
          let at = 0;
          const go = (n) => {
            at = (n + items.length) % items.length;
            [items, infos, dots].forEach((L) => L.forEach((el, k) => el.classList.toggle('is-active', k === at)));
            dots.forEach((d, k) => (k === at ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
            link.setAttribute('href', infos[at].dataset.href);
          };
          dots.forEach((d, k) => d.addEventListener('click', () => { if (k !== at) go(k); }));
          sc.addEventListener('animationend', (e) => {
            if (e.animationName === 'fillBar' && !reduced() && e.target.parentElement === dots[at]) go(at + 1);
          });
          if ('IntersectionObserver' in window) {
            this._scIO = new IntersectionObserver(([en]) => sc.classList.toggle('is-paused', !en.isIntersecting));
            this._scIO.observe(sc);
          }
        }

        // Scroll: the three bottles lift off the plinth and swing toward the viewer in 3D.
        // On wide screens the hero is pinned (CSS) for the length of the move.
        const stage = $('[data-stage]', root), pin = $('[data-hero-pin]', root);
        if (stage && pin && !reduced()) {
          // a light streak for each bottle, masked to its photo
          $$('.ph', stage).forEach((ph) => {
            const img = $('img', ph);
            if (!img) return;
            const g = document.createElement('span');
            g.className = 'ph__glint';
            g.style.setProperty('--m', `url("${img.src}")`); // absolute: a relative url() in a variable resolves against the stylesheet
            ph.appendChild(g);
          });
          const hero = $('.hero', pin);
          const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
          const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
          let last = -1, raf = 0;
          const update = () => {
            raf = 0;
            const r = pin.getBoundingClientRect();
            const top = parseFloat(getComputedStyle(hero).top) || 0;
            const travel = pin.offsetHeight - hero.offsetHeight;
            // pinned: progress across the pinned distance; otherwise across part of the hero
            const p = clamp(travel > 40 ? (top - r.top) / travel : -r.top / (hero.offsetHeight * 0.55));
            if (Math.abs(p - last) < 0.001) return;
            last = p;
            sc.style.setProperty('--p0', ease(p).toFixed(4));
            stage.style.setProperty('--pl', ease(p / 0.72).toFixed(4));
            stage.style.setProperty('--ph', ease((p - 0.08) / 0.74).toFixed(4));
            stage.style.setProperty('--pr', ease((p - 0.16) / 0.72).toFixed(4));
          };
          this._onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
          window.addEventListener('scroll', this._onScroll, { passive: true });
          window.addEventListener('resize', this._onScroll);
          update();
        }

        const tabs = $('[data-tabs]', root);
        const track = $('[data-rail-track]', root);
        const ink = $('.tabs__ink', tabs);
        const moveInk = (btn) => {
          ink.style.width = btn.offsetWidth + 'px';
          ink.style.transform = `translateX(${btn.offsetLeft}px)`;
        };
        requestAnimationFrame(() => moveInk($('.is-active', tabs)));
        this._onResize = () => moveInk($('.is-active', tabs));
        window.addEventListener('resize', this._onResize);
        $$('[data-tab]', tabs).forEach((btn) =>
          btn.addEventListener('click', () => {
            if (btn.classList.contains('is-active')) return;
            $$('[data-tab]', tabs).forEach((b) => { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-selected', b === btn); });
            moveInk(btn);
            track.classList.add('is-swapping');
            setTimeout(() => {
              track.innerHTML = sets[btn.dataset.tab].map(card).join('');
              track.scrollLeft = 0;
              FT.reveal(track);
              track.classList.remove('is-swapping');
              const r = track.closest('[data-rail]');
              r && r._update && r._update();
            }, reduced() ? 0 : 220);
          })
        );
      },
      destroy() {
        window.removeEventListener('resize', this._onResize);
        if (this._onScroll) { window.removeEventListener('scroll', this._onScroll); window.removeEventListener('resize', this._onScroll); }
        this._scIO && this._scIO.disconnect();
      },
    };
  };

  /* ---------------------------------------------------------------------- */
  /* Shop (all + per collection)                                             */
  /* ---------------------------------------------------------------------- */
  V.shop = (params) => {
    const state = { col: params.collection || 'all', q: params.q || '', sort: 'featured' };
    if (state.col !== 'all' && !FT.getCollection(state.col)) return V.notFound();

    const headFor = () => {
      const c = FT.getCollection(state.col);
      return c
        ? { title: c.name, sub: c.tagline, intro: c.intro, crumb: c.name }
        : { title: 'All Fragrances', sub: 'Seventy-one scents across six collections.', intro: 'Perfumes and attars made to be worn close and remembered long.', crumb: 'All fragrances' };
    };
    const rank = (p) => (p.badge === 'Bestseller' ? 0 : p.badge === 'New' ? 1 : 2);
    const list = () => {
      let L = state.col === 'all' ? FT.products.slice() : FT.byCollection(state.col);
      if (state.q.trim()) { const hit = new Set(FT.search(state.q).map((p) => p.id)); L = L.filter((p) => hit.has(p.id)); }
      const price = (p) => FT.defaultVariant(p).price;
      if (state.sort === 'low') L.sort((a, b) => price(a) - price(b));
      else if (state.sort === 'high') L.sort((a, b) => price(b) - price(a));
      else if (state.sort === 'az') L.sort((a, b) => a.name.localeCompare(b.name));
      else L.sort((a, b) => rank(a) - rank(b));
      return L;
    };
    const h = headFor();
    const chips = [`<a class="chip" href="#/shop" data-chip="all">All <span>${FT.products.length}</span></a>`]
      .concat(FT.collections.map((c) => `<a class="chip" href="#/shop/${c.slug}" data-chip="${c.slug}">${plainName(c)} <span>${FT.byCollection(c.slug).length}</span></a>`))
      .join('');

    let root, grid, count, emptyEl, titleEl, subEl, introEl, crumbEl;
    const syncUrl = () => {
      const path = '#/shop' + (state.col !== 'all' ? '/' + state.col : '') + (state.q.trim() ? '?q=' + encodeURIComponent(state.q.trim()) : '');
      if (location.hash !== path) history.replaceState(null, '', path);
    };
    const render = (animate) => {
      const L = list();
      const paint = () => {
        grid.innerHTML = L.map(card).join('');
        count.innerHTML = `<b>${L.length}</b> ${L.length === 1 ? 'fragrance' : 'fragrances'}${state.q.trim() ? ` matching “${esc(state.q.trim())}”` : ''}`;
        emptyEl.hidden = L.length > 0;
        grid.classList.remove('is-out');
        FT.reveal(grid);
      };
      if (animate && !reduced()) { grid.classList.add('is-out'); setTimeout(paint, 200); } else paint();
      $$('[data-chip]', root).forEach((c) => c.classList.toggle('is-active', c.dataset.chip === state.col));
    };

    return {
      title: `${h.title} — Fragrance Theory`,
      html: `
        ${pageHead(h.title, h.sub, crumbs([['Home', '#/'], ['Shop', '#/shop'], [`<span data-crumb>${h.crumb}</span>`]]), 'page-head--shop', h.intro)}
        <div class="toolbar" data-toolbar>
          <div class="container toolbar__inner">
            <div class="chips" data-chips>${chips}</div>
            <div class="toolbar__tools">
              <label class="tool-search">${icon('search')}<input type="search" placeholder="Search names or notes" value="${esc(state.q)}" data-shop-q aria-label="Search the shop"></label>
              <label class="tool-sort"><span class="visually-hidden">Sort by</span>
                <select data-shop-sort>
                  <option value="featured">Featured</option>
                  <option value="low">Price: low to high</option>
                  <option value="high">Price: high to low</option>
                  <option value="az">Name: A – Z</option>
                </select>${icon('chevD')}
              </label>
            </div>
          </div>
        </div>
        <section class="container shop">
          <p class="shop__count" data-count></p>
          <div class="grid" data-grid></div>
          <div class="shop__empty" data-empty hidden>
            <p class="display display--sm">Nothing quite matches.</p>
            <p>Try a note like <em>rose</em>, <em>oud</em> or <em>musk</em> — or browse everything.</p>
            <button class="btn btn--line" type="button" data-reset>Clear search</button>
          </div>
        </section>`,
      mount(r) {
        root = r;
        grid = $('[data-grid]', r); count = $('[data-count]', r); emptyEl = $('[data-empty]', r);
        titleEl = $('[data-head-title]', r); subEl = $('[data-head-sub]', r); introEl = $('[data-head-intro]', r); crumbEl = $('[data-crumb]', r);
        render(false);
        const q = $('[data-shop-q]', r);
        let t;
        q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { state.q = q.value; syncUrl(); render(true); }, 160); });
        $('[data-shop-sort]', r).addEventListener('change', (e) => { state.sort = e.target.value; render(true); });
        $('[data-reset]', r).addEventListener('click', () => { q.value = ''; state.q = ''; syncUrl(); render(true); });
        const active = $('.chip.is-active', r);
        active && active.scrollIntoView({ block: 'nearest', inline: 'center' });
      },
      update(params) {
        const nextCol = params.collection || 'all';
        if (nextCol !== 'all' && !FT.getCollection(nextCol)) return false;
        const colChanged = nextCol !== state.col;
        state.col = nextCol;
        if (params.q !== undefined) { state.q = params.q; $('[data-shop-q]', root).value = params.q; }
        const nh = headFor();
        document.title = `${nh.title} — Fragrance Theory`;
        if (colChanged) {
          [titleEl, subEl, introEl].forEach((el) => el.classList.add('is-swapping'));
          setTimeout(() => {
            titleEl.textContent = nh.title; subEl.textContent = nh.sub; introEl.textContent = nh.intro; crumbEl.textContent = nh.crumb;
            [titleEl, subEl, introEl].forEach((el) => el.classList.remove('is-swapping'));
          }, reduced() ? 0 : 200);
          const bar = $('[data-toolbar]', root);
          const top = bar.getBoundingClientRect().top + window.scrollY - 40;
          if (window.scrollY > top + 200) window.scrollTo({ top: Math.max(0, top - 200), behavior: reduced() ? 'auto' : 'smooth' });
        }
        syncUrl();
        render(true);
        return true;
      },
    };
  };

  /* ---------------------------------------------------------------------- */
  /* Product detail                                                          */
  /* ---------------------------------------------------------------------- */
  V.product = ({ slug }) => {
    const p = FT.getProduct(slug);
    if (!p) return V.notFound();
    const col = FT.getCollection(p.collection);
    const v0 = FT.defaultVariant(p);
    const isGift = p.kind === 'gift';
    let related;
    if (col) {
      const same = FT.byCollection(col.slug);
      const at = same.findIndex((x) => x.id === p.id);
      related = same.slice(at + 1).concat(same.slice(0, at)).slice(0, 8);
      if (related.length < 4) related = related.concat(FT.products.filter((x) => x.badge === 'Bestseller' && x.id !== p.id)).slice(0, 8);
    } else {
      const other = FT.sets.filter((x) => x.id !== p.id);
      related = other.concat(FT.products.filter((x) => x.badge === 'Bestseller')).slice(0, 8);
    }
    const on = FT.store.isWished(p.id);
    const facts = isGift
      ? [['Contents', p.contents], ['Packaging', p.packaging], ['Ideal for', 'Weddings, Eid, Diwali, birthdays']]
      : [['Collection', col.name], ['Wear', col.wear], ['Concentration', '<span data-conc>' + (v0.kind === 'attar' ? 'Attar oil · alcohol-free' : 'Eau de Parfum') + '</span>']];
    const crumbsArr = [['Home', '#/'], ['Shop', '#/shop']].concat(col ? [[col.name, '#/shop/' + col.slug]] : [['Gifting', '#/shop']]).concat([[esc(p.name)]]);

    // gifts: real photos of the set; scents: the bottle for the chosen size, its box, and a close-up
    const pic = (src) => ({ big: photoFrame(src, p.name), small: `<img src="${src}" alt="" loading="lazy">` });
    const giftViews = (v) => {
      if (v.set === 'attar') {
        const ph = FT.setPhotos.attar;
        return [pic(ph[0]), { big: FT.pack(p.name), small: FT.pack() }, { big: FT.setArt('attar'), small: FT.setArt('attar') }];
      }
      return (FT.setPhotos[v.set] || FT.setPhotos.noir).map(pic);
    };
    const gallery = (v) => {
      if (!isGift) return `
      <div class="pdp__view is-active" data-view="main">${FT.art(p, v)}</div>
      <div class="pdp__view" data-view="pack">${FT.pack(p.name)}</div>
      <div class="pdp__view pdp__view--detail" data-view="detail">${FT.art(p, v)}</div>`;
      const g = giftViews(v);
      return ['main', 'pack', 'detail'].map((k, i) => `
      <div class="pdp__view pdp__view--photo${i ? '' : ' is-active'}" data-view="${k}">${g[i].big}</div>`).join('');
    };
    const thumbs = (v) => (isGift ? giftViews(v).map((x) => x.small) : [FT.art(p, v), FT.pack(), FT.art(p, v)]);
    const variantBox = (v) => `
      <label class="variant">
        <input type="radio" name="variant" value="${v.id}" ${v.id === v0.id ? 'checked' : ''}>
        <span class="variant__box"><span class="variant__label">${v.ml ? `${v.ml} ml` : v.label}</span><span class="variant__price">${v.compareAt ? `<s>${money(v.compareAt)}</s> ` : ''}${money(v.price)}</span></span>
      </label>`;
    const variantGroups = isGift
      ? `<div class="variants__list">${p.variants.map(variantBox).join('')}</div>`
      : [['attar', 'Attar oil'], ['perfume', 'Eau de Parfum']].map(([k, name]) => `
          <div class="variants__group">
            <p class="variants__kind">${name}</p>
            <div class="variants__list variants__list--sizes">${p.variants.filter((v) => v.kind === k).map(variantBox).join('')}</div>
          </div>`).join('');

    return {
      title: `${p.name} — Fragrance Theory`,
      html: `
      <div class="container pdp">
        ${crumbs(crumbsArr)}
        <div class="pdp__grid">
          <div class="pdp__gallery" data-reveal>
            <div class="pdp__stage" style="--tone:${p.tone}" data-stage>
              <span class="pdp__glow" aria-hidden="true"></span>
              ${p.badge ? `<span class="tag">${p.badge}</span>` : ''}
              <div class="pdp__views" data-views>${gallery(v0)}</div>
            </div>
            <div class="pdp__thumbs${isGift ? ' pdp__thumbs--photo' : ''}" role="tablist" aria-label="Images" data-thumbs>
              ${[['main', isGift ? 'The set' : 'Bottle', ''], ['pack', isGift ? 'Inside' : 'Packaging', ' class="pdp__thumb-pack"'], ['detail', isGift ? 'All sides' : 'Detail', '']].map(([key, label, extra], i) => `
              <button class="pdp__thumb${i === 0 ? ' is-active' : ''}${key === 'detail' && !isGift ? ' pdp__thumb--detail' : ''}" type="button" role="tab" aria-selected="${i === 0}" data-thumb="${key}" aria-label="${label}" style="--tone:${p.tone}"><span data-thumb-art${extra}>${thumbs(v0)[i]}</span></button>`).join('')}
            </div>
          </div>

          <div class="pdp__info">
            <p class="eyebrow">${col ? `<a href="#/shop/${col.slug}">${col.name}</a>` : 'Gifting'}</p>
            ${p.inspired ? '<p class="pdp__insp">Inspired by</p>' : ''}
            <h1 class="pdp__title">${esc(p.name)}</h1>
            <p class="pdp__price"><s class="pdp__was" data-compare>${v0.compareAt ? money(v0.compareAt) : ''}</s><span data-price>${money(v0.price)}</span>${p.onSale ? `<span class="pdp__sale">${esc(p.onSale)}</span>` : ''}<small>Inclusive of all taxes</small></p>
            <p class="pdp__desc">${p.description}</p>

            <div class="pdp__notes">
              ${(isGift ? ['Inside', 'Wrapped in', 'With'] : ['Top', 'Heart', 'Base']).map((k, i) => `<div class="note"><span class="note__k">${k}</span><span class="note__v">${p.notes[i]}</span></div>`).join('')}
            </div>

            <fieldset class="variants">
              <legend class="variants__legend">${isGift ? (p.variants.length > 1 ? 'Choose your box' : 'Your set') : 'Choose your size'}</legend>
              ${variantGroups}
            </fieldset>

            <div class="pdp__buy" data-buy>
              <div class="qty">
                <button type="button" data-q="-1" aria-label="Decrease quantity">${icon('minus')}</button>
                <input type="number" value="1" min="1" max="${FT.store.maxQty}" inputmode="numeric" aria-label="Quantity" data-qty>
                <button type="button" data-q="1" aria-label="Increase quantity">${icon('plus')}</button>
              </div>
              <button class="btn btn--grow" type="button" data-pdp-add${p.soldOut ? ' disabled' : ''}><span class="btn__label">${p.soldOut ? 'Sold out' : 'Add to bag'}</span><span class="btn__sep"></span><span data-price-total>${money(v0.price)}</span></button>
              <button class="icon-btn icon-btn--box wish-btn${on ? ' is-on' : ''}" type="button" data-wish="${p.id}" aria-pressed="${on}" aria-label="Save to wishlist">${icon('heart')}</button>
            </div>

            <ul class="pdp__perks">
              <li>${icon('truck')}<span>Free shipping across India</span></li>
              <li>${icon('clock')}<span>Dispatched in 24–48 hours</span></li>
              <li>${icon('gift')}<span>Free sample above ${money(FT.config.freeSampleAt)}</span></li>
              <li>${icon('shield')}<span>Secure checkout</span></li>
            </ul>

            <div class="accs">
              <div class="acc is-open">
                <button class="acc__btn" type="button" aria-expanded="true" data-acc>Details<span class="acc__ico"></span></button>
                <div class="acc__panel"><div><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div></div>
              </div>
              <div class="acc">
                <button class="acc__btn" type="button" aria-expanded="false" data-acc>How to wear<span class="acc__ico"></span></button>
                <div class="acc__panel"><div><p>Apply to warm pulse points — wrists, behind the ears and the base of the throat. Press gently rather than rubbing, and let it settle for a minute. For a longer trail, layer over an unscented moisturiser.</p></div></div>
              </div>
              <div class="acc">
                <button class="acc__btn" type="button" aria-expanded="false" data-acc>Shipping &amp; returns<span class="acc__ico"></span></button>
                <div class="acc__panel"><div><p>Free shipping on every order across India. Orders are dispatched within 24–48 hours and usually arrive in 3–7 working days. Unopened products can be returned within 7 days — see our <a href="#/info/returns">returns policy</a>.</p></div></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <section class="section section--tint">
        <div class="container">
          ${secHead(col ? 'From the Same Collection' : 'Scents to Choose From', col ? col.tagline : 'Fill your set with our most-loved scents.')}
          ${rail(related)}
        </div>
      </section>

      <div class="sticky-buy" data-sticky aria-hidden="true">
        <div class="container sticky-buy__inner">
          <span class="sticky-buy__art" style="--tone:${p.tone}">${FT.art(p)}</span>
          <div class="sticky-buy__txt"><b>${esc(p.name)}</b><span data-sticky-variant>${v0.label} · ${money(v0.price)}</span></div>
          <button class="btn btn--sm" type="button" data-sticky-add tabindex="-1"${p.soldOut ? ' disabled' : ''}>${p.soldOut ? 'Sold out' : 'Add to bag'}</button>
        </div>
      </div>`,

      mount(root) {
        let vid = v0.id, qty = 1;
        const qtyEl = $('[data-qty]', root);
        const priceEl = $('[data-price]', root);
        const totalEl = $('[data-price-total]', root);
        const stickyVar = $('[data-sticky-variant]', root);
        const stage = $('[data-stage]', root);
        const viewsEl = $('[data-views]', root);
        const thumbs = $$('[data-thumb]', root);
        const conc = $('[data-conc]', root);
        let active = 'main';

        const tick = (el, text) => { el.textContent = text; el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); };
        const refresh = () => {
          const v = FT.findVariant(p, vid);
          tick(priceEl, money(v.price));
          $('[data-compare]', root).textContent = v.compareAt ? money(v.compareAt) : '';
          tick(totalEl, money(v.price * qty));
          stickyVar.textContent = `${v.label} · ${money(v.price)}`;
        };
        const setView = (name) => {
          active = name;
          $$('[data-view]', root).forEach((x) => x.classList.toggle('is-active', x.dataset.view === name));
          thumbs.forEach((t) => { const on2 = t.dataset.thumb === name; t.classList.toggle('is-active', on2); t.setAttribute('aria-selected', on2); });
        };
        thumbs.forEach((t) => t.addEventListener('click', () => setView(t.dataset.thumb)));

        $$('input[name="variant"]', root).forEach((r) =>
          r.addEventListener('change', () => {
            const prev = FT.findVariant(p, vid);
            const next = FT.findVariant(p, r.value);
            vid = next.id;
            refresh();
            if (conc) conc.textContent = next.kind === 'attar' ? 'Attar oil · alcohol-free' : 'Eau de Parfum';
            const sameArt = isGift ? prev.set === next.set : prev.id === next.id;
            if (!sameArt) {
              stage.classList.add('is-swapping');
              setTimeout(() => {
                viewsEl.innerHTML = gallery(next);
                const t = thumbs(next);
                $$('[data-thumb-art]', root).forEach((el, k) => (el.innerHTML = t[k]));
                setView(active);
                stage.classList.remove('is-swapping');
              }, reduced() ? 0 : 260);
            }
          })
        );

        const setQty = (n) => { qty = Math.max(1, Math.min(FT.store.maxQty, n || 1)); qtyEl.value = qty; refresh(); };
        $$('[data-q]', root).forEach((b) => b.addEventListener('click', () => setQty(qty + Number(b.dataset.q))));
        qtyEl.addEventListener('change', () => setQty(parseInt(qtyEl.value, 10)));

        const add = (btn) => {
          FT.store.add(p.id, vid, qty);
          FT.fly(btn, p.tone, () => FT.openOverlay('cart'));
          FT.feedback(btn, 'Added');
        };
        $('[data-pdp-add]', root).addEventListener('click', (e) => add(e.currentTarget));
        $('[data-sticky-add]', root).addEventListener('click', (e) => add(e.currentTarget));

        // sticky bar when the main buy row scrolls away
        const sticky = $('[data-sticky]', root);
        const buy = $('[data-buy]', root);
        if ('IntersectionObserver' in window) {
          this._io = new IntersectionObserver(([en]) => {
            const show = !en.isIntersecting && en.boundingClientRect.top < 0;
            sticky.classList.toggle('is-on', show);
            sticky.setAttribute('aria-hidden', !show);
            document.documentElement.classList.toggle('has-sticky', show);
            $('[data-sticky-add]', root).tabIndex = show ? 0 : -1;
          });
          this._io.observe(buy);
        }
      },
      destroy() { this._io && this._io.disconnect(); document.documentElement.classList.remove('has-sticky'); },
    };
  };

  /* ---------------------------------------------------------------------- */
  /* Cart page                                                             */
  /* ---------------------------------------------------------------------- */
  V.cart = () => {
    let root;
    const render = () => {
      const box = $('[data-cartpage]', root);
      const lines = FT.store.lines();
      if (!lines.length) { box.innerHTML = empty('Your bag is empty', 'Find a scent that feels like you — every order ships free across India.'); FT.reveal(box); return; }
      const t = FT.store.totals();
      const wrap = FT.store.giftWrap();
      box.innerHTML = `
        <div class="cartpage__grid">
          <div class="cartpage__main">
            ${FT.sampleBar(t.sub)}
            <ul class="lines lines--page">${lines.map(FT.cartLine).join('')}</ul>
            <a class="link-u link-u--back" href="#/shop">${icon('arrowL')} Continue shopping</a>
          </div>
          <aside class="summary">
            <h2 class="summary__title">Order Summary</h2>
            <label class="check"><input type="checkbox" data-giftwrap ${wrap ? 'checked' : ''}><span class="check__box">${icon('check')}</span><span>Gift wrap with satin ribbon <em>+${money(FT.config.giftWrap)}</em></span></label>
            <div class="gift-note${wrap ? ' is-open' : ''}"><div><label class="field field--area"><textarea rows="3" maxlength="240" placeholder=" " data-gift-note>${esc(FT.store.note())}</textarea><span>Gift note (optional)</span></label></div></div>
            ${FT.couponBox()}
            <div class="sum">${FT.sumRows(t)}</div>
            <a class="btn btn--block" href="#/checkout">Proceed to checkout ${icon('lock')}</a>
            <p class="summary__note">${icon('shield')} UPI, cards &amp; cash on delivery</p>
          </aside>
        </div>`;
      FT.animateSample(box);
    };
    return {
      title: 'Your Bag — Fragrance Theory',
      html: `${pageHead('Your Bag', '', crumbs([['Home', '#/'], ['Bag']]), 'page-head--slim')}<section class="container cartpage" data-cartpage></section>`,
      mount(r) { root = r; render(); },
      onStore(type) { if (type === 'cart') render(); },
    };
  };

  /* ---------------------------------------------------------------------- */
  /* Checkout — orders go to the server; online payment is the next step     */
  /* ---------------------------------------------------------------------- */
  const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

  const field = (name, label, attrs = '', cls = '') => `
    <label class="field ${cls}">
      <input name="${name}" placeholder=" " ${attrs}>
      <span>${label}</span>
      <em class="field__err" aria-live="polite"></em>
    </label>`;

  V.checkout = () => {
    let root;
    const summary = () => {
      const lines = FT.store.lines(), t = FT.store.totals();
      return `
        <h2 class="summary__title">Your Order <span>${FT.store.count()} item${FT.store.count() === 1 ? '' : 's'}</span></h2>
        <ul class="mini-lines">${lines.map((l) => `
          <li><span class="mini-lines__art" style="--tone:${l.product.tone}">${FT.art(l.product, l.variant)}<i>${l.qty}</i></span>
          <span class="mini-lines__txt"><b>${esc(l.product.name)}</b><small>${l.variant.label}</small></span>
          <span class="mini-lines__price">${money(l.total)}</span></li>`).join('')}</ul>
        ${FT.couponBox()}
        <div class="sum">${FT.sumRows(t)}</div>
        <p class="form-err" data-order-err role="alert" hidden></p>
        <button class="btn btn--block" type="submit" data-place><span class="btn__label">Place order · ${money(t.total)}</span></button>
        <p class="summary__note">${icon('lock')} Your details are encrypted and secure.</p>`;
    };
    const render = () => {
      const box = $('[data-checkout-box]', root);
      if (!FT.store.lines().length) { box.innerHTML = empty('Nothing to check out yet', 'Your bag is empty. Add a fragrance or two and come back.'); FT.reveal(box); return; }
      box.innerHTML = `
        <form class="checkout__grid" data-checkout novalidate>
          <div class="checkout__form">
            <fieldset class="fs">
              <legend class="fs__title"><span>01</span>Contact</legend>
              <div class="fields fields--2">
                ${field('email', 'Email address', 'type="email" autocomplete="email" required')}
                ${field('phone', 'Mobile number', 'type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" pattern="[6-9][0-9]{9}" required', 'field--prefix" data-prefix="+91')}
              </div>
            </fieldset>
            <fieldset class="fs">
              <legend class="fs__title"><span>02</span>Delivery address</legend>
              <div class="fields fields--2">
                ${field('first', 'First name', 'autocomplete="given-name" required')}
                ${field('last', 'Last name', 'autocomplete="family-name" required')}
                ${field('address', 'Flat, house no., street', 'autocomplete="address-line1" required', 'field--full')}
                ${field('address2', 'Landmark / area (optional)', 'autocomplete="address-line2"', 'field--full')}
                ${field('city', 'City', 'autocomplete="address-level2" required')}
                ${field('pin', 'PIN code', 'inputmode="numeric" maxlength="6" pattern="[1-9][0-9]{5}" autocomplete="postal-code" required')}
                <label class="field field--select field--full">
                  <select name="state" required><option value="" disabled selected></option>${STATES.map((s) => `<option>${s}</option>`).join('')}</select>
                  <span>State</span>${icon('chevD')}
                  <em class="field__err" aria-live="polite"></em>
                </label>
              </div>
            </fieldset>
            <fieldset class="fs">
              <legend class="fs__title"><span>03</span>Payment</legend>
              <div class="pay">
                <label class="pay__opt"><input type="radio" name="pay" value="upi" checked><span class="pay__box">${icon('upi')}<span><b>UPI</b><small>Google Pay, PhonePe, Paytm &amp; more</small></span></span></label>
                <label class="pay__opt"><input type="radio" name="pay" value="card"><span class="pay__box">${icon('card')}<span><b>Credit / Debit card</b><small>Visa, Mastercard, RuPay</small></span></span></label>
                <label class="pay__opt"><input type="radio" name="pay" value="cod"><span class="pay__box">${icon('cash')}<span><b>Cash on delivery</b><small>Pay when your order arrives</small></span></span></label>
              </div>
              <p class="fs__hint">${icon('lock')} You’ll complete payment securely on the next step.</p>
            </fieldset>
          </div>
          <aside class="summary summary--sticky" data-summary>${summary()}</aside>
        </form>`;

      const form = $('[data-checkout]', box);
      const msg = (el) => {
        const v = el.validity;
        if (v.valueMissing) return 'Required';
        if (v.typeMismatch) return 'Enter a valid email';
        if (v.patternMismatch) return el.name === 'phone' ? 'Enter a 10-digit mobile number' : 'Enter a 6-digit PIN code';
        return '';
      };
      const check = (el) => {
        const wrap = el.closest('.field');
        if (!wrap) return true;
        const m = el.checkValidity() ? '' : msg(el);
        wrap.classList.toggle('is-invalid', !!m);
        $('.field__err', wrap).textContent = m;
        return !m;
      };
      $$('input, select', form).forEach((el) => {
        el.addEventListener('blur', () => el.value && check(el));
        el.addEventListener('input', () => el.closest('.is-invalid') && check(el));
        if (el.name === 'phone' || el.name === 'pin') el.addEventListener('input', () => (el.value = el.value.replace(/\D/g, '')));
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const els = $$('input[name]:not([type=radio]), select', form);
        const bad = els.filter((el) => !check(el));
        if (bad.length) { bad[0].focus(); return; }
        if (form.dataset.busy) return;
        form.dataset.busy = '1';
        const btn = $('[data-place]', form);
        const err = (text) => { const p = $('[data-order-err]', form); if (p) { p.textContent = text; p.hidden = !text; } };
        btn.disabled = true;
        btn.classList.add('is-loading');
        err('');
        const data = Object.fromEntries(new FormData(form));
        const customer = {};
        ['email', 'phone', 'first', 'last', 'address', 'address2', 'city', 'pin', 'state'].forEach((k) => (customer[k] = String(data[k] || '').trim()));
        // the server prices the bag again, saves the order and returns it
        // (online payment — UPI / card — is the next step: see README)
        FT.store.placeOrder({ customer, pay: data.pay })
          .then((r) => {
            const o = r.order;
            try { sessionStorage.setItem('ft.lastOrder', JSON.stringify(o)); } catch (e2) { /* ignore */ }
            try {
              const mine = JSON.parse(localStorage.getItem('ft.orders') || '{}');
              mine[o.id] = o.token;
              localStorage.setItem('ft.orders', JSON.stringify(mine));
            } catch (e2) { /* ignore */ }
            FT.store.clear();
            location.hash = '#/order/' + o.id;
          })
          .catch((e2) => {
            delete form.dataset.busy;
            btn.disabled = false;
            btn.classList.remove('is-loading');
            if (e2.code === 'coupon') { FT.store.coupon(''); }
            if (e2.code === 'price') {
              err('Prices have changed since this page loaded. Refresh the page to see the new total, then place your order again.');
              return;
            }
            err(e2.status ? e2.message : 'We couldn’t reach the shop just now. Check your connection and try again.');
          });
      });
    };
    return {
      title: 'Checkout — Fragrance Theory',
      html: `
        <section class="container checkout">
          <div class="checkout__head">
            ${crumbs([['Bag', '#/cart'], ['Checkout']])}
            <h1 class="page-head__title page-head__title--sm">Checkout</h1>
          </div>
          <div data-checkout-box></div>
        </section>`,
      mount(r) { root = r; render(); },
      onStore(type) {
        if (type !== 'cart') return;
        const s = $('[data-summary]', root);
        if (!FT.store.lines().length) return; // keep form; order flow clears cart
        if (s) s.innerHTML = summary();
      },
    };
  };

  /* ---------------------------------------------------------------------- */
  /* Order confirmation                                                      */
  /* ---------------------------------------------------------------------- */
  /* The order comes back from the server when it is placed (kept in sessionStorage);
     the id → token pairs in localStorage let the customer reopen it and see its status. */
  const PAY_LABEL = { upi: 'UPI', card: 'Card', cod: 'Cash on delivery' };
  const STATUS_LABEL = { new: 'Order received', confirmed: 'Confirmed', packed: 'Being packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };
  const orderHtml = (o) => {
    const pay = o.payment || {};
    const awaiting = pay.status === 'awaiting_payment';
    const status = o.status === 'new'
      ? (awaiting ? 'Awaiting payment' : 'Order received')
      : STATUS_LABEL[o.status] || o.status;
    return `
      <div class="confirm__mark" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30"/><path d="M19 33l9 9 17-19"/></svg></div>
      <p class="eyebrow">${o.status === 'cancelled' ? 'Order cancelled' : 'Order placed'}</p>
      <h1 class="display">Thank you, ${esc(o.customer.first)}.</h1>
      <p class="confirm__lede">${awaiting
        ? `We’ve saved your order <b>#${esc(o.id)}</b>. It will be confirmed as soon as your ${esc(PAY_LABEL[pay.method] || '')} payment is received — we’ll write to <b>${esc(o.customer.email)}</b>.`
        : `Your order <b>#${esc(o.id)}</b> is confirmed. We’ll send updates to <b>${esc(o.customer.email)}</b> as it makes its way to ${esc(o.customer.city)}.`}</p>
      <p class="confirm__status${pay.status === 'paid' ? ' confirm__status--paid' : ''}"><i></i>${esc(status)}</p>
      <div class="confirm__card">
        <ul class="mini-lines">${o.lines.map((l) => `
          <li><span class="mini-lines__art" style="--tone:${l.tone}">${FT.bottle({ kind: l.kind, tone: l.tone, size: l.size })}<i>${l.qty}</i></span>
          <span class="mini-lines__txt"><b>${esc(l.name)}</b><small>${esc(l.variant)}</small></span>
          <span class="mini-lines__price">${money(l.total)}</span></li>`).join('')}</ul>
        <div class="sum">
          <div class="sum__row"><span>Payment</span><span>${esc(PAY_LABEL[pay.method] || pay.method || '')}${pay.status === 'paid' ? ' · paid' : ''}</span></div>
          ${o.totals.discount ? `<div class="sum__row sum__row--disc"><span>Discount${o.totals.coupon ? ` <em>${esc(o.totals.coupon)}</em>` : ''}</span><span>−${money(o.totals.discount)}</span></div>` : ''}
          ${o.totals.wrap ? `<div class="sum__row"><span>Gift wrap</span><span>${money(o.totals.wrap)}</span></div>` : ''}
          <div class="sum__row"><span>Shipping</span><span>${o.totals.shipping ? money(o.totals.shipping) : 'Free'}</span></div>
          <div class="sum__row sum__row--total"><span>Total</span><span>${money(o.totals.total)}</span></div>
        </div>
      </div>
      <a class="btn" href="#/shop">Continue shopping ${icon('arrowR')}</a>`;
  };

  V.order = ({ id }) => {
    let o = null, token = '';
    try { o = JSON.parse(sessionStorage.getItem('ft.lastOrder')); } catch (e) { /* ignore */ }
    if (!o || o.id !== id) o = null;
    try { token = (o && o.token) || JSON.parse(localStorage.getItem('ft.orders') || '{}')[id] || ''; } catch (e) { /* ignore */ }
    const fallback = `
      <p class="eyebrow">Your order</p>
      <h1 class="display">Thank you.</h1>
      <p class="confirm__lede">${token ? 'Loading your order…' : 'We couldn’t find this order on this device. Your confirmation email has the details.'}</p>
      <a class="btn" href="#/shop">Continue shopping ${icon('arrowR')}</a>`;
    let alive = true;
    return {
      title: 'Your order — Fragrance Theory',
      html: `<section class="container confirm" data-confirm>${o ? orderHtml(o) : fallback}</section>`,
      mount(root) {
        if (!token) return;
        // fetch the latest status (the shop may have confirmed or shipped it since)
        FT.api('/api/orders/' + encodeURIComponent(id) + '?t=' + encodeURIComponent(token))
          .then((r) => {
            if (!alive || !r.order) return;
            const box = $('[data-confirm]', root);
            if (box) box.innerHTML = orderHtml(Object.assign(r.order, { token }));
          })
          .catch(() => {
            if (o || !alive) return;
            const p = $('.confirm__lede', root);
            if (p) p.textContent = 'We couldn’t load this order just now. Please try again in a moment.';
          });
      },
      destroy() { alive = false; },
    };
  };

  /* ---------------------------------------------------------------------- */
  /* Wishlist                                                                */
  /* ---------------------------------------------------------------------- */
  V.wishlist = () => {
    let root;
    const render = () => {
      const box = $('[data-wish-box]', root);
      const L = FT.store.wishlist();
      box.innerHTML = L.length
        ? `<p class="shop__count"><b>${L.length}</b> saved</p><div class="grid">${L.map(card).join('')}</div>`
        : empty('Nothing saved yet', 'Tap the heart on any fragrance to keep it here for later.');
      FT.reveal(box);
    };
    return {
      title: 'Wishlist — Fragrance Theory',
      html: `${pageHead('Wishlist', 'The scents you’re thinking about.', crumbs([['Home', '#/'], ['Wishlist']]), 'page-head--slim')}<section class="container shop" data-wish-box></section>`,
      mount(r) { root = r; render(); },
      onStore(type) { if (type === 'wish') setTimeout(render, 260); },
    };
  };

  /* ---------------------------------------------------------------------- */
  /* About                                                                   */
  /* ---------------------------------------------------------------------- */
  V.about = () => ({
    title: 'Our Story — Fragrance Theory',
    html: `
      ${pageHead('Our Story', 'Elegance in every drop.', crumbs([['Home', '#/'], ['Our Story']]))}
      <section class="section">
        <div class="container story">
          <div class="story__art" data-reveal>
            <div class="story__stage">
              <span class="story__b story__b--1">${FT.bottle({ kind: 'attar', tone: '#6C2D23' })}</span>
              <span class="story__b story__b--2">${FT.bottle({ kind: 'perfume', tone: '#D39A48' })}</span>
              <span class="story__b story__b--3">${FT.bottle({ kind: 'attar', tone: '#ECE4D6' })}</span>
            </div>
          </div>
          <div class="story__copy" data-reveal style="--d:120ms">
            <p class="eyebrow">The Theory</p>
            <h2 class="display">A scent should feel like a memory you haven’t made yet.</h2>
            <p>Fragrance Theory began with a simple idea — that luxury should be felt, not just seen. We blend perfumes and attars that sit close to the skin and stay with you through the day.</p>
            <p>Our collections draw on India’s long love affair with scent: jasmine on a summer evening, rose in a wedding garland, the smoke of oud on a winter night. Alongside them sit our interpretations of the world’s most-loved fragrance profiles.</p>
            <p class="story__sign">— The Fragrance Theory team</p>
          </div>
        </div>
      </section>
      <section class="section section--tint">
        <div class="container">
          ${secHead('What We Believe', '')}
          <div class="values" data-stagger>
            <article class="value">${icon('bottle')}<h3>Crafted with Care</h3><p>Small batches, blended and rested before bottling so every note has time to settle.</p></article>
            <article class="value">${icon('flower')}<h3>Inspired by Elegance</h3><p>Classic structures and natural-feeling florals, woods and musks — never loud for the sake of it.</p></article>
            <article class="value">${icon('infinity')}<h3>Made for You</h3><p>From a 6 ml attar to a 50 ml perfume, there’s a way in for every budget and every ritual.</p></article>
          </div>
        </div>
      </section>
      <section class="section quote">
        <div class="container quote__inner" data-reveal>
          ${FT.logoMark('quote__mark')}
          <p class="quote__text">“Every bottle begins with a single question: how should this moment feel?”</p>
          <a class="btn" href="#/shop">Find your scent ${icon('arrowR')}</a>
        </div>
      </section>`,
  });

  /* ---------------------------------------------------------------------- */
  /* Contact                                                                 */
  /* ---------------------------------------------------------------------- */
  V.contact = () => ({
    title: 'Contact — Fragrance Theory',
    html: `
      ${pageHead('Contact', 'We’d love to hear from you.', crumbs([['Home', '#/'], ['Contact']]))}
      <section class="section section--first">
        <div class="container contact">
          <div class="contact__info" data-stagger>
            <a class="info-card" href="mailto:${FT.config.email}">${icon('mail')}<span><small>Email</small><b>${FT.config.email}</b></span></a>
            <a class="info-card" href="tel:${FT.config.phone.replace(/\s/g, '')}">${icon('phone')}<span><small>Phone / WhatsApp</small><b>${FT.config.phone}</b></span></a>
            <a class="info-card" href="https://instagram.com/${FT.config.instagram}" target="_blank" rel="noopener">${icon('instagram')}<span><small>Instagram</small><b>@${FT.config.instagram}</b></span></a>
            <div class="info-card">${icon('clock')}<span><small>Hours</small><b>${FT.config.hours}</b></span></div>
          </div>
          <form class="contact__form" data-contact novalidate data-reveal>
            <h2 class="display display--sm">Send us a note</h2>
            <p>Questions about a scent, a bulk gifting order or an existing order — we usually reply within a day.</p>
            <div class="fields fields--2">
              ${field('name', 'Your name', 'autocomplete="name" required')}
              ${field('email', 'Email address', 'type="email" autocomplete="email" required')}
              <label class="field field--select field--full">
                <select name="topic"><option>General question</option><option>Order help</option><option>Bulk &amp; wedding gifting</option><option>Collaborations</option></select>
                <span>Topic</span>${icon('chevD')}
              </label>
              <label class="field field--area field--full"><textarea name="message" rows="5" placeholder=" " required></textarea><span>Message</span><em class="field__err"></em></label>
            </div>
            <p class="form-err" data-contact-err role="alert" hidden></p>
            <button class="btn" type="submit">Send message ${icon('arrowR')}</button>
            <div class="form-ok" hidden>${icon('check')}<p><b>Thank you.</b> Your message is on its way — we’ll be in touch soon.</p></div>
          </form>
        </div>
      </section>`,
    mount(root) {
      const f = $('[data-contact]', root);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        let ok = true;
        $$('[required]', f).forEach((el) => {
          const bad = !el.checkValidity();
          const w = el.closest('.field');
          w.classList.toggle('is-invalid', bad);
          const er = $('.field__err', w);
          if (er) er.textContent = bad ? (el.validity.typeMismatch ? 'Enter a valid email' : 'Required') : '';
          if (bad && ok) { el.focus(); ok = false; }
        });
        if (!ok || f.dataset.busy) return;
        f.dataset.busy = '1';
        const btn = $('button[type=submit]', f), err = $('[data-contact-err]', f);
        btn.disabled = true;
        err.hidden = true;
        const d = Object.fromEntries(new FormData(f));
        FT.api('/api/contact', { name: d.name, email: d.email, topic: d.topic, message: d.message })
          .then(() => {
            f.classList.add('is-sent');
            $('.form-ok', f).hidden = false;
          })
          .catch((e2) => {
            delete f.dataset.busy;
            btn.disabled = false;
            err.textContent = e2.status ? e2.message : 'We couldn’t send that just now. Please try again, or email us directly.';
            err.hidden = false;
          });
      });
    },
  });

  /* ---------------------------------------------------------------------- */
  /* Account (placeholder)                                                   */
  /* ---------------------------------------------------------------------- */
  V.account = () => ({
    title: 'Account — Fragrance Theory',
    html: `
      ${pageHead('Your Account', 'Track orders, save addresses and keep your wishlist in sync.', crumbs([['Home', '#/'], ['Account']]), 'page-head--slim')}
      <section class="section section--first">
        <div class="container account">
          <form class="account__card" data-account novalidate data-reveal>
            <h2 class="display display--sm">Sign in</h2>
            <div class="fields">
              ${field('email', 'Email address', 'type="email" autocomplete="email" required')}
              ${field('password', 'Password', 'type="password" autocomplete="current-password" required')}
            </div>
            <button class="btn btn--block" type="submit">Sign in</button>
            <p class="account__alt"><a class="link-u" href="#/account">Forgot password?</a></p>
          </form>
          <form class="account__card" data-account novalidate data-reveal style="--d:120ms">
            <h2 class="display display--sm">New here?</h2>
            <p>Create an account for faster checkout and early access to new edits.</p>
            <div class="fields">
              ${field('name', 'Full name', 'autocomplete="name" required')}
              ${field('email', 'Email address', 'type="email" autocomplete="email" required')}
              ${field('password', 'Create password', 'type="password" autocomplete="new-password" minlength="6" required')}
            </div>
            <button class="btn btn--line btn--block" type="submit">Create account</button>
          </form>
        </div>
      </section>`,
    mount(root) {
      $$('[data-account]', root).forEach((f) =>
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          // ---- connect authentication here ----
          FT.notify('Accounts will be switched on once the store backend is connected.');
        })
      );
    },
  });

  /* ---------------------------------------------------------------------- */
  /* Info pages (placeholder policy copy)                                    */
  /* ---------------------------------------------------------------------- */
  const INFO = {
    shipping: ['Shipping & Delivery', 'Free shipping across India.', `
      <h2>Delivery times</h2><p>Every order ships free within India. Orders are packed and dispatched within 24–48 hours (excluding Sundays and public holidays) and usually arrive in 3–7 working days, depending on your PIN code.</p>
      <h2>Tracking</h2><p>Once your order is dispatched, you’ll receive a tracking link by email and SMS.</p>
      <h2>Cash on delivery</h2><p>Cash on delivery is available on most PIN codes. You can confirm availability at checkout.</p>`],
    returns: ['Returns & Exchanges', 'Simple, fair and quick.', `
      <h2>Unopened products</h2><p>Unopened, unused products in their original packaging can be returned within 7 days of delivery for a full refund.</p>
      <h2>Damaged in transit</h2><p>If something arrives damaged, write to us within 48 hours with a photo and your order number and we’ll send a replacement.</p>
      <h2>How to start a return</h2><p>Email us with your order number and we’ll arrange a pickup.</p>`],
    faq: ['Frequently Asked', 'Everything you wanted to know.', ''],
    privacy: ['Privacy Policy', 'How we handle your information.', `<p>We collect only what we need to process and deliver your order, and we never sell your data. Payment details are handled by our payment partner and never stored on our servers.</p>`],
    terms: ['Terms of Service', 'The small print.', `<p>By placing an order you agree to our terms of sale, shipping and returns. Prices are in Indian Rupees and inclusive of applicable taxes.</p>`],
  };
  const FAQ = [
    ['What is the difference between an attar and a perfume?', 'An attar is a concentrated, oil-based fragrance with no alcohol. It sits close to the skin and lasts for hours. Our Eau de Parfum is alcohol-based, projects more and is sprayed rather than dabbed.'],
    ['How long does the fragrance last?', 'Most of our attars last 8–12 hours on skin; perfumes typically last 6–8 hours. Longevity varies with skin type and weather.'],
    ['What does “Inspired by” mean?', 'These are our own blends, created to share the character of well-known fragrance profiles. We are not affiliated with the original brands.'],
    ['Can I choose the attars in my gift pack?', 'Yes — leave the names in the gift note at checkout, or write to us and we’ll put it together for you.'],
    ['Do you ship outside India?', 'Not yet. We currently deliver across India only.'],
  ];
  V.info = ({ key }) => {
    const pg = INFO[key];
    if (!pg) return V.notFound();
    const body = key === 'faq'
      ? `<div class="accs accs--faq">${FAQ.map(([q, a], i) => `<div class="acc${i === 0 ? ' is-open' : ''}"><button class="acc__btn" type="button" aria-expanded="${i === 0}" data-acc>${q}<span class="acc__ico"></span></button><div class="acc__panel"><div><p>${a}</p></div></div></div>`).join('')}</div>`
      : pg[2];
    return {
      title: `${pg[0]} — Fragrance Theory`,
      html: `
        ${pageHead(pg[0], pg[1], crumbs([['Home', '#/'], [pg[0]]]), 'page-head--slim')}
        <section class="section section--first"><div class="container prose" data-reveal>${body}<p class="prose__more">Still have a question? <a class="link-u" href="#/contact">Contact us</a></p></div></section>`,
    };
  };

  /* ---------------------------------------------------------------------- */
  /* 404                                                                     */
  /* ---------------------------------------------------------------------- */
  V.notFound = () => ({
    title: 'Not found — Fragrance Theory',
    html: `<section class="container nf">${empty('This page has evaporated', 'The page you’re looking for may have moved. Let’s find you something lovely instead.', ['Back to the shop', '#/shop'])}</section>`,
  });
})(window.FT = window.FT || {});
