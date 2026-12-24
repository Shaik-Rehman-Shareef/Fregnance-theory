/* ==========================================================================
   Fragrance Theory — shop server
   Serves the storefront, prices and saves orders, checks coupons, and runs the
   private store admin at a secret address. Node 22.13+ only: no packages.

     node server.js            (or: npm start)

   Settings come from environment variables or server/.env — see .env.example.
   ========================================================================== */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const U = require('./lib/util');
const { HttpError } = U;

U.loadEnv(path.join(__dirname, '.env'));

const [MAJOR, MINOR] = process.versions.node.split('.').map(Number);
if (MAJOR < 22 || (MAJOR === 22 && MINOR < 13)) {
  console.error(`Node ${process.versions.node} is too old: the shop server needs Node 22.13 or newer (it uses the built-in SQLite).`);
  process.exit(1);
}

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const ADMIN_DIR = path.join(__dirname, 'admin');
const DATA_DIR = path.resolve(__dirname, process.env.DATA_DIR || 'data'); // relative paths start at server/
const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const TRUST_PROXY = /^(1|true|yes)$/i.test(process.env.TRUST_PROXY || '');
const PUBLIC_ORIGIN = String(process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, '');
const TZ = 'Asia/Kolkata';

const db = require('./lib/db').open(DATA_DIR);
const catalog = require('./lib/catalog')(ROOT);

const STATUSES = ['new', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
const PAY_STATUSES = ['cod', 'awaiting_payment', 'paid', 'refunded', 'failed'];
const PAY_METHODS = ['upi', 'card', 'cod'];
const HOUR = 3600e3, DAY = 24 * HOUR;
const SESSION_IDLE = 12 * HOUR, SESSION_MAX = 7 * DAY;
const COOKIE = 'ft_admin';

/* ---------- the admin's secret address ---------- */
const ADMIN = (() => {
  let p = process.env.ADMIN_PATH || db.getKV('admin_path');
  if (!p) { p = 'studio-' + U.code(10).toLowerCase(); db.setKV('admin_path', p); }
  p = '/' + String(p).trim().replace(/^\/+|\/+$/g, '');
  if (!/^\/[A-Za-z0-9._~-]{8,64}$/.test(p) || /^\/(assets|api|admin|index\.html)$/i.test(p)) {
    console.error('ADMIN_PATH must be 8–64 letters, numbers, dots, dashes or underscores, e.g. studio-7k2q9x');
    process.exit(1);
  }
  return p;
})();

/* ---------- published settings & the draft (kept in memory; the database is the record) ---------- */
const state = {
  published: db.getKV('published'),
  publishedAt: db.kvTime('published'),
  draft: db.getKV('draft'),
  rev: db.getKV('draft_rev', 0),
};
const pubCatalog = () => catalog.get(state.published, 'pub:' + state.publishedAt);
const draftCatalog = () => catalog.get(state.draft || state.published, 'draft:' + state.rev);

/* ======================================================================
   Requests
   ====================================================================== */
const ipOf = (req) => {
  if (TRUST_PROXY) {
    const f = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean).pop();
    if (f) return f.slice(0, 64);
  }
  return String(req.socket.remoteAddress || '').slice(0, 64);
};
const isHttps = (req) => !!req.socket.encrypted ||
  (TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');

// state-changing requests must come from the shop's own pages
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) {
    const site = req.headers['sec-fetch-site'];
    return !site || site === 'same-origin';
  }
  if (PUBLIC_ORIGIN && o === PUBLIC_ORIGIN) return true;
  let host;
  try { host = new URL(o).host; } catch (e) { return false; }
  if (host === req.headers.host) return true;
  return TRUST_PROXY && host === String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
}

const limits = {
  login: U.limiter(8, 15 * 60e3),
  loginAll: U.limiter(200, 15 * 60e3),
  order: U.limiter(12, 10 * 60e3),
  coupon: U.limiter(40, 10 * 60e3),
  lookup: U.limiter(120, 10 * 60e3),
  contact: U.limiter(5, 10 * 60e3),
  subscribe: U.limiter(10, 10 * 60e3),
};
function limit(name, req, key) {
  key = key || ipOf(req);
  if (!limits[name].take(key)) {
    const s = limits[name].retryAfter(key);
    throw new HttpError(429, `Too many tries. Please wait ${s > 90 ? Math.ceil(s / 60) + ' minutes' : s + ' seconds'} and try again.`, { headers: { 'Retry-After': String(s) } });
  }
}

/* ---------- admin sessions ---------- */
function session(req) {
  if (req._session !== undefined) return req._session;
  req._session = null;
  const c = U.cookies(req)[COOKIE];
  if (!c || c.length > 100) return null;
  const id = U.sha256(c);
  const s = db.get('SELECT * FROM sessions WHERE id = ?', id);
  if (!s) return null;
  const now = Date.now();
  if (s.expires_at <= now) { db.run('DELETE FROM sessions WHERE id = ?', id); return null; }
  if (now - s.last_seen > 60e3) {
    s.expires_at = Math.min(s.created_at + SESSION_MAX, now + SESSION_IDLE);
    db.run('UPDATE sessions SET last_seen = ?, expires_at = ? WHERE id = ?', now, s.expires_at, id);
  }
  req._session = s;
  return s;
}
function startSession(req, res) {
  const t = U.token(32), now = Date.now();
  db.run('DELETE FROM sessions WHERE expires_at <= ?', now);
  db.run('INSERT INTO sessions (id, created_at, expires_at, last_seen, ip, ua) VALUES (?, ?, ?, ?, ?, ?)',
    U.sha256(t), now, now + SESSION_IDLE, now, ipOf(req), U.str(req.headers['user-agent'], 200));
  U.setCookie(res, COOKIE, t, { maxAge: SESSION_MAX / 1000, secure: isHttps(req) });
}
function endSession(req, res) {
  const s = session(req);
  if (s) db.run('DELETE FROM sessions WHERE id = ?', s.id);
  U.setCookie(res, COOKIE, '', { maxAge: 0, secure: isHttps(req) });
}

