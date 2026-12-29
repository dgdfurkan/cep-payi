import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { trade } from '../web/js/invest.js';
import { portfolioData } from '../worker/invest-report.js';
import { reportPdf } from '../worker/pdf.js';

const wasm = readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm'),
  font = readFileSync('web/fonts/font-700.ttf');
const at = Date.parse('2026-12-22T18:25:00+03:00');
const sample = [
  ['bist', 'THYAO', 'Türk Hava Yolları', 65, 265, 324.5, 2.38],
  ['bist', 'ASELS', 'Aselsan Elektronik', 45, 301.4, 328.1, 1.72],
  ['bist', 'TRALT', 'Türk Altın İşletmeleri', 210, 47.35, 44.1, 1.43],
  ['bist', 'TUPRS', 'Türkiye Petrol Rafinerileri', 40, 230, 205.9, -1.18],
  ['bist', 'ALTIN.S1', 'Darphane Altın Sertifikası', 65, 64.19, 73.3, 0.77],
  ['us', 'AAPL', 'Apple', 2.5, 201, 234.9, 1.29, 40],
  ['fx', 'USD', 'ABD Doları', 300, 40, 43.1, 0.17],
  ['gold', 'GRA', 'Gram Altın', 3, 4495, 5100, 0.42],
  ['binance', 'ETH', 'Ethereum', 0.09, 2750, 2920, -1.07, 41],
  ['binancetr', 'BTC', 'Bitcoin', 0.0031, 3125600, 3305900, 2.04],
];
const quotes = { 'binancetr:USDT': { price: 43.18, at: at - 60000, source: 'Örnek Kur' } };
const trades = sample.map(([market, symbol, name, quantity, price, value, dayPct, fx]) => {
  const stamp = at - (market === 'bist' ? 15 : 1) * 60000;
  const openingPrices = { THYAO: 315, ASELS: 325, TRALT: 42.9, TUPRS: 210, 'ALTIN.S1': 73.65 };
  quotes[market + ':' + symbol] = {
    price: value,
    source: 'Örnek Fiyat',
    dayPct,
    at: stamp,
    open: openingPrices[symbol],
  };
  return trade(
    { market, symbol, name, quantity, price, date: '2026-10-05', fee: market === 'bist' ? 2.1 : 0, fx },
    undefined,
    { date: '2026-12-22', time: '18:25' },
  );
});
mkdirSync('output/pdf', { recursive: true });
for (const [key, file] of [
  ['all', 'Portfoy'],
  ['bist-close', 'BIST-Kapanis'],
]) {
  if (process.argv.includes('--session') && key === 'all') continue;
  const report = portfolioData(trades, quotes, key, at);
  report.example = true;
  const bytes = await reportPdf(report, wasm, font, fetch);
  writeFileSync('output/pdf/Cep-Payi-Ornek-' + file + '.pdf', bytes);
  console.log(key, report.rows.length, report.total.value, report.total.gain, bytes.length);
}
