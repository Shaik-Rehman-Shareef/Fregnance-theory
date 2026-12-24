/* ==========================================================================
   Fragrance Theory — cart & wishlist store
   The bag lives in localStorage; coupons and orders go to the shop's server
   (server/), which prices everything again before it saves an order.
   ========================================================================== */
(function (FT) {
  'use strict';

  const CART_KEY = 'ft.cart.v1';
  const WISH_KEY = 'ft.wish.v1';
  const MAX_QTY = FT.pricing.MAX_QTY;

  const read = (k, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fallback : v; } catch (e) { return fallback; }
  };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };

  const emptyCart = () => ({ items: [], giftWrap: false, note: '', coupon: '', couponRule: null });
  let cart = read(CART_KEY, emptyCart());
  if (!cart || !Array.isArray(cart.items)) cart = emptyCart();
  let wish = read(WISH_KEY, []);
  if (!Array.isArray(wish)) wish = [];

  const subs = new Set();
  const emit = (type) => {
    write(CART_KEY, cart);
    write(WISH_KEY, wish);
    subs.forEach((fn) => fn(type));
  };

  const keyOf = (id, vid) => id + '::' + vid;
  const find = (k) => cart.items.find((i) => keyOf(i.id, i.vid) === k);

  const api = {
    lines() {
      return cart.items
        .map((it) => {
          const product = FT.getProduct(it.id);
          if (!product) return null;
          const variant = FT.findVariant(product, it.vid);
          return { key: keyOf(product.id, variant.id), product, variant, qty: it.qty, total: variant.price * it.qty };
        })
        .filter(Boolean);
    },
    add(id, vid, qty = 1) {
      const pr = FT.getProduct(id);
      if (!pr || pr.soldOut) return;
      const k = keyOf(id, vid);
      const hit = find(k);
      if (hit) hit.qty = Math.min(MAX_QTY, hit.qty + qty);
      else cart.items.unshift({ id, vid, qty: Math.min(MAX_QTY, Math.max(1, qty)) });
      emit('cart');
    },
    setQty(k, qty) {
      const hit = find(k);
      if (!hit) return;
      if (qty <= 0) return api.remove(k);
      hit.qty = Math.min(MAX_QTY, qty);
      emit('cart');
    },
    remove(k) {
      cart.items = cart.items.filter((i) => keyOf(i.id, i.vid) !== k);
      emit('cart');
    },
    clear() {
      cart = emptyCart();
      emit('cart');
    },
    count: () => cart.items.reduce((s, i) => s + i.qty, 0),
    subtotal: () => api.lines().reduce((s, l) => s + l.total, 0),
    giftWrap(v) {
      if (v === undefined) return !!cart.giftWrap;
      cart.giftWrap = !!v;
      emit('cart');
    },
    note(v) {
      if (v === undefined) return cart.note || '';
      cart.note = String(v).slice(0, 240);
      write(CART_KEY, cart); // no re-render while typing
    },
    /* Coupons (set up in the admin). The server checks the code against the bag
       (and its usage limits) and returns the rule, which is kept with the bag so the
       totals can show the discount. The server checks it again when the order is
       placed. coupon(code) returns a Promise of { ok, msg }. */
    coupon(code) {
      if (code === undefined) return cart.coupon || '';
      code = String(code || '').trim().toUpperCase();
      if (!code) { cart.coupon = ''; cart.couponRule = null; emit('cart'); return Promise.resolve({ ok: true, msg: '' }); }
      return FT.api('/api/coupon', { code, items: api.items(), giftWrap: !!cart.giftWrap })
        .then((r) => {
          if (r.ok && r.coupon) {
            cart.coupon = r.coupon.code; cart.couponRule = r.coupon;
            FT.couponMsg = { ok: true, msg: r.msg || 'Code applied.', until: Date.now() + 1500 };
            emit('cart');
          }
          return r;
        })
        .catch(() => ({ ok: false, msg: 'We couldn’t check that code just now. Please try again.' }));
    },
    checkCoupon(code) {
      const rule = cart.couponRule;
      if (!rule || rule.code !== code) return { ok: false, msg: 'That code isn’t valid.' };
      const r = FT.pricing.check(api.lines(), rule);
      return r.ok ? Object.assign(r, { coupon: rule }) : r;
    },
    totals() {
      const lines = api.lines();
      const r = cart.coupon ? api.checkCoupon(cart.coupon) : null;
      return FT.pricing.totals(lines, { coupon: r && r.ok ? r.coupon : null, giftWrap: cart.giftWrap, config: FT.config });
    },
    // what the server needs to price the bag
    items: () => cart.items.map((i) => ({ id: i.id, vid: i.vid, qty: i.qty })),
    /* Place the order: the server prices it again, saves it and returns
       { id, token, totals, payment } or throws an Error with .code / .data. */
    placeOrder(details) {
      const body = Object.assign({
        items: api.items(), coupon: cart.coupon || '', giftWrap: !!cart.giftWrap, note: cart.note || '',
        expectedTotal: api.totals().total,
      }, details);
      return FT.api('/api/orders', body);
    },
    maxQty: MAX_QTY,

    isWished: (id) => wish.includes(id),
    toggleWish(id) {
      wish = wish.includes(id) ? wish.filter((x) => x !== id) : [id].concat(wish);
      emit('wish');
      return wish.includes(id);
    },
    wishlist: () => wish.map(FT.getProduct).filter(Boolean),

    on(fn) { subs.add(fn); return () => subs.delete(fn); },
  };

  /* keep tabs in sync */
  window.addEventListener('storage', (e) => {
    if (e.key === CART_KEY) { cart = read(CART_KEY, emptyCart()); subs.forEach((fn) => fn('cart')); }
    if (e.key === WISH_KEY) { wish = read(WISH_KEY, []); subs.forEach((fn) => fn('wish')); }
  });

  FT.store = api;

  /* JSON calls to the shop's server. Resolves with the reply; rejects with an Error
     carrying .status, .code and .data when the server says no. */
  FT.api = (path, body, method) =>
    fetch(path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    }).then((r) => r.json().catch(() => ({})).then((j) => {
      if (r.ok) return j;
      const err = new Error(j.error || 'Something went wrong. Please try again.');
      err.status = r.status; err.code = j.code || ''; err.data = j;
      throw err;
    }));

  // a code saved in the bag from an earlier visit may have ended: check it again quietly
  if (cart.coupon) {
    if (!cart.couponRule) { cart.coupon = ''; write(CART_KEY, cart); }
    else {
      FT.api('/api/coupon', { code: cart.coupon, items: api.items(), giftWrap: !!cart.giftWrap })
        .then((r) => {
          if (r.ok && r.coupon) cart.couponRule = r.coupon; else { cart.coupon = ''; cart.couponRule = null; }
          emit('cart');
        })
        .catch(() => { /* offline: keep it; the server checks again at checkout */ });
    }
  }
})(window.FT = window.FT || {});
