/* ÉCLR. webshop: praat met de Shopzo API (api.shopzo.be). */

const SHOPZO_API_BASE = 'https://api.shopzo.be';
const SHOPZO_SELLER = 'eclr';
const CART_KEY = `shopzo_cart_${SHOPZO_SELLER}`;
const PRODUCTS_CACHE_KEY = `shopzo_products_cache_${SHOPZO_SELLER}`;
const PRODUCTS_CACHE_TTL_MS = 5 * 60 * 1000;

// Contact (ook gebruikt als het online betalen nog niet actief is).
const CONTACT = {
  email: 'info@eclrgoudsmid.be',
  instagram: 'https://www.instagram.com/eclr.goudsmid/'
};

// Volgorde van de categorieën in menu, filters en "Wat ik maak".
const CATEGORY_ORDER = ['Ringen', 'Oorbellen', 'Kettingen'];
function categoryUrl(cat) { return `/collectie.html?categorie=${encodeURIComponent(cat)}`; }

/* ---------- Winkelinstellingen (verzendkost, afhalen) uit het Shopzo-dashboard ---------- */
let SHOPZO_STORE = {
  checkout_enabled: false,
  shipping_fee_cents: 495,
  free_shipping_threshold_cents: 7500,
  pickup_enabled: true,
  pickup_instructions: null,
  ships_to_countries: ['BE'],
  country_names: { BE: 'België' }
};
let _storePromise = null;
function shopzoFetchStore() {
  if (_storePromise) return _storePromise;
  _storePromise = fetch(`${SHOPZO_API_BASE}/store?seller=${SHOPZO_SELLER}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d && d.store) SHOPZO_STORE = { ...SHOPZO_STORE, ...d.store }; return SHOPZO_STORE; })
    .catch(() => SHOPZO_STORE);
  return _storePromise;
}
function shippingCents(subtotal, method) {
  if (method === 'pickup') return 0;
  const t = SHOPZO_STORE.free_shipping_threshold_cents;
  if (t !== null && t !== undefined && subtotal >= t) return 0;
  return SHOPZO_STORE.shipping_fee_cents ?? 495;
}
function shippingText() {
  const fee = euro(SHOPZO_STORE.shipping_fee_cents ?? 495);
  const t = SHOPZO_STORE.free_shipping_threshold_cents;
  return t ? `${fee}, gratis vanaf ${euro(t)}` : fee;
}

/* ---------- Opslag (afgeschermd: privévensters kunnen fouten geven) ---------- */
function readJSON(store, key, fallback) { try { return JSON.parse(store.getItem(key)) ?? fallback; } catch { return fallback; } }
function writeJSON(store, key, value) { try { store.setItem(key, JSON.stringify(value)); } catch { /* niet bewaard */ } }

/* ---------- Mandje (een lijn = product, of product + variant) ---------- */
function getCart() { return readJSON(localStorage, CART_KEY, []); }
function saveCart(cart) { writeJSON(localStorage, CART_KEY, cart); renderCounts(); }
function lineKey(l) {
  const base = l.variant_id ? `${l.product_id}|${l.variant_id}` : String(l.product_id);
  return l.personalization ? `${base}|i:${l.personalization}` : base;
}
// personal = { text, label } voor juwelen met initiaal; andere initialen = aparte lijn.
function addToCart(productId, quantity, variantId, personal) {
  const cart = getCart();
  const item = variantId ? { product_id: productId, variant_id: variantId, quantity } : { product_id: productId, quantity };
  if (personal && personal.text) { item.personalization = personal.text; item.personal_label = personal.label || ''; }
  const line = cart.find((l) => lineKey(l) === lineKey(item));
  if (line) line.quantity += quantity;
  else cart.push(item);
  saveCart(cart);
}
// Initialen bovenaan de opmerking, zodat Elien ze in de bestelling ziet.
function personalizationNote(cart) {
  const parts = cart.filter((l) => l.personalization)
    .map((l) => `${l.personal_label || 'Juweel'}${l.quantity > 1 ? ` (${l.quantity}x)` : ''}: ${l.personalization}`);
  return parts.length ? `Initialen | ${parts.join(' | ')}` : '';
}
function setLineQuantity(key, quantity) {
  let cart = getCart();
  if (quantity < 1) cart = cart.filter((l) => lineKey(l) !== key);
  else { const l = cart.find((x) => lineKey(x) === key); if (l) l.quantity = quantity; }
  saveCart(cart);
}
function renderCounts() {
  const n = getCart().reduce((s, l) => s + l.quantity, 0);
  document.querySelectorAll('[data-count="bag"]').forEach((el) => { el.textContent = n; el.style.display = n ? 'inline-flex' : 'none'; });
}

/* ---------- API ---------- */
let _productsPromise = null;
async function shopzoFetchProducts() {
  const cached = readJSON(sessionStorage, PRODUCTS_CACHE_KEY, null);
  if (cached && Date.now() - cached.t < PRODUCTS_CACHE_TTL_MS) return cached.products;
  if (_productsPromise) return _productsPromise;
  _productsPromise = fetch(`${SHOPZO_API_BASE}/products?seller=${SHOPZO_SELLER}`)
    .then((r) => { if (!r.ok) throw new Error('De producten konden niet geladen worden.'); return r.json(); })
    .then((d) => { writeJSON(sessionStorage, PRODUCTS_CACHE_KEY, { products: d.products, t: Date.now() }); return d.products; })
    .finally(() => { _productsPromise = null; });
  return _productsPromise;
}

async function shopzoCheckout(details) {
  const cart = getCart();
  if (!cart.length) throw new Error('Je mandje is leeg.');
  const shipping = details.method === 'pickup'
    ? { method: 'pickup' }
    : { method: 'ship', address: details.address };
  const res = await fetch(`${SHOPZO_API_BASE}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      seller: SHOPZO_SELLER,
      customer: { name: details.name, email: details.email, phone: details.phone },
      shipping,
      note: [personalizationNote(cart), details.note].filter(Boolean).join('\n').slice(0, 500) || null,
      locale: 'nl',
      items: cart.map((l) => (l.variant_id
        ? { product_id: l.product_id, variant_id: l.variant_id, quantity: l.quantity }
        : { product_id: l.product_id, quantity: l.quantity })),
      redirect_url: new URL(`/bedankt.html?methode=${details.method}`, window.location.origin).href
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error || '';
    if (/mollie/i.test(msg)) throw new Error('Online betalen is nog niet geactiveerd. Je mandje blijft bewaard; stuur Elien gerust een berichtje.');
    if (/stock/i.test(msg)) throw new Error('Een van de stukken in je mandje is intussen niet meer (genoeg) beschikbaar. Pas je mandje aan en probeer opnieuw.');
    if (/pickup/i.test(msg)) throw new Error('Afhalen is op dit moment niet mogelijk. Kies voor verzending.');
    throw new Error(msg || 'Afrekenen lukte niet. Probeer het zo meteen opnieuw.');
  }
  return data;
}

