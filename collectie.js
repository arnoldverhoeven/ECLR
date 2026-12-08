// Collectie: filter op categorie (in de URL, zodat links gedeeld kunnen worden) en sorteren.
const params = new URLSearchParams(location.search);
const state = { cat: params.get('categorie') || '', sort: params.get('sorteer') || '' };
let products = [];

const INTRO = {
  Ringen: 'Stacking ringen, statementringen en ringen op maat. Kies je ringmaat, of vraag gerust om raad.',
  Oorbellen: 'Oorbellen met karakter: gehamerd, speels of net heel eenvoudig.',
  Kettingen: 'Hangers in een organische vorm, met of zonder initiaal of gravure.'
};

function effective(p) { return p.sale_price_cents ?? p.price_cents; }

function syncUrl() {
  const q = new URLSearchParams();
  if (state.cat) q.set('categorie', state.cat);
  if (state.sort) q.set('sorteer', state.sort);
  history.replaceState(null, '', q.toString() ? `?${q}` : location.pathname);
}

function renderFilters() {
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))];
  cats.sort((a, b) => {
    const r = (c) => { const i = CATEGORY_ORDER.indexOf(c); return i < 0 ? 99 : i; };
    return r(a) - r(b);
  });
  document.getElementById('filter-cat').innerHTML = ['', ...cats].map((c) =>
    `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${state.cat === c}">${esc(c || 'Alles')}</button>`).join('');
  document.getElementById('sort').value = state.sort;
}

function apply() {
  let list = groupModels(products.filter((p) => !state.cat || p.category === state.cat));
  if (state.sort === 'price-asc') list = [...list].sort((a, b) => effective(a) - effective(b));
  if (state.sort === 'price-desc') list = [...list].sort((a, b) => effective(b) - effective(a));

  const title = state.cat || 'Alle juwelen';
  document.getElementById('shop-title').textContent = title;
  document.getElementById('crumb-current').textContent = state.cat || 'Collectie';
  document.getElementById('shop-intro').textContent = INTRO[state.cat] || 'Handgemaakt in Diest, in zilver en verguld zilver. In goud op aanvraag.';
  document.title = state.cat ? `${title}: handgemaakte juwelen | ÉCLR.` : 'Collectie: handgemaakte ringen, oorbellen en kettingen | ÉCLR.';
  setCanonical(state.cat ? `/collectie.html?categorie=${encodeURIComponent(state.cat)}` : '/collectie.html');
  markNav('Collectie');

  document.getElementById('shop-grid').innerHTML = list.length
    ? list.map(productCard).join('')
    : `<p class="grid-note">Hier staat nog niets online. Op zoek naar iets speciaals? <a class="text-link" href="mailto:info@eclrgoudsmid.be">Stuur een mailtje</a>.</p>`;
  syncUrl();
}

document.getElementById('filters').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  state.cat = b.dataset.cat;
  renderFilters();
  apply();
});
document.getElementById('sort').addEventListener('change', (e) => { state.sort = e.target.value; apply(); });

(async function () {
  try {
    products = await shopzoFetchProducts();
  } catch {
    document.getElementById('shop-grid').innerHTML = '<p class="grid-note">De juwelen konden niet geladen worden. Vernieuw de pagina om het opnieuw te proberen.</p>';
    return;
  }
  renderFilters();
  apply();
})();