/* ======================================================================
   Static files
   ====================================================================== */
const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.txt': 'text/plain', '.mp4': 'video/mp4', '.webm': 'video/webm',
};
const TEXTY = /^(text\/|application\/json|image\/svg)/;
const gzCache = new Map();

function sendFile(req, res, file, opts = {}) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(req, res);
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const headers = Object.assign({
      'Content-Type': type + (TEXTY.test(type) ? '; charset=utf-8' : ''),
      'Cache-Control': opts.cache || 'no-cache',
      'Last-Modified': st.mtime.toUTCString(),
      ETag: etag,
    }, opts.headers || {});
    const zip = TEXTY.test(type) && st.size > 1024;
    if (zip) headers.Vary = 'Accept-Encoding';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    const head = req.method === 'HEAD';
    if (zip && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
      const hit = gzCache.get(file);
      const send = (buf) => {
        res.writeHead(200, Object.assign(headers, { 'Content-Encoding': 'gzip', 'Content-Length': buf.length }));
        res.end(head ? undefined : buf);
      };
      if (hit && hit.etag === etag) return send(hit.buf);
      return fs.readFile(file, (e1, raw) => {
        if (e1) return notFound(req, res);
        zlib.gzip(raw, { level: 6 }, (e2, buf) => {
          if (e2) return serverError(req, res, e2);
          gzCache.set(file, { etag, buf });
          send(buf);
        });
      });
    }
    res.writeHead(200, Object.assign(headers, { 'Content-Length': st.size }));
    if (head) return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
}

function notFound(req, res) {
  const body = '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Not found</title>' +
    '<body style="font:16px/1.6 system-ui;padding:12vh 24px;text-align:center;color:#3E3229;background:#F6F1E9">' +
    '<h1 style="font-weight:500">Page not found</h1><p><a href="/" style="color:#8C6A35">Back to Fragrance Theory</a></p>';
  U.text(res, 404, body, 'text/html');
}
function serverError(req, res, e) {
  console.error(new Date().toISOString(), req.method, req.url, e && e.stack || e);
  if (res.headersSent) return res.destroy();
  if (String(req.url).startsWith('/api/') || String(req.url).includes('/api/')) U.json(res, 500, { error: 'Something went wrong on our side. Please try again.' });
  else U.text(res, 500, 'Something went wrong on our side. Please try again.');
}

const safeJson = (v) => JSON.stringify(v == null ? null : v)
  .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/* ---------- settings.js: the published settings, or the draft for an admin previewing ---------- */
function couponLive(c, now = Date.now()) {
  return c && c.code && c.active !== false && (!c.starts || Date.parse(c.starts) <= now) && (!c.ends || Date.parse(c.ends) > now);
}
function settingsJs(req, res) {
  const s = session(req);
  let body;
  if (s && s.preview) {
    body = `window.FT_SETTINGS = ${safeJson(state.draft || state.published)};\nwindow.FT_PREVIEW = true;\n`;
  } else {
    let shop = null;
    if (state.published) {
      shop = Object.assign({}, state.published);
      shop.couponsEnabled = (shop.coupons || []).some((c) => couponLive(c));
      delete shop.coupons; // codes stay on the server
      delete shop.updated;
    }
    body = `window.FT_SETTINGS = ${safeJson(shop)};\n`;
  }
  body += `window.FT_CLOCK = ${Date.now()};\n`;
  U.text(res, 200, body, 'text/javascript', { 'Cache-Control': 'no-store', Vary: 'Cookie' });
}

/* ======================================================================
   Shop API
   ====================================================================== */
function findCoupon(settings, code) {
  code = String(code || '').trim().toUpperCase();
  if (!code) return null;
  return ((settings && settings.coupons) || []).find((c) => c && String(c.code).toUpperCase() === code) || null;
}
const couponUses = (code) => db.get("SELECT COUNT(*) AS n FROM orders WHERE coupon = ? AND status != 'cancelled'", code).n;
const couponUsesBy = (code, email, phone) =>
  db.get("SELECT COUNT(*) AS n FROM orders WHERE coupon = ? AND status != 'cancelled' AND (email = ? OR phone = ?)", code, email, phone).n;

// what the shop needs to show the discount in the bag
const publicRule = (c) => ({
  code: String(c.code).toUpperCase(), type: c.type || 'percent', value: +c.value || 0,
  minOrder: +c.minOrder || 0, maxDiscount: +c.maxDiscount || 0, scope: c.scope || 'all', targets: c.targets || [],
  excludeSale: !!c.excludeSale, starts: c.starts || '', ends: c.ends || '', note: c.note || '', active: true,
});

