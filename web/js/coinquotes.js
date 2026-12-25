import { markets, cryptoMarket, assetKey } from './invest.js';

async function publicData(url, refresh = false) {
  const response = await fetch(url, {
    credentials: 'omit',
    cache: refresh ? 'no-store' : 'default',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout?.(4500),
  });
  if (response.ok) return response.json();
}
export async function coinQuote({ market, symbol }, at, read = publicData) {
  if (!cryptoMarket(market) || !/^[A-Z0-9]{1,18}$/.test(symbol)) return;
  const tr = market === 'binancetr',
    pair = symbol + (tr ? 'TRY' : 'USDT');
  const start = at ? Math.floor(at / 60000) * 60000 : 0;
  const path = tr
    ? 'https://api.binance.me/api/v1/klines'
    : 'https://data-api.binance.vision/api/v3/klines';
  const bars = await read(
    path +
      '?symbol=' +
      pair +
      '&interval=1m&limit=1' +
      (at ? '&startTime=' + start + '&endTime=' + (start + 59999) : ''),
    at ? 3600 : 25,
  );
  const row = bars?.[0];
  if (!Array.isArray(row) || !Number.isSafeInteger(row[0]) || (at && row[0] !== start)) return;
  const price = Number(row[at ? 1 : 4]);
  if (!Number.isFinite(price) || price <= 0 || row[0] <= 0 || row[0] > Date.now() + 60000) return;
  return {
    price,
    at: row[0],
    source: markets[market] + (at ? ' · Dakika açılışı' : ' · Spot'),
  };
}

// Bazı ağlarda fiyat servislerinden yalnız biri erişilebilir. Cihazda yalnız eksikleri sorgula.
export async function supplementQuotes(assets, at, prices, refresh = false) {
  const pending = assets.filter(
    (a) => cryptoMarket(a.market) && (!prices[assetKey(a)] || prices[assetKey(a)].indicative),
  );
  async function run() {
    while (pending.length) {
      const asset = pending.shift();
      const q = await coinQuote(asset, at, (url) => publicData(url, refresh)).catch(() => null);
      if (q && (at || q.at > Date.now() - 3600000)) prices[assetKey(asset)] = q;
    }
  }
  await Promise.all(Array.from({ length: Math.min(pending.length, 4) }, run));
  return { prices };
}
