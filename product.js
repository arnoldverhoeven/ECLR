// Productpagina: foto's, keuzes (bv. kleur of formaat), voorraad en in het mandje.
(async function () {
  const id = new URLSearchParams(location.search).get('id');
  const loading = document.getElementById('pd-loading');
  let products = [];
  try { products = await shopzoFetchProducts(); } catch { /* hieronder afgehandeld */ }
  const p = products.find((x) => x.id === id);
  if (!p) {
    loading.innerHTML = 'Dit juweel vonden we niet terug, misschien is het intussen verkocht. <a class="text-link" href="/collectie.html">Bekijk de collectie</a>.';
    return;
  }

  const { model, metal } = modelOf(p);
  const siblings = siblingsOf(p, products);
  const gaItem = { item_id: p.id, item_name: p.name, item_category: p.category || '', price: (p.sale_price_cents ?? p.price_cents) / 100 };
  if (window.eclrTrack) eclrTrack('view_item', { currency: 'EUR', value: gaItem.price, items: [gaItem] });
  document.title = `${p.name} | Handgemaakt juweel | ÉCLR.`;
  const canon = document.getElementById('canonical');
  if (canon) canon.href = `${SITE_URL}/product.html?id=${encodeURIComponent(p.id)}`;
  document.querySelector('meta[name="description"]').setAttribute('content', (p.description || '').slice(0, 155));
  setCanonical(`/product.html?id=${encodeURIComponent(p.id)}`);
  if (!document.querySelector('script[data-product-ld]')) {
    const ldEl = document.createElement('script');
    ldEl.type = 'application/ld+json';
    ldEl.dataset.productLd = '1';
    ldEl.textContent = JSON.stringify(productJsonLd(p));
    document.head.appendChild(ldEl);
  }
  const crumbCat = document.getElementById('pd-crumb-cat');
  crumbCat.textContent = p.category || 'Collectie';
  crumbCat.href = p.category ? categoryUrl(p.category) : '/collectie.html';
  document.getElementById('pd-crumb-name').textContent = model;
  document.getElementById('pd-cat').textContent = p.category || '';
  document.getElementById('pd-name').textContent = model;
  document.getElementById('pd-desc').textContent = p.description || '';
  document.getElementById('pd-price').innerHTML = p.sale_price_cents
    ? `${euro(p.sale_price_cents)}<span class="price-old">${euro(p.price_cents)}</span>`
    : euro(p.price_cents);
  markNav('Collectie');

  /* ---- Metaal: elk metaal is een eigen product in Shopzo, hier één keuze ---- */
  const metalEl = document.getElementById('pd-metal');
  if (metal && (siblings.length > 1 || goldOnRequest(p))) {
    const buttons = siblings.map((x) => {
      const m = modelOf(x).metal;
      const current = x.id === p.id;
      return current
        ? `<span class="opt" aria-current="true" aria-pressed="true">${esc(metalLabel(m))}</span>`
        : `<a class="opt" href="/product.html?id=${encodeURIComponent(x.id)}">${esc(metalLabel(m))} <span class="opt-price">${euro(effectivePrice(x))}</span></a>`;
    }).join('');
    const gold = goldOnRequest(p)
      ? `<a class="opt opt--ask" href="mailto:info@eclrgoudsmid.be?subject=${encodeURIComponent(model + ' in goud')}">Goud <span class="opt-price">op aanvraag</span></a>`
      : '';
    metalEl.innerHTML = `<div class="pd-option" role="group" aria-label="Metaal"><div class="pd-option-head"><strong>Metaal</strong> <span class="chosen">${esc(metalLabel(metal))}</span></div><div class="pd-values">${buttons}${gold}</div></div>`;
  }

  const specs = (p.specs || []).filter((s) => s.label && s.value);
  document.getElementById('pd-specs').innerHTML = specs.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join('');

  /* ---- Foto's ---- */
  const imgEl = document.getElementById('pd-img');
  const thumbsEl = document.getElementById('pd-thumbs');
  let gallery = [];
  function show(i) {
    if (!gallery.length) return;
    const g = gallery[i];
    imgEl.dataset.fallback = '';
    imgEl.dataset.orig = g.url;
    imgEl.src = optImg(g.url, 1100);
    imgEl.alt = g.alt;
    thumbsEl.querySelectorAll('.pd-thumb').forEach((t, k) => t.setAttribute('aria-current', k === i));
  }
  function setGallery(items) {
    const same = items.length === gallery.length && items.every((g, i) => g.url === gallery[i].url);
    if (same) return;
    gallery = items;
    thumbsEl.innerHTML = gallery.length > 1
      ? gallery.map((g, i) => `<button type="button" class="pd-thumb" data-i="${i}" aria-label="Foto ${i + 1}"><img ${imgAttrs(g.url, 180, '')}></button>`).join('')
      : '';
    show(0);
  }
  thumbsEl.addEventListener('click', (e) => { const t = e.target.closest('.pd-thumb'); if (t) show(Number(t.dataset.i)); });

  /* ---- Keuzes ---- */
  const variants = hasVariants(p);
  const options = variants ? p.options : [];
  // Start met de eerste keuze die nog beschikbaar is.
  const selected = options.map(() => null);
  options.forEach((o, i) => { selected[i] = o.values.find((val) => valueAvailable(p, selected, i, val)) || null; });
  const optionsEl = document.getElementById('pd-options');
  const hintEl = document.getElementById('pd-hint');
  const stockEl = document.getElementById('pd-stock');
  const addBtn = document.getElementById('pd-add');

  /* Initiaal: verplicht tekstveld zodra "Met initiaal" gekozen is */
  const INITIAL_RE = /\bmet\s+initia/i;
  const personalEl = document.createElement('div');
  personalEl.className = 'pd-personal';
  personalEl.hidden = true;
  personalEl.innerHTML = `<label for="pd-initials">Welke initiaal of initialen? <span class="req">verplicht</span></label>
    <input id="pd-initials" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Bv. E of E L" aria-required="true">`;
  optionsEl.after(personalEl);
  const initialsEl = personalEl.querySelector('input');
  const wantsInitials = () => variants && selected.some((x) => x && INITIAL_RE.test(x));
  initialsEl.addEventListener('input', () => {
    if (initialsEl.value.trim()) { personalEl.classList.remove('pd-missing'); hintEl.textContent = ''; }
  });

  function renderOptions() {
    optionsEl.innerHTML = options.map((o, i) => {
      const values = o.values.filter((val) => p.variants.some((v) => v.option_values[i] === val));
      const buttons = values.map((val) => {
        const ok = valueAvailable(p, selected.map((x, k) => (k < i ? x : null)), i, val);
        return `<button type="button" class="opt${ok ? '' : ' soldout'}" data-i="${i}" data-v="${esc(val)}" aria-pressed="${selected[i] === val}" aria-label="${esc(val + (ok ? '' : ', uitverkocht'))}">${esc(val)}</button>`;
      }).join('');
      return `<div class="pd-option" role="group" aria-label="${esc(o.name)}">
        <div class="pd-option-head"><strong>${esc(o.name)}</strong>${selected[i] ? ` <span class="chosen">${esc(selected[i])}</span>` : ''}</div>
        <div class="pd-values">${buttons}</div>
      </div>`;
    }).join('');
  }
  function currentVariant() { return variants && selected.every(Boolean) ? findVariant(p, selected) : null; }

  function render() {
    setGallery(variants ? galleryForSelection(p, selected) : galleryItems(p));
    if (variants) renderOptions();
    personalEl.hidden = !wantsInitials();
    if (personalEl.hidden) personalEl.classList.remove('pd-missing');
    const v = currentVariant();
    const stock = variants ? (v ? v.stock : null) : p.stock;
    addBtn.disabled = p.stock <= 0 || stock === 0;
    addBtn.textContent = p.stock <= 0 ? 'Uitverkocht' : stock === 0 ? 'Niet meer beschikbaar in deze keuze' : 'In mijn mandje';
    const unique = isUnique(p);
    if (p.stock <= 0) stockEl.textContent = 'Dit juweel is uitverkocht. Vraag gerust of er nog een gemaakt kan worden.';
    else if (stock === null) stockEl.textContent = `Kies eerst je ${options[selected.findIndex((x) => !x)].name.toLowerCase()}.`;
    else if (stock === 0) stockEl.textContent = 'Deze keuze is uitverkocht. Kies een andere.';
    else if (unique && stock === 1) stockEl.innerHTML = '<span class="low">Uniek stuk:</span> er is er maar één van.';
    else if (stock <= 3) stockEl.innerHTML = `<span class="low">Nog ${stock} beschikbaar.</span>`;
    else stockEl.textContent = 'Met de hand gemaakt in Diest, na je bestelling.';
  }

  optionsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    selected[Number(b.dataset.i)] = b.dataset.v;
    hintEl.textContent = '';
    optionsEl.classList.remove('pd-missing');
    render();
  });

  addBtn.addEventListener('click', async () => {
    if (variants) {
      const missing = options.find((o, i) => !selected[i]);
      if (missing) {
        hintEl.textContent = `Kies eerst je ${missing.name.toLowerCase()}.`;
        optionsEl.classList.add('pd-missing');
        return;
      }
      const v = currentVariant();
      if (!v || v.stock <= 0) return;
      let personal = null;
      if (wantsInitials()) {
        const text = initialsEl.value.replace(/\s+/g, ' ').trim().toUpperCase();
        if (!text) {
          hintEl.textContent = 'Vul de initiaal of initialen in die op je juweel mogen komen.';
          personalEl.classList.add('pd-missing');
          initialsEl.focus();
          return;
        }
        personal = { text, label: p.name };
      }
      addToCart(p.id, 1, v.id, personal);
    } else {
      addToCart(p.id, 1);
    }
    addBtn.disabled = true;
    if (window.eclrTrackThen) await eclrTrackThen('add_to_cart', { currency: 'EUR', value: gaItem.price, items: [Object.assign({ quantity: 1, item_variant: variants ? (currentVariant() || {}).title : undefined }, gaItem)] });
    location.href = '/mandje.html';
  });
  // Terug via de knop 'vorige': knop weer bruikbaar maken.
  window.addEventListener('pageshow', (e) => { if (e.persisted) render(); });

  render();

  /* ---- Ook bekijken: eerst dezelfde categorie ---- */
  const others = groupModels(products).filter((x) => x._model !== model);
  const related = [...others.filter((x) => x.category === p.category), ...others.filter((x) => x.category !== p.category)].slice(0, 4);
  if (related.length) {
    document.getElementById('related-grid').innerHTML = related.map(productCard).join('');
    document.getElementById('related').hidden = false;
  }

  loading.hidden = true;
  document.getElementById('pd-content').hidden = false;
})();