/* Is this code usable on these lines (and, at checkout, by this customer)? */
function checkCoupon(FT, settings, code, lines, who) {
  const c = findCoupon(settings, code);
  if (!c) return { ok: false, msg: 'That code isn’t valid.' };
  const r = FT.pricing.check(lines, c);
  if (!r.ok) return { ok: false, msg: r.msg };
  if (+c.maxUses > 0 && couponUses(String(c.code).toUpperCase()) >= +c.maxUses) return { ok: false, msg: 'That code has been fully used.' };
  if (who && +c.perCustomer > 0 && couponUsesBy(String(c.code).toUpperCase(), who.email, who.phone) >= +c.perCustomer) {
    return { ok: false, msg: +c.perCustomer === 1 ? 'You’ve already used this code.' : 'You’ve used this code as many times as it allows.' };
  }
  return { ok: true, msg: r.msg, coupon: c };
}

/* The bag, priced from the server's catalogue: [{ product, variant, qty, total }] */
function linesFor(FT, items) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Your bag is empty.', { code: 'empty' });
  if (items.length > 40) throw new HttpError(400, 'That’s more items than one order can hold.', { code: 'bag' });
  const merged = new Map();
  items.forEach((it) => {
    const id = U.str(it && it.id, 80), vid = U.str(it && it.vid, 40), qty = Math.floor(+(it && it.qty));
    if (!id || !vid || !(qty >= 1)) throw new HttpError(400, 'Something in your bag isn’t valid. Please refresh the page.', { code: 'bag' });
    const k = id + '::' + vid, prev = merged.get(k);
    merged.set(k, { id, vid, qty: Math.min(FT.pricing.MAX_QTY, (prev ? prev.qty : 0) + qty) });
  });
  const lines = [];
  merged.forEach((it) => {
    const product = FT.getProduct(it.id);
    const variant = product && product.variants.find((v) => v.id === it.vid);
    if (!product || !variant) throw new HttpError(409, 'Something in your bag is no longer available. Please remove it, or refresh the page.', { code: 'gone', item: it });
    if (product.soldOut) throw new HttpError(409, `${product.name} has just sold out. Please remove it from your bag.`, { code: 'soldout', item: it });
    lines.push({ product, variant, qty: it.qty, total: variant.price * it.qty });
  });
  return lines;
}

function customerFrom(c) {
  c = c && typeof c === 'object' ? c : {};
  let phone = U.str(c.phone, 20).replace(/\D/g, '');
  if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2);
  if (phone.length === 11 && phone.startsWith('0')) phone = phone.slice(1);
  const v = {
    email: U.str(c.email, 254).toLowerCase(), phone,
    first: U.str(c.first, 60), last: U.str(c.last, 60),
    address: U.str(c.address, 200), address2: U.str(c.address2, 200),
    city: U.str(c.city, 80), pin: U.str(c.pin, 10).replace(/\s/g, ''), state: U.str(c.state, 60),
  };
  const bad = (field, msg) => { throw new HttpError(400, msg, { code: 'details', field }); };
  if (!U.isEmail(v.email)) bad('email', 'Please enter a valid email address.');
  if (!/^[6-9]\d{9}$/.test(v.phone)) bad('phone', 'Please enter a 10-digit mobile number.');
  if (!v.first) bad('first', 'Please enter your first name.');
  if (!v.last) bad('last', 'Please enter your last name.');
  if (!v.address) bad('address', 'Please enter your address.');
  if (!v.city) bad('city', 'Please enter your city.');
  if (!/^[1-9]\d{5}$/.test(v.pin)) bad('pin', 'Please enter a 6-digit PIN code.');
  if (!v.state) bad('state', 'Please choose your state.');
  return v;
}

// order numbers read like FT-261218-K7QM (date in India)
function newOrderId(now) {
  const d = new Date(now + 5.5 * HOUR).toISOString();
  const day = d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
  for (let i = 0; i < 8; i++) {
    const id = `FT-${day}-${U.code(4)}`;
    if (!db.get('SELECT 1 AS x FROM orders WHERE id = ?', id)) return id;
  }
  return `FT-${day}-${U.code(6)}`;
}

// what the customer can see of an order (no phone or address)
function publicOrder(row) {
  const d = JSON.parse(row.data);
  return {
    id: row.id, createdAt: row.created_at, status: row.status,
    payment: { method: row.pay_method, status: row.payment_status },
    customer: { first: d.customer.first, email: row.email, city: row.city },
    lines: d.lines.map((l) => ({ name: l.name, variant: l.variant, qty: l.qty, total: l.total, tone: l.tone, kind: l.kind, size: l.size })),
    totals: d.totals,
  };
}

