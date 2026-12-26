import { cryptoMarket, certificate } from './invest.js';
const bistArchive =
  'https://cdn.jsdelivr.net/gh/ahmeterenodaci/Istanbul-Stock-Exchange--BIST--including-symbols-and-logos/logos/';
const bistExpanded = 'https://cdn.jsdelivr.net/gh/M-GOK/Bist-Logolar@main/logos/';
const fmp = 'https://images.financialmodelingprep.com/symbol/';
const usLogos = 'https://logoapi.sh/ticker/';
// Önceki sürümlerde kullanılan adres önbellek anahtarı olarak kalır.
export function logoUrl(asset) {
  const { market, symbol } = asset;
  if (!/^[A-Z0-9-]{1,18}$/.test(symbol) || certificate(asset)) return '';
  if (market === 'bist') return bistArchive + symbol + '.png';
  if (market === 'us') return usLogos + symbol + '.png';
  if (cryptoMarket(market) && symbol === 'XRP')
    return 'https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/128/color/xrp.png';
  if (cryptoMarket(market)) return 'https://logoapi.sh/crypto/' + symbol + '.png';
  return '';
}

// Piyasalar arasında aynı sembole sahip farklı şirketleri karıştırma.
export function logoSources(url) {
  const symbol = /\/([A-Z0-9-]{1,18})\.png$/.exec(url)?.[1];
  if (!symbol) return [url];
  if (url.startsWith(bistArchive)) {
    const file = symbol + (symbol === 'DMLKT' ? '.PNG' : '.png');
    return [bistExpanded + file, url, fmp + symbol + '.IS.png'];
  }
  if (url.startsWith(usLogos)) return [url, fmp + symbol + '.png'];
  return [url];
}
const cacheName = 'cp-symbols-v1';
const maxAge = 7 * 86400000;
const active = new Map(),
  recent = new Map(),
  manual = new Map();
const queue = new Set(),
  waiting = new Set();
let observer,
  protectedLogos = new Set();
