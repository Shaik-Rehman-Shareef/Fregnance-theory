/* ==========================================================================
   Fragrance Theory — store admin
   Runs at the shop server's private address. Signs in with the admin password,
   edits a draft of the store settings (saved on the server as you go), previews
   it on the shop, publishes it, and manages orders, customers and the password.
   ========================================================================== */
(function () {
  'use strict';

  const FT = window.FT;

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  // <input type="datetime-local"> works in local time; settings store ISO strings
  const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  const fromLocal = (v) => (v ? new Date(v).toISOString() : '');
  const fmtDate = (t) => (t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const fmtDay = (t) => (t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

  /* ---------- talking to the server (the API sits under this page's address) ---------- */
  function api(path, body, method) {
    return fetch('api/' + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    }).then((r) => r.json().catch(() => ({})).then((j) => {
      if (r.ok) return j;
      const e = new Error(j.error || 'Something went wrong. Please try again.');
      e.status = r.status; e.code = j.code || ''; e.data = j;
      if (r.status === 401 && j.code === 'auth') signedOut();
      throw e;
    }), () => {
      const e = new Error('Can’t reach the shop server. Check your connection.');
      e.status = 0; e.code = 'offline';
      throw e;
    });
  }

  /* ---------- the built-in catalogue (data.js ran with FT_RAW) ---------- */
  const BASE = {
    products: clone(FT.products),
    sets: clone(FT.sets),
    collections: clone(FT.collections),
    config: clone(FT.config),
  };
  const SIZES = FT.sizes.attar.map((s) => Object.assign({ kind: 'attar' }, s))
    .concat(FT.sizes.perfume.map((s) => Object.assign({ kind: 'perfume' }, s)));
  const sizeLabel = (s) => (s.kind === 'attar' ? `Attar · ${s.ml} ml` : `Eau de Parfum · ${s.ml} ml`);

  function normalize(d) {
    d = d && typeof d === 'object' ? d : {};
    d.store = d.store && typeof d.store === 'object' ? d.store : {};
    d.sizes = d.sizes && typeof d.sizes === 'object' ? d.sizes : {};
    d.collections = Array.isArray(d.collections) ? d.collections : [];
    d.products = d.products && typeof d.products === 'object' ? d.products : {};
    d.sales = Array.isArray(d.sales) ? d.sales : [];
    d.coupons = Array.isArray(d.coupons) ? d.coupons : [];
    return d;
  }
  // only what differs from the built-in catalogue
  function compact(d) {
    const o = {};
    const st = {};
    Object.keys(d.store).forEach((k) => {
      const v = d.store[k];
      if (v === '' || v == null || (Array.isArray(v) && !v.length)) return;
      st[k] = v;
    });
    if (Object.keys(st).length) o.store = st;
    const sz = {};
    Object.keys(d.sizes).forEach((k) => { if (num(d.sizes[k]) > 0) sz[k] = num(d.sizes[k]); });
    if (Object.keys(sz).length) o.sizes = sz;
    const cl = d.collections.filter((c) => c && c.slug && Object.keys(c).length > 1);
    if (cl.length) o.collections = cl;
    const pr = {};
    Object.keys(d.products).forEach((k) => { const v = d.products[k]; if (v && Object.keys(v).length) pr[k] = v; });
    if (Object.keys(pr).length) o.products = pr;
    if (d.sales.length) o.sales = d.sales;
    if (d.coupons.length) o.coupons = d.coupons;
    return o;
  }
  function flatKeys(o, acc = {}) { // every key name, so JSON.stringify sorts them
    if (o && typeof o === 'object') Object.keys(o).forEach((k) => { acc[k] = 1; flatKeys(o[k], acc); });
    return acc;
  }

  /* ---------- state from the server ---------- */
  let PUBLISHED = normalize({}), PUBLISHED_AT = 0;
  let D = normalize({}), REV = 0, PREVIEW = false, USAGE = {};
  let STATS = null, HISTORY = null;
  const ORD = { f: '', q: '', list: null, more: false, counts: {}, loading: false };
  const CUST = { msgs: null, subs: null, loading: false };

  function load() {
    return api('state').then((s) => {
      PUBLISHED = normalize(clone(s.published) || {});
      PUBLISHED_AT = s.publishedAt || 0;
      D = normalize(clone(s.draft) || clone(s.published) || {});
      REV = s.rev || 0;
      PREVIEW = !!s.preview;
      USAGE = s.couponUsage || {};
    });
  }

  const dirty = () => {
    const keys = Object.keys(Object.assign(flatKeys(D), flatKeys(PUBLISHED))).sort();
    return JSON.stringify(compact(normalize(clone(D))), keys) !== JSON.stringify(compact(normalize(clone(PUBLISHED))), keys);
  };

  /* Edits save to the server half a second after the last change. */
  let saveT = null, inflight = null, pending = false, saveErr = false;
  function save(msg) {
    D.updated = new Date().toISOString();
    pending = true;
    clearTimeout(saveT);
    saveT = setTimeout(flush, 500);
    status();
    if (msg) toast(msg);
  }
  function flush() {
    clearTimeout(saveT);
    saveT = null;
    if (inflight) return inflight.then(() => (pending ? flush() : undefined));
    if (!pending) return Promise.resolve();
    pending = false;
    inflight = api('draft', { draft: D, rev: REV }, 'PUT')
      .then((r) => { REV = r.rev; saveErr = false; })
      .catch((e) => {
        if (e.code === 'conflict') {
          D = normalize(clone(e.data.draft) || clone(PUBLISHED));
          REV = e.data.rev;
          saveErr = false;
          toast('The draft was changed in another window — showing the latest version.', true);
          render();
        } else if (e.status !== 401) {
          pending = true;
          saveErr = true;
          saveT = setTimeout(flush, 5000);
        }
      })
      .finally(() => { inflight = null; status(); });
    status();
    return inflight;
  }

  /* ---------- the catalogue as the draft would make it ---------- */
  const sizePrice = (id) => { const s = SIZES.find((x) => x.id === id); return num(D.sizes[id]) > 0 ? num(D.sizes[id]) : s ? s.price : 0; };

  function cols() {
    const list = BASE.collections.map((c) => Object.assign({}, c, { base: true }));
    D.collections.forEach((sc) => {
      if (!sc || !sc.slug) return;
      const hit = list.find((c) => c.slug === sc.slug);
      if (hit) Object.keys(sc).forEach((k) => { if (sc[k] !== '' && sc[k] != null) hit[k] = sc[k]; });
      else list.push(Object.assign({ kind: 'attar', tagline: '', intro: '', wear: 'Anytime', bg: '#EEE6D8' }, sc, { short: sc.short || sc.name, custom: true }));
    });
    return list;
  }
  const colName = (slug) => { const c = cols().find((x) => x.slug === slug); return c ? c.name : slug ? `(missing: ${slug})` : 'Gift sets'; };

  function shape(p, custom) {
    const o = D.products[p.id] || {};
    const isSet = p.kind === 'gift';
    const sizes = Array.isArray(o.sizes) && o.sizes.length ? o.sizes : null;
    const variants = p.variants.map((v) => {
      const chart = isSet ? v.price : sizePrice(v.id);
      const own = o.prices && num(o.prices[v.id]) > 0 ? num(o.prices[v.id]) : 0;
      return { id: v.id, label: v.label, chart, own, price: own || chart, on: !sizes || sizes.includes(v.id) };
    });
    const c = cols().find((x) => x.slug === (o.collection || p.collection));
    return {
      id: p.id, custom, isSet, src: p,
      name: o.name || p.name, tone: o.tone || p.tone, collection: o.collection || p.collection,
      kind: o.kind || p.kind, notes: Array.isArray(o.notes) && o.notes.filter(Boolean).length ? o.notes : p.notes,
      badge: 'badge' in o ? o.badge : p.badge, inspired: 'inspired' in o ? !!o.inspired : !!p.inspired,
      description: o.description || '', autoDescription: p.description,
      soldOut: !!o.soldOut, hidden: !isSet && !!o.hidden,
      offSite: !isSet && (!!o.hidden || !c || !!c.hidden),
      variants, live: variants.filter((v) => v.on),
      edited: !custom && Object.keys(o).length > 0,
    };
  }
  function customBase(id, o) {
    return {
      id, slug: id, name: o.name || 'New fragrance', tone: o.tone || '#C9993D', notes: o.notes || [],
      collection: o.collection, kind: o.kind || 'attar', badge: null, inspired: false, description: '',
      variants: SIZES.map((s) => ({ id: s.id, label: sizeLabel(s), price: s.price })),
    };
  }
  function prods(withSets) {
    const list = BASE.products.map((p) => shape(p, false));
    Object.keys(D.products).forEach((id) => {
      const o = D.products[id];
      if (o && o.custom && !BASE.products.some((p) => p.id === id)) list.push(shape(customBase(id, o), true));
    });
    if (withSets) BASE.sets.forEach((p) => list.push(shape(p, false)));
    return list;
  }
  const getProd = (id) => prods(true).find((p) => p.id === id);

  const when = (x) => {
    const now = Date.now();
    if (x.active === false) return ['off', 'Off'];
    if (x.starts && Date.parse(x.starts) > now) return ['soon', 'Scheduled'];
    if (x.ends && Date.parse(x.ends) <= now) return ['ended', 'Ended'];
    return ['live', 'Live'];
  };
  const SCOPES = [['all', 'Everything'], ['attar', 'All attars'], ['perfume', 'All perfumes'], ['sets', 'Gift sets'], ['collections', 'Chosen categories'], ['products', 'Chosen products']];
  const scopeText = (x) => {
    const t = x.targets || [];
    if (x.scope === 'collections') return t.length ? t.map(colName).join(', ') : 'No categories chosen';
    if (x.scope === 'products') return t.length ? `${t.length} product${t.length > 1 ? 's' : ''}` : 'No products chosen';
    return (SCOPES.find((s) => s[0] === (x.scope || 'all')) || SCOPES[0])[1];
  };

  /* ---------- orders: words & colours ---------- */
  const ST = {
    new: ['code', 'New'], confirmed: ['soon', 'Confirmed'], packed: ['soon', 'Packed'],
    shipped: ['live', 'Shipped'], delivered: ['live', 'Delivered'], cancelled: ['ended', 'Cancelled'],
  };
  const PS = {
    cod: ['off', 'Cash on delivery'], awaiting_payment: ['soon', 'Awaiting payment'], paid: ['live', 'Paid'],
    refunded: ['off', 'Refunded'], failed: ['ended', 'Failed'],
  };
  const PM = { upi: 'UPI', card: 'Card', cod: 'Cash on delivery' };

  /* ---------- small UI pieces ---------- */
  const pill = (cls, txt) => `<span class="pill pill--${cls}">${esc(txt)}</span>`;
  const fld = (label, inner, hint, wide) => `<label class="fld${wide ? ' fld--wide' : ''}"><span class="fld__l">${label}</span>${inner}${hint ? `<small class="fld__h">${hint}</small>` : ''}</label>`;
  const inp = (name, val, attrs = '') => `<input name="${name}" value="${esc(val == null ? '' : val)}" ${attrs}>`;
  const sel = (name, opts, val, attrs = '') => `<select name="${name}" ${attrs}>${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const chk = (name, val, label, on, attrs = '') => `<label class="chk"><input type="checkbox" name="${name}" value="${esc(val)}"${on ? ' checked' : ''} ${attrs}><span>${label}</span></label>`;
  const empty = (txt, btn) => `<div class="empty"><p>${txt}</p>${btn || ''}</div>`;
  const loading = '<p class="muted loading">Loading…</p>';

  let toastT;
  function toast(msg, bad) {
    const t = $('[data-toast]');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast is-on' + (bad ? ' is-bad' : '');
    clearTimeout(toastT);
    toastT = setTimeout(() => (t.className = 'toast'), 2800);
  }
  function modal(html) {
    const m = $('[data-modal]');
    m.innerHTML = html;
    if (!m.open) m.showModal();
    const first = $('input:not([type=hidden]):not([type=checkbox]), select, textarea', m);
    if (first) first.focus();
  }
  const closeModal = () => { const m = $('[data-modal]'); if (m && m.open) m.close(); };
  const fail = (e) => toast(e && e.message ? e.message : 'Something went wrong.', true);

  /* ======================================================================
     Views
     ====================================================================== */
  const TABS = [
    ['dashboard', 'Overview'], ['orders', 'Orders'], ['products', 'Products'], ['categories', 'Categories'],
    ['pricing', 'Price chart'], ['sales', 'Sales'], ['coupons', 'Coupons'], ['customers', 'Customers'],
    ['settings', 'Store settings'], ['publish', 'Preview & publish'], ['security', 'Password'],
  ];
  const V = {};
  let tab = TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
  let pq = '', pcol = '';

  let statsCall = null;
  function getStats() {
    if (!statsCall) {
      statsCall = api('stats')
        .then((s) => { STATS = s; badges(); if (tab === 'dashboard') render(); })
        .catch(fail)
        .finally(() => { statsCall = null; });
    }
    return statsCall;
  }

  /* ---- Overview ---- */
  V.dashboard = () => {
    if (!STATS) setTimeout(getStats);
    const ps = prods(false), cs = cols();
    const liveP = ps.filter((p) => !p.offSite).length;
    const sales = D.sales.filter((x) => when(x)[0] === 'live');
    const coupons = D.coupons.filter((x) => when(x)[0] === 'live');
    const out = prods(true).filter((p) => p.soldOut);
    const s = STATS;
    return `
      <header class="head"><div><p class="eyebrow">Fragrance Theory</p><h1>Overview</h1></div>
        <button class="btn btn--ghost btn--sm" data-act="refresh-stats">Refresh</button></header>
      ${s ? `<div class="stats">
        <div class="stat"><b>${s.today.orders}</b><span>orders today</span><small>${money(s.today.revenue)}</small></div>
        <div class="stat"><b>${s.week.orders}</b><span>last 7 days</span><small>${money(s.week.revenue)}</small></div>
        <div class="stat"><b>${s.month.orders}</b><span>last 30 days</span><small>${money(s.month.revenue)}</small></div>
        <div class="stat stat--link" data-go="orders" data-of="awaiting"><b>${s.awaitingPayment}</b><span>awaiting payment</span><small>${s.toShip} ready to send</small></div>
      </div>
      <div class="cards2">
        <section class="card">
          <h2>Latest orders</h2>
          ${s.recent.length ? `<table class="tbl tbl--tight"><tbody>${s.recent.map((o) => `<tr data-act="order-open" data-id="${esc(o.id)}">
            <td><b>${esc(o.name)}</b><small>${esc(o.id)} · ${esc(fmtDay(o.created_at))}</small></td>
            <td>${pill(...(ST[o.status] || ['off', o.status]))}</td><td class="num end">${money(o.total)}</td></tr>`).join('')}</tbody></table>
            <p><button class="lnk" data-go="orders">All orders</button></p>` : '<p class="muted">No orders yet. They appear here as soon as a customer checks out.</p>'}
        </section>
        <section class="card">
          <h2>Best sellers <small class="muted">· 30 days</small></h2>
          ${s.top.length ? `<ul class="list">${s.top.map((t) => `<li class="spread"><span>${esc(t.name)}</span><span class="muted">${t.qty} sold · ${money(t.revenue)}</span></li>`).join('')}</ul>`
            : '<p class="muted">Nothing sold in the last 30 days yet.</p>'}
          <p class="muted small">${s.subscribers} newsletter sign-up${s.subscribers === 1 ? '' : 's'} · ${s.unread} unread message${s.unread === 1 ? '' : 's'} <button class="lnk" data-go="customers">Customers</button></p>
        </section>
      </div>` : `<div class="stats">${'<div class="stat stat--ghost"></div>'.repeat(4)}</div>`}
      <div class="stats">
        <div class="stat"><b>${liveP}</b><span>products on the shop</span><small>${ps.length - liveP} hidden</small></div>
        <div class="stat"><b>${cs.filter((c) => !c.hidden).length}</b><span>categories</span><small>${cs.filter((c) => c.hidden).length} hidden</small></div>
        <div class="stat"><b>${sales.length}</b><span>sales running</span><small>${D.sales.length} in total</small></div>
        <div class="stat"><b>${coupons.length}</b><span>active coupons</span><small>${D.coupons.length} in total</small></div>
      </div>
      <div class="cards2">
        <section class="card">
          <h2>Status</h2>
          ${dirty()
            ? `<p class="note note--warn">You have changes that aren't on the live shop yet.</p><p>Preview them on the shop, then publish.</p><button class="btn" data-go="publish">Preview &amp; publish</button>`
            : `<p class="note note--ok">Everything here matches the live shop.</p>`}
          ${PREVIEW ? `<p class="muted">Preview is <b>on</b>: while you're signed in, the shop shows you your draft.</p>` : ''}
          ${PUBLISHED_AT ? `<p class="muted">Last published ${esc(fmtDate(PUBLISHED_AT))}.</p>` : ''}
        </section>
        <section class="card">
          <h2>Running now</h2>
          ${sales.length || coupons.length ? `<ul class="list">
            ${sales.map((x) => `<li>${pill('live', 'Sale')} <b>${esc(x.label || x.name)}</b> — ${x.percent}% off ${esc(scopeText(x).toLowerCase())}${x.ends ? `, until ${esc(fmtDate(x.ends))}` : ''}</li>`).join('')}
            ${coupons.map((x) => `<li>${pill('code', 'Code')} <b>${esc(x.code)}</b> — ${esc(couponText(x))}</li>`).join('')}
          </ul>` : `<p class="muted">No sales or coupons are running.</p>`}
          ${out.length ? `<p class="muted">Sold out: ${out.map((p) => esc(p.name)).join(', ')}</p>` : ''}
        </section>
      </div>`;
  };

  /* ---- Orders ---- */
  const ORDER_FILTERS = [['', 'All'], ['new', 'New'], ['awaiting', 'Awaiting payment'], ['confirmed', 'Confirmed'], ['packed', 'Packed'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
  const orderParams = () => {
    const p = new URLSearchParams();
    if (ORD.f === 'awaiting') p.set('pay', 'awaiting_payment');
    else if (ORD.f) p.set('status', ORD.f);
    if (ORD.q.trim()) p.set('q', ORD.q.trim());
    return p;
  };
  function loadOrders(more) {
    if (ORD.loading) return;
    ORD.loading = true;
    const p = orderParams();
    if (more && ORD.list && ORD.list.length) p.set('before', ORD.list[ORD.list.length - 1].created_at);
    api('orders?' + p.toString())
      .then((r) => {
        ORD.list = more ? (ORD.list || []).concat(r.list) : r.list;
        ORD.more = r.more;
        ORD.counts = r.counts || {};
      })
      .catch((e) => { if (!ORD.list) ORD.list = []; fail(e); })
      .finally(() => { ORD.loading = false; paintOrders(); });
  }
  function paintOrders() {
    if (tab !== 'orders') return;
    const t = $('[data-otable]'), c = $('[data-ochips]');
    if (t) t.innerHTML = orderTable();
    if (c) c.innerHTML = orderChips();
    const x = $('[data-ocsv]');
    if (x) x.href = 'api/orders.csv?' + orderParams().toString();
  }
  function orderChips() {
    const n = (k) => (k === '' ? ORD.counts.all : k === 'awaiting' ? ORD.counts.awaiting_payment : ORD.counts[k]) || 0;
    return ORDER_FILTERS.map(([k, l]) => `<button type="button" class="chip${ORD.f === k ? ' is-on' : ''}" data-act="order-filter" data-f="${k}">${l}<em>${n(k)}</em></button>`).join('');
  }
  function orderTable() {
    if (!ORD.list) return loading;
    if (!ORD.list.length) return empty(ORD.q || ORD.f ? 'No orders match.' : 'No orders yet. They appear here as soon as a customer checks out.');
    return `<table class="tbl">
      <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
      <tbody>${ORD.list.map((o) => `<tr data-act="order-open" data-id="${esc(o.id)}">
        <td><b class="code">${esc(o.id)}</b><small>${esc(fmtDate(o.created_at))}</small></td>
        <td><b>${esc(o.name)}</b><small>${esc(o.city)} · ${esc(o.phone)}</small></td>
        <td class="num">${o.items}</td>
        <td class="num">${money(o.total)}${o.coupon ? `<small>${esc(o.coupon)}</small>` : ''}</td>
        <td>${pill(...(PS[o.payment_status] || ['off', o.payment_status]))}<small>${esc(PM[o.pay_method] || o.pay_method)}</small></td>
        <td>${pill(...(ST[o.status] || ['off', o.status]))}</td>
      </tr>`).join('')}</tbody></table>
      ${ORD.more ? `<p class="center"><button class="btn btn--ghost" data-act="orders-more">Load more</button></p>` : ''}`;
  }
  V.orders = () => {
    if (!ORD.list && !ORD.loading) setTimeout(() => loadOrders(false));
    return `
      <header class="head"><div><p class="eyebrow">Sales</p><h1>Orders</h1></div>
        <div class="row"><button class="btn btn--ghost btn--sm" data-act="orders-reload">Refresh</button>
        <a class="btn btn--ghost btn--sm" data-ocsv href="api/orders.csv?${esc(orderParams().toString())}" download>Export CSV</a></div></header>
      <div class="chips" data-ochips>${orderChips()}</div>
      <div class="bar"><input type="search" placeholder="Search by order number, name, email, phone or code" value="${esc(ORD.q)}" data-oq></div>
      <div data-otable>${orderTable()}</div>
      <p class="note note--info">UPI and card orders wait as <b>Awaiting payment</b> until the payment gateway is connected (next step). Until then, confirm the payment yourself and set the order to <b>Paid</b>. Cancelling an order frees any coupon use it took.</p>`;
  };

  function orderModal(o) {
    const d = o.detail || {}, c = d.customer || {}, t = d.totals || {};
    const wa = 'https://wa.me/91' + String(o.phone || '').replace(/\D/g, '').slice(-10);
    const hist = (d.history || []).slice().reverse();
    const histLine = (h) => {
      if (h.what === 'placed') return 'Order placed';
      if (h.what === 'status') return `Status: ${(ST[h.from] || [0, h.from])[1]} → ${(ST[h.to] || [0, h.to])[1]}`;
      if (h.what === 'payment') return `Payment: ${(PS[h.from] || [0, h.from])[1]} → ${(PS[h.to] || [0, h.to])[1]}`;
      return esc(h.what);
    };
    modal(`
      <form class="form" data-form="order" data-id="${esc(o.id)}" novalidate>
        <header class="form__head"><div><h2>Order <span class="code">${esc(o.id)}</span></h2><small class="muted">${esc(fmtDate(o.created_at))}</small></div>
          <button type="button" class="x" data-act="close" aria-label="Close">×</button></header>
        <div class="form__body">
          <div class="grid2 order">
            <section>
              <h3>Customer</h3>
              <p><b>${esc(c.first)} ${esc(c.last)}</b><br>
                <a href="mailto:${esc(o.email)}?subject=${encodeURIComponent('Your Fragrance Theory order ' + o.id)}">${esc(o.email)}</a><br>
                <a href="tel:+91${esc(o.phone)}">+91 ${esc(o.phone)}</a> · <a href="${esc(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a></p>
              <h3>Deliver to</h3>
              <p class="addr">${esc(c.address)}${c.address2 ? '<br>' + esc(c.address2) : ''}<br>${esc(c.city)}, ${esc(c.state)} ${esc(c.pin)}</p>
              ${d.note ? `<h3>Gift note</h3><p class="addr">${esc(d.note)}</p>` : ''}
            </section>
            <section>
              <h3>Items</h3>
              <table class="tbl tbl--tight"><tbody>${(d.lines || []).map((l) => `<tr>
                <td><span class="sw" style="--c:${esc(l.tone)}"></span></td>
                <td><b>${esc(l.name)}</b><small>${esc(l.variant)} · ${l.qty} × ${money(l.price)}</small></td>
                <td class="num end">${money(l.total)}</td></tr>`).join('')}</tbody></table>
              <dl class="sum">
                <dt>Subtotal</dt><dd>${money(t.sub)}</dd>
                ${t.discount ? `<dt>Discount${t.coupon ? ` (${esc(t.coupon)})` : ''}</dt><dd>−${money(t.discount)}</dd>` : ''}
                ${t.wrap ? `<dt>Gift wrap</dt><dd>${money(t.wrap)}</dd>` : ''}
                <dt>Shipping</dt><dd>${t.shipping ? money(t.shipping) : 'Free'}</dd>
                <dt class="sum__total">Total</dt><dd class="sum__total">${money(t.total)}</dd>
              </dl>
              <p class="muted small">Paying by ${esc(PM[o.pay_method] || o.pay_method)}</p>
            </section>
          </div>
          <div class="grid2">
            ${fld('Order status', sel('status', Object.keys(ST).map((k) => [k, ST[k][1]]), o.status))}
            ${fld('Payment', sel('payment_status', Object.keys(PS).map((k) => [k, PS[k][1]]), o.payment_status))}
          </div>
          ${fld('Private note', `<textarea name="admin_note" rows="2" maxlength="2000" placeholder="Courier, tracking number, anything to remember. Customers never see this.">${esc(o.admin_note)}</textarea>`, '', true)}
          ${hist.length ? `<details class="json"><summary>History</summary><ul class="list small">${hist.map((h) => `<li><span class="muted">${esc(fmtDate(h.at))}</span> — ${histLine(h)}</li>`).join('')}</ul></details>` : ''}
          <p class="form__err" data-err></p>
        </div>
        <footer class="form__foot">
          <span class="sp"></span>
          <button type="button" class="btn btn--ghost" data-act="close">Close</button>
          <button class="btn">Save</button>
        </footer>
      </form>`);
  }
  function openOrder(id) {
    api('orders/' + encodeURIComponent(id)).then((r) => orderModal(r.order)).catch(fail);
  }
  function saveOrder(form) {
    const f = new FormData(form);
    const btn = $('button:not([type])', form) || $('.form__foot .btn:last-child', form);
    if (btn) btn.disabled = true;
    api('orders/' + encodeURIComponent(form.dataset.id), {
      status: String(f.get('status')), payment_status: String(f.get('payment_status')), admin_note: String(f.get('admin_note') || ''),
    }, 'PATCH')
      .then((r) => {
        toast('Order updated.');
        closeModal();
        const i = (ORD.list || []).findIndex((o) => o.id === r.order.id);
        if (i >= 0) Object.assign(ORD.list[i], { status: r.order.status, payment_status: r.order.payment_status });
        STATS = null;
        if (tab === 'orders') { ORD.list = null; loadOrders(false); } else if (tab === 'dashboard') render();
        api('state').then((s) => { USAGE = s.couponUsage || USAGE; }).catch(() => {});
      })
      .catch((e) => { if (btn) btn.disabled = false; $('[data-err]', form).textContent = e.message; });
  }

  /* ---- Customers: messages & newsletter ---- */
  function loadCustomers() {
    if (CUST.loading) return;
    CUST.loading = true;
    Promise.all([api('messages'), api('subscribers')])
      .then(([m, s]) => { CUST.msgs = m.list; CUST.subs = s.list; })
      .catch((e) => { CUST.msgs = CUST.msgs || []; CUST.subs = CUST.subs || []; fail(e); })
      .finally(() => { CUST.loading = false; if (tab === 'customers') render(); });
  }
  V.customers = () => {
    if (!CUST.msgs && !CUST.loading) setTimeout(loadCustomers);
    const unread = (CUST.msgs || []).filter((m) => !m.handled).length;
    return `
      <header class="head"><div><p class="eyebrow">People</p><h1>Customers</h1></div>
        <button class="btn btn--ghost btn--sm" data-act="cust-reload">Refresh</button></header>
      <section class="card">
        <h2>Messages ${CUST.msgs ? `<small class="muted">· ${unread} to answer</small>` : ''}</h2>
        <p class="muted">From the contact form on the shop. Reply by email, then mark them answered.</p>
        ${!CUST.msgs ? loading : CUST.msgs.length ? `<ul class="msgs">${CUST.msgs.map((m) => `
          <li class="msg${m.handled ? ' is-done' : ''}">
            <div class="msg__head"><b>${esc(m.name)}</b> <a href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: ' + (m.topic || 'your message'))}">${esc(m.email)}</a>
              ${m.topic ? pill('soon', m.topic) : ''}<span class="sp"></span><small class="muted">${esc(fmtDate(m.created_at))}</small></div>
            <p class="msg__body">${esc(m.message)}</p>
            <div class="row"><button class="lnk" data-act="msg-done" data-id="${m.id}" data-on="${m.handled ? 0 : 1}">${m.handled ? 'Mark as not answered' : 'Mark as answered'}</button>
              <button class="lnk lnk--bad" data-act="msg-del" data-id="${m.id}">Delete</button></div>
          </li>`).join('')}</ul>` : '<p class="muted">No messages yet.</p>'}
      </section>
      <section class="card">
        <div class="spread"><h2>Newsletter sign-ups ${CUST.subs ? `<small class="muted">· ${CUST.subs.length}</small>` : ''}</h2>
          <a class="btn btn--ghost btn--sm" href="api/subscribers.csv" download>Export CSV</a></div>
        ${!CUST.subs ? loading : CUST.subs.length ? `<table class="tbl tbl--tight"><thead><tr><th>Email</th><th>Signed up</th><th></th></tr></thead><tbody>
          ${CUST.subs.map((s) => `<tr><td>${esc(s.email)}</td><td class="muted">${esc(fmtDate(s.created_at))}</td>
            <td class="end"><button class="lnk lnk--bad" data-act="sub-del" data-email="${esc(s.email)}">Remove</button></td></tr>`).join('')}
        </tbody></table>` : '<p class="muted">No sign-ups yet.</p>'}
      </section>`;
  };

  /* ---- Products ---- */
  V.products = () => {
    const cs = cols();
    return `
      <header class="head"><div><p class="eyebrow">Catalogue</p><h1>Products</h1></div>
        <button class="btn" data-act="product-new">+ Add product</button></header>
      <div class="bar">
        <input type="search" placeholder="Search by name or note" value="${esc(pq)}" data-pq>
        ${sel('pcol', [['', 'All categories']].concat(cs.map((c) => [c.slug, c.name])).concat([['__sets', 'Gift sets']]), pcol, 'data-pcol')}
      </div>
      <div data-ptable>${productTable()}</div>`;
  };
  function productTable() {
    const q = pq.trim().toLowerCase();
    const rows = prods(true).filter((p) => {
      if (pcol === '__sets' ? !p.isSet : pcol && p.collection !== pcol) return false;
      return !q || (p.name + ' ' + p.notes.join(' ')).toLowerCase().includes(q);
    });
    if (!rows.length) return empty('No products match.');
    return `<table class="tbl">
      <thead><tr><th></th><th>Name</th><th>Category</th><th>Price</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.map((p) => {
        const prices = p.live.map((v) => v.price);
        const from = Math.min(...prices), to = Math.max(...prices);
        const st = [];
        if (p.offSite) st.push(pill('off', 'Hidden'));
        if (p.soldOut) st.push(pill('ended', 'Sold out'));
        if (p.custom) st.push(pill('code', 'New'));
        if (p.edited) st.push(pill('soon', 'Edited'));
        if (!st.length) st.push(pill('live', 'Live'));
        return `<tr data-act="product-edit" data-id="${esc(p.id)}">
          <td><span class="sw" style="--c:${esc(p.tone)}"></span></td>
          <td><b>${esc(p.name)}</b><small>${esc(p.notes.join(' · '))}</small></td>
          <td>${esc(p.isSet ? 'Gift sets' : colName(p.collection))}</td>
          <td class="num">${from === to ? money(from) : `${money(from)} – ${money(to)}`}${p.variants.some((v) => v.own) ? ' <em class="dot" title="Has its own prices"></em>' : ''}</td>
          <td>${st.join(' ')}</td>
          <td class="end"><button class="lnk" data-act="product-edit" data-id="${esc(p.id)}">Edit</button></td>
        </tr>`;
      }).join('')}</tbody></table>`;
  }

  function productForm(id) {
    const p = id ? getProd(id) : null;
    const isNew = !p;
    const cs = cols();
    const x = p || { name: '', tone: '#C9993D', collection: (cs[0] || {}).slug, kind: 'attar', notes: ['', '', ''], badge: '', inspired: false, description: '', soldOut: false, hidden: false, isSet: false,
      variants: SIZES.map((s) => ({ id: s.id, label: sizeLabel(s), chart: sizePrice(s.id), own: 0, on: true })) };
    const notes = (x.notes || []).concat(['', '', '']).slice(0, 3);
    modal(`
      <form class="form" data-form="product" data-id="${esc(id || '')}" novalidate>
        <header class="form__head"><h2>${isNew ? 'Add a product' : esc(x.name)}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header>
        <div class="form__body">
          <div class="grid2">
            ${fld('Name', inp('name', x.name, 'required maxlength="60"'))}
            ${x.isSet ? fld('Category', '<input value="Gift sets" disabled>') : fld('Category', sel('collection', cs.map((c) => [c.slug, c.name + (c.hidden ? ' (hidden)' : '')]), x.collection))}
            ${x.isSet ? '' : fld('Shown first as', sel('kind', [['attar', 'Attar'], ['perfume', 'Eau de parfum']], x.kind), 'Which size is picked when the page opens.')}
            ${fld('Liquid colour', `<span class="color">${inp('tone', x.tone, 'type="color"')}</span>`, 'Tints the bottle on the shop.')}
          </div>
          ${x.isSet ? '' : `<div class="grid3">
            ${fld('Top note', inp('n0', notes[0], 'maxlength="40"'))}
            ${fld('Heart note', inp('n1', notes[1], 'maxlength="40"'))}
            ${fld('Base note', inp('n2', notes[2], 'maxlength="40"'))}
          </div>`}
          <div class="grid2">
            ${fld('Badge', inp('badge', x.badge || '', 'list="badges" maxlength="18" placeholder="None"'), 'A small label on the product card, e.g. Bestseller.')}
            ${x.isSet ? '' : `<div class="fld fld--chk">${chk('inspired', '1', 'Shown as “Inspired by”', x.inspired)}</div>`}
          </div>
          <datalist id="badges"><option value="Bestseller"><option value="New"><option value="Limited"><option value="Gifting"></datalist>
          ${fld('Description', `<textarea name="description" rows="3" maxlength="600" placeholder="${esc(x.autoDescription || 'Leave blank to write one from the notes.')}">${esc(x.description)}</textarea>`, isNew ? '' : 'Leave blank to keep the standard description (shown greyed out).', true)}
          <fieldset class="sizes">
            <legend>Sizes &amp; prices</legend>
            <p class="muted">Untick a size to stop selling it. Leave a price blank to use the price chart.</p>
            <table class="tbl tbl--tight"><thead><tr><th>Sell</th><th>Size</th><th>Chart price</th><th>This product</th></tr></thead><tbody>
              ${x.variants.map((v) => `<tr>
                <td>${chk('on', v.id, '', v.on)}</td><td>${esc(v.label)}</td><td class="num">${money(v.chart)}</td>
                <td><span class="rs">₹<input name="price_${esc(v.id)}" type="number" min="1" step="1" inputmode="numeric" value="${v.own || ''}" placeholder="${v.chart}"></span></td>
              </tr>`).join('')}
            </tbody></table>
          </fieldset>
          <div class="grid2">
            <div class="fld fld--chk">${chk('soldOut', '1', 'Sold out <small>— visible but can’t be added to the bag</small>', x.soldOut)}</div>
            ${x.isSet ? '' : `<div class="fld fld--chk">${chk('hidden', '1', 'Hidden <small>— removed from the shop</small>', x.hidden)}</div>`}
          </div>
          <p class="form__err" data-err></p>
        </div>
        <footer class="form__foot">
          ${p && p.custom ? `<button type="button" class="btn btn--danger" data-act="product-delete" data-id="${esc(id)}">Delete product</button>` : ''}
          ${p && p.edited ? `<button type="button" class="btn btn--ghost" data-act="product-reset" data-id="${esc(id)}">Undo all edits</button>` : ''}
          <span class="sp"></span>
          <button type="button" class="btn btn--ghost" data-act="close">Cancel</button>
          <button class="btn">${isNew ? 'Add product' : 'Save'}</button>
        </footer>
      </form>`);
  }

  function saveProduct(form) {
    const f = new FormData(form);
    const err = (m) => { $('[data-err]', form).textContent = m; };
    const name = String(f.get('name') || '').trim();
    if (!name) return err('Give the product a name.');
    let id = form.dataset.id;
    const isNew = !id;
    const on = f.getAll('on');
    if (!on.length) return err('Keep at least one size on sale (or mark the product sold out).');
    if (isNew) {
      id = slugify(name) || 'product';
      const taken = (s) => prods(true).some((p) => p.id === s);
      let k = 2;
      const base = id;
      while (taken(id)) id = `${base}-${k++}`;
    }
    const p = isNew ? null : getProd(id);
    const src = p && !p.custom ? p.src : null; // built-in product: store differences only
    const o = isNew ? { custom: true } : Object.assign({}, D.products[id] || {});
    const same = (v, bv) => JSON.stringify(v).toLowerCase() === JSON.stringify(bv == null ? null : bv).toLowerCase();
    const put = (k, v, baseV) => { if (src && same(v, baseV)) delete o[k]; else o[k] = v; };

    put('name', name, src && src.name);
    put('tone', String(f.get('tone') || '#C9993D'), src && src.tone);
    if (!(p && p.isSet)) {
      put('collection', String(f.get('collection') || ''), src && src.collection);
      put('kind', String(f.get('kind') || 'attar'), src && src.kind);
      const notes = ['n0', 'n1', 'n2'].map((k) => String(f.get(k) || '').trim());
      if (notes.some(Boolean)) put('notes', notes.filter(Boolean), src && src.notes); else delete o.notes;
      put('inspired', !!f.get('inspired'), src && !!src.inspired);
    }
    put('badge', String(f.get('badge') || '').trim() || null, src ? src.badge || null : null);
    const desc = String(f.get('description') || '').trim();
    if (desc) o.description = desc; else delete o.description;

    const variants = p ? p.variants : SIZES.map((s) => ({ id: s.id }));
    const prices = {};
    variants.forEach((v) => { const n = Math.round(num(f.get('price_' + v.id))); if (n > 0) prices[v.id] = n; });
    if (Object.keys(prices).length) o.prices = prices; else delete o.prices;
    if (on.length < variants.length) o.sizes = on; else delete o.sizes;
    if (f.get('soldOut')) o.soldOut = true; else delete o.soldOut;
    if (f.get('hidden')) o.hidden = true; else delete o.hidden;

    if (!o.custom && !Object.keys(o).length) delete D.products[id];
    else D.products[id] = o;
    save(isNew ? `Added “${name}”.` : 'Product saved.');
    closeModal();
    render();
  }

  /* ---- Categories ---- */
  V.categories = () => {
    const ps = prods(false);
    return `
      <header class="head"><div><p class="eyebrow">Catalogue</p><h1>Categories</h1></div>
        <button class="btn" data-act="col-new">+ Add category</button></header>
      <p class="muted lead">Categories are the collections in the shop menu. Hiding one hides its products too.</p>
      <table class="tbl"><thead><tr><th></th><th>Name</th><th>Mostly</th><th>Products</th><th>Status</th><th></th></tr></thead>
      <tbody>${cols().map((c) => {
        const n = ps.filter((p) => p.collection === c.slug).length;
        return `<tr data-act="col-edit" data-slug="${esc(c.slug)}">
          <td><span class="sw sw--sq" style="--c:${esc(c.bg || '#EEE6D8')}"></span></td>
          <td><b>${esc(c.name)}</b><small>${esc(c.tagline || '')}</small></td>
          <td>${c.kind === 'perfume' ? 'Perfumes' : 'Attars'}</td>
          <td class="num">${n}</td>
          <td>${c.hidden ? pill('off', 'Hidden') : pill('live', 'Live')} ${c.custom ? pill('code', 'New') : ''}</td>
          <td class="end"><button class="lnk" data-act="col-edit" data-slug="${esc(c.slug)}">Edit</button></td></tr>`;
      }).join('')}</tbody></table>`;
  };
  function colForm(slug) {
    const c = slug ? cols().find((x) => x.slug === slug) : null;
    const x = c || { name: '', short: '', tagline: '', intro: '', kind: 'attar', wear: 'Anytime', bg: '#EEE6D8', hidden: false };
    const n = c ? prods(false).filter((p) => p.collection === c.slug).length : 0;
    modal(`
      <form class="form" data-form="col" data-slug="${esc(slug || '')}" novalidate>
        <header class="form__head"><h2>${c ? esc(c.name) : 'Add a category'}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header>
        <div class="form__body">
          <div class="grid2">
            ${fld('Name', inp('name', x.name, 'required maxlength="40" placeholder="The Rose Garden"'))}
            ${fld('Menu label', inp('short', x.short, 'maxlength="16" placeholder="Rose"'), 'Short name used in menus and filters.')}
          </div>
          ${fld('Tagline', inp('tagline', x.tagline, 'maxlength="80"'), '', true)}
          ${fld('Introduction', `<textarea name="intro" rows="2" maxlength="300">${esc(x.intro)}</textarea>`, 'Shown at the top of the category page.', true)}
          <div class="grid3">
            ${fld('Mostly', sel('kind', [['attar', 'Attars'], ['perfume', 'Perfumes']], x.kind))}
            ${fld('When to wear', inp('wear', x.wear, 'maxlength="40"'))}
            ${fld('Card colour', `<span class="color">${inp('bg', x.bg, 'type="color"')}</span>`)}
          </div>
          <div class="fld fld--chk">${chk('hidden', '1', 'Hidden <small>— the category and its products are removed from the shop</small>', x.hidden)}</div>
          <p class="form__err" data-err></p>
        </div>
        <footer class="form__foot">
          ${c && c.custom ? `<button type="button" class="btn btn--danger" data-act="col-delete" data-slug="${esc(slug)}">Delete category</button>` : ''}
          ${c && c.base && D.collections.some((s) => s.slug === slug) ? `<button type="button" class="btn btn--ghost" data-act="col-reset" data-slug="${esc(slug)}">Undo all edits</button>` : ''}
          <span class="sp"></span>
          ${c ? `<small class="muted">${n} product${n === 1 ? '' : 's'}</small>` : ''}
          <button type="button" class="btn btn--ghost" data-act="close">Cancel</button>
          <button class="btn">${c ? 'Save' : 'Add category'}</button>
        </footer>
      </form>`);
  }
  function saveCol(form) {
    const f = new FormData(form);
    const err = (m) => { $('[data-err]', form).textContent = m; };
    const name = String(f.get('name') || '').trim();
    if (!name) return err('Give the category a name.');
    let slug = form.dataset.slug;
    const vals = {
      name, short: String(f.get('short') || '').trim() || name.replace(/^The /i, '').split(' ')[0],
      tagline: String(f.get('tagline') || '').trim(), intro: String(f.get('intro') || '').trim(),
      kind: String(f.get('kind') || 'attar'), wear: String(f.get('wear') || '').trim(), bg: String(f.get('bg') || '#EEE6D8'),
      hidden: !!f.get('hidden'),
    };
    if (!slug) {
      slug = slugify(name.replace(/^the /i, 'the-'));
      if (!slug) return err('Use letters or numbers in the name.');
      if (cols().some((c) => c.slug === slug)) return err('A category with that name already exists.');
      D.collections.push(Object.assign({ slug }, vals));
    } else {
      const base = BASE.collections.find((c) => c.slug === slug);
      let rec = D.collections.find((c) => c.slug === slug);
      if (!rec) { rec = { slug }; D.collections.push(rec); }
      Object.keys(vals).forEach((k) => {
        const bv = base ? (k === 'hidden' ? !!base.hidden : base[k]) : undefined;
        if (base && String(vals[k]).toLowerCase() === String(bv).toLowerCase()) delete rec[k]; else rec[k] = vals[k];
      });
      if (base && Object.keys(rec).length === 1) D.collections = D.collections.filter((c) => c !== rec);
    }
    save('Category saved.');
    closeModal();
    render();
  }

  /* ---- Price chart ---- */
  V.pricing = () => {
    const own = prods(true).filter((p) => p.variants.some((v) => v.own));
    const row = (s) => `<tr><td>${esc(sizeLabel(s))}</td><td class="num muted">${money(s.price)}</td>
      <td><span class="rs">₹<input name="${s.id}" type="number" min="1" step="1" inputmode="numeric" value="${sizePrice(s.id)}"></span></td></tr>`;
    return `
      <header class="head"><div><p class="eyebrow">Pricing</p><h1>Price chart</h1></div></header>
      <p class="muted lead">Every scent uses these prices unless it has its own (set on the product). Sale discounts are worked out from these prices.</p>
      <form class="card" data-form="sizes">
        <div class="cards2 cards2--flat">
          <div><h2>Attar oils</h2><table class="tbl tbl--tight"><thead><tr><th>Size</th><th>Original</th><th>Price</th></tr></thead><tbody>${SIZES.filter((s) => s.kind === 'attar').map(row).join('')}</tbody></table></div>
          <div><h2>Eau de parfum</h2><table class="tbl tbl--tight"><thead><tr><th>Size</th><th>Original</th><th>Price</th></tr></thead><tbody>${SIZES.filter((s) => s.kind === 'perfume').map(row).join('')}</tbody></table></div>
        </div>
        <div class="form__foot form__foot--flat"><button type="button" class="btn btn--ghost" data-act="sizes-reset">Back to original prices</button><span class="sp"></span><button class="btn">Save price chart</button></div>
      </form>
      <form class="card" data-form="bulk">
        <h2>Change prices in bulk</h2>
        <div class="grid3">
          ${fld('Change by (%)', inp('pct', '', 'type="number" step="1" min="-90" max="300" placeholder="e.g. 10 or -10" required'), 'Use a minus sign to lower prices.')}
          ${fld('Apply to', sel('scope', [['all', 'Every size'], ['attar', 'Attar sizes'], ['perfume', 'Perfume sizes']], 'all'))}
          ${fld('Round to', sel('round', [['9', 'End in 9 (e.g. ₹549)'], ['1', 'Nearest rupee'], ['10', 'Nearest ₹10']], '9'))}
        </div>
        <div class="form__foot form__foot--flat"><span class="sp"></span><button class="btn">Apply to the chart</button></div>
      </form>
      <section class="card">
        <h2>Products with their own prices</h2>
        ${own.length ? `<ul class="list">${own.map((p) => `<li><b>${esc(p.name)}</b> — ${p.variants.filter((v) => v.own).map((v) => `${esc(v.label)}: ${money(v.own)}`).join(', ')} <button class="lnk" data-act="product-edit" data-id="${esc(p.id)}">Edit</button></li>`).join('')}</ul>`
          : `<p class="muted">None — every product follows the chart.</p>`}
      </section>
      <section class="card">
        <h2>Gift sets</h2>
        <p class="muted">The Discovery Set and the Attar Set have their own prices. Edit them under <button class="lnk" data-go="products" data-pcol="__sets">Products → Gift sets</button>.</p>
      </section>`;
  };
  const roundTo = (n, r) => (r === '9' ? Math.max(9, Math.round(n / 10) * 10 - 1) : r === '10' ? Math.max(10, Math.round(n / 10) * 10) : Math.max(1, Math.round(n)));

  /* ---- Sales ---- */
  V.sales = () => `
    <header class="head"><div><p class="eyebrow">Promotions</p><h1>Sales</h1></div>
      <button class="btn" data-act="sale-new">+ New sale</button></header>
    <p class="muted lead">A sale takes a percentage off and shows the old price crossed out. If two sales cover the same product, the bigger one wins.</p>
    ${D.sales.length ? `<table class="tbl"><thead><tr><th>Sale</th><th>Discount</th><th>Applies to</th><th>Dates</th><th>Status</th><th></th></tr></thead><tbody>
      ${D.sales.map((x, i) => { const w = when(x); return `<tr data-act="sale-edit" data-i="${i}">
        <td><b>${esc(x.name || x.label || 'Sale')}</b><small>Badge: ${esc(x.label || `${x.percent}% off`)}</small></td>
        <td class="num">${x.percent}%</td><td>${esc(scopeText(x))}</td>
        <td><small>${x.starts ? 'From ' + esc(fmtDate(x.starts)) : 'Now'}<br>${x.ends ? 'Until ' + esc(fmtDate(x.ends)) : 'No end date'}</small></td>
        <td>${pill(w[0], w[1])}</td>
        <td class="end"><button class="lnk" data-act="toggle" data-list="sales" data-i="${i}">${x.active === false ? 'Turn on' : 'Turn off'}</button> <button class="lnk" data-act="sale-edit" data-i="${i}">Edit</button></td></tr>`; }).join('')}
    </tbody></table>` : empty('No sales yet. Create one for a festival, a launch or a clearance.', '<button class="btn" data-act="sale-new">+ New sale</button>')}`;

  function scopeFields(x) {
    const scope = x.scope || 'all', t = x.targets || [];
    return `
      ${fld('Applies to', sel('scope', SCOPES, scope, 'data-scope'))}
      <fieldset class="pick" data-for="collections"${scope === 'collections' ? '' : ' hidden'}><legend>Categories</legend>
        <div class="pick__grid">${cols().map((c) => chk('t_collections', c.slug, esc(c.name), t.includes(c.slug))).join('')}</div></fieldset>
      <fieldset class="pick" data-for="products"${scope === 'products' ? '' : ' hidden'}><legend>Products</legend>
        <input type="search" placeholder="Filter products" data-pickq>
        <div class="pick__grid pick__grid--scroll">${prods(true).map((p) => chk('t_products', p.id, esc(p.name), t.includes(p.id))).join('')}</div></fieldset>`;
  }
  const readScope = (f) => { const scope = String(f.get('scope') || 'all'); return { scope, targets: scope === 'collections' || scope === 'products' ? f.getAll('t_' + scope).map(String) : [] }; };

  function saleForm(i) {
    const x = i != null ? D.sales[i] : { name: '', label: '', percent: 10, scope: 'all', targets: [], starts: '', ends: '', active: true };
    modal(`
      <form class="form" data-form="sale" data-i="${i != null ? i : ''}" novalidate>
        <header class="form__head"><h2>${i != null ? 'Edit sale' : 'New sale'}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header>
        <div class="form__body">
          <div class="grid3">
            ${fld('Name', inp('name', x.name, 'maxlength="40" placeholder="Diwali sale" required'), 'For you; not shown on the shop.')}
            ${fld('Badge on products', inp('label', x.label, 'maxlength="18" placeholder="20% off"'), 'Leave blank to show “N% off”.')}
            ${fld('Discount (%)', inp('percent', x.percent, 'type="number" min="1" max="90" step="1" required'))}
          </div>
          ${scopeFields(x)}
          <div class="grid2">
            ${fld('Starts', inp('starts', toLocal(x.starts), 'type="datetime-local"'), 'Blank = straight away.')}
            ${fld('Ends', inp('ends', toLocal(x.ends), 'type="datetime-local"'), 'Blank = until you turn it off.')}
          </div>
          <div class="fld fld--chk">${chk('active', '1', 'On', x.active !== false)}</div>
          <p class="form__err" data-err></p>
        </div>
        <footer class="form__foot">
          ${i != null ? `<button type="button" class="btn btn--danger" data-act="remove" data-list="sales" data-i="${i}">Delete sale</button>` : ''}
          <span class="sp"></span>
          <button type="button" class="btn btn--ghost" data-act="close">Cancel</button>
          <button class="btn">${i != null ? 'Save' : 'Create sale'}</button>
        </footer>
      </form>`);
  }
  function saveSale(form) {
    const f = new FormData(form);
    const err = (m) => { $('[data-err]', form).textContent = m; };
    const pct = Math.round(num(f.get('percent')));
    if (pct < 1 || pct > 90) return err('The discount must be between 1% and 90%.');
    const sc = readScope(f);
    if ((sc.scope === 'collections' || sc.scope === 'products') && !sc.targets.length) return err('Choose at least one ' + (sc.scope === 'products' ? 'product.' : 'category.'));
    const starts = fromLocal(f.get('starts')), ends = fromLocal(f.get('ends'));
    if (starts && ends && Date.parse(ends) <= Date.parse(starts)) return err('The end must be after the start.');
    const x = {
      id: form.dataset.i !== '' ? D.sales[+form.dataset.i].id : 's' + Date.now().toString(36),
      name: String(f.get('name') || '').trim() || `${pct}% off`, label: String(f.get('label') || '').trim(),
      percent: pct, scope: sc.scope, targets: sc.targets, starts, ends, active: !!f.get('active'),
    };
    if (form.dataset.i !== '') D.sales[+form.dataset.i] = x; else D.sales.push(x);
    save('Sale saved.');
    closeModal();
    render();
  }

  /* ---- Coupons ---- */
  function couponText(x) {
    const v = num(x.value);
    let t = x.type === 'flat' ? `${money(v)} off` : x.type === 'freeship' ? 'free shipping' : `${v}% off`;
    if (x.scope && x.scope !== 'all') t += ` ${scopeText(x).toLowerCase()}`;
    if (num(x.minOrder)) t += `, orders over ${money(x.minOrder)}`;
    if (num(x.maxDiscount) && x.type !== 'freeship') t += `, max ${money(x.maxDiscount)}`;
    return t;
  }
  const usageText = (x) => {
    const used = USAGE[String(x.code).toUpperCase()] || 0, max = num(x.maxUses);
    return `${used}${max ? ` of ${max}` : ''} used${num(x.perCustomer) ? ` · ${num(x.perCustomer)} per customer` : ''}`;
  };
  V.coupons = () => `
    <header class="head"><div><p class="eyebrow">Promotions</p><h1>Coupons</h1></div>
      <button class="btn" data-act="coupon-new">+ New coupon</button></header>
    <p class="muted lead">Customers type the code in their bag or at checkout. One code per order. Codes stay on the server: the shop never shows the list.</p>
    ${D.coupons.length ? `<table class="tbl"><thead><tr><th>Code</th><th>Gives</th><th>Used</th><th>Dates</th><th>Status</th><th></th></tr></thead><tbody>
      ${D.coupons.map((x, i) => {
        const w = when(x);
        const full = num(x.maxUses) && (USAGE[String(x.code).toUpperCase()] || 0) >= num(x.maxUses);
        return `<tr data-act="coupon-edit" data-i="${i}">
        <td><b class="code">${esc(x.code)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ''}</td>
        <td>${esc(couponText(x))}${x.excludeSale ? '<small>Not on sale items</small>' : ''}</td>
        <td class="num">${esc(usageText(x))}</td>
        <td><small>${x.starts ? 'From ' + esc(fmtDate(x.starts)) : 'Now'}<br>${x.ends ? 'Until ' + esc(fmtDate(x.ends)) : 'No end date'}</small></td>
        <td>${full ? pill('ended', 'Used up') : pill(w[0], w[1])}</td>
        <td class="end"><button class="lnk" data-act="toggle" data-list="coupons" data-i="${i}">${x.active === false ? 'Turn on' : 'Turn off'}</button> <button class="lnk" data-act="coupon-edit" data-i="${i}">Edit</button></td></tr>`;
      }).join('')}
    </tbody></table>` : empty('No coupons yet. Make one for a newsletter, an influencer or a returning customer.', '<button class="btn" data-act="coupon-new">+ New coupon</button>')}
    <p class="note note--info">Uses are counted from orders that aren't cancelled, so cancelling an order gives its use back. “Per customer” is matched by email address or phone number.</p>`;

  function couponForm(i) {
    const x = i != null ? D.coupons[i] : { code: '', type: 'percent', value: 10, minOrder: '', maxDiscount: '', maxUses: '', perCustomer: '', scope: 'all', targets: [], excludeSale: false, starts: '', ends: '', active: true, note: '' };
    modal(`
      <form class="form" data-form="coupon" data-i="${i != null ? i : ''}" novalidate>
        <header class="form__head"><h2>${i != null ? 'Edit coupon' : 'New coupon'}</h2><button type="button" class="x" data-act="close" aria-label="Close">×</button></header>
        <div class="form__body">
          <div class="grid2">
            ${fld('Code', `<span class="row">${inp('code', x.code, 'maxlength="20" placeholder="WELCOME10" required class="code" autocomplete="off" spellcheck="false"')}<button type="button" class="btn btn--ghost btn--sm" data-act="gen-code">Generate</button></span>`, 'Letters and numbers. Not case-sensitive.')}
            ${fld('Type', sel('type', [['percent', 'Percentage off'], ['flat', 'Fixed amount off (₹)'], ['freeship', 'Free shipping']], x.type, 'data-ctype'))}
          </div>
          <div class="grid3">
            ${fld('Value', inp('value', x.value, 'type="number" min="1" step="1" data-cval'), '', false)}
            ${fld('Minimum order (₹)', inp('minOrder', x.minOrder || '', 'type="number" min="0" step="1" placeholder="None"'))}
            ${fld('Maximum discount (₹)', inp('maxDiscount', x.maxDiscount || '', 'type="number" min="0" step="1" placeholder="No cap"'), 'Caps a percentage discount.')}
          </div>
          <div class="grid2">
            ${fld('Total uses allowed', inp('maxUses', x.maxUses || '', 'type="number" min="0" step="1" placeholder="Unlimited"'), 'e.g. 100 for “the first 100 orders”.')}
            ${fld('Uses per customer', inp('perCustomer', x.perCustomer || '', 'type="number" min="0" step="1" placeholder="Unlimited"'), '1 = each customer can use it once.')}
          </div>
          ${scopeFields(x)}
          <div class="fld fld--chk">${chk('excludeSale', '1', 'Don’t apply to items already on sale', x.excludeSale)}</div>
          <div class="grid2">
            ${fld('Starts', inp('starts', toLocal(x.starts), 'type="datetime-local"'), 'Blank = straight away.')}
            ${fld('Ends', inp('ends', toLocal(x.ends), 'type="datetime-local"'), 'Blank = until you turn it off.')}
          </div>
          ${fld('Message when applied', inp('note', x.note || '', 'maxlength="80" placeholder="Welcome! 10% off your first order."'), 'Shown under the code box. Blank = “Code applied.”', true)}
          <div class="fld fld--chk">${chk('active', '1', 'On', x.active !== false)}</div>
          <p class="form__err" data-err></p>
        </div>
        <footer class="form__foot">
          ${i != null ? `<button type="button" class="btn btn--danger" data-act="remove" data-list="coupons" data-i="${i}">Delete coupon</button>` : ''}
          <span class="sp"></span>
          <button type="button" class="btn btn--ghost" data-act="close">Cancel</button>
          <button class="btn">${i != null ? 'Save' : 'Create coupon'}</button>
        </footer>
      </form>`);
    syncCouponType();
  }
  function syncCouponType() {
    const t = $('[data-ctype]'), v = $('[data-cval]');
    if (!t || !v) return;
    const free = t.value === 'freeship';
    v.disabled = free;
    v.closest('.fld').querySelector('.fld__l').textContent = t.value === 'flat' ? 'Amount off (₹)' : free ? 'Value (not needed)' : 'Percent off (%)';
    v.max = t.value === 'percent' ? 90 : '';
  }
  function saveCoupon(form) {
    const f = new FormData(form);
    const err = (m) => { $('[data-err]', form).textContent = m; };
    const i = form.dataset.i === '' ? -1 : +form.dataset.i;
    const code = String(f.get('code') || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return err('Codes need 3–20 letters or numbers (dashes are fine).');
    if (D.coupons.some((c, k) => k !== i && String(c.code).toUpperCase() === code)) return err('That code already exists.');
    const type = String(f.get('type') || 'percent');
    const value = Math.round(num(f.get('value')));
    if (type === 'percent' && (value < 1 || value > 90)) return err('The percentage must be between 1 and 90.');
    if (type === 'flat' && value < 1) return err('Enter the amount to take off.');
    const sc = readScope(f);
    if ((sc.scope === 'collections' || sc.scope === 'products') && !sc.targets.length) return err('Choose at least one ' + (sc.scope === 'products' ? 'product.' : 'category.'));
    const starts = fromLocal(f.get('starts')), ends = fromLocal(f.get('ends'));
    if (starts && ends && Date.parse(ends) <= Date.parse(starts)) return err('The end must be after the start.');
    const x = {
      code, type, value: type === 'freeship' ? 0 : value,
      minOrder: Math.max(0, Math.round(num(f.get('minOrder')))) || 0, maxDiscount: Math.max(0, Math.round(num(f.get('maxDiscount')))) || 0,
      maxUses: Math.max(0, Math.round(num(f.get('maxUses')))) || 0, perCustomer: Math.max(0, Math.round(num(f.get('perCustomer')))) || 0,
      scope: sc.scope, targets: sc.targets, excludeSale: !!f.get('excludeSale'),
      starts, ends, active: !!f.get('active'), note: String(f.get('note') || '').trim(),
    };
    if (i >= 0) D.coupons[i] = x; else D.coupons.push(x);
    save('Coupon saved.');
    closeModal();
    render();
  }
  const genCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = new Uint32Array(6); crypto.getRandomValues(b); let s = 'FT'; for (let k = 0; k < 6; k++) s += a[b[k] % a.length]; return s; };

  /* ---- Store settings ---- */
  const DEFAULT_ANN = ['Free shipping across India', 'A complimentary sample above ₹999', 'The Discovery Set — four 8 ml tester sprays for ₹199'];
  V.settings = () => {
    const c = Object.assign({}, BASE.config, D.store);
    const ann = Array.isArray(D.store.announcements) ? D.store.announcements.join('\n') : '';
    return `
      <header class="head"><div><p class="eyebrow">Store</p><h1>Store settings</h1></div></header>
      <form class="card" data-form="store">
        <h2>Announcement bar</h2>
        ${fld('Messages', `<textarea name="announcements" rows="4" placeholder="${esc(DEFAULT_ANN.join('\n'))}">${esc(ann)}</textarea>`, 'One message per line; they rotate at the top of every page. Leave blank to keep the standard ones (shown greyed out).', true)}
        <h2>Shipping &amp; extras</h2>
        <div class="grid2">
          ${fld('Shipping fee (₹)', inp('shippingFee', c.shippingFee || '', 'type="number" min="0" step="1" placeholder="0 = free shipping"'))}
          ${fld('Free shipping on orders over (₹)', inp('freeShippingAt', c.freeShippingAt || '', 'type="number" min="0" step="1" placeholder="Always charge the fee"'), 'Only used when there is a fee.')}
          ${fld('Gift wrap price (₹)', inp('giftWrap', c.giftWrap, 'type="number" min="0" step="1"'))}
          ${fld('Free sample on orders over (₹)', inp('freeSampleAt', c.freeSampleAt, 'type="number" min="0" step="1"'))}
        </div>
        <h2>Contact</h2>
        <div class="grid2">
          ${fld('Email', inp('email', c.email, 'type="email"'))}
          ${fld('Phone', inp('phone', c.phone, 'type="tel"'))}
          ${fld('Hours', inp('hours', c.hours))}
          ${fld('Instagram handle', inp('instagram', c.instagram, 'placeholder="without the @"'))}
        </div>
        <div class="form__foot form__foot--flat"><span class="sp"></span><button class="btn">Save settings</button></div>
      </form>`;
  };
  function saveStore(form) {
    const f = new FormData(form);
    const st = {};
    const ann = String(f.get('announcements') || '').split('\n').map((s) => s.trim()).filter(Boolean);
    if (ann.length) st.announcements = ann;
    ['shippingFee', 'freeShippingAt', 'giftWrap', 'freeSampleAt'].forEach((k) => {
      const raw = String(f.get(k) || '').trim();
      const n = raw === '' ? 0 : Math.max(0, Math.round(num(raw)));
      if (n !== (+BASE.config[k] || 0)) st[k] = n;
    });
    ['email', 'phone', 'hours', 'instagram'].forEach((k) => {
      const v = String(f.get(k) || '').trim().replace(/^@/, '');
      if (v && v !== BASE.config[k]) st[k] = v;
    });
    D.store = st;
    save('Settings saved.');
    render();
  }

  /* ---- Preview & publish ---- */
  function getHistory() {
    api('history').then((r) => { HISTORY = r.list; if (tab === 'publish') render(); }).catch(fail);
  }
  V.publish = () => {
    if (!HISTORY) setTimeout(getHistory);
    const json = JSON.stringify(compact(normalize(clone(D))), null, 2);
    return `
      <header class="head"><div><p class="eyebrow">Go live</p><h1>Preview &amp; publish</h1></div></header>
      ${dirty() ? `<p class="note note--warn">Your draft has changes that aren't on the live shop.</p>` : `<p class="note note--ok">Your draft matches the live shop.</p>`}
      <section class="card">
        <h2>1 · Preview</h2>
        <p>With preview on, the shop shows <b>you</b> your draft (in any tab of this browser while you're signed in), with a banner at the bottom. Customers keep seeing the live shop.</p>
        <div class="row">
          <button class="btn${PREVIEW ? ' btn--ghost' : ''}" data-act="preview">${PREVIEW ? 'Turn preview off' : 'Turn preview on'}</button>
          <a class="btn btn--ghost" href="/" target="_blank" rel="noopener">Open the shop ↗</a>
        </div>
      </section>
      <section class="card">
        <h2>2 · Publish</h2>
        <p>Puts the draft live for everyone, straight away. Each published version is kept, so you can go back.</p>
        <div class="row">
          <input name="pubnote" maxlength="200" placeholder="What changed? (optional, e.g. Diwali prices)" data-pubnote>
          <button class="btn" data-act="publish"${dirty() ? '' : ' disabled'}>Publish now</button>
        </div>
        ${PUBLISHED_AT ? `<p class="muted small">Live version published ${esc(fmtDate(PUBLISHED_AT))}.</p>` : '<p class="muted small">Nothing published yet: the shop shows the built-in catalogue.</p>'}
      </section>
      <section class="card">
        <h2>Earlier versions</h2>
        ${!HISTORY ? loading : HISTORY.length ? `<table class="tbl tbl--tight"><tbody>${HISTORY.map((h, k) => `<tr>
          <td>${esc(fmtDate(h.created_at))}${k === 0 ? ' ' + pill('live', 'Live') : ''}<small>${esc(h.note || '—')}</small></td>
          <td class="end"><button class="lnk" data-act="restore" data-id="${h.id}">Load into draft</button></td></tr>`).join('')}</tbody></table>
          <p class="muted small">Loading a version replaces your draft; publish it to put it live.</p>` : '<p class="muted">No versions yet.</p>'}
      </section>
      <section class="card">
        <h2>Backup &amp; restore</h2>
        <div class="row">
          <button class="btn btn--ghost" data-act="export">Download settings (JSON)</button>
          <label class="btn btn--ghost">Import settings<input type="file" accept=".js,.json,application/json,text/javascript" data-import hidden></label>
          <a class="btn btn--ghost" href="api/backup.db" download>Download full database</a>
        </div>
        <p class="muted small">The database holds everything: settings, orders, sign-ups and messages. The server also keeps a copy every day (last 14 days) in its data folder.</p>
        <div class="row">
          <button class="btn btn--ghost" data-act="discard">Discard draft (back to live)</button>
          <button class="btn btn--danger" data-act="factory">Reset to the original catalogue</button>
        </div>
        <details class="json"><summary>View the draft as code</summary><pre>${esc(json)}</pre></details>
      </section>`;
  };
  function exportJson() {
    const data = compact(normalize(clone(D)));
    const day = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `fragrance-theory-settings-${day}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function importFile(file) {
    const r = new FileReader();
    r.onload = () => {
      const t = String(r.result || '');
      const a = t.indexOf('{'), b = t.lastIndexOf('}');
      let d = null;
      try { d = /=\s*null\s*;?\s*$/.test(t.trim()) ? {} : JSON.parse(t.slice(a, b + 1)); } catch (e) { d = null; }
      if (!d || typeof d !== 'object') return toast('That file isn’t a settings file.', true);
      if (!confirm('Replace your current draft with this file? (The live shop changes only when you publish.)')) return;
      D = normalize(d);
      save('Imported into the draft.');
      render();
    };
    r.readAsText(file);
  }
  function publish() {
    if (!confirm('Publish your draft? Everyone sees it on their next page load.')) return;
    const note = ($('[data-pubnote]') || {}).value || '';
    const btn = $('[data-act="publish"]');
    if (btn) btn.disabled = true;
    flush()
      .then(() => api('publish', { rev: REV, note }))
      .then((r) => {
        PUBLISHED = normalize(clone(r.published) || {});
        PUBLISHED_AT = r.publishedAt;
        HISTORY = null;
        toast('Published — the shop is up to date.');
        render();
      })
      .catch((e) => {
        if (e.code === 'conflict') { D = normalize(clone(e.data.draft) || clone(PUBLISHED)); REV = e.data.rev; render(); }
        if (btn) btn.disabled = false;
        fail(e);
      });
  }

  /* ---- Password ---- */
  V.security = () => `
    <header class="head"><div><p class="eyebrow">Security</p><h1>Password</h1></div></header>
    <form class="card" data-form="pass" autocomplete="off">
      <h2>Change the admin password</h2>
      <p class="muted">This is the only place the password can be changed. Changing it signs out every other device.</p>
      <div class="grid3">
        ${fld('Current password', '<input type="password" name="current" autocomplete="current-password" required>')}
        ${fld('New password', '<input type="password" name="next" autocomplete="new-password" minlength="10" required>', 'At least 10 characters.')}
        ${fld('Repeat new password', '<input type="password" name="next2" autocomplete="new-password" required>')}
      </div>
      <p class="form__err" data-err></p>
      <div class="form__foot form__foot--flat"><span class="sp"></span><button class="btn">Change password</button></div>
    </form>
    <section class="card">
      <h2>Signed-in devices</h2>
      <p class="muted">Sessions end after 12 hours without use, and after 7 days at most.</p>
      <button class="btn btn--ghost" data-act="others-out">Sign out all other devices</button>
    </section>
    <p class="note note--info">Keep the password and this page's address somewhere safe. There's no “forgot password” link yet.</p>`;
  function savePassword(form) {
    const f = new FormData(form);
    const err = (m) => { $('[data-err]', form).textContent = m; };
    const current = String(f.get('current') || ''), next = String(f.get('next') || '');
    if (!current) return err('Enter your current password.');
    if (next.length < 10) return err('Use at least 10 characters for the new password.');
    if (next !== String(f.get('next2') || '')) return err('The two new passwords don’t match.');
    err('');
    api('password', { current, next })
      .then(() => { form.reset(); toast('Password changed. Other devices are signed out.'); })
      .catch((e) => err(e.message));
  }

  /* ======================================================================
     Shell, events
     ====================================================================== */
  function status() {
    const s = $('[data-status]');
    if (!s) return;
    let cls = 'status', txt;
    if (saveErr) { cls += ' is-bad'; txt = 'Not saved — retrying'; }
    else if (pending || inflight) { cls += ' is-saving'; txt = 'Saving…'; }
    else if (dirty()) { cls += ' is-dirty'; txt = 'Unpublished changes'; }
    else txt = 'Matches live shop';
    s.className = cls;
    s.innerHTML = '<i></i>' + txt;
  }
  function badges() {
    if (!STATS) return;
    const set = (k, n) => {
      const b = $(`.side__nav [data-go="${k}"]`);
      if (!b) return;
      let em = $('em', b);
      if (!n) { if (em) em.remove(); return; }
      if (!em) { em = document.createElement('em'); b.appendChild(em); }
      em.textContent = n;
    };
    set('orders', STATS.byStatus.new || 0);
    set('customers', STATS.unread || 0);
  }
  function shell() {
    $('#app').innerHTML = `
      <div class="shell">
        <aside class="side">
          <div class="side__brand"><img src="/assets/img/logo.png" alt="" width="40" height="42"><div><b>Fragrance Theory</b><span>Store admin</span></div></div>
          <nav class="side__nav">${TABS.map(([k, l]) => `<button type="button" data-go="${k}">${l}</button>`).join('')}</nav>
          <div class="side__foot"><span class="status" data-status></span><button type="button" class="lnk" data-act="lock">Sign out</button></div>
        </aside>
        <main class="main" data-main tabindex="-1"></main>
      </div>
      <dialog class="modal" data-modal></dialog>
      <div class="toast" data-toast role="status" aria-live="polite"></div>`;
    render();
    if (!STATS) getStats();
  }
  function render() {
    const m = $('[data-main]');
    if (!m) return;
    m.innerHTML = `<div class="wrap">${V[tab]()}</div>`;
    $$('[data-go]', $('.side__nav')).forEach((b) => b.classList.toggle('is-on', b.dataset.go === tab));
    status();
    badges();
  }
  function go(t) {
    if (!V[t]) return;
    tab = t;
    if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t);
    if (t === 'dashboard') STATS = null;          // fresh numbers each visit
    if (t === 'publish') HISTORY = null;
    if (t === 'coupons') api('state').then((s) => { USAGE = s.couponUsage || {}; if (tab === 'coupons') render(); }).catch(() => {});
    render();
    window.scrollTo(0, 0);
  }

  function onClick(e) {
    const g = e.target.closest('[data-go]');
    if (g && !e.target.closest('a[href]')) {
      if (g.dataset.pcol != null) pcol = g.dataset.pcol;
      if (g.dataset.of != null) { ORD.f = g.dataset.of; ORD.list = null; }
      go(g.dataset.go);
      return;
    }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    // a click on a table row opens it, except on its own buttons
    if (a.tagName === 'TR' && e.target.closest('button, a, input, label')) return;
    const act = a.dataset.act, i = a.dataset.i != null && a.dataset.i !== '' ? +a.dataset.i : null;
    switch (act) {
      case 'close': closeModal(); break;
      case 'lock':
        flush().catch(() => {}).then(() => api('logout', {})).catch(() => {}).then(() => gate('You’re signed out.'));
        break;
      case 'refresh-stats': STATS = null; render(); break;
      case 'order-open': openOrder(a.dataset.id); break;
      case 'order-filter': ORD.f = a.dataset.f; ORD.list = null; paintOrders(); loadOrders(false); break;
      case 'orders-more': loadOrders(true); break;
      case 'orders-reload': ORD.list = null; paintOrders(); loadOrders(false); break;
      case 'cust-reload': CUST.msgs = null; CUST.subs = null; render(); break;
      case 'msg-done':
        api('messages/' + a.dataset.id, { handled: a.dataset.on === '1' }, 'PATCH')
          .then(() => { const m = CUST.msgs.find((x) => String(x.id) === a.dataset.id); if (m) m.handled = a.dataset.on === '1' ? 1 : 0; STATS = null; render(); getStats(); })
          .catch(fail);
        break;
      case 'msg-del':
        if (confirm('Delete this message?')) {
          api('messages/' + a.dataset.id, undefined, 'DELETE')
            .then(() => { CUST.msgs = CUST.msgs.filter((x) => String(x.id) !== a.dataset.id); render(); getStats(); })
            .catch(fail);
        }
        break;
      case 'sub-del':
        if (confirm(`Remove ${a.dataset.email} from the newsletter list?`)) {
          api('subscribers?email=' + encodeURIComponent(a.dataset.email), undefined, 'DELETE')
            .then(() => { CUST.subs = CUST.subs.filter((x) => x.email !== a.dataset.email); render(); })
            .catch(fail);
        }
        break;
      case 'product-new': productForm(null); break;
      case 'product-edit': productForm(a.dataset.id); break;
      case 'product-delete':
        if (confirm('Delete this product? It will disappear from the shop when you publish.')) { delete D.products[a.dataset.id]; save('Product deleted.'); closeModal(); render(); }
        break;
      case 'product-reset':
        if (confirm('Undo every edit to this product and go back to the original?')) { delete D.products[a.dataset.id]; save('Product restored.'); closeModal(); render(); }
        break;
      case 'col-new': colForm(null); break;
      case 'col-edit': colForm(a.dataset.slug); break;
      case 'col-delete': {
        const n = prods(false).filter((p) => p.collection === a.dataset.slug).length;
        if (confirm(n ? `Delete this category? Its ${n} product(s) will be hidden until you move them to another category.` : 'Delete this category?')) {
          D.collections = D.collections.filter((c) => c.slug !== a.dataset.slug); save('Category deleted.'); closeModal(); render();
        }
        break;
      }
      case 'col-reset':
        D.collections = D.collections.filter((c) => c.slug !== a.dataset.slug); save('Category restored.'); closeModal(); render(); break;
      case 'sizes-reset':
        if (confirm('Put every size back to its original price?')) { D.sizes = {}; save('Price chart reset.'); render(); }
        break;
      case 'sale-new': saleForm(null); break;
      case 'sale-edit': saleForm(i); break;
      case 'coupon-new': couponForm(null); break;
      case 'coupon-edit': couponForm(i); break;
      case 'gen-code': { const c = $('[name="code"]', a.closest('form')); c.value = genCode(); c.focus(); break; }
      case 'toggle': { const x = D[a.dataset.list][i]; x.active = x.active === false; save(x.active ? 'Turned on.' : 'Turned off.'); render(); break; }
      case 'remove':
        if (confirm('Delete this for good?')) { D[a.dataset.list].splice(i, 1); save('Deleted.'); closeModal(); render(); }
        break;
      case 'preview':
        a.disabled = true;
        flush().then(() => api('preview', { on: !PREVIEW }))
          .then((r) => { PREVIEW = r.preview; toast(PREVIEW ? 'Preview on — open the shop to see your draft.' : 'Preview off.'); render(); })
          .catch((e2) => { a.disabled = false; fail(e2); });
        break;
      case 'publish': publish(); break;
      case 'restore':
        if (confirm('Replace your draft with this version? (The live shop changes only when you publish.)')) {
          flush().then(() => api(`history/${a.dataset.id}/restore`, {}))
            .then((r) => { D = normalize(clone(r.draft) || {}); REV = r.rev; toast('Loaded into the draft. Publish to put it live.'); render(); })
            .catch(fail);
        }
        break;
      case 'export': exportJson(); break;
      case 'discard':
        if (confirm('Throw away your draft and go back to what is live?')) { D = normalize(clone(PUBLISHED)); save('Draft discarded.'); render(); }
        break;
      case 'factory':
        if (confirm('Remove every change — prices, products, categories, sales, coupons and settings — and go back to the original catalogue? (This changes your draft; the live shop changes only when you publish.)')) { D = normalize({}); save('Back to the original catalogue.'); render(); }
        break;
      case 'others-out':
        api('sessions/others', undefined, 'DELETE').then(() => toast('Other devices are signed out.')).catch(fail);
        break;
      default:
    }
  }
  function onSubmit(e) {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    const k = form.dataset.form;
    if (k === 'product') saveProduct(form);
    else if (k === 'col') saveCol(form);
    else if (k === 'sale') saveSale(form);
    else if (k === 'coupon') saveCoupon(form);
    else if (k === 'store') saveStore(form);
    else if (k === 'order') saveOrder(form);
    else if (k === 'pass') savePassword(form);
    else if (k === 'sizes') {
      const f = new FormData(form);
      const sz = {};
      SIZES.forEach((s) => { const n = Math.round(num(f.get(s.id))); if (n > 0 && n !== s.price) sz[s.id] = n; });
      D.sizes = sz;
      save('Price chart saved.');
      render();
    } else if (k === 'bulk') {
      const f = new FormData(form);
      const pct = num(f.get('pct')), scope = String(f.get('scope')), r = String(f.get('round'));
      if (!pct) return toast('Enter a percentage.', true);
      const list = SIZES.filter((s) => scope === 'all' || s.kind === scope);
      if (!confirm(`${pct > 0 ? 'Raise' : 'Lower'} ${list.length} prices by ${Math.abs(pct)}%?`)) return;
      list.forEach((s) => {
        const n = roundTo(sizePrice(s.id) * (1 + pct / 100), r);
        if (n === s.price) delete D.sizes[s.id]; else D.sizes[s.id] = n;
      });
      save('Prices updated.');
      render();
    }
  }
  let oqT;
  function onInput(e) {
    const t = e.target;
    if (t.matches('[data-pq]')) { pq = t.value; $('[data-ptable]').innerHTML = productTable(); }
    else if (t.matches('[data-oq]')) {
      ORD.q = t.value;
      clearTimeout(oqT);
      oqT = setTimeout(() => { ORD.list = null; paintOrders(); loadOrders(false); }, 300);
    } else if (t.matches('[data-pickq]')) {
      const q = t.value.trim().toLowerCase();
      $$('.chk', t.parentNode).forEach((c) => { c.hidden = q && !c.textContent.toLowerCase().includes(q); });
    }
  }
  function onChange(e) {
    const t = e.target;
    if (t.matches('[data-pcol]')) { pcol = t.value; $('[data-ptable]').innerHTML = productTable(); }
    else if (t.matches('[data-scope]')) { $$('[data-for]', t.closest('form')).forEach((fs) => { fs.hidden = fs.dataset.for !== t.value; }); }
    else if (t.matches('[data-ctype]')) syncCouponType();
    else if (t.matches('[data-import]') && t.files[0]) { importFile(t.files[0]); t.value = ''; }
  }

  /* ======================================================================
     Sign-in
     ====================================================================== */
  let gated = false;
  function signedOut() {
    if (gated) return;
    pending = false;
    clearTimeout(saveT);
    gate('Your session ended. Please sign in again.');
  }
  function gate(msg) {
    gated = true;
    closeModal();
    $('#app').innerHTML = `
      <div class="gate">
        <form class="gate__box" data-gate>
          <img src="/assets/img/logo.png" alt="" width="72" height="76">
          <h1>Store admin</h1>
          <p class="muted">${esc(msg || 'Enter the admin password.')}</p>
          <input type="password" name="password" placeholder="Password" autocomplete="current-password" required>
          <p class="form__err" data-err></p>
          <button class="btn btn--block">Sign in</button>
        </form>
      </div>`;
    const form = $('[data-gate]');
    $('input', form).focus();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = $('[data-err]', form), btn = $('button', form);
      const password = form.password.value;
      if (!password) return;
      btn.disabled = true;
      err.textContent = '';
      api('login', { password })
        .then(() => { gated = false; STATS = null; HISTORY = null; ORD.list = null; CUST.msgs = null; CUST.subs = null; return load(); })
        .then(shell)
        .catch((e2) => {
          btn.disabled = false;
          err.textContent = e2.message;
          form.password.value = '';
          form.password.focus();
        });
    });
  }

  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (V[t] && t !== tab && $('[data-main]')) go(t); });
  window.addEventListener('beforeunload', (e) => {
    if (pending || inflight) { flush(); e.preventDefault(); e.returnValue = ''; }
  });

  api('me')
    .then((r) => (r.authed ? load().then(shell) : gate()))
    .catch((e) => {
      if (gated) return;
      $('#app').innerHTML = `<p class="boot">${esc(e.message)} <a href="">Try again</a></p>`;
    });
})();
