// Liste değiştiğinde çalıştır. Kaynaklar yanıt vermezse eldeki dosya korunur.
import { writeFile } from 'node:fs/promises';
import { listings } from '../worker/listings.js';

const output = {};
for (const market of ['binance', 'binancetr']) {
  const { rows } = await listings(market);
  const symbols = rows.map(([symbol]) => symbol).sort();
  if (
    symbols.length < 100 ||
    !['BTC', 'ETH'].every((s) => symbols.includes(s)) ||
    (market === 'binancetr' && !symbols.includes('USDT'))
  )
    throw Error(market + ' için liste eksik.');
  output[market] = symbols.join(' ');
}
await writeFile(
  new URL('../worker/coins.json', import.meta.url),
  JSON.stringify({ asOf: new Date().toISOString().slice(0, 10), ...output }, null, 2) + '\n',
);
console.log(
  Object.keys(output)
    .map((m) => m + ' ' + output[m].split(' ').length)
    .join(' · '),
);