async function placeOrder(req, res) {
  limit('order', req);
  const s = session(req);
  if (s && s.preview) throw new HttpError(409, 'You’re previewing unpublished changes. Exit preview (the bar at the bottom) to place a real order.', { code: 'preview' });
  const b = await U.readJson(req, 32 * 1024);
  const FT = pubCatalog();
  const lines = linesFor(FT, b.items);
  const customer = customerFrom(b.customer);
  const pay = String(b.pay || '');
  if (!PAY_METHODS.includes(pay)) throw new HttpError(400, 'Please choose how you’d like to pay.', { code: 'details', field: 'pay' });
  const giftWrap = !!b.giftWrap;
  const note = U.str(b.note, 240);
  const code = U.str(b.coupon, 40);

  // everything below runs in one transaction, so two orders can't both take a code's last use
  const row = db.tx(() => {
    let coupon = null;
    if (code) {
      const r = checkCoupon(FT, state.published, code, lines, customer);
      if (!r.ok) throw new HttpError(409, r.msg, { code: 'coupon' });
      coupon = r.coupon;
    }
    const totals = FT.pricing.totals(lines, { coupon, giftWrap, config: FT.config });
    if (b.expectedTotal != null && Math.round(+b.expectedTotal) !== totals.total) {
      throw new HttpError(409, 'Prices have changed since this page loaded. Refresh the page to see the new total.', { code: 'price', total: totals.total });
    }
    const now = Date.now();
    const id = newOrderId(now);
    const data = {
      customer,
      lines: lines.map((l) => ({
        id: l.product.id, vid: l.variant.id, name: l.product.name, variant: l.variant.label, qty: l.qty,
        price: l.variant.price, compareAt: l.variant.compareAt || 0, total: l.total,
        tone: l.product.tone, kind: l.variant.kind, size: l.variant.set || l.variant.id,
      })),
      totals: Object.assign({}, totals),
      giftWrap, note,
      coupon: coupon ? publicRule(coupon) : null,
      history: [{ at: now, what: 'placed' }],
    };
    const r = {
      id, token: U.token(18), created_at: now, updated_at: now, status: 'new',
      payment_status: pay === 'cod' ? 'cod' : 'awaiting_payment', pay_method: pay,
      email: customer.email, phone: customer.phone, name: customer.first + ' ' + customer.last,
      city: customer.city, state: customer.state, coupon: coupon ? String(coupon.code).toUpperCase() : '',
      subtotal: totals.sub, discount: totals.discount, total: totals.total,
      items: lines.reduce((n, l) => n + l.qty, 0), data: JSON.stringify(data), ip: ipOf(req),
    };
    db.run(`INSERT INTO orders (id, token, created_at, updated_at, status, payment_status, pay_method, email, phone, name, city, state, coupon, subtotal, discount, total, items, data, ip)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id, r.token, r.created_at, r.updated_at, r.status, r.payment_status, r.pay_method, r.email, r.phone, r.name,
      r.city, r.state, r.coupon, r.subtotal, r.discount, r.total, r.items, r.data, r.ip);
    return r;
  });
  console.log(new Date().toISOString(), 'order', row.id, row.pay_method, '₹' + row.total);
  U.json(res, 201, { ok: true, order: Object.assign(publicOrder(row), { token: row.token }) });
}

async function shopApi(req, res, p, url) {
  const m = req.method;
  if (m !== 'GET' && m !== 'HEAD' && !sameOrigin(req)) throw new HttpError(403, 'This request isn’t allowed.');

  if (p === '/api/orders' && m === 'POST') return placeOrder(req, res);

  const om = p.match(/^\/api\/orders\/(FT-[A-Z0-9-]{6,24})$/);
  if (om && m === 'GET') {
    limit('lookup', req);
    const row = db.get('SELECT * FROM orders WHERE id = ?', om[1]);
    const t = url.searchParams.get('t') || '';
    if (!row || !t || !U.same(t, row.token)) throw new HttpError(404, 'We couldn’t find that order.');
    return U.json(res, 200, { ok: true, order: publicOrder(row) });
  }

  if (p === '/api/coupon' && m === 'POST') {
    limit('coupon', req);
    const b = await U.readJson(req, 32 * 1024);
    const s = session(req);
    const preview = !!(s && s.preview);
    const FT = preview ? draftCatalog() : pubCatalog();
    let lines;
    try { lines = linesFor(FT, b.items); } catch (e) {
      if (e instanceof HttpError) return U.json(res, 200, { ok: false, msg: e.code === 'empty' ? 'Add something to your bag first.' : e.message });
      throw e;
    }
    const r = checkCoupon(FT, preview ? state.draft || state.published : state.published, b.code, lines, null);
    return U.json(res, 200, r.ok ? { ok: true, msg: r.msg, coupon: publicRule(r.coupon) } : { ok: false, msg: r.msg });
  }

  if (p === '/api/subscribe' && m === 'POST') {
    limit('subscribe', req);
    const b = await U.readJson(req, 4096);
    const email = U.str(b.email, 254).toLowerCase();
    if (!U.isEmail(email)) throw new HttpError(400, 'Please enter a valid email address.', { code: 'details', field: 'email' });
    db.run('INSERT OR IGNORE INTO subscribers (email, created_at, source) VALUES (?, ?, ?)', email, Date.now(), U.str(b.source || 'footer', 40));
    return U.json(res, 200, { ok: true });
  }

  if (p === '/api/contact' && m === 'POST') {
    limit('contact', req);
    const b = await U.readJson(req, 16 * 1024);
    const v = { name: U.str(b.name, 80), email: U.str(b.email, 254).toLowerCase(), topic: U.str(b.topic, 60), message: U.str(b.message, 4000) };
    if (!v.name) throw new HttpError(400, 'Please tell us your name.', { code: 'details', field: 'name' });
    if (!U.isEmail(v.email)) throw new HttpError(400, 'Please enter a valid email address.', { code: 'details', field: 'email' });
    if (v.message.length < 2) throw new HttpError(400, 'Please write a message.', { code: 'details', field: 'message' });
    db.run('INSERT INTO messages (created_at, name, email, topic, message, ip) VALUES (?, ?, ?, ?, ?, ?)', Date.now(), v.name, v.email, v.topic, v.message, ipOf(req));
    return U.json(res, 200, { ok: true });
  }

  if (p === '/api/preview/exit' && m === 'POST') {
    await U.readJson(req, 1024).catch(() => ({}));
    const s = session(req);
    if (s) db.run('UPDATE sessions SET preview = 0 WHERE id = ?', s.id);
    return U.json(res, 200, { ok: true });
  }

  throw new HttpError(404, 'Not found.');
}

/* ======================================================================
   Admin (only at the secret address)
   ====================================================================== */
const ADMIN_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
};

function cleanSettings(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new HttpError(400, 'Those settings aren’t valid.');
  const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const o = {};
  if (obj(d.store)) o.store = d.store;
  if (obj(d.sizes)) o.sizes = d.sizes;
  if (Array.isArray(d.collections)) o.collections = d.collections;
  if (obj(d.products)) o.products = d.products;
  if (Array.isArray(d.sales)) o.sales = d.sales;
  if (Array.isArray(d.coupons)) o.coupons = d.coupons;
  if (typeof d.updated === 'string') o.updated = d.updated.slice(0, 40);
  return o;
}
function saveDraft(d) {
  state.draft = d;
  state.rev += 1;
  db.tx(() => { db.setKV('draft', d); db.setKV('draft_rev', state.rev); });
  catalog.forget();
}

const couponUsage = () => {
  const out = {};
  db.all("SELECT coupon, COUNT(*) AS n FROM orders WHERE coupon != '' AND status != 'cancelled' GROUP BY coupon").forEach((r) => { out[r.coupon] = r.n; });
  return out;
};

function startOfDayIST(now) {
  const d = new Date(now + 5.5 * HOUR);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - 5.5 * HOUR;
}
function stats() {
  const now = Date.now(), today = startOfDayIST(now);
  const sum = (from) => {
    const r = db.get("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS s FROM orders WHERE created_at >= ? AND status != 'cancelled'", from);
    return { orders: r.n, revenue: r.s };
  };
  const byStatus = {};
  db.all('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').forEach((r) => { byStatus[r.status] = r.n; });
  const top = {};
  db.all("SELECT data FROM orders WHERE created_at >= ? AND status != 'cancelled' ORDER BY created_at DESC LIMIT 3000", now - 30 * DAY).forEach((r) => {
    try {
      JSON.parse(r.data).lines.forEach((l) => {
        const t = top[l.name] || (top[l.name] = { name: l.name, qty: 0, revenue: 0 });
        t.qty += l.qty; t.revenue += l.total;
      });
    } catch (e) { /* skip */ }
  });
  return {
    today: sum(today), week: sum(today - 6 * DAY), month: sum(today - 29 * DAY), all: sum(0),
    byStatus,
    awaitingPayment: db.get("SELECT COUNT(*) AS n FROM orders WHERE payment_status = 'awaiting_payment' AND status != 'cancelled'").n,
    toShip: db.get("SELECT COUNT(*) AS n FROM orders WHERE status IN ('new', 'confirmed', 'packed') AND payment_status != 'awaiting_payment'").n,
    subscribers: db.get('SELECT COUNT(*) AS n FROM subscribers').n,
    unread: db.get('SELECT COUNT(*) AS n FROM messages WHERE handled = 0').n,
    top: Object.values(top).sort((a, b) => b.qty - a.qty).slice(0, 6),
    recent: db.all('SELECT id, created_at, status, payment_status, pay_method, name, total FROM orders ORDER BY created_at DESC LIMIT 6'),
  };
}

const likeEsc = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);
function orderFilter(url) {
  const where = [], args = [];
  const st = url.searchParams.get('status') || '';
  const pay = url.searchParams.get('pay') || '';
  const q = U.str(url.searchParams.get('q'), 80);
  if (STATUSES.includes(st)) { where.push('status = ?'); args.push(st); }
  else if (st === 'open') where.push("status IN ('new', 'confirmed', 'packed', 'shipped')");
  if (PAY_STATUSES.includes(pay)) { where.push('payment_status = ?'); args.push(pay); }
  if (q) {
    const like = '%' + likeEsc(q) + '%';
    where.push("(id LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR coupon LIKE ? ESCAPE '\\')");
    args.push(like, like, like, like, like);
  }
  return { where, args };
}
const fmtIST = (ms) => new Date(ms).toLocaleString('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function sendBackup(req, res) {
  const dir = path.join(DATA_DIR, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `download-${Date.now()}.db`);
  db.backup(tmp);
  const st = fs.statSync(tmp);
  const day = new Date(Date.now() + 5.5 * HOUR).toISOString().slice(0, 10);
  res.writeHead(200, Object.assign({
    'Content-Type': 'application/vnd.sqlite3', 'Content-Length': st.size, 'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename="fragrance-theory-${day}.db"`,
  }, ADMIN_HEADERS));
  const done = () => fs.unlink(tmp, () => {});
  fs.createReadStream(tmp).on('error', () => { done(); res.destroy(); }).on('close', done).pipe(res);
}

