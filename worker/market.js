import {
  certificate,
  cryptoMarket,
  markets,
  withRates,
  assetKey,
  instrument,
  positions,
} from '../web/js/invest.js';
import { certificateClose } from './reference.js';
import { now, validDate } from '../web/js/domain.js';
import { coinQuote } from '../web/js/coinquotes.js';
import {
  portfolioData,
  reportCaption,
  inScope,
  hasOpening,
  hasClosing,
  sessionWindow,
  exchangeDay,
} from './invest-report.js';

const positive = (n) => Number.isFinite(n) && n > 0;
async function read(url, ttl, refresh = false) {
  return fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'CepPayi/0.11 (https://dgdfurkan.github.io/cep-payi/)',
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
  return mynetQuote(html, 'ALTINS1');
}
export function mynetQuote(html, code) {
  if (!/^[A-Z][A-Z0-9]{1,11}$/.test(code)) return;
  const title = html.match(/<h1[^>]*>([^<]{1,225})<\/h1>/i)?.[1] || '';
  if (
    !title
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .includes(code)
  )
    return;
  if (code !== 'ALTINS1' && !title.toUpperCase().includes('(' + code + ')')) return;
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
  const open = Number(html.match(/Açılış Fiyatı<\/span>\s*<span>\s*(\d+(?:\.\d+)?)\s*<\/span>/i)?.[1]);
  return {
    ...(positive(open) ? { open, openDate: date } : {}),
    price: priceFromText(value),
    at: Date.parse(date + 'T' + card[5] + ':00+03:00'),
    name: code === 'ALTINS1' ? 'Darphane Altın Sertifikası' : title.split('(')[0].trim(),
    ...change(
      priceFromText(value),
      Number(html.match(/Önceki Kapanış Fiyatı<\/span>\s*<span>([0-9.]+)<\/span>/i)?.[1]),
    ),
    source: 'Mynet Finans · Gecikmeli',
  };
}
const priceFromText = (value) => Number(value.replaceAll('.', '').replace(',', '.'));
const change = (current, previous) =>
  positive(previous) && positive(current) ? { previous, dayPct: (current / previous - 1) * 100 } : {};
const validPrice = (q) =>
  positive(q?.price) && Number.isSafeInteger(q.at) && q.at > 0 && q.at <= Date.now() + 300000;
