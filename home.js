// Startpagina: de juwelen die nu online staan (uitgelichte eerst).
(async function () {
  const grid = document.getElementById('home-products');
  let products = [];
  try {
    products = await shopzoFetchProducts();
  } catch {
    grid.innerHTML = '<p class="grid-note">De juwelen konden niet geladen worden. Vernieuw de pagina om het opnieuw te proberen.</p>';
    return;
  }
  grid.innerHTML = products.length
    ? groupModels(products).slice(0, 6).map(productCard).join('')
    : '<p class="grid-note">Binnenkort staan hier de eerste juwelen.</p>';
})();
