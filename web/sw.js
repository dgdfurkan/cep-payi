const CACHE = 'cep-payi-0.15.1';
const prefix = self.registration ? new URL(self.registration.scope).pathname.replace(/\/$/, '') : '';
const shell = [
  '/',
  '/app.css',
  '/manifest.webmanifest',
  '/js/boot.js',
  '/js/overview.js',
  '/js/analytics.js',
  '/js/charts.js',
  '/js/app.js',
  '/js/ui.js',
  '/js/controls.js',
  '/js/siri.js',
  '/js/voice.js',
  '/js/icons.js',
  '/js/domain.js',
  '/js/invest.js',
  '/js/coinquotes.js',
  '/js/sessions.js',
  '/js/investplans.js',
  '/js/portfolio.js',
  '/js/allocation.js',
  '/js/returns.js',
  '/js/comparison.js',
  '/js/returnsview.js',
  '/js/assetpicker.js',
  '/js/logos.js',
  '/js/tradeform.js',
  '/js/spending.js',
  '/js/housing.js',
  '/js/contract.js',
  '/icons/sinpas-yts.png',
  '/js/bills.js',
  '/js/billsview.js',
  '/js/photo.js',
  '/js/crop.js',
  '/js/viewer.js',
  '/js/monthly.js',
  '/js/statement.js',
  '/js/scenario.js',
  '/js/billtext.js',
  '/js/parse.js',
  '/js/spoken.js',
  '/js/classify.js',
  '/js/store.js',
  '/js/delivery.js',
  '/js/forms.js',
  '/js/sync.js',
  '/js/plans.js',
  '/js/symbols.js',
  '/js/repeat.js',
  ...[400, 500, 600, 700, 800].map((n) => '/fonts/font-' + n + '.ttf'),
  ...[180, 192, 512].map((n) => '/icons/' + n + '.png'),
].map((path) => prefix + path);
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(shell.map((url) => new Request(url, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('cep-payi-') && k !== CACHE) await caches.delete(k);
      await clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !shell.includes(url.pathname)) return;
  e.respondWith(caches.match(url.pathname, { cacheName: CACHE }).then((hit) => hit || fetch(req)));
});
