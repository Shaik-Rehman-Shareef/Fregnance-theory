/* ==========================================================================
   Fragrance Theory — drawing helpers
   Icons, logo, product photography (per-size bottle cut-outs, re-tinted per
   scent), the floating satin background and the packaging art.
   ========================================================================== */
(function (FT) {
  'use strict';

  /* ---------- formatting ---------- */
  FT.money = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  FT.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- line icons (24px grid, stroke) ---------- */
  const I = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>',
    user: '<circle cx="12" cy="8.3" r="3.8"/><path d="M4.6 20c1.2-3.7 4.1-5.6 7.4-5.6s6.2 1.9 7.4 5.6"/>',
    bag: '<path d="M5.5 8.5h13l-1.1 11.5H6.6z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
    heart: '<path d="M12 19.6s-7.2-4.5-7.2-9.8A4 4 0 0 1 12 7.6a4 4 0 0 1 7.2 2.2c0 5.3-7.2 9.8-7.2 9.8z"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    menu: '<path d="M4 8h16M4 16h11"/>',
    arrowR: '<path d="M4 12h15.5M14.5 7l5 5-5 5"/>',
    arrowL: '<path d="M20 12H4.5M9.5 7l-5 5 5 5"/>',
    chevD: '<path d="M7 10l5 5 5-5"/>',
    chevR: '<path d="M10 7l5 5-5 5"/>',
    plus: '<path d="M12 6.5v11M6.5 12h11"/>',
    minus: '<path d="M6.5 12h11"/>',
    check: '<path d="M5.5 12.5l4.2 4.2L18.5 8"/>',
    diamond: '<path d="M7.2 4.8h9.6l3.6 4.4L12 19.6 3.6 9.2z"/><path d="M3.6 9.2h16.8M9.6 4.8 8.2 9.2l3.8 10.4 3.8-10.4-1.4-4.4"/>',
    feather: '<path d="M19.6 4.4C11.5 4.8 6.6 10.6 5.6 19.6"/><path d="M19.6 4.4c.4 7.6-4.6 12.5-12 13"/><path d="M9.2 14.6l3.2-.6M11.4 11.4l3.1-.3M13.8 8.6l2.7-.2"/>',
    gift: '<rect x="4" y="9.5" width="16" height="10.5" rx=".8"/><path d="M3 9.5h18M12 9.5V20"/><path d="M12 9.5c-1.4-3.6-5.6-4.3-5.6-1.6 0 1.3 2.2 1.6 5.6 1.6zm0 0c1.4-3.6 5.6-4.3 5.6-1.6 0 1.3-2.2 1.6-5.6 1.6z"/>',
    truck: '<path d="M3 6.5h11v10H3z"/><path d="M14 9.8h3.9l3.1 3.5v3.2h-7z"/><circle cx="7" cy="17.4" r="1.7"/><circle cx="17.4" cy="17.4" r="1.7"/>',
    shield: '<path d="M12 3.5l7 2.5v5.6c0 4.4-3 7.7-7 8.9-4-1.2-7-4.5-7-8.9V6z"/><path d="M8.9 12.1l2.2 2.2 4.1-4.3"/>',
    instagram: '<rect x="4" y="4" width="16" height="16" rx="4.6"/><circle cx="12" cy="12" r="3.7"/><circle cx="17" cy="7" r=".5"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="1"/><path d="M4.2 6.5 12 12.4l7.8-5.9"/>',
    phone: '<path d="M7.1 3.8h2.6l1.3 4-2 1.3a11 11 0 0 0 5.9 5.9l1.3-2 4 1.3v2.6a2 2 0 0 1-2.2 2A15.6 15.6 0 0 1 5.1 6a2 2 0 0 1 2-2.2z"/>',
    pin: '<path d="M12 20.8s-6.4-5.9-6.4-10.9a6.4 6.4 0 0 1 12.8 0c0 5-6.4 10.9-6.4 10.9z"/><circle cx="12" cy="9.9" r="2.3"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l2.9 1.9"/>',
    lock: '<rect x="5.2" y="10.5" width="13.6" height="9.8" rx="1.4"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    bottle: '<path d="M10 3.6h4v2.9h-4z"/><path d="M9 6.5h6v2H9z"/><rect x="6.2" y="8.5" width="11.6" height="11.9" rx="2"/><path d="M9.6 13.6h4.8"/>',
    flower: '<path d="M12 11.6c-2-3.4-2-6.4 0-8.3 2 1.9 2 4.9 0 8.3zm.4.4c3.4-2 6.4-2 8.3 0-1.9 2-4.9 2-8.3 0zm-.4.4c2 3.4 2 6.4 0 8.3-2-1.9-2-4.9 0-8.3zm-.4-.4c-3.4 2-6.4 2-8.3 0 1.9-2 4.9-2 8.3 0z"/>',
    infinity: '<path d="M12 12c-2-2.6-3.6-3.9-5.4-3.9a3.9 3.9 0 0 0 0 7.8c1.8 0 3.4-1.3 5.4-3.9zm0 0c2 2.6 3.6 3.9 5.4 3.9a3.9 3.9 0 0 0 0-7.8c-1.8 0-3.4 1.3-5.4 3.9z"/>',
    drop: '<path d="M12 3.6s5.8 6.4 5.8 10.6a5.8 5.8 0 0 1-11.6 0C6.2 10 12 3.6 12 3.6z"/>',
    upi: '<path d="M8 4.5 5 19.5M13 4.5l-3 15"/><path d="M15.5 7.5l3.5 4.5-3.5 4.5"/>',
    card: '<rect x="3.5" y="6" width="17" height="12" rx="1.6"/><path d="M3.5 10h17M7 14.5h3.5"/>',
    cash: '<rect x="3" y="7" width="18" height="10" rx="1.2"/><circle cx="12" cy="12" r="2.3"/><path d="M6 10v4M18 10v4"/>',
    whatsapp: '<path d="M4.5 19.5l1.2-3.9A7.9 7.9 0 1 1 8.6 18.4z"/><path d="M9.2 9.1c.3 2.3 2.4 4.6 5.5 5.6l1.1-1.2-1.9-1.1-.9.8c-1-.5-1.9-1.4-2.4-2.4l.8-.9-1-1.9z"/>',
  };

  /* ---------- order summary rows + coupon box (bag drawer, bag page, checkout) ---------- */
  FT.sumRows = (t) => `
    <div class="sum__row"><span>Subtotal</span><span>${FT.money(t.sub)}</span></div>
    ${t.discount ? `<div class="sum__row sum__row--disc"><span>Discount <em>${FT.esc(t.coupon)}</em></span><span>−${FT.money(t.discount)}</span></div>` : ''}
    ${t.wrap ? `<div class="sum__row"><span>Gift wrap</span><span>${FT.money(t.wrap)}</span></div>` : ''}
    <div class="sum__row"><span>Shipping</span><span>${t.shipping ? FT.money(t.shipping) : 'Free'}</span></div>
    <div class="sum__row sum__row--total"><span>Total</span><span>${FT.money(t.total)}</span></div>`;
  FT.couponMsg = null; // { ok, msg, until } from the last attempt, shown briefly after it
  FT.couponBox = () => {
    if (!FT.couponsEnabled && !FT.store.coupon()) return '';
    const code = FT.store.coupon(), m = FT.couponMsg && FT.couponMsg.until > Date.now() ? FT.couponMsg : null;
    return `<div class="coupon${code ? ' is-on' : ''}" data-coupon>
      <input class="coupon__input" name="coupon" placeholder="Coupon code" value="${FT.esc(code)}" autocomplete="off" spellcheck="false" aria-label="Coupon code"${code ? ' readonly' : ''}>
      <button class="coupon__btn" type="button" data-coupon-apply>${code ? 'Remove' : 'Apply'}</button>
      ${m && m.msg ? `<p class="coupon__msg${m.ok ? '' : ' is-err'}" role="status">${FT.esc(m.msg)}</p>` : ''}
    </div>`;
  };
  FT.icon = (name, cls = '') =>
    `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${I[name] || ''}</svg>`;

  /* ---------- logo (gold FT monogram in a ring with a quill) ---------- */
  FT.logoSrc = 'assets/img/logo.png';
  FT.logoMark = (cls = '') =>
    `<img class="logo-mark ${cls}" src="${FT.logoSrc}" width="520" height="548" alt="" decoding="async">`;

  /* ---------- colour utils ---------- */
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (a) => '#' + a.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = (h) => { const [r, g, b] = hex(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  FT.mix = mix;
  FT.isLight = (h) => lum(h) > 0.62;

  /* ---------- product photography ----------
     Each size has its own cut-out bottle photo (assets/img/bottles). The photos are
     all shot with gold liquid; the liquid is re-coloured per scent by layering the
     scent's tone over the liquid area only (clip = where the liquid sits in the photo).
     Every bottle sits in a 200 × 290 box so layouts built for that ratio keep working;
     h is the bottle's height in that box, so sizes read true next to each other.     */
  const IMG = 'assets/img/bottles/';
  const PHOTO = {
    a3:   { src: 'attar-6',  logo: 1, ar: 0.371, h: 64, liq: 'inset(50% 10.4% 10.9% 10.7% round 8% / 3%)' },
    a6:   { src: 'attar-6',  logo: 1, ar: 0.371, h: 80, liq: 'inset(50% 10.4% 10.9% 10.7% round 8% / 3%)' },
    a8:   { src: 'attar-8',  logo: 1, ar: 0.273, h: 94, liq: 'inset(40.7% 9.9% 9.8% 10.2% round 9% / 2.4%)' },
    a12:  { src: 'attar-12', logo: 1, ar: 0.619, h: 84, liq: 'polygon(3.4% 51.8%, 96.6% 51.8%, 94% 86.5%, 89% 88.6%, 11% 88.6%, 6% 86.5%)' },
    p30:  { src: 'edp-30',  logo: 1,  ar: 0.590, h: 70, liq: 'inset(39% 5% 3.6% 5.6% round 5%)' },
    p50:  { src: 'edp-50',  logo: 1,  ar: 0.496, h: 84, liq: 'inset(35.5% 2.8% 3.1% 5.7% round 5%)' },
    p100: { src: 'edp-100', logo: 1,  ar: 0.505, h: 97, liq: 'inset(33.3% 3.8% 2.7% 4.3% round 5%)' },
    t8:   { src: 'tester-8', ar: 0.234, h: 90, liq: 'inset(37.6% 7.3% 4.1% 8.3% round 10% / 3%)' },
  };
  const SETS = {
    noir: 'assets/img/sets/discovery-noir-box.jpg',
    azure: 'assets/img/sets/discovery-azure-box.jpg',
  };
  FT.setPhotos = {
    noir: ['assets/img/sets/discovery-noir-box.jpg', 'assets/img/sets/discovery-noir-tray.jpg', 'assets/img/sets/discovery-noir-full.jpg'],
    azure: ['assets/img/sets/discovery-azure-box.jpg', 'assets/img/sets/discovery-azure-tray.jpg', 'assets/img/sets/discovery-azure-full.jpg'],
    attar: ['assets/img/sets/attar-trio.jpg'],
  };

  /* how to layer a tone over the gold liquid: hue from `color`, then darken or lift */
  const tintFor = (tone) => {
    const l = lum(tone);
    return {
      deep: Math.max(0, Math.min(0.8, (0.56 - l) * 1.7)).toFixed(2),
      lift: Math.max(0, Math.min(0.55, (l - 0.74) * 2.4)).toFixed(2),
    };
  };

  /* One bottle photo: size id (a3…p100, t8) + liquid tone */
  FT.photo = (size, tone, cls = '') => {
    const ph = PHOTO[size] || PHOTO.a6;
    const t = tone ? tintFor(tone) : null;
    const layers = t
      ? `<span class="ph__tint" style="clip-path:${ph.liq};background:${tone}"></span>` +
        (+t.deep ? `<span class="ph__deep" style="clip-path:${ph.liq};background:${tone};opacity:${t.deep}"></span>` : '') +
        (+t.lift ? `<span class="ph__lift" style="clip-path:${ph.liq};background:${mix(tone, '#ffffff', 0.4)};opacity:${t.lift}"></span>` : '') +
        // the printed gold logo goes back on top, so only the liquid takes the colour
        (ph.logo ? `<img class="ph__logo" src="${IMG + ph.src}-logo.png" alt="" loading="lazy" decoding="async">` : '')
      : '';
    return `<span class="bottle bottle--photo bottle--${size.charAt(0) === 'p' ? 'perfume' : size === 't8' ? 'tester' : 'attar'} bottle--${size} ${cls}" style="--h:${ph.h}%;--ar:${ph.ar}" aria-hidden="true">` +
      `<span class="ph"><img src="${IMG + ph.src}.png" alt="" loading="lazy" decoding="async">${layers}</span></span>`;
  };

  /* A set: the box photo (Discovery) or the three attar bottles together */
  FT.setArt = (which = 'noir', cls = '') => {
    if (which === 'attar') {
      return `<span class="bottle bottle--trio ${cls}" aria-hidden="true">${['a12', 'a8', 'a6'].map((s) => FT.photo(s, null)).join('')}</span>`;
    }
    return `<span class="bottle bottle--box ${cls}" aria-hidden="true"><img src="${SETS[which] || SETS.noir}" alt="" loading="lazy" decoding="async"></span>`;
  };

  const DEFAULT_SIZE = { attar: 'a8', perfume: 'p50', tester: 't8' };

  /* Back-compat helper used by decorative spots: a bottle of a given kind & tone */
  FT.bottle = ({ kind = 'perfume', tone = '#D6A04E', size, cls = '' } = {}) => {
    if (kind === 'gift') return FT.setArt(size === 'attar' ? 'attar' : size || 'noir', cls);
    return FT.photo(size || DEFAULT_SIZE[kind] || 'p50', tone, cls);
  };

  /* Product art. `v` may be a variant object, a variant id, or a kind ('attar' / 'perfume');
     when omitted the product's default size is used. */
  FT.art = (p, v) => {
    let variant = null;
    if (v && typeof v === 'object') variant = v;
    else if (typeof v === 'string') variant = p.variants.find((x) => x.id === v) || (v === 'attar' || v === 'perfume' ? p.variants.find((x) => x.kind === v && x.id === (v === 'attar' ? 'a6' : 'p50')) : null);
    if (!variant) variant = FT.defaultVariant(p);
    if (p.kind === 'gift') return FT.setArt(variant.set || 'noir');
    return FT.photo(variant.id, p.tone);
  };

  /* ---------- raw ingredients (hero platform) ----------
     Small stylised drawings; paints are the ft* gradients in index.html.            */
  const ING = {
    jasmine: ['0 0 100 100', [0, 1, 2, 3, 4].map((k) =>
      `<path d="M50 52C39 38 40 12 50 7c10 5 11 31 0 45z" transform="rotate(${k * 72} 50 52)" fill="url(#ftJas)" stroke="rgba(170,145,100,.35)" stroke-width=".8"/>`).join('') +
      '<circle cx="50" cy="52" r="7" fill="#E7CF78"/><circle cx="50" cy="52" r="3.4" fill="#C9A43E"/>'],
    rose: ['0 0 60 50', '<path d="M4 30C6 12 26 2 44 6c12 3 14 16 6 26C40 44 16 48 4 30z" fill="url(#ftRose)"/><path d="M12 28c6-10 18-16 30-15" fill="none" stroke="#FFE3E8" stroke-width="2" stroke-linecap="round" opacity=".55"/>'],
    petal: ['0 0 60 50', '<path d="M6 34C4 18 22 4 40 6c14 2 16 14 10 22C42 40 12 46 6 34z" fill="url(#ftRose)" opacity=".9"/><path d="M14 30c5-8 14-13 25-13" fill="none" stroke="#FFE3E8" stroke-width="1.6" stroke-linecap="round" opacity=".5"/>'],
    sandalwood: ['0 0 220 26', '<rect x="2" y="3" width="216" height="20" rx="4" fill="url(#ftWood)"/><path d="M14 9h60M90 15h70M40 18h44M170 8h38" stroke="#4E2A12" stroke-width="1.1" opacity=".45" stroke-linecap="round"/><rect x="2" y="3" width="216" height="5" rx="2.5" fill="#fff" opacity=".18"/>'],
    cinnamon: ['0 0 220 30', '<rect x="2" y="4" width="214" height="22" rx="11" fill="url(#ftCinn)"/><path d="M8 15h200" stroke="#4A200B" stroke-width="1.4" opacity=".5"/><ellipse cx="208" cy="15" rx="8" ry="11" fill="#7A3A18"/><path d="M208 8c-5 3-5 11 0 14 3-2 3-8-1-9" fill="none" stroke="#D58C55" stroke-width="1.6"/><rect x="2" y="4" width="214" height="6" rx="3" fill="#fff" opacity=".16"/>'],
    anise: ['0 0 100 100', [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
      `<g transform="rotate(${k * 45} 50 50)"><path d="M50 50c-6-9-7-28 0-40 7 12 6 31 0 40z" fill="url(#ftAnise)" stroke="#3E200C" stroke-width=".8"/><ellipse cx="50" cy="27" rx="3.2" ry="5" fill="#D6A06A"/></g>`).join('') +
      '<circle cx="50" cy="50" r="6" fill="#4E2810"/>'],
    saffron: ['0 0 80 40', ['M4 30C20 22 34 26 50 14', 'M10 36C26 30 44 32 62 20', 'M20 24C34 18 50 20 74 8', 'M8 20C18 16 30 18 40 10'].map((d, k) =>
      `<path d="${d}" fill="none" stroke="${k % 2 ? '#E2672A' : '#C2301C'}" stroke-width="2.2" stroke-linecap="round"/>`).join('')],
    leaf: ['0 0 100 50', '<path d="M4 26C26 2 70 0 96 24 70 48 26 48 4 26z" fill="url(#ftLeaf)"/><path d="M8 26h84M30 26l14-10M50 26l14-10M30 26l14 10M50 26l14 10" stroke="#E9F2DA" stroke-width="1.2" opacity=".55" stroke-linecap="round"/>'],
  };
  FT.ingredient = (name) => {
    const [vb, body] = ING[name] || ING.petal;
    return `<svg viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
  };

  /* ---------- wavy edges ----------
     A soft wave (in the colour of the neighbouring section) along a section's top or
     bottom edge; it drifts sideways very slowly.                                      */
  FT.wave = (pos = 'top', color = 'var(--bg)') =>
    `<span class="wave wave--${pos}" style="--wave-c:${color}" aria-hidden="true"></span>`;
  FT.waveLines = () => '<span class="wave-lines" aria-hidden="true"></span>';

  /* floating satin backgrounds: FT.satin / FT.paintSatin live in silk.js */

  /* ---------- packaging box (HTML/CSS) ---------- */
  FT.pack = (sub = '') => `
    <div class="pack" aria-hidden="true">
      <div class="pack__box">
        <div class="pack__face">
          ${FT.logoMark('pack__mark')}
          <span class="pack__name">Fragrance<br>Theory</span>
          <span class="pack__rule"></span>
          <span class="pack__tag">${sub ? FT.esc(sub) : 'Elegance in every drop.'}</span>
        </div>
        <div class="pack__side"></div>
      </div>
    </div>`;

  /* ---------- satin bow ---------- */
  FT.bow = () => `
    <svg class="bow" viewBox="0 0 170 120" aria-hidden="true">
      <path d="M78 58 58 116l10-6 7 9 11-55zM92 58l20 58-10-6-7 9-11-55z" fill="url(#ftGoldV)"/>
      <path d="M85 54C66 24 22 6 12 28c-9 21 36 33 73 26z" fill="url(#ftGold)"/>
      <path d="M85 54c19-30 63-48 73-26 9 21-36 33-73 26z" fill="url(#ftGold)"/>
      <path d="M85 54C70 34 38 22 28 32M85 54c15-20 47-32 57-22" fill="none" stroke="rgba(90,64,24,.45)" stroke-width="1.2"/>
      <path d="M20 30c4-10 22-8 40 4" fill="none" stroke="#FFF4D6" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>
      <ellipse cx="85" cy="55" rx="11" ry="10" fill="url(#ftGold)"/>
      <path d="M78 52c4-3 10-3 14 0" fill="none" stroke="#FFF4D6" stroke-width="1.6" opacity=".6"/>
    </svg>`;

  /* ---------- tiny attar (fly-to-bag), viewBox 0 0 28 44 ---------- */
  FT.miniAttar = (tone = '#C9993D') => `
    <svg viewBox="0 0 28 44" aria-hidden="true" focusable="false">
      <path d="M14 1.6c2.2 3.2 7.4 5.6 7.4 10.8 0 3.1-2.9 4.8-7.4 4.8s-7.4-1.7-7.4-4.8C6.6 7.2 11.8 4.8 14 1.6z" fill="url(#ftGold)"/>
      <path d="M11.4 6.4C9.6 8.2 8.6 10 8.6 12.2" fill="none" stroke="#FFF4D6" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>
      <rect x="8.2" y="16.6" width="11.6" height="2.4" rx=".8" fill="url(#ftGold)"/>
      <rect x="9.6" y="19" width="8.8" height="3" fill="url(#ftGoldV)"/>
      <rect x="5" y="22" width="18" height="20.4" rx="3.6" fill="${tone}"/>
      <rect x="5" y="22" width="18" height="20.4" rx="3.6" fill="url(#ftShadeH)"/>
      <rect x="7" y="24" width="2.2" height="15.6" rx="1.1" fill="#fff" opacity=".55"/>
      <rect x="5.4" y="22.4" width="17.2" height="19.6" rx="3.2" fill="none" stroke="rgba(255,255,255,.7)" stroke-width=".8"/>
      <rect x="5" y="22" width="18" height="20.4" rx="3.6" fill="none" stroke="rgba(60,45,35,.35)" stroke-width=".6"/>
    </svg>`;
})(window.FT = window.FT || {});
