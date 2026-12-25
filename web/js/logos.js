import { cryptoMarket, certificate } from './invest.js';
export function logoUrl(asset) {
  const { market, symbol } = asset;
  if (!/^[A-Z0-9-]{1,18}$/.test(symbol) || certificate(asset)) return '';
  if (market === 'bist')
    return (
      'https://cdn.jsdelivr.net/gh/ahmeterenodaci/Istanbul-Stock-Exchange--BIST--including-symbols-and-logos/logos/' +
      symbol +
      '.png'
    );
  if (market === 'us') return 'https://logoapi.sh/ticker/' + symbol + '.png';
  if (cryptoMarket(market) && symbol === 'XRP')
    return 'https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/128/color/xrp.png';
  if (cryptoMarket(market)) return 'https://logoapi.sh/crypto/' + symbol + '.png';
  return '';
}
const active = new Map(),
  recent = new Map(),
  queue = new Set();
const waiting = new Set();
let observer;
function show(el, img) {
  if (!el.isConnected) return;
  el.classList.remove('logo-loading');
  if (!img) return;
  const copy = img.cloneNode(false);
  copy.alt = '';
  el.replaceChildren(copy);
  el.classList.add('logo-ready');
}
function load(url) {
  if (active.has(url)) return active.get(url);
  const job = new Promise((resolve) => {
    const img = new Image();
    const done = (ok) => {
      clearTimeout(timer);
      img.onload = img.onerror = null;
      const result = ok ? img : null;
      if (recent.size >= 100) recent.delete(recent.keys().next().value);
      recent.set(url, { img: result, until: Date.now() + (ok ? 3600000 : 120000) });
      resolve(result);
    };
    const timer = setTimeout(() => {
      done(false);
      img.removeAttribute('src');
    }, 5500);
    img.decoding = 'async';
    img.fetchPriority = 'low';
    img.referrerPolicy = 'no-referrer';
    img.crossOrigin = 'anonymous';
    img.onload = () => done(!!img.naturalWidth);
    img.onerror = () => done(false);
    img.src = url;
  }).finally(() => {
    active.delete(url);
    pump();
  });
  active.set(url, job);
  return job;
}
function pump() {
  for (const el of queue) {
    if (active.size >= 4) break;
    queue.delete(el);
    observer?.unobserve(el);
    waiting.delete(el);
    if (!el.isConnected) continue;
    const url = el.dataset.logo,
      cached = recent.get(url);
    if (cached?.until > Date.now()) show(el, cached.img);
    else load(url).then((img) => show(el, img));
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
    if (cached?.until > Date.now()) {
      show(el, cached.img);
      continue;
    }
    if (observer) {
      waiting.add(el);
      observer.observe(el);
    } else queue.add(el);
  }
  pump();
}
