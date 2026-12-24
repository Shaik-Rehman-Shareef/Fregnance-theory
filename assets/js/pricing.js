/* ==========================================================================
   Fragrance Theory — order maths
   Shared by the shop (store.js) and the server (server/lib/catalog.js), so the
   total a customer sees in the bag is the total the server charges.
   A line is { product, variant, qty, total }.
   ========================================================================== */
(function (FT) {
  'use strict';

  const MAX_QTY = 10;

  // does a coupon or sale scope cover this line?
  const covers = (c, l) => {
    const t = c.targets || [];
    switch (c.scope) {
      case 'collections': return t.includes(l.product.collection);
      case 'products': return t.includes(l.product.id);
      case 'attar': case 'perfume': return l.variant.kind === c.scope;
      case 'sets': return l.product.kind === 'gift';
      default: return true;
    }
  };

  // the part of the bag a coupon applies to
  const eligible = (lines, c) => lines.reduce((s, l) =>
    (covers(c, l) && !(c.excludeSale && l.variant.compareAt) ? s + l.total : s), 0);

  const subtotal = (lines) => lines.reduce((s, l) => s + l.total, 0);

  /* Is this coupon usable on these lines right now? (Usage limits are counted by the
     server, which knows the orders.) */
  function check(lines, c, now) {
    now = now || Date.now();
    if (!c || c.active === false) return { ok: false, msg: 'That code isn’t valid.' };
    if (c.starts && Date.parse(c.starts) > now) return { ok: false, msg: 'That code isn’t active yet.' };
    if (c.ends && Date.parse(c.ends) <= now) return { ok: false, msg: 'That code has expired.' };
    if (!eligible(lines, c)) return { ok: false, msg: 'That code doesn’t apply to anything in your bag.' };
    if (+c.minOrder && subtotal(lines) < +c.minOrder) {
      return { ok: false, msg: `Spend ${FT.money ? FT.money(+c.minOrder) : '₹' + c.minOrder} or more to use this code.` };
    }
    return { ok: true, msg: c.note || 'Code applied.' };
  }

  /* { sub, discount, coupon, wrap, shipping, total } — coupon: a rule that passed check() */
  function totals(lines, opts) {
    const o = opts || {}, cfg = o.config || {}, coupon = o.coupon || null;
    const sub = subtotal(lines);
    const wrap = o.giftWrap && lines.length ? +cfg.giftWrap || 0 : 0;
    let discount = 0, freeShip = false;
    if (coupon) {
      const base = eligible(lines, coupon);
      if (coupon.type === 'flat') discount = Math.min(+coupon.value || 0, base);
      else if (coupon.type === 'freeship') freeShip = true;
      else discount = Math.round(base * Math.min(100, +coupon.value || 0) / 100);
      if (+coupon.maxDiscount) discount = Math.min(discount, +coupon.maxDiscount);
    }
    const fee = +cfg.shippingFee || 0, freeAt = +cfg.freeShippingAt || 0;
    const shipping = !lines.length || freeShip || !fee || (freeAt && sub - discount >= freeAt) ? 0 : fee;
    return { sub, discount, coupon: coupon ? coupon.code : '', wrap, shipping, total: Math.max(0, sub - discount) + wrap + shipping };
  }

  FT.pricing = { MAX_QTY, covers, eligible, subtotal, check, totals };
})(window.FT = window.FT || {});
