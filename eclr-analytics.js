/* ÉCLR. analytics | Google Analytics 4 met Consent Mode v2.
   Er worden geen analytische cookies gezet tot de bezoeker akkoord gaat. */
(function () {
  var GA_ID = 'G-H1JY0F6W3B';
  var CONSENT_KEY = 'eclr_consent_v1';

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  function stored() { try { return localStorage.getItem(CONSENT_KEY); } catch (e) { return null; } }
  function store(v) { try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {} }

  // Standaard geweigerd (EU), toegepast voor de tag laadt.
  gtag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    analytics_storage: stored() === 'granted' ? 'granted' : 'denied',
    wait_for_update: 500
  });
  gtag('set', 'url_passthrough', true);
  gtag('js', new Date());
  gtag('config', GA_ID);

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);

  // Veilige helper voor de winkelscripts (product, mandje).
  window.eclrTrack = function (name, params) {
    try { gtag('event', name, params || {}); } catch (e) {}
  };

  // Zelfde, maar wacht tot Analytics de hit verstuurd heeft (max. 600 ms).
  // Nodig wanneer de pagina meteen daarna wegnavigeert (mandje, Mollie),
  // anders gaat de hit verloren.
  window.eclrTrackThen = function (name, params) {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (!done) { done = true; resolve(); } }
      setTimeout(finish, 600);
      try {
        gtag('event', name, Object.assign({}, params || {}, { transport_type: 'beacon', event_callback: finish }));
      } catch (e) { finish(); }
    });
  };

  function setConsent(granted) {
    store(granted ? 'granted' : 'denied');
    gtag('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied' });
    var b = document.getElementById('eclr-consent');
    if (b) b.remove();
  }

  function banner() {
    if (stored() || document.getElementById('eclr-consent')) return;
    var css = document.createElement('style');
    css.textContent =
      '#eclr-consent{position:fixed;left:16px;right:16px;bottom:16px;z-index:99999;max-width:520px;margin:0 auto;background:#FDFAF8;color:#2B2420;' +
      'border:1px solid #ECDDD6;border-radius:10px;padding:18px 20px;box-shadow:0 12px 40px rgba(43,36,32,.16);font:400 15px/1.55 Lato,system-ui,sans-serif}' +
      '#eclr-consent p{margin:0 0 14px}#eclr-consent .row{display:flex;gap:10px;flex-wrap:wrap}' +
      '#eclr-consent button{font:400 13px Lato,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;border-radius:6px;padding:10px 20px;cursor:pointer;border:1px solid #8A6C00;min-height:42px}' +
      '#eclr-consent .ok{background:#8A6C00;color:#FDFAF8}#eclr-consent .no{background:transparent;color:#6E5600}' +
      '#eclr-consent button:focus-visible{outline:2px solid #D4B5A9;outline-offset:2px}';
    document.head.appendChild(css);
    var d = document.createElement('div');
    d.id = 'eclr-consent';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Cookies');
    d.innerHTML = '<p>Mogen we anoniem bijhouden hoe bezoekers deze website gebruiken? Zo kunnen we ze verbeteren. Geen reclame, we verkopen geen gegevens.</p>' +
      '<div class="row"><button class="ok" type="button">Akkoord</button><button class="no" type="button">Liever niet</button></div>';
    d.querySelector('.ok').onclick = function () { setConsent(true); };
    d.querySelector('.no').onclick = function () { setConsent(false); };
    document.body.appendChild(d);
  }

  // Welke delen van de startpagina worden echt bekeken (1 keer per sectie per bezoek)
  function sections() {
    if (!('IntersectionObserver' in window)) return;
    var seen = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting || seen[e.target.id]) return;
        seen[e.target.id] = 1;
        eclrTrack('section_view', { section: e.target.id });
        io.unobserve(e.target);
      });
    }, { threshold: 0.35 });
    document.querySelectorAll('main section[id], section.section[id]').forEach(function (el) { io.observe(el); });
  }

  function ready() { banner(); sections(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();

  // Klikken op contact: mail, Instagram. Mail over maatwerk of goud telt als aanvraag.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.indexOf('mailto:') === 0) {
      var subj = '';
      try { subj = decodeURIComponent((href.split('subject=')[1] || '').split('&')[0]); } catch (x) {}
      eclrTrack('click_email', { subject: subj || 'algemeen', page: location.pathname });
      if (/op maat/i.test(subj)) eclrTrack('generate_lead', { lead_type: 'maatwerk' });
      else if (/in goud/i.test(subj)) eclrTrack('generate_lead', { lead_type: 'goud', item_name: subj });
    } else if (href.indexOf('instagram.com') !== -1) {
      eclrTrack('click_instagram', { page: location.pathname });
    } else if (href.indexOf('tel:') === 0) {
      eclrTrack('click_phone');
    }
  }, true);
})();
