import bist from '../web/icons/bist.json' with { type: 'json' };
import { logoSources, logoUrl } from '../web/js/logos.js';
import { assetKey, certificate } from '../web/js/invest.js';
import { raster } from './raster.js';

// PDF içine yalnızca sınırlı boyutta, sabit kaynaklardan gelen raster görüntüler girer.
const limit = 150000;
const recent = new Map();
const week = 7 * 86400000;
function encoded(bytes) {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 4096)
    raw += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(raw);
}
async function thumbnail(url, request, wasm, ms) {
  const response = await request(url, {
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.timeout(ms),
    headers: { Accept: 'image/png' },
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 604800, '400-599': 0 } },
  });
  if (
    !response.ok ||
    response.headers.get('x-logo-fallback') ||
    !/^image\/png\b/i.test(response.headers.get('content-type')) ||
    Number(response.headers.get('content-length')) > limit
  ) {
    await response.body?.cancel();
    return;
  }
  const dest = new Uint8Array(limit);
  let len = 0;
  for await (const chunk of response.body) {
    if (len + chunk.length > limit) return;
    dest.set(chunk, len);
    len += chunk.length;
  }
  const view = new DataView(dest.buffer);
  if (
    len < 40 ||
    view.getUint32(0) !== 0x89504e47 ||
    view.getUint32(4) !== 0x0d0a1a0a ||
    view.getUint32(12) !== 0x49484452
  )
    return;
  const w = view.getUint32(16),
    h = view.getUint32(20);
  if (Math.min(w, h) < 12 || Math.max(w, h) > 1024) return;
  const uri = 'data:image/png;base64,' + encoded(dest.subarray(0, len));
  return raster(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="80" height="80"><image xlink:href="${uri}" x="0" y="0" width="80" height="80" preserveAspectRatio="xMidYMid meet"/></svg>`,
    wasm,
    undefined,
    true,
  );
}
async function remote(url, request, wasm, deadline) {
  const old = recent.get(url);
  if (old?.expires > Date.now()) return old.image;
  for (const source of logoSources(url)) {
    const ms = Math.min(2200, deadline - Date.now());
    if (ms < 1) break;
    try {
      const image = await thumbnail(source, request, wasm, ms);
      if (!image) continue;
      recent.delete(url);
      recent.set(url, { image, expires: Date.now() + week });
      if (recent.size > 128) recent.delete(recent.keys().next().value);
      return image;
    } catch {
      // Bir görsel hatası diğer hisselerin ve PDF'nin teslimini engellemez.
    }
  }
  return old?.image;
}
// Yalnız rapordaki simgeleri göm. Aynı simgeyi tüm sayfalarda ve iki kripto piyasasında paylaş.
export async function reportMarks(doc, rows, wasm, request) {
  const marks = new Map(),
    pending = new Map();
  for (const row of rows) {
    if (certificate(row)) continue;
    const key = assetKey(row);
    if (marks.has(key)) continue;
    const data = row.market === 'bist' && Object.hasOwn(bist, row.symbol) ? bist[row.symbol] : null;
    if (data) {
      try {
        marks.set(key, await doc.embedJpg(data));
        continue;
      } catch {}
    }
    const url = logoUrl(row);
    if (!url || !request) continue;
    if (!pending.has(url)) pending.set(url, new Set());
    pending.get(url).add(key);
  }
  const deadline = Date.now() + 5000;
  // Birden fazla kaynağı olan logolar Telegram'a ayrılan istekleri tüketmesin.
  let remaining = 36;
  const bounded = (url, options) => {
    if (remaining <= 0) throw Error('Görsel istek sınırına ulaşıldı.');
    remaining--;
    return request(url, options);
  };
  const queue = [...pending];
  async function load() {
    while (queue.length) {
      const [url, keys] = queue.shift();
      try {
        const image = await remote(url, bounded, wasm, deadline);
        if (!image) continue;
        const ref = await doc.embedPng(image);
        for (const key of keys) marks.set(key, ref);
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, load));
  return marks;
}