async function adminApi(req, res, p, url) {
  const m = req.method;
  const reply = (status, body) => U.json(res, status, body, ADMIN_HEADERS);
  if (m !== 'GET' && m !== 'HEAD' && !sameOrigin(req)) throw new HttpError(403, 'This request isn’t allowed.');

  if (p === '/login' && m === 'POST') {
    limit('login', req);           // per address
    limit('loginAll', req, 'all'); // and overall, against guessing from many addresses
    const b = await U.readJson(req, 4096);
    const ok = await U.checkPassword(String(b.password || '').slice(0, 200), db.getKV('admin_pass'));
    if (!ok) throw new HttpError(401, 'That password isn’t right.', { code: 'password' });
    limits.login.reset(ipOf(req));
    startSession(req, res);
    console.log(new Date().toISOString(), 'admin login from', ipOf(req));
    return reply(200, { ok: true });
  }
  if (p === '/me' && m === 'GET') return reply(200, { ok: true, authed: !!session(req) });
  if (p === '/logout' && m === 'POST') { endSession(req, res); return reply(200, { ok: true }); }

  const s = session(req);
  if (!s) throw new HttpError(401, 'Please sign in again.', { code: 'auth' });

  if (p === '/state' && m === 'GET') {
    return reply(200, {
      ok: true, draft: state.draft, rev: state.rev, published: state.published, publishedAt: state.publishedAt,
      preview: !!s.preview, couponUsage: couponUsage(),
    });
  }

  if (p === '/draft' && m === 'PUT') {
    const b = await U.readJson(req, 4 * 1024 * 1024);
    if (+b.rev !== state.rev) return reply(409, { error: 'The draft was changed in another window.', code: 'conflict', draft: state.draft, rev: state.rev });
    saveDraft(cleanSettings(b.draft));
    return reply(200, { ok: true, rev: state.rev });
  }

  if (p === '/publish' && m === 'POST') {
    const b = await U.readJson(req, 8192);
    if (+b.rev !== state.rev) return reply(409, { error: 'The draft was changed in another window. Check it, then publish again.', code: 'conflict', draft: state.draft, rev: state.rev });
    const next = Object.assign({}, cleanSettings(state.draft || {}));
    delete next.updated;
    try { catalog.build(next); } catch (e) {
      throw new HttpError(400, 'The shop couldn’t load these settings, so nothing was published: ' + U.str(e.message, 200));
    }
    const now = Date.now();
    db.tx(() => {
      db.setKV('published', next);
      db.run('INSERT INTO publishes (created_at, note, settings) VALUES (?, ?, ?)', now, U.str(b.note, 200), JSON.stringify(next));
    });
    state.published = next;
    state.publishedAt = db.kvTime('published');
    catalog.forget();
    console.log(new Date().toISOString(), 'settings published');
    return reply(200, { ok: true, published: state.published, publishedAt: state.publishedAt });
  }

  if (p === '/history' && m === 'GET') {
    return reply(200, { ok: true, list: db.all('SELECT id, created_at, note, length(settings) AS size FROM publishes ORDER BY id DESC LIMIT 40') });
  }
  const hm = p.match(/^\/history\/(\d+)\/restore$/);
  if (hm && m === 'POST') {
    await U.readJson(req, 1024).catch(() => ({}));
    const row = db.get('SELECT settings FROM publishes WHERE id = ?', +hm[1]);
    if (!row) throw new HttpError(404, 'That version no longer exists.');
    saveDraft(cleanSettings(JSON.parse(row.settings)));
    return reply(200, { ok: true, draft: state.draft, rev: state.rev });
  }

  if (p === '/preview' && m === 'POST') {
    const b = await U.readJson(req, 1024);
    db.run('UPDATE sessions SET preview = ? WHERE id = ?', b.on ? 1 : 0, s.id);
    return reply(200, { ok: true, preview: !!b.on });
  }

  if (p === '/password' && m === 'POST') {
    limit('login', req);
    const b = await U.readJson(req, 4096);
    const cur = String(b.current || ''), next = String(b.next || '');
    if (!(await U.checkPassword(cur.slice(0, 200), db.getKV('admin_pass')))) throw new HttpError(403, 'Your current password isn’t right.', { code: 'password' });
    if (next.length < 10) throw new HttpError(400, 'Use at least 10 characters for the new password.');
    if (next.length > 200) throw new HttpError(400, 'That password is too long.');
    if (next === cur) throw new HttpError(400, 'The new password is the same as the old one.');
    db.setKV('admin_pass', await U.hashPassword(next));
    db.run('DELETE FROM sessions WHERE id != ?', s.id); // sign out everywhere else
    limits.login.reset(ipOf(req));
    console.log(new Date().toISOString(), 'admin password changed');
    return reply(200, { ok: true });
  }

  if (p === '/sessions/others' && m === 'DELETE') {
    db.run('DELETE FROM sessions WHERE id != ?', s.id);
    return reply(200, { ok: true });
  }

  if (p === '/stats' && m === 'GET') return reply(200, Object.assign({ ok: true }, stats()));

  if (p === '/orders' && m === 'GET') {
    const { where, args } = orderFilter(url);
    const before = +url.searchParams.get('before') || 0;
    const lim = Math.min(200, Math.max(1, +url.searchParams.get('limit') || 50));
    const w = where.slice(), a = args.slice();
    if (before) { w.push('created_at < ?'); a.push(before); }
    const sql = 'SELECT id, created_at, status, payment_status, pay_method, name, email, phone, city, coupon, total, items FROM orders' +
      (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY created_at DESC LIMIT ?';
    const list = db.all(sql, ...a, lim + 1);
    const counts = { all: 0 };
    db.all('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').forEach((r) => { counts[r.status] = r.n; counts.all += r.n; });
    counts.awaiting_payment = db.get("SELECT COUNT(*) AS n FROM orders WHERE payment_status = 'awaiting_payment' AND status != 'cancelled'").n;
    return reply(200, { ok: true, list: list.slice(0, lim), more: list.length > lim, counts });
  }

  if (p === '/orders.csv' && m === 'GET') {
    const { where, args } = orderFilter(url);
    const rows = db.all('SELECT * FROM orders' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY created_at DESC LIMIT 20000', ...args);
    const out = [['Order', 'Date', 'Status', 'Payment', 'Method', 'Name', 'Email', 'Phone', 'Address', 'City', 'State', 'PIN', 'Items',
      'Subtotal', 'Discount', 'Coupon', 'Gift wrap', 'Shipping', 'Total', 'Gift note', 'Admin note']];
    rows.forEach((r) => {
      let d = {};
      try { d = JSON.parse(r.data); } catch (e) { /* keep going */ }
      const c = d.customer || {}, t = d.totals || {};
      out.push([r.id, fmtIST(r.created_at), r.status, r.payment_status, r.pay_method, r.name, r.email, r.phone,
        [c.address, c.address2].filter(Boolean).join(', '), r.city, r.state, c.pin,
        (d.lines || []).map((l) => `${l.qty} × ${l.name} (${l.variant})`).join('; '),
        r.subtotal, r.discount, r.coupon, t.wrap || 0, t.shipping || 0, r.total, d.note || '', r.admin_note]);
    });
    const body = U.csv(out);
    const day = new Date(Date.now() + 5.5 * HOUR).toISOString().slice(0, 10);
    return U.text(res, 200, body, 'text/csv', Object.assign({ 'Content-Disposition': `attachment; filename="orders-${day}.csv"` }, ADMIN_HEADERS));
  }

  const od = p.match(/^\/orders\/(FT-[A-Z0-9-]{6,24})$/);
  if (od && m === 'GET') {
    const row = db.get('SELECT * FROM orders WHERE id = ?', od[1]);
    if (!row) throw new HttpError(404, 'That order doesn’t exist.');
    const d = JSON.parse(row.data);
    delete row.data; delete row.token;
    return reply(200, { ok: true, order: Object.assign(row, { detail: d }) });
  }
  if (od && m === 'PATCH') {
    const b = await U.readJson(req, 16 * 1024);
    const row = db.get('SELECT * FROM orders WHERE id = ?', od[1]);
    if (!row) throw new HttpError(404, 'That order doesn’t exist.');
    const d = JSON.parse(row.data);
    d.history = d.history || [];
    const now = Date.now();
    const next = { status: row.status, payment_status: row.payment_status, admin_note: row.admin_note };
    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status)) throw new HttpError(400, 'Unknown order status.');
      if (b.status !== row.status) d.history.push({ at: now, what: 'status', from: row.status, to: b.status });
      next.status = b.status;
    }
    if (b.payment_status !== undefined) {
      if (!PAY_STATUSES.includes(b.payment_status)) throw new HttpError(400, 'Unknown payment status.');
      if (b.payment_status !== row.payment_status) d.history.push({ at: now, what: 'payment', from: row.payment_status, to: b.payment_status });
      next.payment_status = b.payment_status;
    }
    if (b.admin_note !== undefined) next.admin_note = U.str(b.admin_note, 2000);
    db.run('UPDATE orders SET status = ?, payment_status = ?, admin_note = ?, data = ?, updated_at = ? WHERE id = ?',
      next.status, next.payment_status, next.admin_note, JSON.stringify(d), now, row.id);
    const out = db.get('SELECT * FROM orders WHERE id = ?', row.id);
    delete out.data; delete out.token;
    return reply(200, { ok: true, order: Object.assign(out, { detail: d }) });
  }

  if (p === '/subscribers' && m === 'GET') {
    return reply(200, { ok: true, list: db.all('SELECT email, created_at, source FROM subscribers ORDER BY created_at DESC LIMIT 5000') });
  }
  if (p === '/subscribers.csv' && m === 'GET') {
    const rows = db.all('SELECT email, created_at, source FROM subscribers ORDER BY created_at DESC');
    const body = U.csv([['Email', 'Signed up', 'Where']].concat(rows.map((r) => [r.email, fmtIST(r.created_at), r.source])));
    return U.text(res, 200, body, 'text/csv', Object.assign({ 'Content-Disposition': 'attachment; filename="subscribers.csv"' }, ADMIN_HEADERS));
  }
  if (p === '/subscribers' && m === 'DELETE') {
    const email = U.str(url.searchParams.get('email'), 254).toLowerCase();
    db.run('DELETE FROM subscribers WHERE email = ?', email);
    return reply(200, { ok: true });
  }

  if (p === '/messages' && m === 'GET') {
    return reply(200, { ok: true, list: db.all('SELECT id, created_at, name, email, topic, message, handled FROM messages ORDER BY created_at DESC LIMIT 1000') });
  }
  const mm = p.match(/^\/messages\/(\d+)$/);
  if (mm && m === 'PATCH') {
    const b = await U.readJson(req, 1024);
    db.run('UPDATE messages SET handled = ? WHERE id = ?', b.handled ? 1 : 0, +mm[1]);
    return reply(200, { ok: true });
  }
  if (mm && m === 'DELETE') {
    db.run('DELETE FROM messages WHERE id = ?', +mm[1]);
    return reply(200, { ok: true });
  }

  if (p === '/backup.db' && m === 'GET') return sendBackup(req, res);

  throw new HttpError(404, 'Not found.');
}