const marketRoot = 'https://finans.mynet.com/borsa/hisseler/';
async function mynetPage(path, fresh) {
  try {
    const res = await fetch(marketRoot + path, {
      headers: { 'User-Agent': 'CepPayi/0.11 (https://dgdfurkan.github.io/cep-payi/)' },
      signal: AbortSignal.timeout(3700),
      ...(fresh ? { cache: 'no-store' } : { cf: { cacheEverything: true, cacheTtl: path ? 60 : 3600 } }),
    });
    if (res.ok) return await res.text();
  } catch {}
  return '';
}
export function listingLinks(html) {
  const links = new Map();
  for (const m of html.matchAll(
    /href="https:\/\/finans\.mynet\.com\/borsa\/hisseler\/([a-z0-9-]{2,165}\/)"[^>]{0,80}title="([A-Z0-9]{2,12})\s/g,
  )) {
    if (m[1].startsWith(m[2].toLowerCase() + '-')) links.set(m[2], m[1]);
  }
  return links;
}
const tickerFor = (a) => a.symbol + (a.market === 'bist' ? '.IS' : '');
export function stockQuote(asset, result) {
  const meta = result?.meta;
  if (
    meta?.symbol !== tickerFor(asset) ||
    meta.currency !== (asset.market === 'us' ? 'USD' : 'TRY') ||
    !['EQUITY', 'ETF'].includes(meta.instrumentType)
  )
    return;
  const price = meta.regularMarketPrice,
    at = meta.regularMarketTime * 1000;
  const points = result.timestamp || [],
    values = result.indicators?.quote?.[0]?.close || [];
  if (!validPrice({ price, at })) {
    // Canlı fiyat boşsa en son tarihli gerçek günlük fiyatı ayır.
    for (let i = points.length - 1; i >= 0; i--) {
      const q = {
        price: values[i],
        at: points[i] * 1000,
        daily: true,
        source: 'Yahoo Finance · Günlük fiyat',
      };
      if (validPrice(q) && q.at > Date.now() - 7 * 86400000) return q;
    }
    return;
  }
  const day = exchangeDay(asset.market, at);
  // Günlük mumun açılışını yalnızca aynı işlem günü için kullan.
  const opens = result.indicators?.quote?.[0]?.open;
  let open = meta.regularMarketOpen;
  if (!positive(open) && Array.isArray(opens)) {
    for (let i = points.length - 1; i >= 0; i--) {
      const stamp = points[i] * 1000;
      if (positive(stamp) && positive(opens[i]) && exchangeDay(asset.market, stamp) === day) {
        open = Number(opens[i].toFixed(4));
        break;
      }
    }
  }
  let previous;
  for (let i = points.length - 1; i >= 0; i--) {
    const stamp = points[i] * 1000;
    if (stamp > 0 && stamp < at && positive(values[i]) && exchangeDay(asset.market, stamp) < day) {
      previous = Number(values[i].toFixed(6));
      break;
    }
  }
  return {
    name: (meta.longName || meta.shortName || '').slice(0, 120),
    price,
    at,
    source: 'Yahoo Finance',
    ...(positive(open) ? { open, openDate: day } : {}),
    ...change(price, previous),
  };
}
async function stock(asset, at, refresh) {
  if (certificate(asset)) {
    if (at) return;
    return certificateQuote(await mynetPage('altins1-darphane-altin-sertifikasi/', refresh));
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
  if (!historic) return stockQuote(asset, result);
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
const targetCurrency = (market) => (market === 'binance' ? 'USDT' : 'TRY');
const timely = (at, ts) => Number.isSafeInteger(at) && at >= ts - 600000 && at <= ts + 60000;
// CoinLore listesinde USD karşılığı ayrı bir alandır. Yalnız paritenin özgün işlem fiyatını al.
export function listedBinanceQuote({ market, symbol }, data, ts = Date.now()) {
  if (!cryptoMarket(market) || data?.[0]?.name !== 'Binance' || !Array.isArray(data.pairs)) return;
  const target = targetCurrency(market);
  const point = data.pairs.find((x) => x?.base === symbol && x.quote === target);
  const at = point?.time * 1000;
  if (!positive(point?.price) || !positive(point.volume) || !timely(at, ts)) return;
  return {
    price: point.price,
    at,
    source: 'CoinLore · Binance ' + symbol + '/' + target,
    indicative: true,
  };
}
// Diğer borsanın fiyatı yalnız gösterge niteliğindedir. Pariteyi ve iki para birimini birlikte doğrula.
export function okxQuote({ market, symbol }, tickers, ts = Date.now()) {
  if (!cryptoMarket(market) || !Array.isArray(tickers)) return;
  const id = symbol + '-' + targetCurrency(market);
  const pair = tickers.find((x) => x?.instType === 'SPOT' && x.instId === id);
  const at = Number(pair?.ts),
    price = Number(pair?.last);
  if (!positive(price) || !positive(Number(pair.vol24h)) || !timely(at, ts)) return;
  return {
    price,
    at,
    source: 'OKX · Gösterge',
    indicative: true,
    referenceOnly: true,
    rolling24h: true,
    ...change(price, Number(pair.open24h)),
  };
}
export function referenceQuote({ market, symbol }, tickers, ts = Date.now()) {
  if (!cryptoMarket(market) || !Array.isArray(tickers)) return;
  const target = market === 'binance' ? 'USDT' : 'TRY';
  const point = tickers.find(
    (x) =>
      x?.pair === symbol + target &&
      x.numeratorSymbol === symbol &&
      x.denominatorSymbol === target &&
      x.pairNormalized === symbol + '_' + target,
  );
  if (!positive(point?.last) || !positive(point.volume) || !timely(point.timestamp, ts)) return;
  return {
    price: point.last,
    at: point.timestamp,
    source: 'BtcTurk · Gösterge',
    indicative: true,
    referenceOnly: true,
    ...change(point.last, point.open),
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
  const remaining = missing.filter(([k]) => !prices[k]);
  if (!remaining.length) return;
  // Üç veri kümesi de halka açık piyasa listesidir. Kişisel pozisyon veya tutar gönderilmez.
  const [binance, other, spot] = await Promise.all([
    read('https://api.coinlore.net/api/exchange/?id=5', 60, refresh),
    read('https://api.btcturk.com/api/v2/ticker', 30, refresh),
    read('https://tr.okx.com/api/v5/market/tickers?instType=SPOT', 30, refresh),
  ]);
  const tr = other?.success === true && other.code === 0 ? other.data : null;
  const okx = spot?.code === '0' ? spot.data : null;
  for (const [k, a] of remaining) {
    const q = listedBinanceQuote(a, binance) || referenceQuote(a, tr) || okxQuote(a, okx);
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
    ...(Number.isFinite(value.change) ? { dayPct: value.change } : {}),
  };
}
// Toplu yanıtta sıra değişebilir. Fiyatları doğrulanan sembol ve para birimiyle eşleştir.
async function grouped(items, prices, get) {
  const coins = items.filter((a) => cryptoMarket(a.market));
  const stocks = items.filter((a) => ['bist', 'us'].includes(a.market) && !certificate(a));
  const tasks = [];
  for (let i = 0; i < stocks.length; i += 15) {
    const batch = stocks.slice(i, i + 15);
    tasks.push(async () => {
      const symbols = batch.map(tickerFor).sort().join(',');
      const data = await get(
        'https://query1.finance.yahoo.com/v7/finance/spark?symbols=' + symbols + '&range=5d&interval=1d',
        45,
      );
      for (const a of batch) {
        const row = data?.spark?.result?.find((s) => s.symbol === tickerFor(a));
        const q = stockQuote(a, row?.response?.[0]);
        if (validPrice(q)) prices[assetKey(a)] = q;
      }
    });
  }
  for (const market of ['binance', 'binancetr']) {
    const group = coins.filter((a) => a.market === market),
      tr = market === 'binancetr';
    const pair = (a) => a.symbol + (tr ? 'TRY' : 'USDT');
    for (let i = 0; i < group.length; i += 20) {
      const batch = group.slice(i, i + 20);
      tasks.push(async () => {
        const endpoint = tr ? 'https://api.binance.me/api/v1/' : 'https://api.binance.com/api/v3/';
        const query =
          batch.length === 1
            ? 'symbol=' + pair(batch[0])
            : 'symbols=' + encodeURIComponent(JSON.stringify(batch.map(pair).sort()));
        const data = await get(endpoint + 'ticker/24hr?' + query, 20);
        for (const a of batch) {
          const t = (Array.isArray(data) ? data : [data]).find((d) => d?.symbol === pair(a));
          if (!t) continue;
          const q = {
            at: t.closeTime,
            price: Number(t.lastPrice),
            source: markets[a.market] + ' · Spot',
            ...change(Number(t.lastPrice), Number(t.openPrice)),
          };
          if (validPrice(q) && q.at > Date.now() - 3600000) prices[assetKey(a)] = q;
        }
      });
    }
  }
  await pool(tasks);
}
async function pool(tasks) {
  async function run() {
    while (tasks.length) {
      const work = tasks.shift();
      try {
        await work();
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, tasks.length) }, run));
}

function newer(a, b) {
  if (!validPrice(b)) return a;
  return !validPrice(a) || b.at > a.at || (b.at === a.at && a.daily && !b.daily) ? b : a;
}
export async function pricesFor(
  { assets, at, refresh },
  max = 12,
  activeMarket = '',
  previousOpenings = {},
) {
  // Elle yenileme ve zamanlanmış raporlar en yeni fiyatı ister.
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
  let rates, links;
  const ts = Date.now();
  const [active, phase] = activeMarket.split('-');
  const window = ['bist', 'us'].includes(active) ? sessionWindow(active, ts) : null;
  const requireOpen = !!window && !!phase && ts >= window.open;
  const missingPrice = (q) =>
    !validPrice(q) || q.daily || (window && ts >= window.open && q.at < window.open - 300000);
  const unavailable = (q) =>
    missingPrice(q) ||
    (requireOpen &&
      (!hasOpening(q, active, window.date) ||
        (phase === 'close' && ts >= window.close && !hasClosing(q, active, window))));
  function best(a, b) {
    const q = newer(a, b);
    if (!requireOpen || !validPrice(q) || hasOpening(q, active, window.date)) return q;
    const source = q === a ? b : a;
    if (hasOpening(source, active, window.date) && exchangeDay(active, q.at) === window.date)
      return { ...q, open: source.open, openDate: window.date };
    return q;
  }
  const prices = {};
  const stocks = [...requests.values()].filter(
    (a) => ['us', 'bist'].includes(a.market) && !certificate(a),
  );
  if (!at && (stocks.length >= 2 || max > 12 || assets.some((a) => cryptoMarket(a.market))))
    await grouped([...requests.values()], prices, get);
  await pool(
    [...requests].map(([key, item]) => async () => {
      const { market, symbol } = item;
      if (
        requireOpen &&
        market === active &&
        prices[key] &&
        !hasOpening(prices[key], active, window.date) &&
        hasOpening(previousOpenings[key], active, window.date) &&
        exchangeDay(active, prices[key].at) === window.date
      ) {
        prices[key] = { ...prices[key], open: previousOpenings[key].open, openDate: window.date };
      }
      if (prices[key] && (!['us', 'bist'].includes(market) || !unavailable(prices[key]))) return;
      let q;
      if (market === 'bist' || market === 'us') {
        q = best(prices[key], await stock(item, at, fresh));
        if (!at && !certificate(item) && unavailable(q)) {
          const data = await get(
            'https://query2.finance.yahoo.com/v8/finance/chart/' +
              tickerFor(item) +
              '?range=5d&interval=1d',
            60,
          );
          q = best(q, stockQuote(item, data?.chart?.result?.[0]));
          if (market === 'bist' && unavailable(q)) {
            links ??= mynetPage('', fresh).then(listingLinks);
            const path = (await links).get(symbol);
            if (path) q = best(q, mynetQuote(await mynetPage(path, fresh), symbol));
          }
        }
      } else if (cryptoMarket(market)) q = await coinQuote(item, at, get);
      else {
        if (!at && symbol !== 'JPY') {
          rates ??= get('https://finans.truncgil.com/api/v1/rates', 60);
          q = metalOrRate(await rates, symbol);
        }
        if (!positive(q?.price) && market === 'fx') q = await indicative(symbol, at, fresh);
      }
      if (validPrice(q) && (at || !cryptoMarket(item.market) || q.at > ts - 3600000)) prices[key] = q;
    }),
  );
  if (!at) await fillSpotPrices(requests, prices, fresh);
  return { prices };
}
function reportAssets(state, key) {
  const market = key.split('-')[0];
  return withRates(positions(state.investments).filter((r) => inScope(r, market)));
}
// Son işlem erken gerçekleşmişse yalnızca aynı sembol ve günün yayımlanmış
// kapanışını kabul et. Son işlemin saatini ileri taşıyarak fiyat üretme.
export async function bistClosing(asset, quote, at) {
  if (asset.market !== 'bist') return;
  const window = sessionWindow('bist', at);
  if (at < window.close || (hasOpening(quote, 'bist', window.date) && hasClosing(quote, 'bist', window)))
    return;
  let price, source;
  if (certificate(asset)) {
    const archived = await certificateClose(at);
    if (archived?.at !== window.close) return;
    if (archived.open) return { ...archived, settled: true };
    if (!hasOpening(quote, 'bist', window.date)) return;
    price = archived.price;
    source = archived.source;
  } else {
    if (!hasOpening(quote, 'bist', window.date)) return;
    const day = window.date.split('-').reverse().join('-');
    const url =
      'https://www.isyatirim.com.tr/_layouts/15/IsYatirim.Website/Common/Data.aspx/HisseTekil?hisse=' +
      encodeURIComponent(asset.symbol) +
      '&startdate=' +
      day +
      '&enddate=' +
      day;
    const result = (await read(url, 60, true)) ?? (await read(url, 60, true));
    if (!result?.ok || !Array.isArray(result.value)) return;
    const row = result.value.find(
      (r) => r?.HGDG_HS_KODU === asset.symbol && r.HGDG_TARIH === day && r.END_SEANS === 2,
    );
    if (!positive(row?.HG_KAPANIS) || !positive(row.HG_HACIM)) return;
    price = row.HG_KAPANIS;
    source = 'İş Yatırım · Günlük kapanış';
  }
  return { price, source, at: window.close, settled: true, open: quote.open, openDate: window.date };
}
// Son doğrulanmış fiyatı, alış fiyatından veya ilgisiz bir varlıktan türetme.
async function reportPrices(assets, key, store) {
  const priorQuotes = Object.fromEntries(
    assets.map((a) => [assetKey(a), store?.get('quote:' + assetKey(a))]),
  );
  const { prices } = await pricesFor(
    { assets, refresh: true },
    Math.max(13, assets.length),
    key.includes('-') ? key : '',
    priorQuotes,
  );
  if (key === 'bist-close') {
    const at = Date.now();
    await pool(
      assets.map((a) => async () => {
        const id = assetKey(a);
        const day = exchangeDay('bist', at);
        const opening = hasOpening(prices[id], 'bist', day) ? prices[id] : priorQuotes[id];
        const settled = await bistClosing(a, opening, at);
        if (settled) prices[id] = settled;
      }),
    );
  }
  for (const a of assets) {
    const id = assetKey(a),
      cacheKey = 'quote:' + id,
      prior = priorQuotes[id];
    if (
      validPrice(prior) &&
      prior.at > Date.now() - (prior.referenceOnly ? 600000 : 7 * 86400000) &&
      (!prices[id] || (prior.at > prices[id].at && (!prior.referenceOnly || prices[id].referenceOnly)))
    ) {
      prices[id] = { ...prior, cached: true };
    } else if (prices[id] && store) store.put(cacheKey, prices[id]);
  }
  return prices;
}
function reportMessage(state, key, prices) {
  const pdf = portfolioData(state.investments, prices, key);
  const caption = reportCaption(pdf);
  return { caption, pdf, text: caption };
}

const emptyReport = () => ({ text: 'Bu piyasada açık pozisyonun yok.' });
export async function sessionSummary(state, key, store) {
  const assets = reportAssets(state, key);
  if (!assets.length) return emptyReport();
  return reportMessage(state, key, await reportPrices(assets, key, store));
}

// Her fiyat grubu ayrı bir alarmda işlenir. Sekiz hisse için toplu sorgu ve
// kapanış doğrulaması dahil en çok 42 istek gerekir. Son alarm teslim içindir.
export async function prepareReport(state, { session, quotes = {} }, store) {
  const assets = reportAssets(state, session);
  if (!assets.length) return emptyReport();
  const batch = assets.filter((a) => !Object.hasOwn(quotes, assetKey(a))).slice(0, 8);
  if (!batch.length) return reportMessage(state, session, quotes);
  const prices = await reportPrices(batch, session, store);
  const next = { ...quotes };
  // Boş sonuç da tamamlanmış bir sorgudur. Diğer hisseleri bekletmesin.
  for (const asset of batch) {
    const id = assetKey(asset);
    next[id] = prices[id] ?? null;
  }
  return { quotes: next };
}
