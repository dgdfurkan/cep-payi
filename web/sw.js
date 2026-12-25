const CACHE = 'cep-payi-0.9.1';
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
  '/js/portfolio.js',
  '/js/assetpicker.js',
  '/js/logos.js',
  '/js/tradeform.js',
  '/js/spending.js',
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
  '/js/classify.js',
  '/js/store.js',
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

// Uygulama kabuğundan bağımsız, sınırlı logo önbelleği.
const logoCache = 'cp-symbols-v1';
const logoMaxAge = 7 * 24 * 60 * 60 * 1000;
self.addEventListener('fetch', (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || req.destination !== 'image' || req.mode !== 'cors') return;
  const allowed =
    (url.origin === 'https://logoapi.sh' && /^\/(ticker|crypto)\/[A-Z0-9-]+\.png$/.test(url.pathname)) ||
    (url.origin === 'https://cdn.jsdelivr.net' &&
      (url.pathname === '/npm/cryptocurrency-icons@0.18.1/128/color/xrp.png' ||
        url.pathname.startsWith(
          '/gh/ahmeterenodaci/Istanbul-Stock-Exchange--BIST--including-symbols-and-logos/logos/',
        )));
  if (!allowed) return;
  e.respondWith(
    (async () => {
      const store = await caches.open(logoCache).catch(() => null);
      const hit = await store?.match(req).catch(() => null);
      if (hit && Date.now() - Date.parse(hit.headers.get('date')) < logoMaxAge) return hit;
      const response = await fetch(req).catch(() => null);
      if (!response?.ok) return hit || response || Response.error();
      if (store && response.headers.get('content-type')?.startsWith('image/png')) {
        const copy = response.clone();
        e.waitUntil(
          (async () => {
            await store.put(req, copy);
            const items = await store.keys();
            if (items.length > 180)
              await Promise.all(items.slice(0, 25).map((item) => store.delete(item)));
          })().catch(() => {}),
        );
      }
      return response;
    })(),
  );
});
