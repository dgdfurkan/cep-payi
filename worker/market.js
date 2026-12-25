import {
  certificate,
  cryptoMarket,
  markets,
  withRates,
  assetKey,
  assetName,
  instrument,
  positions,
  totals,
} from '../web/js/invest.js';
import { money, now, validDate } from '../web/js/domain.js';
import { coinQuote } from '../web/js/coinquotes.js';
import { sessions } from '../web/js/sessions.js';

const positive = (n) => Number.isFinite(n) && n > 0;
async function read(url, ttl, refresh = false) {
  return fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'CepPayi/0.9 (https://dgdfurkan.github.io/cep-payi/)',
    },
    signal: AbortSignal.timeout(6500),
    ...(refresh
      ? { cache: 'no-store' }
      : { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '400-599': 0 } } }),
  })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
}
// Sertifika ayrı bir enstrümandır. Gram altın fiyatından türetilmez.
export function certificateQuote(html) {
  if (!/<h1[^>]*>[^<]*\bALTINS1\b[^<]*<\/h1>/i.test(html)) return;
  const card = html.match(
    /class="[^"]*\bunit-price\b[^"]*">([\s\S]{1,650}?)Son:\s*(\d{1,2})\s+(\p{L}+)\s+(\d{4})\s+(\d\d:\d\d)/u,
  );
  if (!card) return;
  const value = card[1].replace(/<[^>]*>/g, '').trim();
  if (!/^\d+(?:\.\d{3})*,\d{2}$/.test(value)) return;
  const month =
    [
      'Ocak',
      'Şubat',
      'Mart',
      'Nisan',
      'Mayıs',
      'Haziran',
      'Temmuz',
      'Ağustos',
      'Eylül',
      'Ekim',
      'Kasım',
      'Aralık',
    ].indexOf(card[3]) + 1;
  const date = [card[4], String(month).padStart(2, '0'), card[2].padStart(2, '0')].join('-');
  if (!month || !validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(card[5])) return;
  return {
    price: Number(value.replaceAll('.', '').replace(',', '.')),
    at: Date.parse(date + 'T' + card[5] + ':00+03:00'),
    name: 'Darphane Altın Sertifikası',
    source: 'Mynet Finans · Gecikmeli',
  };
}
async function stock(asset, at, refresh) {
  if (certificate(asset)) {
    if (at) return;
    const response = await fetch(
      'https://finans.mynet.com/borsa/hisseler/altins1-darphane-altin-sertifikasi/',
      {
        headers: { 'User-Agent': 'CepPayi/0.9 (https://dgdfurkan.github.io/cep-payi/)' },
        signal: AbortSignal.timeout(6000),
        ...(refresh ? { cache: 'no-store' } : { cf: { cacheEverything: true, cacheTtl: 60 } }),
      },
    );
    return response.ok ? certificateQuote(await response.text()) : undefined;
  }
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
    refresh,
  );
  const result = data?.chart?.result?.[0],
    meta = result?.meta;
  if (
    meta?.symbol !== ticker ||
    meta.currency !== (us ? 'USD' : 'TRY') ||
    !['EQUITY', 'ETF'].includes(meta.instrumentType)
  )
    return;
  const name = (meta.longName || meta.shortName || '').slice(0, 120);
  if (!historic)
    return {
      name,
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
        name,
        price: Number(price.toFixed(4)),
        at: stamp,
        source: intraday ? 'Yahoo Finance · 5 dk. açılışı' : 'Yahoo Finance · Günlük kapanış',
        daily: !intraday,
      };
  }
}
// Spot fiyatlar. Geçmişte yalnız seçilen dakikanın açılışı kabul edilir.
// Yalnız ilgili Binance işlem çiftinin son işlemi. Dolar karşılığı veya çapraz kur kullanılmaz.
export function alternateQuote({ market, symbol }, tickers) {
  const target = market === 'binance' ? 'USDT' : 'TRY';
  if (!cryptoMarket(market) || !Array.isArray(tickers)) return;
  const point = tickers.find(
    (x) => x.market?.identifier === 'binance' && x.base === symbol && x.target === target,
  );
  const at = Date.parse(point?.last_traded_at);
  if (
    !point ||
    point.is_stale ||
    point.is_anomaly ||
    !positive(point.last) ||
    !Number.isSafeInteger(at) ||
    at > Date.now() + 60000 ||
    at < Date.now() - 3600000
  )
    return;
  return {
    price: point.last,
    at,
    source: 'CoinGecko · Binance ' + symbol + '/' + target,
    indicative: true,
  };
}
async function fillSpotPrices(requests, prices, refresh) {
  const missing = [...requests].filter(([key, a]) => cryptoMarket(a.market) && !prices[key]);
  if (!missing.length) return;
  const ids = {
    BTC: 'bitcoin',
    ETH: 'ethereum',
    USDT: 'tether',
    XRP: 'ripple',
    SOL: 'solana',
    BNB: 'binancecoin',
    ADA: 'cardano',
    AVAX: 'avalanche-2',
    DOGE: 'dogecoin',
    DOT: 'polkadot',
    SHIB: 'shiba-inu',
    LINK: 'chainlink',
    TRX: 'tron',
    LTC: 'litecoin',
    USDC: 'usd-coin',
  };
  const names = [...new Set(missing.map(([, a]) => ids[a.symbol]).filter(Boolean))].sort();
  const data = await read(
    'https://api.coingecko.com/api/v3/exchanges/binance/tickers' +
      (names.length ? '?coin_ids=' + names.join(',') : ''),
    90,
    refresh,
  );
  for (const [k, a] of missing) {
    const q = alternateQuote(a, data?.tickers);
    if (q) prices[k] = q;
  }
}
async function indicative(symbol, at, refresh) {
  const day = at ? now(at).date : 'latest';
  const data = await read(
    'https://api.frankfurter.dev/v1/' + day + '?base=' + symbol + '&symbols=TRY',
    3600,
    refresh,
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
export async function pricesFor({ assets, at, refresh }, max = 12) {
  // Yalnız kullanıcının başlattığı güncel fiyat sorgusu önbelleği atlar.
  const fresh = refresh === true && at == null;
  const get = (url, ttl) => read(url, ttl, fresh);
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
      if (market === 'bist' || market === 'us') q = await stock(item, at, fresh);
      else if (cryptoMarket(market)) q = await coinQuote(item, at, get);
      else {
        if (!at && symbol !== 'JPY') {
          rates ??= get('https://finans.truncgil.com/api/v1/rates', 60);
          q = metalOrRate(await rates, symbol);
        }
        if (!positive(q?.price) && market === 'fx') q = await indicative(symbol, at, fresh);
      }
      if (positive(q?.price) && Number.isSafeInteger(q.at) && q.at > 0 && q.at < Date.now() + 300000)
        prices[key] = q;
    }),
  );
  if (!at) await fillSpotPrices(requests, prices, fresh);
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
  const assets = withRates(holdings.slice(0, 36));
  const { prices } = await pricesFor({ assets }, 38);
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
        (cryptoMarket(r.market) ? ' · ' + markets[r.market] : '') +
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
  if (Object.values(prices).some((p) => p.indicative))
    lines.push('Bazı kripto para fiyatları için CoinGecko’daki Binance işlem çiftleri esas alındı.');
  if (list.length > 24) lines.push('Tüm varlıklar için Cep Payı’nı aç.');
  if (prices['binancetr:USDT'])
    lines.push(
      'USDT/TL · ' +
        prices['binancetr:USDT'].price.toLocaleString('tr-TR', { maximumFractionDigits: 8 }),
    );
  if (prices['fx:USD'])
    lines.push(
      'USD/TL · ' + prices['fx:USD'].price.toLocaleString('tr-TR', { maximumFractionDigits: 6 }),
    );
  lines.push('Son alınabilen fiyatlar gecikmeli olabilir. Saatler İstanbul saatidir.');
  return { text: lines.join('\n') };
}