function adminRoute(req, res, sub, url) {
  if (sub === '') { res.writeHead(301, Object.assign({ Location: ADMIN + '/' }, ADMIN_HEADERS)); return res.end(); }
  if (sub.startsWith('/api/')) return adminApi(req, res, sub.slice(4), url);
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Not allowed.');
  const name = sub === '/' ? 'index.html' : sub.slice(1);
  if (!/^[a-z0-9-]+\.(html|js|css)$/.test(name)) return notFound(req, res);
  return sendFile(req, res, path.join(ADMIN_DIR, name), { cache: 'no-cache', headers: ADMIN_HEADERS });
}

/* ======================================================================
   Router
   ====================================================================== */
async function handle(req, res) {
  Object.entries(U.SECURITY_HEADERS).forEach(([k, v]) => res.setHeader(k, v));
  const url = new URL(req.url, 'http://shop.local');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch (e) { return U.text(res, 400, 'Bad request.'); }
  if (p.includes('\0') || p.includes('\\')) return U.text(res, 400, 'Bad request.');

  if (p === ADMIN || p.startsWith(ADMIN + '/')) return adminRoute(req, res, p.slice(ADMIN.length), url);
  if (p.startsWith('/api/')) return shopApi(req, res, p, url);
  if (p === '/healthz') {
    db.get('SELECT 1 AS ok');
    return U.json(res, 200, { ok: true });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  if (p === '/' || p === '/index.html') return sendFile(req, res, path.join(ROOT, 'index.html'), { cache: 'no-cache' });
  if (p === '/assets/js/settings.js') return settingsJs(req, res);
  if (p === '/robots.txt') return U.text(res, 200, 'User-agent: *\nAllow: /\n', 'text/plain', { 'Cache-Control': 'public, max-age=86400' });
  if (p === '/favicon.ico') return sendFile(req, res, path.join(ASSETS, 'img', 'favicon.png'), { cache: 'public, max-age=86400' });
  if (p.startsWith('/assets/')) {
    const file = path.join(ROOT, p);
    if (!file.startsWith(ASSETS + path.sep) || p.split('/').some((seg) => seg.startsWith('.'))) return notFound(req, res);
    const img = /\.(png|jpe?g|webp|avif|gif|svg|ico|woff2?)$/i.test(p);
    return sendFile(req, res, file, { cache: img ? 'public, max-age=86400' : 'no-cache' });
  }
  return notFound(req, res);
}

const server = http.createServer((req, res) => {
  Promise.resolve()
    .then(() => handle(req, res))
    .catch((e) => {
      if (e instanceof HttpError) {
        const body = { error: e.message };
        ['code', 'field', 'item', 'total'].forEach((k) => { if (e[k] !== undefined) body[k] = e[k]; });
        if (res.headersSent) return res.destroy();
        return U.json(res, e.status, body, e.headers);
      }
      serverError(req, res, e);
    });
});
server.requestTimeout = 30e3;
server.headersTimeout = 15e3;
server.keepAliveTimeout = 5e3;

/* ======================================================================
   Start-up, housekeeping, shutdown
   ====================================================================== */
async function initPassword() {
  const stored = db.getKV('admin_pass');
  const env = process.env.ADMIN_PASSWORD || '';
  if (!stored) {
    let pw = env, made = false;
    if (!pw) { pw = [U.code(4), U.code(4), U.code(4), U.code(4)].join('-'); made = true; }
    if (pw.length < 10) {
      console.error('ADMIN_PASSWORD must be at least 10 characters.');
      process.exit(1);
    }
    db.setKV('admin_pass', await U.hashPassword(pw));
    if (made) {
      console.log('\n  ┌──────────────────────────────────────────────────────────┐');
      console.log('  │  Admin password (shown once — write it down):              │');
      console.log(`  │     ${pw.padEnd(53)}│`);
      console.log('  │  Change it any time in the admin under “Password”.         │');
      console.log('  └──────────────────────────────────────────────────────────┘\n');
    } else {
      console.log('Admin password set from ADMIN_PASSWORD. From now on, change it in the admin.');
    }
  } else if (env && !(await U.checkPassword(env, stored))) {
    console.log('Note: ADMIN_PASSWORD is only used the very first time. The password was changed in the admin, and that one applies.');
  }
}

// a copy of the database every day, the last 14 kept (data/backups/)
function dailyBackup() {
  try {
    const dir = path.join(DATA_DIR, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const day = new Date(Date.now() + 5.5 * HOUR).toISOString().slice(0, 10);
    const file = path.join(dir, `shop-${day}.db`);
    if (!fs.existsSync(file)) db.backup(file);
    fs.readdirSync(dir).filter((f) => /^shop-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().reverse().slice(14)
      .forEach((f) => fs.unlink(path.join(dir, f), () => {}));
  } catch (e) { console.error('backup failed:', e.message); }
}

async function main() {
  await initPassword();
  dailyBackup();
  setInterval(dailyBackup, 3 * HOUR).unref();
  setInterval(() => db.run('DELETE FROM sessions WHERE expires_at <= ?', Date.now()), HOUR).unref();
  try { pubCatalog(); } catch (e) {
    console.error('The published settings could not be loaded; the shop is showing the built-in catalogue.', e.message);
    state.published = null;
  }
  server.listen(PORT, HOST, () => {
    const base = PUBLIC_ORIGIN || `http://localhost:${PORT}`;
    console.log(`Fragrance Theory is running: ${base}/`);
    console.log(`Store admin (keep this address private): ${base}${ADMIN}/`);
    console.log(`Data: ${db.file}`);
  });
}

let closing = false;
function shutdown(sig) {
  if (closing) return;
  closing = true;
  console.log(`${sig}: closing…`);
  server.close(() => { db.close(); process.exit(0); });
  if (server.closeIdleConnections) server.closeIdleConnections();
  setTimeout(() => { db.close(); process.exit(0); }, 8000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (e) => console.error('unhandled:', e));

main().catch((e) => { console.error(e); process.exit(1); });
