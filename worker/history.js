import { instrument, certificate, assetKey } from '../web/js/invest.js';
import { now } from '../web/js/domain.js';

// TRY=X verisi yazın 23.00 UTC'de başlar, Londra'da ertesi günün gece yarısıdır.
const fxDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const validSecond = (sec) =>
  Number.isSafeInteger(sec) && sec >= 915148800 && sec <= Date.now() / 1000 + 300;

export function symbolForHistory(asset) {
  const { market, symbol } = instrument(asset?.market, asset?.symbol);
  if (market === 'fx' && symbol === 'USD') return 'TRY=X';
  if (market === 'us') return symbol;
  if (market === 'bist' && !certificate({ market, symbol })) return symbol + '.IS';
  throw Error('Bu varlık için kapanış dizisi yok.');
}
export function dailyPrices(asset, chart, from, to) {
  const data = chart?.result?.[0],
    meta = data?.meta;
  const currency = asset.market === 'us' ? 'USD' : 'TRY';
  const matches =
    meta?.symbol === symbolForHistory(asset) || (asset.market === 'fx' && meta?.symbol === 'USDTRY=X');
  if (
    !matches ||
    meta.currency !== currency ||
    !(asset.market === 'fx'
      ? meta.instrumentType === 'CURRENCY'
      : ['EQUITY', 'ETF'].includes(meta.instrumentType))
  )
    return null;
  const dayOf = (sec) =>
    asset.market === 'fx' ? fxDay.format(sec * 1000) : new Date(sec * 1000).toISOString().slice(0, 10);
  const prices = new Map(),
    closes = data.indicators?.quote?.[0]?.close;
  // Seansın tarihini kullan. ABD kapanışı İstanbul'da ertesi güne taşınabilir.
  for (const [i, second] of (data.timestamp || []).entries()) {
    const price = closes?.[i];
    if (!validSecond(second) || !Number.isFinite(price) || price <= 0 || price > 1e10) continue;
    const date = dayOf(second);
    if (date >= from && date <= to) prices.set(date, Number(price.toFixed(8)));
  }
  const splits = Object.values(data.events?.splits || {})
    .filter((e) => validSecond(e.date))
    .map((e) => dayOf(e.date))
    .filter((d) => d >= from && d <= to);
  return prices.size
    ? { key: assetKey(asset), closes: [...prices].sort((a, b) => (a[0] < b[0] ? -1 : 1)), splits }
    : null;
}
export async function marketHistory(query) {
  const asset = instrument(query?.market, query?.symbol);
  const symbol = symbolForHistory(asset);
  const first = query.year;
  const today = now().date;
  if (!Number.isInteger(first) || first < 2000 || first > Number(today.slice(0, 4)))
    throw Error('Geçersiz yıl.');
  const from = first + '-01-01';
  const start = Date.parse(from + 'T00:00:00Z') / 1000;
  const end = Date.parse(today + 'T00:00:00Z') / 1000 + 86400;
  const url =
    'https://query1.finance.yahoo.com/v8/finance/chart/' +
    symbol +
    '?period1=' +
    start +
    '&period2=' +
    end +
    '&interval=1d&events=splits';
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CepPayi/0.10 (https://dgdfurkan.github.io/cep-payi/)',
      },
      signal: AbortSignal.timeout(9000),
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '400-599': 0 } },
    });
    if (res.ok) return dailyPrices(asset, (await res.json()).chart, from, today);
  } catch {}
  return null;
}