/* ---------- Producthulpjes ---------- */
function hasVariants(p) { return Array.isArray(p.variants) && p.variants.length > 0; }
function findVariant(p, values) { return p.variants.find((v) => v.option_values.every((x, i) => x === values[i])) || null; }
function valueAvailable(p, selected, idx, value) {
  return p.variants.some((v) => v.stock > 0 && v.option_values[idx] === value &&
    v.option_values.every((x, i) => i === idx || !selected[i] || selected[i] === x));
}
function galleryItems(p) {
  const alts = p.image_alts || [];
  const seen = new Set();
  return [p.image_url, ...(p.images || [])].map((url, i) => ({ url, alt: (alts[i] || '').trim() || p.name }))
    .filter((g) => g.url && !seen.has(g.url) && seen.add(g.url));
}
function galleryForSelection(p, selected) {
  const all = galleryItems(p);
  const opts = p.options || [];
  for (let i = 0; i < opts.length; i++) {
    const urls = opts[i] && opts[i].images && opts[i].images[selected[i]];
    if (Array.isArray(urls) && urls.length) return urls.map((u) => all.find((g) => g.url === u) || { url: u, alt: p.name });
  }
  return all;
}
function isUnique(p) { return (p.tags || []).includes('uniek') || (p.specs || []).some((s) => /^uniek/i.test(s.label)); }
function sortByCategory(list) {
  const rank = (c) => { const i = CATEGORY_ORDER.indexOf(c); return i < 0 ? 99 : i; };
  return [...list].sort((a, b) => rank(a.category) - rank(b.category));
}

