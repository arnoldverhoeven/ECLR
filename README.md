# ÉCLR. webshop

Webshop voor ÉCLR. (Elien Van Loo, goudsmid in Diest). Statische HTML/CSS/JS op Netlify; juwelen, voorraad en betalingen komen uit Shopzo (`api.shopzo.be`, seller-slug `eclr`).

- `eclr-client.js`: praat met de Shopzo API (producten, winkelinstellingen, afrekenen).
- `index.html`, `collectie.html`, `product.html`, `mandje.html`, `bedankt.html`, `404.html`.
- Productfoto's staan in `img/` (overgenomen van haar Instagram, eerste versie). Nieuwe foto's kan Elien via het Shopzo-dashboard opladen.
- Concept: `noindex` en `robots.txt` blokkeren indexering tot eclrgoudsmid.be live staat.
