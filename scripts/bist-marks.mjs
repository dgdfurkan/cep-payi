import sharp from 'sharp';
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import additions from './bist-additions.json' with { type: 'json' };

// Girdi, README'deki BIST arşivinin açıldığı klasör. Portföy veya kullanıcı verisi okunmaz.
const base = process.argv[2] || '.wrangler/bist-source';
const items = {};
async function add(symbol, source) {
  if (!/^[A-Z][A-Z0-9]{1,11}$/.test(symbol) || items[symbol])
    throw Error('Sembolü kontrol et: ' + symbol);
  const image = await sharp(source, { limitInputPixels: 10000000 })
    .resize(80, 80, { fit: 'contain', background: '#ffffff' })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  items[symbol] = image.toString('base64');
}
const logos = join(base, 'logos');
for (const file of readdirSync(logos).sort()) {
  if (!/\.png$/i.test(file)) continue;
  await add(file.slice(0, -4), join(logos, file));
}
const extra = Object.entries(additions);
async function load() {
  while (extra.length) {
    const [symbol, url] = extra.shift();
    if (items[symbol]) continue;
    if (!/^https:\/\/s3-symbol-logo\.tradingview\.com\/[a-z0-9-]+--600\.png$/.test(url))
      throw Error('Kaynak adresi geçersiz.');
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
    if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/'))
      throw Error('Logo alınamadı: ' + symbol);
    await add(symbol, new Uint8Array(await res.arrayBuffer()));
  }
}
await Promise.all([load(), load()]);
if (
  Object.keys(items).length < 600 ||
  !readFileSync(join(base, 'LICENSE'), 'utf8').includes('MIT License')
)
  throw Error('Arşivi kontrol et.');
copyFileSync(join(base, 'LICENSE'), 'web/icons/BIST-LICENSE.txt');
writeFileSync(
  'web/icons/bist.json',
  JSON.stringify(
    Object.fromEntries(Object.entries(items).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    null,
    1,
  ) + '\n',
);
console.log(Object.keys(items).length + ' BIST simgesi hazırlandı.');
