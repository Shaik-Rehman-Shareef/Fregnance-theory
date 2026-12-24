/* ==========================================================================
   Fragrance Theory — catalogue
   Everything the storefront renders comes from here, with the admin's
   published settings applied on top. The server runs this same file to
   price orders (server/lib/catalog.js). Prices are PLACEHOLDERS.
   ========================================================================== */
(function (FT) {
  'use strict';

  FT.config = {
    brand: 'Fragrance Theory',
    tagline: 'Elegance in every drop.',
    instagram: 'fragrancetheory2026',
    email: 'hello@yourdomain.in',        // placeholder
    phone: '+91 00000 00000',            // placeholder
    hours: 'Mon – Sat, 10am – 7pm',
    freeSampleAt: 999,                   // complimentary sample threshold (₹)
    giftWrap: 49,                        // gift wrap price (₹)
    shippingFee: 0,                      // flat delivery fee (₹); 0 = free shipping
    freeShippingAt: 0,                   // orders at or above this ship free (when a fee is set)
    announcements: null,                 // announcement bar messages; null = the ones in index.html
  };

  /* Store settings from the admin. The server writes assets/js/settings.js on the fly:
     the published settings for everyone, or the admin's unpublished draft (with
     FT_PREVIEW) while the admin is previewing. Coupon codes never go to the browser;
     the server checks them (see store.js). FT_RAW = the built-in catalogue only. */
  const S = (!window.FT_RAW && window.FT_SETTINGS) || {};
  FT.previewing = !window.FT_RAW && !!window.FT_PREVIEW;
  FT.settings = S;
  if (S.store) Object.keys(S.store).forEach((k) => { if (S.store[k] !== '' && S.store[k] != null) FT.config[k] = S.store[k]; });

  /* Price chart (₹). Every scent comes as an attar oil and as an eau de parfum. */
  FT.sizes = {
    attar: [
      { id: 'a3', ml: 3, price: 99 },
      { id: 'a6', ml: 6, price: 199 },
      { id: 'a8', ml: 8, price: 249 },
      { id: 'a12', ml: 12, price: 399 },
    ],
    perfume: [
      { id: 'p30', ml: 30, price: 299 },
      { id: 'p50', ml: 50, price: 499 },
      { id: 'p100', ml: 100, price: 899 },
    ],
    tester: { id: 't8', ml: 8 }, // 8 ml tester spray — sold inside the Discovery Set
  };
  if (S.sizes) FT.sizes.attar.concat(FT.sizes.perfume).forEach((s) => { if (+S.sizes[s.id] > 0) s.price = +S.sizes[s.id]; });

  FT.collections = [
    {
      slug: 'the-seasonal-edit', name: 'The Seasonal Edit', short: 'Seasonal',
      tagline: 'Fresh, aquatic and uplifting fragrances.',
      intro: 'Bright, airy and full of light — scents that feel like an open window on a warm morning.',
      tier: 'classic', kind: 'perfume', bg: '#E4EAE7', wear: 'Daytime · Warm weather',
    },
    {
      slug: 'the-musk-atelier', name: 'The Musk Atelier', short: 'Musk',
      tagline: 'Soft, sensual and captivating musks.',
      intro: 'Clean, skin-close musks that settle quietly and stay with you for hours.',
      tier: 'classic', kind: 'attar', bg: '#F1EBE3', wear: 'Anytime · Close to the skin',
    },
    {
      slug: 'the-oud-legacy', name: 'The Oud Legacy', short: 'Oud',
      tagline: 'Rich, warm and timeless oriental scents.',
      intro: 'Agarwood, amber and smoke — deep, resinous scents rooted in tradition.',
      tier: 'oud', kind: 'attar', bg: '#2E221A', dark: true, wear: 'Evening · Cooler days',
    },
    {
      slug: 'the-femme-edit', name: 'The Femme Edit', short: 'Femme',
      tagline: 'Elegant florals and feminine signatures.',
      intro: 'Jasmine, rose and soft fruit — florals with poise and a little mischief.',
      tier: 'classic', kind: 'perfume', bg: '#F1E2C2', grad: 'linear-gradient(150deg, #F9F0DC 0%, #F0DDB3 60%, #E6CB94 100%)', wear: 'Day to evening',
    },
    {
      slug: 'the-iconic-collection', name: 'The Iconic Collection', short: 'Iconic',
      tagline: 'Inspired by iconic fragrance profiles.',
      intro: 'Our interpretations of the fragrances the world fell for, blended to last.',
      tier: 'iconic', kind: 'perfume', bg: '#E2BF7C', gold: true, grad: 'linear-gradient(140deg, #F7E8C4 0%, #E8C886 34%, #D4A75C 64%, #BC8B40 100%)', wear: 'Day to evening',
    },
    {
      slug: 'the-everyday-signatures', name: 'The Everyday Signatures', short: 'Everyday',
      tagline: 'Beautiful scents for every mood and moment.',
      intro: 'Easy, joyful scents to reach for without thinking twice.',
      tier: 'everyday', kind: 'attar', bg: '#ECE8D9', wear: 'Anytime',
    },
  ];
  (S.collections || []).forEach((sc) => {
    if (!sc || !sc.slug) return;
    const hit = FT.collections.find((c) => c.slug === sc.slug);
    if (hit) Object.keys(sc).forEach((k) => { if (sc[k] !== '' && sc[k] != null) hit[k] = sc[k]; });
    else FT.collections.push(Object.assign({ tier: 'classic', kind: 'attar', bg: '#EEE6D8', wear: 'Anytime', tagline: '', intro: '' }, sc, { short: sc.short || sc.name }));
  });

  /* [name, liquid colour (our best guess at the juice), [top, heart, base], options]
     options: insp → shown as "Inspired by", kind → 'attar' | 'perfume', badge */
  const RAW = {
    'the-seasonal-edit': [
      ['Acqua di Giò', '#8EC3D8', ['Calabrian Bergamot', 'Sea Notes', 'White Musk'], { insp: 1 }],
      ['Cool Water', '#5E9CB6', ['Mint', 'Lavender', 'Ambergris'], { insp: 1 }],
      ['Arabian Fresh', '#93C1B8', ['Lime', 'Green Tea', 'Cedar']],
    ],
    'the-musk-atelier': [
      ['White Musk', '#ECE4D6', ['Aldehydes', 'Lily', 'Soft Musk'], { badge: 'Bestseller' }],
      ['Black Musk', '#231D1A', ['Pink Pepper', 'Leather', 'Dark Musk']],
      ['Musk Safi', '#E4D6BD', ['Bergamot', 'Cotton Flower', 'Clean Musk']],
      ['Blue Musk', '#4C79A6', ['Marine Accord', 'Iris', 'Blue Musk']],
      ['Musk Tahara', '#F0E2DE', ['Powder', 'Rose', 'White Musk']],
      ['Musky Musk', '#CBB496', ['Neroli', 'Orris', 'Skin Musk']],
    ],
    'the-oud-legacy': [
      ['White Oud', '#DCCDB4', ['Saffron', 'Rose', 'Pale Oud']],
      ['Amber Oud', '#B86C24', ['Bergamot', 'Amber', 'Oud']],
      ['T.F. Wood Oud', '#5B3421', ['Cardamom', 'Rosewood', 'Oud Wood'], { insp: 1, badge: 'Bestseller' }],
      ['Oud Al Madeena', '#6C2D23', ['Saffron', 'Taif Rose', 'Agarwood'], { badge: 'Bestseller' }],
      ['Bakhoor', '#47291C', ['Incense', 'Sandalwood', 'Smoked Oud']],
      ['Amber Gold', '#C9993D', ['Orange Blossom', 'Vanilla', 'Amber']],
    ],
    'the-femme-edit': [
      ['Mogra (Jasmine)', '#A9C57C', ['Green Leaf', 'Mogra', 'Musk'], { kind: 'attar' }],
      ['Kacha Gulab (Rose)', '#D27A8C', ['Rose Petal', 'Green Rose', 'Soft Musk'], { kind: 'attar', badge: 'Bestseller' }],
      ['Sabaya', '#C98A6E', ['Plum', 'Rose', 'Amber'], { kind: 'attar' }],
      ['Sandalwood', '#D6B07F', ['Cardamom', 'Mysore Sandalwood', 'Musk'], { kind: 'attar' }],
      ['Good Girl', '#B86F82', ['Almond', 'Tuberose', 'Tonka'], { insp: 1 }],
      ['Stronger With You', '#7A3B2E', ['Cardamom', 'Sage', 'Chestnut'], { insp: 1 }],
      ['Kesar Chandan', '#D98D2F', ['Saffron', 'Sandalwood', 'Musk'], { kind: 'attar' }],
      ['Dancing Blossom', '#E8B4B8', ['Pear', 'Cherry Blossom', 'Musk'], { badge: 'New' }],
      ['Gucci Flora', '#F0B6C4', ['Citrus', 'Peony', 'Sandalwood'], { insp: 1 }],
      ['Gucci Bloom', '#E7A2A7', ['Jasmine', 'Tuberose', 'Rangoon Creeper'], { insp: 1 }],
      ['Vegas Fruity', '#E06E5A', ['Red Berries', 'Peach', 'Vanilla']],
      ['Javed Al Lal', '#8D2A3A', ['Saffron', 'Red Rose', 'Oud'], { kind: 'attar' }],
      ['Soleil Blanc', '#E8CE94', ['Bergamot', 'Ylang-Ylang', 'Coconut'], { insp: 1 }],
      ['Afnan 9 PM', '#B4703A', ['Apple', 'Lavender', 'Vanilla'], { insp: 1 }],
    ],
    'the-iconic-collection': [
      ['CK One', '#D9DCC8', ['Lemon', 'Green Tea', 'Musk']],
      ['CK Eternity Intense', '#B7C5CE', ['Lavender', 'Geranium', 'Vetiver']],
      ['One Million Lucky', '#C99A3E', ['Plum', 'Hazelnut', 'Oakmoss']],
      ['Giorgio Armani', '#9CB4C3', ['Bergamot', 'Sea Notes', 'Patchouli']],
      ['Kilian Angels’ Share', '#8A4B26', ['Cognac', 'Cinnamon', 'Tonka']],
      ['CR7', '#5F88AE', ['Apple', 'Lavender', 'Vetiver']],
      ['Diptyque Philosykos', '#AEC19A', ['Fig Leaf', 'Fig', 'Cedar']],
      ['Diptyque Tam Dao', '#C4A27A', ['Cypress', 'Sandalwood', 'Amber']],
      ['Creed Aventus', '#BCC7AD', ['Pineapple', 'Birch', 'Oakmoss'], { badge: 'Bestseller' }],
      ['Dior J’adore Lux', '#E2C37A', ['Pear', 'Jasmine', 'Rose']],
      ['Dior Sauvage', '#6F95C0', ['Calabrian Bergamot', 'Pepper', 'Ambroxan'], { badge: 'Bestseller' }],
      ['Imagination', '#E5B35F', ['Citron', 'Ginger', 'Black Tea']],
      ['Chanel', '#E8D3A8', ['Aldehydes', 'Jasmine', 'Sandalwood']],
      ['Chanel Mademoiselle', '#E8B8A6', ['Orange', 'Rose', 'Patchouli']],
      ['Bleu de Chanel', '#4E79B2', ['Grapefruit', 'Ginger', 'Sandalwood']],
      ['Gucci Flora', '#F1B9C6', ['Mandarin', 'Peony', 'Osmanthus']],
      ['Gucci Bloom', '#F0C8C1', ['Jasmine', 'Tuberose', 'Orris']],
      ['Gucci Flora Gardenia', '#F3D8DD', ['Pear Blossom', 'Gardenia', 'Patchouli']],
      ['Versace Eros', '#4E9D8D', ['Mint', 'Green Apple', 'Tonka']],
      ['Jimmy Choo', '#E6B8C3', ['Pear', 'Tiger Orchid', 'Toffee']],
      ['Pasha de Cartier', '#C8BBA0', ['Lavender', 'Mandarin', 'Sandalwood']],
      ['MFK BR 540', '#B5463A', ['Saffron', 'Jasmine', 'Ambergris'], { badge: 'Bestseller' }],
      ['Lattafa Khamrah', '#7D3A22', ['Cinnamon', 'Dates', 'Praline'], { badge: 'Bestseller' }],
      ['Dalina', '#EFBFB7', ['Pear', 'Peony', 'Vanilla']],
      ['Valentino Born in Roma Intense', '#B8869A', ['Vanilla', 'Jasmine', 'Benzoin']],
      ['Dunhill Desire Red', '#A0263A', ['Bergamot', 'Rose', 'Vanilla']],
      ['Burj Khalifa', '#D2A54B', ['Saffron', 'Rose', 'Amber']],
      ['Armaf Tag Him', '#7E93A8', ['Bergamot', 'Lavender', 'Ambergris']],
      ['Amouage Guidance', '#C7A170', ['Pear', 'Hazelnut', 'Frankincense'], { badge: 'New' }],
      ['Al Haramain Amber Gold', '#CC9440', ['Orange', 'Vanilla', 'Amber']],
      ['Neroli Portofino', '#C5DBCE', ['Bergamot', 'Neroli', 'Amber'], { badge: 'New' }],
      ['Rasasi Hawas', '#5C9AB4', ['Apple', 'Cinnamon', 'Ambergris']],
      ['Rasasi Daarej', '#B98A5A', ['Cinnamon', 'Rose', 'Amber']],
      ['Hugo Boss', '#A3A07A', ['Green Apple', 'Fir', 'Cedar']],
    ],
    'the-everyday-signatures': [
      ['Lavender', '#A99BBC', ['Lavender', 'Clary Sage', 'Tonka']],
      ['Firdous', '#5E7A3A', ['Citrus', 'Spice', 'Oud']],
      ['Vanilla', '#E9D1A5', ['Vanilla Bean', 'Caramel', 'Musk']],
      ['Orange', '#E07A2E', ['Sweet Orange', 'Neroli', 'Musk']],
      ['Brown Leather', '#7A4426', ['Birch', 'Suede', 'Leather']],
      ['Yum Pistachio', '#B9C27F', ['Pistachio', 'Almond Milk', 'Vanilla'], { badge: 'New' }],
      ['Blueberry', '#4A5585', ['Blueberry', 'Violet', 'Musk'], { badge: 'New' }],
      ['Zidan Classic', '#9C6B3E', ['Spice', 'Rose', 'Woods']],
    ],
  };

  /* ---------- helpers ---------- */
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const slugify = (s) => norm(s).replace(/&/g, 'and').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const lowerNote = (s) => s.toLowerCase().replace(/\b(calabrian|taif|mysore|rangoon)\b/g, cap);

  const DESC = {
    'the-seasonal-edit': (n) => `A fresh, sunlit blend that opens on ${n[0]} and drifts into ${n[1]}, finishing on a clean trail of ${n[2]}. Made for warm days and early starts.`,
    'the-musk-atelier': (n) => `A soft, skin-close musk. ${cap(n[0])} lifts the opening before ${n[1]} and ${n[2]} settle in — quiet, comforting and long-wearing.`,
    'the-oud-legacy': (n) => `Rich and resinous. ${cap(n[0])} warms into ${n[1]}, resting on a deep base of ${n[2]}. A scent with presence, made to linger into the night.`,
    'the-femme-edit': (n) => `An elegant floral signature — ${n[0]} at the top, a heart of ${n[1]} and a soft, lingering finish of ${n[2]}.`,
    'the-iconic-collection': (n) => `Our interpretation of an iconic profile: ${n[0]} up top, ${n[1]} at the heart and ${n[2]} in the base. Blended in small batches for depth and lasting wear.`,
    'the-everyday-signatures': (n) => `An easy, feel-good scent for any moment — ${n[0]} and ${n[1]} over a gentle base of ${n[2]}.`,
  };

  const makeVariants = () => [
    ...FT.sizes.attar.map((s) => ({ id: s.id, ml: s.ml, label: `Attar · ${s.ml} ml`, short: `${s.ml} ml attar`, kind: 'attar', price: s.price })),
    ...FT.sizes.perfume.map((s) => ({ id: s.id, ml: s.ml, label: `Eau de Parfum · ${s.ml} ml`, short: `${s.ml} ml EDP`, kind: 'perfume', price: s.price })),
  ];

  FT.products = [];
  FT.collections.forEach((c) => {
    (RAW[c.slug] || []).forEach(([name, tone, notes, o = {}], i) => {
      let slug = slugify(name);
      if (FT.products.some((p) => p.slug === slug)) slug += '-' + c.short.toLowerCase();
      const kind = o.kind || c.kind;
      FT.products.push({
        id: slug,
        slug,
        name,
        tone,
        notes,
        collection: c.slug,
        kind,
        inspired: !!(o.insp || c.slug === 'the-iconic-collection'),
        badge: o.badge || null,
        description: DESC[c.slug](notes.map(lowerNote)),
        variants: makeVariants(),
        defaultVariant: kind === 'attar' ? 'a6' : 'p50',
        order: i,
      });
    });
  });

  /* Sets live outside the six collections */
  FT.discoverySet = {
    id: 'discovery-set',
    slug: 'discovery-set',
    name: 'The Discovery Set',
    tone: '#D6A04E',
    notes: ['Four 8 ml tester sprays', 'A marble-finish gift box', 'Your choice of four scents'],
    collection: null,
    kind: 'gift',
    inspired: false,
    badge: 'Gifting',
    contents: 'Four 8 ml eau de parfum tester sprays',
    packaging: 'Marble-finish box with a window lid',
    description: 'Four 8 ml tester sprays in a marble-finish box — the easiest way to find your signature before you commit to a full bottle. Choose the Noir or the Azure box.',
    variants: [
      { id: 'noir', label: 'Noir marble box · 4 × 8 ml', short: 'Noir box', kind: 'gift', set: 'noir', price: 199 },
      { id: 'azure', label: 'Azure marble box · 4 × 8 ml', short: 'Azure box', kind: 'gift', set: 'azure', price: 199 },
    ],
    defaultVariant: 'noir',
    order: 0,
  };

  FT.attarSet = {
    id: 'attar-set',
    slug: 'attar-set',
    name: 'The Attar Set',
    tone: '#C9993D',
    notes: ['Three attars — 6, 8 & 12 ml', 'Gold dome-cap bottles', 'Your choice of scents'],
    collection: null,
    kind: 'gift',
    inspired: false,
    badge: 'Gifting',
    contents: 'Three attars: 6 ml, 8 ml and 12 ml',
    packaging: 'Gold dome-cap bottles, gift wrapped',
    description: 'All three of our dome-cap attar bottles — 6, 8 and 12 ml — filled with the scents you choose. Concentrated, alcohol-free and made to be worn close.',
    variants: [
      // PRICE TO CONFIRM: set to the sum of the three sizes (199 + 249 + 399) until a set price is given
      { id: 'trio', label: 'Set of 3 · 6, 8 & 12 ml', short: 'set of 3', kind: 'gift', set: 'attar', price: 847 },
    ],
    defaultVariant: 'trio',
    order: 1,
  };

  FT.sets = [FT.discoverySet, FT.attarSet];

  /* ---------- admin settings: products, sets, sales, coupons ---------- */
  const P = S.products || {};
  // brand-new products added in the admin
  Object.keys(P).forEach((id) => {
    const o = P[id];
    if (!o || !o.custom || FT.products.some((p) => p.id === id)) return;
    const col = FT.collections.find((c) => c.slug === o.collection);
    const kind = o.kind || (col && col.kind) || 'attar';
    const notes = (o.notes || []).filter(Boolean);
    FT.products.push({
      id, slug: id, name: o.name || 'New fragrance', tone: o.tone || '#C9993D',
      notes: notes.length ? notes : ['A new signature'], collection: o.collection, kind,
      inspired: !!o.inspired, badge: o.badge || null,
      description: o.description || `${o.name}${notes.length ? ' — ' + notes.join(', ') : ''}.`,
      variants: makeVariants(), defaultVariant: kind === 'attar' ? 'a6' : 'p50', order: 1000,
    });
  });
  // edits to existing products and to the sets
  FT.products.concat(FT.sets).forEach((p) => {
    const o = P[p.id];
    if (!o) return;
    ['name', 'tone', 'collection', 'kind', 'description'].forEach((k) => { if (o[k]) p[k] = o[k]; });
    if (Array.isArray(o.notes) && o.notes.filter(Boolean).length) p.notes = o.notes.filter(Boolean);
    if ('badge' in o) p.badge = o.badge || null;
    if ('inspired' in o) p.inspired = !!o.inspired;
    if (o.prices) p.variants.forEach((v) => { if (+o.prices[v.id] > 0) v.price = +o.prices[v.id]; });
    if (Array.isArray(o.sizes) && o.sizes.length) {
      const keep = p.variants.filter((v) => o.sizes.includes(v.id));
      if (keep.length) p.variants = keep;
      if (!p.variants.some((v) => v.id === p.defaultVariant)) p.defaultVariant = p.variants[0].id;
    }
    p.soldOut = !!o.soldOut;
    p.hidden = p.kind !== 'gift' && !!o.hidden; // the sets are part of the layout; they can't be hidden
  });
  FT.collections = FT.collections.filter((c) => !c.hidden);
  FT.products = FT.products.filter((p) => !p.hidden && FT.collections.some((c) => c.slug === p.collection));

  // sales: a percentage off, for everything or a chosen group, between two dates
  // (timed by the server's clock, which settings.js passes in, so a wrong clock on
  // the customer's device can't show prices the server won't charge)
  const now = +window.FT_CLOCK || Date.now();
  const live = (x) => x && x.active !== false && +x.percent > 0 &&
    (!x.starts || Date.parse(x.starts) <= now) && (!x.ends || Date.parse(x.ends) > now);
  const inScope = (x, p, v) => {
    const t = x.targets || [];
    switch (x.scope) {
      case 'collections': return t.includes(p.collection);
      case 'products': return t.includes(p.id);
      case 'attar': return v.kind === 'attar';
      case 'perfume': return v.kind === 'perfume';
      case 'sets': return p.kind === 'gift';
      default: return true;
    }
  };
  FT.sales = (S.sales || []).filter(live);
  FT.products.concat(FT.sets).forEach((p) => p.variants.forEach((v) => {
    let best = null;
    FT.sales.forEach((x) => { if (inScope(x, p, v) && (!best || +x.percent > +best.percent)) best = x; });
    if (!best) return;
    v.compareAt = v.price;
    v.price = Math.max(1, Math.round(v.price * (1 - best.percent / 100)));
    p.onSale = best.label || `${best.percent}% off`;
  }));

  // coupons: the shop only learns whether any are running (the server checks codes);
  // the server itself loads the full list when it prices an order
  FT.coupons = (S.coupons || []).filter((c) => c && c.code);
  FT.couponsEnabled = !!S.couponsEnabled || FT.coupons.length > 0;
  FT.giftPack = FT.discoverySet; // the set featured in menus and on the home page

  FT.allProducts = FT.products.concat(FT.sets);

  const ALIAS = { 'attar-gift-pack': 'attar-set' }; // old links
  FT.getProduct = (id) => { id = ALIAS[id] || id; return FT.allProducts.find((p) => p.id === id || p.slug === id) || null; };
  FT.getCollection = (slug) => FT.collections.find((c) => c.slug === slug) || null;
  FT.byCollection = (slug) => FT.products.filter((p) => p.collection === slug);
  FT.defaultVariant = (p) => p.variants.find((v) => v.id === p.defaultVariant) || p.variants[0];
  FT.findVariant = (p, id) => p.variants.find((v) => v.id === id) || FT.defaultVariant(p);

  FT.search = (q) => {
    const terms = norm(q).trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return FT.allProducts.filter((p) => {
      const col = FT.getCollection(p.collection);
      const hay = norm([p.name, col ? col.name : 'gift gifting set', p.notes.join(' ')].join(' '));
      return terms.every((t) => hay.includes(t));
    });
  };
})(window.FT = window.FT || {});