/* ---------- Foto's: verkleind via de image-CDN van Netlify, origineel als reserve ---------- */
const OWN_HOSTS = ['https://eclrgoudsmid.be/', 'https://www.eclrgoudsmid.be/', 'https://eclrgoudsmid.netlify.app/'];
const SITE_URL = 'https://eclrgoudsmid.netlify.app';
function optImg(url, width) {
  if (!url) return url;
  let path = null;
  const own = OWN_HOSTS.find((h) => url.startsWith(h));
  if (own) path = url.slice(own.length - 1);
  else if (url.indexOf('/storage/v1/object/public/product-images/') !== -1) path = url;
  if (!path || location.hostname === 'localhost' || location.protocol === 'file:') return url;
  return `/.netlify/images?url=${encodeURIComponent(path)}&w=${width}&fm=webp&q=80`;
}
function imgAttrs(url, width, alt) {
  const src = optImg(url, width);
  return `src="${esc(src)}"${src !== url ? ` data-orig="${esc(url)}"` : ''} alt="${esc(alt || '')}" loading="lazy" decoding="async"`;
}
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.dataset.orig && !t.dataset.fallback) { t.dataset.fallback = '1'; t.src = t.dataset.orig; }
}, true);

/* ---------- Opmaak ---------- */
function esc(s) { const d = document.createElement('div'); d.textContent = s ?? ''; return d.innerHTML.replace(/"/g, '&quot;'); }
function euro(cents) { return (cents / 100).toLocaleString('nl-BE', { style: 'currency', currency: 'EUR' }); }
function priceHtml(p) {
  return p.sale_price_cents
    ? `<span class="price">${euro(p.sale_price_cents)}<span class="price-old">${euro(p.price_cents)}</span></span>`
    : `<span class="price">${euro(p.price_cents)}</span>`;
}
/* ---------- Eén juweel in meerdere metalen ----------
   Shopzo kent (nog) geen prijs per variant. Daarom staat elk metaal als apart product in Shopzo,
   met de naam "<model> in zilver" / "<model> in verguld zilver". De site toont ze als één juweel
   met een keuze voor het metaal. */
const METAL_RE = /\s+in\s+(verguld zilver|zilver|goud)$/i;
const METAL_ORDER = ['zilver', 'verguld zilver', 'goud'];
function modelOf(p) {
  const m = (p.name || '').match(METAL_RE);
  return m ? { model: p.name.replace(METAL_RE, ''), metal: m[1].toLowerCase() } : { model: p.name, metal: null };
}
function metalLabel(metal) { return metal ? metal.charAt(0).toUpperCase() + metal.slice(1) : ''; }
function effectivePrice(p) { return p.sale_price_cents ?? p.price_cents; }
function siblingsOf(p, products) {
  const { model } = modelOf(p);
  return products.filter((x) => modelOf(x).model === model)
    .sort((a, b) => METAL_ORDER.indexOf(modelOf(a).metal) - METAL_ORDER.indexOf(modelOf(b).metal));
}
function goldOnRequest(p) { return (p.specs || []).some((s) => /^in goud$/i.test(s.label)); }
/* Eén kaart per model (het goedkoopste metaal vooraan), in de volgorde van Shopzo. */
function groupModels(products) {
  const seen = new Map();
  products.forEach((p) => {
    const { model } = modelOf(p);
    if (!seen.has(model)) seen.set(model, []);
    seen.get(model).push(p);
  });
  return [...seen.entries()].map(([model, list]) => {
    const sorted = [...list].sort((a, b) => METAL_ORDER.indexOf(modelOf(a).metal) - METAL_ORDER.indexOf(modelOf(b).metal));
    const rep = sorted.find((x) => x.stock > 0) || sorted[0];
    return { ...rep, _model: model, _siblings: sorted };
  });
}

function productCard(p) {
  const sibs = p._siblings && p._siblings.length > 1 ? p._siblings : null;
  const anyInStock = sibs ? sibs.some((x) => x.stock > 0) : p.stock > 0;
  let tag = '';
  if (!anyInStock) tag = '<span class="card-tag card-tag--out">Uitverkocht</span>';
  else if (p.sale_price_cents) tag = '<span class="card-tag">Promo</span>';
  else if (isUnique(p)) tag = '<span class="card-tag card-tag--unique">Uniek stuk</span>';
  const opt = (p.options || [])[0];
  let optText = '';
  if (sibs) optText = sibs.map((x) => modelOf(x).metal).filter(Boolean).map(metalLabel).join(' of ').replace('Verguld zilver', 'verguld');
  else if (opt && opt.values.length > 1) optText = /maat/i.test(opt.name) ? 'In jouw maat' : `${opt.values.length} keuzes`;
  const name = p._model || p.name;
  const price = sibs
    ? `<span class="price">vanaf ${euro(Math.min(...sibs.map(effectivePrice)))}</span>`
    : priceHtml(p);
  return `
    <a class="card" href="/product.html?id=${encodeURIComponent(p.id)}">
      <div class="card-photo">
        <img ${imgAttrs(p.image_url, 640, (p.image_alts || [])[0] || name)}>
        ${galleryItems(p)[1] ? `<img class="card-alt" ${imgAttrs(galleryItems(p)[1].url, 640, '')}>` : ''}
        ${tag}
      </div>
      <div class="card-body">
        ${p.category ? `<div class="card-cat">${esc(p.category)}</div>` : ''}
        <div class="card-name">${esc(name)}</div>
        <div class="card-meta">${price}${optText ? `<span class="card-opts">${esc(optText)}</span>` : ''}</div>
      </div>
    </a>`;
}

/* Actief menu-item markeren. */
function markNav(name) {
  document.querySelectorAll('.main-nav a').forEach((a) => {
    if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

/* SEO: canonical en og:url bijwerken voor pagina's die met parameters werken. */
function setCanonical(pathAndQuery) {
  const href = SITE_URL + pathAndQuery;
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
  link.href = href;
  const og = document.querySelector('meta[property="og:url"]');
  if (og) og.setAttribute('content', href);
}

/* Velden met data-ship vullen met de actuele verzendkost uit het dashboard. */
async function fillShippingTexts() {
  await shopzoFetchStore();
  document.querySelectorAll('[data-ship]').forEach((el) => { el.textContent = shippingText(); });
}

document.addEventListener('DOMContentLoaded', () => { renderCounts(); fillShippingTexts(); });

/* Product-gegevens voor Google (schema.org/Product). Ook gebruikt door de edge function. */
function productJsonLd(p) {
  const url = `${SITE_URL}/product.html?id=${encodeURIComponent(p.id)}`;
  const price = ((p.sale_price_cents ?? p.price_cents) / 100).toFixed(2);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description || undefined,
    image: galleryItems(p).map((g) => g.url),
    category: p.category || undefined,
    brand: { '@type': 'Brand', name: 'ÉCLR.' },
    url,
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'EUR',
      price,
      availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: 'ÉCLR.' }
    }
  };
}

/* ---------- Rustig inladen bij het scrollen: tekst en foto's verschijnen deel per deel ----------
   Wat al in beeld staat bij het laden, blijft meteen zichtbaar; de rest schuift zacht in beeld. */
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const SELECTOR = [
    '.usps > div', '.section-head > *', '.card', '.custom-photos figure', '.custom > div:last-child > *', '.steps li',
    '.about-photo', '.about-text > *', '.name > div > *', '.name-points > div', '.name-photo', '.ig-strip a',
    '.contact > div > *', '.contact-list li', '.page-head > *', '.filters', '.pd-gallery', '.pd-info > *',
    '.thanks > *', '.footer-grid > div', '.center'
  ].join(',');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  function prepare(el) {
    if (el.dataset.reveal) return;
    el.dataset.reveal = '1';
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.9 && r.bottom > 0 && document.readyState !== 'complete' && !el.classList.contains('card')) return; // al in beeld bij het laden
    // kleine vertraging voor elementen naast elkaar (bv. een rij productkaarten)
    const siblings = el.parentElement ? [...el.parentElement.children].filter((c) => c.dataset.reveal) : [];
    el.style.setProperty('--reveal-delay', `${Math.min(siblings.indexOf(el), 4) * 90}ms`);
    el.classList.add('reveal');
    io.observe(el);
  }
  function scan(root) { (root.querySelectorAll ? root.querySelectorAll(SELECTOR) : []).forEach(prepare); }

  // Vangnet: wat al voorbij gescrold is (snel scrollen, of een sprong via het menu) verschijnt ook.
  let ticking = false;
  function sweep() {
    ticking = false;
    const limit = window.innerHeight * 0.95;
    document.querySelectorAll('.reveal:not(.is-in)').forEach((el) => {
      if (el.getBoundingClientRect().top < limit) { el.classList.add('is-in'); io.unobserve(el); }
    });
  }
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(sweep); } }, { passive: true });

  function start() {
    document.documentElement.classList.add('reveal-on');
    scan(document);
    new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      if (n.matches && n.matches(SELECTOR)) prepare(n);
      scan(n);
    }))).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
