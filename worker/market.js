import { assetKey, assetName, instrument, positions, totals } from '../web/js/invest.js';
import { money, now, validDate } from '../web/js/domain.js';
import { sessions } from '../web/js/sessions.js';

const positive = (n) => Number.isFinite(n) && n > 0;
async function read(url, ttl) {
  return fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'CepPayi/0.8 (https://dgdfurkan.github.io/cep-payi/)',
    },
    signal: AbortSignal.timeout(6500),
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '400-599': 0 } },
  })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
}
async function stock(asset, at) {
  const us = asset.market === 'us',
    ticker = asset.symbol + (us ? '' : '.IS'),
    historic = !!at;
  const intraday = historic && Date.now() - at < 58 * 86400000;
  const start = historic ? Math.floor(Date.parse(now(at).date + 'T00:00:00+03:00') / 1000) : 0;
  const query = historic
    ? 'period1=' + start + '&period2=' + (start + 86400) + '&interval=' + (intraday ? '5m' : '1d')
    : 'interval=1d&range=1mo';
  const data = await read(
    'https://query1.finance.yahoo.com/v8/finance/chart/' + ticker + '?' + query,
    historic ? 600 : 60,
  );
  const result = data?.chart?.result?.[0],
    meta = result?.meta;
  if (
    meta?.symbol !== ticker ||
    meta.currency !== (us ? 'USD' : 'TRY') ||
    !['EQUITY', 'ETF'].includes(meta.instrumentType)
  )
    return;
  if (!historic)
    return {
      price: meta.regularMarketPrice,
      at: meta.regularMarketTime * 1000,
      source: 'Yahoo Finance',
    };
  const points = result.timestamp || [],
    quotes = result.indicators?.quote?.[0];
  for (let i = points.length - 1; i >= 0; i--) {
    const stamp = points[i] * 1000;
    if (now(stamp).date !== now(at).date || (intraday && stamp > at)) continue;
    const price = intraday ? quotes?.open?.[i] : quotes?.close?.[i];
    if (positive(price))
      return {
        price: Number(price.toFixed(4)),
        at: stamp,
        source: intraday ? 'Yahoo Finance · 5 dk. açılışı' : 'Yahoo Finance · Günlük kapanış',
        daily: !intraday,
      };
  }
}
async function indicative(symbol, at) {
  const day = at ? now(at).date : 'latest';
  const data = await read(
    'https://api.frankfurter.dev/v1/' + day + '?base=' + symbol + '&symbols=TRY',
    3600,
  );
  if (data?.base !== symbol || !validDate(data.date) || (at && data.date > day)) return;
  return {
    price: data.rates?.TRY,
    at: Date.parse(data.date + 'T00:00:00+03:00'),
    source: 'Frankfurter · Günlük kur',
    daily: true,
  };
}
function metalOrRate(rates, symbol) {
  const value = rates?.data?.[symbol],
    stamp = rates?.meta?.updated_at;
  if (!value || !stamp || rates.meta.base !== 'TRY') return;
  return {
    price: value.buying,
    ask: positive(value.selling) ? value.selling : undefined,
    at: Date.parse(stamp.replace(' ', 'T') + '+03:00'),
    source: 'Trunçgil Finans',
  };
}
// Sunucuya yalnızca tür, sembol ve isteğe bağlı referans zamanı gelir.
export async function pricesFor({ assets, at }, max = 12) {
  if (!Array.isArray(assets) || !assets.length || assets.length > max)
    throw Error('Varlık listesini kontrol et.');
  if (at != null && (!Number.isSafeInteger(at) || at < 946674000000 || at > Date.now() + 60000))
    throw Error('İşlem zamanını kontrol et.');
  const requests = new Map();
  for (const row of assets) {
    const item = instrument(row?.market, row?.symbol);
    requests.set(assetKey(item), item);
  }
  if (at && requests.size > 2) throw Error('Tek bir işlem tarihi seç.');
  let rates;
  const prices = {};
  await Promise.allSettled(
    [...requests].map(async ([key, item]) => {
      const { market, symbol } = item;
      let q;
      if (market === 'bist' || market === 'us') q = await stock(item, at);
      else {
        if (!at && symbol !== 'JPY') {
          rates ??= read('https://finans.truncgil.com/api/v1/rates', 60);
          q = metalOrRate(await rates, symbol);
        }
        if (!positive(q?.price) && market === 'fx') q = await indicative(symbol, at);
      }
      if (positive(q?.price) && Number.isSafeInteger(q.at) && q.at > 0 && q.at < Date.now() + 300000)
        prices[key] = q;
    }),
  );
  return { prices };
}
const signed = (n) => (n > 0 ? '+' : '') + money(n);
export async function sessionSummary(state, key) {
  const market = key.split('-')[0];
  const holdings = positions(state.investments).filter(
    (a) => a.quantity && (market === 'all' || a.market === market),
  );
  if (!holdings.length) return { text: 'Bu piyasada açık pozisyonun yok.' };
  const title = sessions[key] || 'Portföy Özeti';
  const assets = holdings.slice(0, 36);
  if (assets.some((a) => a.market === 'us')) assets.push({ market: 'fx', symbol: 'USD' });
  const { prices } = await pricesFor({ assets }, 37);
  const list = positions(state.investments, prices).filter(
    (a) => a.quantity && (market === 'all' || a.market === market),
  );
  const t = totals(list),
    lines = ['<b>' + title + '</b>'];
  const percent = (n) =>
    n == null
      ? ''
      : ' (' +
        (n < 0 ? '-' : '') +
        '%' +
        Math.abs(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) +
        ')';
  if (t.priced)
    lines.push(
      (t.missing ? 'Fiyatı Bulunanlar' : 'Piyasa Değeri') + ' · ' + money(t.value),
      'Maliyet · ' + money(t.cost),
      'Kâr / Zarar · ' + signed(t.gain) + percent(t.pct),
    );
  if (t.missing)
    lines.push(t.missing + ' varlık için fiyat veya kur alınamadı. Bu varlıklar toplama katılmadı.');
  for (const r of list.slice(0, 24)) {
    const stamp = r.q && now(r.q.at);
    lines.push(
      assetName(r) +
        ' · ' +
        (r.value == null
          ? 'Fiyat eksik'
          : money(r.value) +
            ' · ' +
            signed(r.gain) +
            percent(r.pct) +
            ' · ' +
            stamp.date.split('-').reverse().join('.') +
            ' ' +
            (r.q.daily ? '' : stamp.time)),
    );
  }
  if (list.length > 24) lines.push('Tüm varlıklar için Cep Payı’nı aç.');
  if (prices['fx:USD'])
    lines.push(
      'USD/TL · ' + prices['fx:USD'].price.toLocaleString('tr-TR', { maximumFractionDigits: 6 }),
    );
  lines.push('Son alınabilen fiyatlar gecikmeli olabilir. Saatler İstanbul saatidir.');
  return { text: lines.join('\n') };
}