export function keepLogos(assets) {
  protectedLogos = new Set(assets.map(logoUrl).filter(Boolean));
}
export function retryMissingLogos() {
  for (const [url, entry] of recent) if (!entry.img) recent.delete(url);
}
function show(el, img, animate = false) {
  if (!el.isConnected) return;
  el.classList.remove('logo-loading');
  if (!img || el.querySelector('img')?.src === img.src) return;
  const copy = img.cloneNode(false);
  copy.alt = '';
  if (!animate) copy.style.animation = 'none';
  el.replaceChildren(copy);
  el.classList.add('logo-ready');
}
function showMatches(url, img) {
  for (const el of document.querySelectorAll('.asset-mark[data-logo]'))
    if (el.dataset.logo === url) show(el, img);
}
function remember(url, img, until) {
  const previous = recent.get(url);
  if (previous?.img && previous.img !== img) URL.revokeObjectURL(previous.img.src);
  recent.delete(url);
  recent.set(url, { img, until });
  if (recent.size > 100) {
    const key = [...recent.keys()].find((k) => !active.has(k) && k !== url);
    const entry = recent.get(key);
    if (entry?.img) URL.revokeObjectURL(entry.img.src);
    recent.delete(key);
  }
}
async function decode(blob) {
  if (!blob.size || blob.size > 2 * 1024 * 1024 || !/^image\/(?:png|webp|jpeg|avif)$/i.test(blob.type))
    throw Error();
  const img = new Image();
  img.decoding = 'async';
  img.src = URL.createObjectURL(blob);
  try {
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw Error();
    return img;
  } catch (err) {
    URL.revokeObjectURL(img.src);
    throw err;
  }
}
async function persist(store, url, blob, at) {
  if (!store) return;
  // Yalnızca tarayıcının açabildiği görsel son sağlam kopyanın yerini alır.
  await store.put(
    url,
    new Response(blob, { headers: { 'Content-Type': blob.type, 'X-Cep-Saved': String(at) } }),
  );
  const keys = await store.keys();
  if (keys.length > 180) {
    const discard = keys.filter((k) => k.url !== url && !protectedLogos.has(k.url));
    await Promise.all(discard.slice(0, 25).map((k) => store.delete(k)));
  }
}
// İlk açılışı ağırlaştırma. Sadece kaynakların hiçbirinde bulunamayan BIST simgelerinde kullan.
let backup;
async function packagedLogo(url) {
  if (!url.startsWith(bistArchive)) return;
  const symbol = /\/([A-Z0-9]{1,12})\.png$/.exec(url)?.[1];
  if (!symbol) return;
  backup ??= fetch(new URL('../icons/bist.json', import.meta.url), {
    credentials: 'omit',
    signal: AbortSignal.timeout(5500),
  })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const data = await backup;
  if (!data) {
    backup = null;
    return;
  }
  if (!Object.hasOwn(data, symbol)) return;
  return new Blob([Uint8Array.from(atob(data[symbol]), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
}
async function retrieve(url, force) {
  let store;
  try {
    store = await caches.open(cacheName);
  } catch {}
  let prior = recent.get(url)?.img;
  if (!prior && store) {
    try {
      const hit = await store.match(url, { ignoreVary: true });
      if (hit?.ok) {
        const at = Number(hit.headers.get('X-Cep-Saved')) || Date.parse(hit.headers.get('date')) || 0;
        prior = await decode(await hit.blob());
        remember(url, prior, at + maxAge);
        // Eski sürümde indirilen logolar da bağlantı olmadan kullanılabilir.
        showMatches(url, prior);
        if (!force && Date.now() < at + maxAge) return 'cached';
      }
    } catch {}
  }
  const sources = logoSources(url);
  for (const source of sources) {
    if (navigator.onLine === false) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), sources.length > 1 ? 3200 : 5500);
    try {
      const response = await fetch(source, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        mode: 'cors',
        cache: force ? 'no-store' : 'default',
        priority: 'low',
        signal: controller.signal,
      });
      if (!response.ok || response.headers.get('x-logo-fallback')) continue;
      const blob = await response.blob();
      const img = await decode(blob);
      const at = Date.now();
      remember(url, img, at + maxAge);
      await persist(store, url, blob, at).catch(() => {});
      return 'updated';
    } catch {
      // Süre aşımı ve geçersiz resim de sonraki kaynağa geçer.
    } finally {
      clearTimeout(timer);
    }
  }
  if (!prior) {
    try {
      const blob = await packagedLogo(url);
      if (blob) {
        const img = await decode(blob),
          at = Date.now();
        remember(url, img, at + maxAge);
        await persist(store, url, blob, at).catch(() => {});
        return 'updated';
      }
    } catch {}
  }
  remember(url, prior || null, Date.now() + 120000);
  return prior ? 'kept' : 'missing';
}
function load(url, force = false) {
  if (active.has(url)) return active.get(url);
  const task = retrieve(url, force).finally(() => {
    active.delete(url);
    pump();
  });
  active.set(url, task);
  return task;
}
// Elle yenileme olumsuz yanıtların bekleme süresini de atlar.
export function refreshLogo(asset) {
  const url = logoUrl(asset);
  if (!url) return Promise.resolve(null);
  if (manual.has(url)) return manual.get(url).promise;
  let finish;
  const promise = new Promise((resolve) => {
    finish = resolve;
  });
  manual.set(url, { promise, finish });
  pump();
  return promise;
}
function pump() {
  for (const [url, job] of manual) {
    if (active.size >= 4) break;
    if (active.has(url) || job.started) continue;
    job.started = true;
    load(url, true).then((result) => {
      manual.delete(url);
      showMatches(url, recent.get(url)?.img);
      job.finish(result);
    });
  }
  for (const el of queue) {
    if (active.size >= 4) break;
    queue.delete(el);
    observer?.unobserve(el);
    waiting.delete(el);
    if (!el.isConnected) continue;
    const url = el.dataset.logo,
      cached = recent.get(url);
    if (cached?.until > Date.now()) show(el, cached.img);
    else load(url).then(() => show(el, recent.get(url)?.img, true));
  }
}
// Sadece görünen satırlar. Sıralama ve fiyat isteği, logo yanıtlarını beklemez.
export function logos(root) {
  if (!observer && typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(
      (items) => {
        for (const { target, isIntersecting } of items) {
          if (!waiting.has(target)) continue;
          if (isIntersecting && target.isConnected) queue.add(target);
          else {
            queue.delete(target);
            if (!target.isConnected) {
              observer.unobserve(target);
              waiting.delete(target);
            }
          }
        }
        pump();
      },
      { rootMargin: '56px' },
    );
  }
  for (const el of waiting)
    if (!el.isConnected) {
      observer.unobserve(el);
      waiting.delete(el);
      queue.delete(el);
    }
  for (const el of root.querySelectorAll('.asset-mark.logo-loading[data-logo]')) {
    const cached = recent.get(el.dataset.logo);
    if (cached?.img || cached?.until > Date.now()) show(el, cached.img);
    if (cached?.until > Date.now()) continue;
    if (observer) {
      waiting.add(el);
      observer.observe(el);
    } else queue.add(el);
  }
  pump();
}
