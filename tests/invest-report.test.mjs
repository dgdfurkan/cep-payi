import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { now, cleanPrefs, initial, UID } from '../web/js/domain.js';
import { trade } from '../web/js/invest.js';
import { validSessionTime, nextReport, sessions } from '../web/js/sessions.js';
import {
  bistClosing,
  stockQuote,
  pricesFor,
  sessionSummary,
  listingLinks,
  mynetQuote,
  referenceQuote,
  listedBinanceQuote,
  okxQuote,
} from '../worker/market.js';
import { portfolioData, reportCaption } from '../worker/invest-report.js';
import { investmentPages } from '../worker/invest-pdf.js';
import { reportMarks } from '../worker/invest-marks.js';
import { stockTimeline } from '../web/js/returns.js';
import { positions, totals } from '../web/js/invest.js';
import { reportPdf } from '../worker/pdf.js';

const when = (stamp) => Date.parse(stamp + ':00+03:00');
const next = (key, from, v) => now(nextReport(key, when(from), { [key]: v }));
const bist = { market: 'bist', symbol: 'THYAO' };
const buy = (symbol, changes = {}) =>
  trade({ market: 'bist', symbol, date: '2025-01-02', quantity: 10, price: 100, ...changes });
const quote = (price, dayPct, at) => ({ source: 'Deneme', price, dayPct, at });
test('Piyasa raporları, tam ve yarım günlerle belirlenen seans saatlerini izler', () => {
  assert.equal(Object.keys(sessions).length, 18);
  assert.deepEqual(next('bist-open', '2026-12-31T17:00'), { date: '2027-01-04', time: '10:15' });
  assert.deepEqual(next('bist-open', '2027-01-04T10:10'), { date: '2027-01-04', time: '10:15' });
  assert.deepEqual(next('bist-open', '2027-01-04T08:00', 0), { date: '2027-01-04', time: '10:00' });
  assert.deepEqual(next('bist-noon', '2027-01-04T10:16'), { date: '2027-01-04', time: '13:00' });
  assert.deepEqual(next('bist-close', '2027-01-04T10:00'), { date: '2027-01-04', time: '18:25' });
  assert.deepEqual(next('bist-close', '2027-03-08T09:00'), { date: '2027-03-08', time: '12:55' });
  assert.deepEqual(next('bist-noon', '2027-03-08T09:00'), { date: '2027-03-12', time: '13:00' });
  assert.deepEqual(next('bist-noon', '2027-03-08T09:00', '12:20'), {
    date: '2027-03-08',
    time: '12:20',
  });
  assert.deepEqual(next('bist-close', '2027-10-28T08:00', 30), { date: '2027-10-28', time: '13:10' });
  for (const k of ['gold', 'fx', 'binance', 'binancetr']) {
    assert.deepEqual(next(k + '-morning', '2027-04-22T20:00', '08:43'), {
      date: '2027-04-26',
      time: '08:43',
    });
    assert.deepEqual(next(k + '-evening', '2027-10-28T19:00'), { date: '2027-11-01', time: '18:00' });
  }
});
test('ABD seansı New York tatiline, yaz saatine ve ertesi güne taşan İstanbul saatine uyar', () => {
  assert.deepEqual(next('us-open', '2027-01-18T10:00'), { date: '2027-01-19', time: '17:45' });
  assert.deepEqual(next('us-open', '2027-06-03T14:00'), { date: '2027-06-03', time: '16:45' });
  assert.deepEqual(next('us-close', '2027-01-09T00:03'), { date: '2027-01-09', time: '00:15' });
  assert.deepEqual(next('us-close', '2027-01-09T00:12', '00:25'), { date: '2027-01-09', time: '00:25' });
  assert.deepEqual(next('us-close', '2027-11-25T09:00'), { date: '2027-11-26', time: '21:15' });
  assert.deepEqual(next('us-noon', '2027-11-26T16:00'), { date: '2027-11-29', time: '21:00' });
  assert.deepEqual(next('us-noon', '2027-07-05T08:00'), { date: '2027-07-06', time: '20:00' });
  assert.deepEqual(next('us-noon', '2027-07-06T08:00', '18:15'), { date: '2027-07-06', time: '18:15' });
});
test('Kullanıcının saat tercihleri doğrulanır ve açık seçenekler tekilleştirilir', () => {
  const p = {
    ...initial().prefs,
    sessions: ['bist-noon', 'bist-noon', 'fx-noon'],
    sessionTimes: { 'bist-noon': '13:07', 'us-open': 30 },
  };
  const saved = cleanPrefs(p, UID());
  assert.deepEqual(saved.sessions, ['bist-noon', 'fx-noon']);
  assert.deepEqual(saved.sessionTimes, p.sessionTimes);
  for (const [k, v] of [
    ['gold-morning', 5],
    ['fx-noon', '24:05'],
    ['bist-open', -1],
    ['us-close', '5'],
    ['invalid', '10:00'],
  ]) {
    assert.equal(validSessionTime(k, v), false);
    assert.throws(() => cleanPrefs({ ...p, sessionTimes: { [k]: v } }, UID()), /saat/);
  }
});
test('Günlük değişim son işlemle önceki geçerli kapanışı karşılaştırır', () => {
  const at = when('2025-01-09T13:00');
  const data = {
    meta: {
      symbol: 'THYAO.IS',
      currency: 'TRY',
      instrumentType: 'EQUITY',
      regularMarketTime: at / 1000,
      regularMarketPrice: 98,
    },
    timestamp: [at / 1000 - 86400, at / 1000 - 90],
    indicators: { quote: [{ close: [100, 105] }] },
  };
  assert.equal(stockQuote(bist, data).previous, 100);
  assert.ok(Math.abs(stockQuote(bist, data).dayPct + 2) < 1e-6);
  data.meta.currency = 'USD';
  assert.equal(stockQuote(bist, data), undefined);
  data.meta.currency = 'TRY';
  data.meta.symbol = 'THYAB.IS';
  assert.equal(stockQuote(bist, data), undefined);
});
test('Yahoo Finance yanıt vermezse Mynet üzerinde yalnızca eşleşen sembolün doğrulanmış fiyatı kullanılır', async (t) => {
  const prefix = 'https://finans.mynet.com/borsa/hisseler/';
  const index = `<a href="${prefix}thyao-turk-hava/" title="THYAO TURK">THYAO</a><a href="${prefix}x-ab/" title="ASELS ASELSAN"></a>`;
  const body =
    '<h1>Türk Hava Yolları (THYAO) Hisse Senedi</h1><div class="x unit-price"><div> 1.045,63 </div><span>Son: 3 Nisan 2025 12:08</span></div><span>Önceki Kapanış Fiyatı</span><span>1010.45</span>';
  assert.equal(listingLinks(index).size, 1);
  assert.equal(mynetQuote(body, 'ASELS'), undefined);
  assert.equal(mynetQuote(body, 'THYAO').previous, 1010.45);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(url);
    if (url === prefix) return new Response(index);
    if (url === prefix + 'thyao-turk-hava/') return new Response(body);
    return new Response(null, { status: 503 });
  });
  const { prices } = await pricesFor({ assets: [bist] });
  assert.equal(prices['bist:THYAO'].price, 1045.63);
  assert.match(prices['bist:THYAO'].source, /Mynet/);
  assert.equal(requests.length, 4);
});
test('Kâr, son seans artışı ve zarardayken toparlananlar farklı ölçülerdir. Eksik fiyat tutara katılmaz', () => {
  const at = when('2025-01-09T10:15');
  const trades = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'].map((s) => buy(s));
  const prices = {
    'bist:AAA': quote(110, -1, at),
    'bist:BBB': quote(90, 4, at),
    'bist:CCC': quote(101, 2, at),
    'bist:DDD': quote(130, 8, when('2025-01-08T18:10')),
    'bist:FFF': { ...quote(99, 7, at), cached: true },
  };
  const r = portfolioData(trades, prices, 'bist', at);
  assert.equal(r.rows.length, 6);
  assert.equal(r.total.missing, 1);
  assert.equal(r.total.cost, 500000);
  assert.equal(r.total.gain, 30000);
  assert.equal(r.winners[0].symbol, 'AAA');
  assert.equal(r.rebound[0].symbol, 'BBB');
  assert.equal(r.positiveDelta[0].symbol, 'BBB');
  assert.equal(r.stale, 1);
  assert.equal(r.saved, 1);
  assert.equal(r.rows.at(-1).symbol, 'EEE');
});
test('ABD kapanışı gece yarısını geçse de son işlem günü doğru seçilir', () => {
  const at = when('2025-01-09T00:15');
  const trades = [buy('AAPL', { market: 'us', fx: 33 })];
  const prices = {
    'us:AAPL': { ...quote(110, 3, when('2025-01-09T00:00')), open: 105 },
    'fx:USD': quote(35, 1, at),
  };
  const report = portfolioData(trades, prices, 'us-close', at);
  assert.equal(report.stale, 0);
  assert.equal(report.total.value, 3850000);
  assert.equal(report.total.gain, 175000);
  assert.equal(report.winners[0].symbol, 'AAPL');
});
test('Son geçerli fiyat etiketlenerek korunur. Bir haftadan eski kayıt ve başka piyasa kullanılmaz', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  const store = new Map([
    ['quote:bist:AAA', quote(125, 7, Date.now() - 1000)],
    ['quote:bist:BBB', quote(88, -4, Date.now() - 8 * 86400000)],
  ]);
  const state = { investments: [buy('AAA'), buy('BBB'), buy('USD', { market: 'fx' })] };
  const r = await sessionSummary(state, 'bist', store);
  assert.equal(r.pdf.rows.length, 2);
  assert.equal(r.pdf.saved, 1);
  assert.equal(r.pdf.total.value, 125000);
  assert.equal(r.pdf.winners.length, 0);
  assert.equal(r.pdf.total.missing, 1);
});
test('43 hisse doğru sembollerle ve satır kesilmeden tek PDF’de raporlanır', async (t) => {
  const at = when('2026-12-22T18:25');
  t.mock.method(Date, 'now', () => at);
  const investments = Array.from({ length: 43 }, (_, i) => buy('S' + (1000 + i)));
  const batches = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const symbols = new URL(url).searchParams.get('symbols').split(',');
    batches.push(symbols);
    return Response.json({
      spark: {
        result: symbols.reverse().map((symbol) => ({
          symbol,
          response: [
            {
              meta: {
                symbol,
                currency: 'TRY',
                instrumentType: 'EQUITY',
                regularMarketPrice: 110,
                regularMarketOpen: 105,
                regularMarketTime: Math.floor((at - 900000) / 1000),
              },
            },
          ],
        })),
      },
    });
  });
  const msg = await sessionSummary({ investments }, 'bist-close');
  assert.equal(msg.pdf.rows.length, 43);
  assert.equal(msg.pdf.total.gain, 215000);
  assert.deepEqual(
    batches.map((a) => a.length),
    [15, 15, 13],
  );
  assert.equal(msg.pdf.rows[42].symbol, 'S1042');
  const bytes = await reportPdf(
    msg.pdf,
    readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm'),
    readFileSync('web/fonts/font-700.ttf'),
  );
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 6);
  assert.match(doc.getTitle(), /Kapanış/);
});

test('Seans açıldıktan sonra eski günün fiyatı gelirse daha yeni yedek fiyat seçilir', async (t) => {
  const at = when('2026-12-22T10:15');
  t.mock.method(Date, 'now', () => at);
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.startsWith('https://finans.mynet.com')) {
      if (url.endsWith('/hisseler/'))
        return new Response(
          '<a href="https://finans.mynet.com/borsa/hisseler/thyao-abc/" title="THYAO Test"></a>',
        );
      return new Response(
        '<h1>THY (THYAO)</h1><div class="unit-price"><span>106,00</span>Son: 22 Aralık 2026 10:01<span>Açılış Fiyatı</span><span>102.50</span>',
      );
    }
    return Response.json({
      chart: {
        result: [
          {
            meta: {
              symbol: 'THYAO.IS',
              regularMarketTime: when('2026-12-21T18:10') / 1000,
              regularMarketPrice: 100,
              currency: 'TRY',
              instrumentType: 'EQUITY',
            },
          },
        ],
      },
    });
  });
  const { pdf } = await sessionSummary({ investments: [buy('THYAO')] }, 'bist-open');
  assert.equal(pdf.rows[0].q.price, 106);
  assert.equal(pdf.rows[0].gain, 3500);
  assert.equal(pdf.stale, 0);
});
test('Geçerli günlük kapanış boş anlık veriyi tamamlar ve günlük olarak işaretlenir', () => {
  const at = Math.floor(Date.now() / 1000) - 3640;
  const data = {
    meta: { symbol: 'THYAO.IS', currency: 'TRY', instrumentType: 'EQUITY' },
    timestamp: [at - 86400, at],
    indicators: { quote: [{ close: [322, null] }] },
  };
  const q = stockQuote(bist, data);
  assert.equal(q.daily, true);
  assert.equal(q.price, 322);
  data.timestamp[0] = at - 10 * 86400;
  assert.equal(stockQuote(bist, data), undefined);
});

const ticker = (base, target, last, changes = {}) => ({
  numeratorSymbol: base,
  denominatorSymbol: target,
  pair: base + target,
  pairNormalized: base + '_' + target,
  timestamp: Date.now() - 30000,
  volume: 8,
  last,
  open: last / 1.04,
  ...changes,
});
test('Gösterge fiyatı yalnız aynı işlem çifti ve güncel bir işlem için kullanılır', () => {
  const item = { market: 'binance', symbol: 'BTC' };
  const raw = ticker('BTC', 'USDT', 72000);
  for (const bad of [
    { pair: 'BTCUSD' },
    { denominatorSymbol: 'USD' },
    { pairNormalized: 'BTC_TRY' },
    { numeratorSymbol: 'ETH' },
    { last: -2 },
    { volume: 0 },
    { timestamp: Date.now() - 660000 },
    { timestamp: Date.now() + 120000 },
  ]) {
    assert.equal(referenceQuote(item, [{ ...raw, ...bad }]), undefined);
  }
  assert.equal(referenceQuote({ ...item, market: 'binancetr' }, [raw]), undefined);
  assert.equal(referenceQuote(item, [raw]).price, 72000);
});
test('Kripto raporunda yedek fiyat ve kur açıkça belirtilir, gösterge fiyatlar öne çıkarılmaz', async (t) => {
  const btc = buy('BTC', { market: 'binance', price: 69000, quantity: 0.01, fx: 35 });
  const tr = buy('BTC', { market: 'binancetr', price: 2100000, quantity: 0.02 });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (new URL(url).hostname !== 'api.btcturk.com') return new Response(null, { status: 503 });
    calls++;
    return Response.json({
      success: true,
      code: 0,
      data: [ticker('BTC', 'TRY', 2495000), ticker('USDT', 'TRY', 36), ticker('BTC', 'USDT', 70500)],
    });
  });
  const { pdf, caption } = await sessionSummary({ investments: [btc, tr] }, 'crypto');
  assert.equal(calls, 1);
  assert.equal(pdf.total.value, Math.round((0.01 * 70500 * 36 + 0.02 * 2495000) * 100));
  assert.equal(pdf.references, 2);
  assert.equal(pdf.rows[0].q.indicative, true);
  assert.equal(pdf.winners.length, 0);
  assert.equal(pdf.positiveDelta.length, 0);
  assert.match(caption, /BtcTurk gösterge/);
  const past = await pricesFor({ assets: [btc], at: Date.now() - 600000 });
  assert.deepEqual(past.prices, {});
  assert.equal(calls, 1);
});
test('Borsanın birincil kripto verisi bulunduğunda gösterge fiyatı istenmez', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    return Response.json({
      symbol: 'BTCUSDT',
      lastPrice: '75000',
      openPrice: '72500',
      closeTime: Date.now() - 15000,
    });
  });
  const { prices } = await pricesFor({ assets: [{ market: 'binance', symbol: 'BTC' }] });
  assert.equal(calls.length, 1);
  assert.equal(prices['binance:BTC'].price, 75000);
  assert.equal(prices['binance:BTC'].referenceOnly, undefined);
});

test('BtcTurk gösterge fiyatı on dakikadan sonra kayıttan geri getirilmez', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  const store = new Map([
    [
      'quote:binancetr:BTC',
      { ...quote(3000000, 5, Date.now() - 660000), referenceOnly: true, indicative: true },
    ],
  ]);
  const r = await sessionSummary(
    { investments: [buy('BTC', { market: 'binancetr' })] },
    'binancetr-noon',
    store,
  );
  assert.equal(r.pdf.total.missing, 1);
  assert.equal(r.pdf.total.value, 0);
});

test('CoinLore verisinde yalnız Binance’ın aynı işlem çifti kullanılır, USD karşılığı alınmaz', () => {
  const a = { market: 'binance', symbol: 'BTC' };
  const data = {
    0: { name: 'Binance' },
    pairs: [
      {
        base: 'BTC',
        quote: 'USDT',
        price: 62000,
        price_usd: 61342,
        volume: 40,
        time: Math.floor(Date.now() / 1000) - 20,
      },
    ],
  };
  assert.equal(listedBinanceQuote(a, data).price, 62000);
  assert.equal(listedBinanceQuote({ ...a, market: 'binancetr' }, data), undefined);
  assert.equal(listedBinanceQuote(a, { ...data, 0: { name: 'Binance DEX' } }), undefined);
  data.pairs[0].time -= 650;
  assert.equal(listedBinanceQuote(a, data), undefined);
});
test('OKX gösterge kaynağı vadeli sözleşmeleri, ters işlem çiftlerini ve eski verileri reddeder', async (t) => {
  const pair = {
    instType: 'SPOT',
    instId: 'USDT-TRY',
    ts: String(Date.now() - 10000),
    vol24h: '200',
    last: '41.12',
    open24h: '40',
  };
  const a = { market: 'binancetr', symbol: 'USDT' };
  for (const bad of [
    { instType: 'SWAP' },
    { instId: 'TRY-USDT' },
    { instId: 'USD-TRY' },
    { last: '0' },
    { ts: '5' },
    { vol24h: '0' },
  ])
    assert.equal(okxQuote(a, [{ ...pair, ...bad }]), undefined);
  const stock = buy('BTC', { market: 'binance', price: 60000, quantity: 0.02, fx: 35 });
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (new URL(url).host === 'tr.okx.com')
      return Response.json({
        code: '0',
        data: [pair, { ...pair, instId: 'BTC-USDT', last: '65000', open24h: '61000' }],
      });
    return new Response(null, { status: 503 });
  });
  const { pdf, caption } = await sessionSummary({ investments: [stock] }, 'binance-morning');
  assert.equal(pdf.total.value, 5345600);
  assert.equal(pdf.rows[0].fx.price, 41.12);
  assert.equal(pdf.references, 1);
  assert.equal(pdf.rows[0].q.rolling24h, true);
  assert.match(caption, /OKX gösterge/);
  assert.equal(pdf.positiveDelta.length, 0);
});

async function printReport(r) {
  const words = [],
    logos = [];
  await investmentPages(r, {
    page() {},
    dot() {},
    box() {},
    glyph() {},
    text(s) {
      words.push(s);
    },
    mark(key) {
      logos.push(key);
      return true;
    },
  });
  return { text: words.join('\n'), logos };
}
test('Kısmi satış ve iki alış sonrasında PDF, Telegram ve geçmiş yalnız eldeki payların getirisini gösterir', async () => {
  const stamp = when('2025-01-08T14:00');
  const trades = [
    buy('THYAO', { quantity: 50, price: 78, fee: 100 }),
    buy('THYAO', { quantity: 50, price: 119, fee: 50, date: '2025-01-03' }),
    buy('THYAO', { quantity: 20, price: 310, side: 'sell', date: '2025-01-06' }),
  ];
  const prices = { 'bist:THYAO': quote(125, -6.75, stamp) };
  const report = portfolioData(trades, prices, 'bist', stamp);
  const held = positions(trades, prices);
  const last = stockTimeline(held, {}, '2025-01-08').points.at(-1);
  assert.equal(held[0].quantity, 80);
  assert.equal(held[0].cost, 800000);
  assert.equal(held[0].realized, 420000);
  assert.equal(held[0].gain, 200000);
  for (const pct of [report.total.pct, report.rows[0].pct, totals(held).pct, last.pct])
    assert.equal(pct, 25);
  const caption = reportCaption(report);
  const { text } = await printReport(report);
  assert.match(caption, /Maliyete Göre Getiri · \+%25/);
  for (const output of [text, caption]) {
    assert.match(output, /1 Açık Pozisyon · 1 Fiyat Bulundu/);
    assert.match(output, /\+%25/);
    assert.doesNotMatch(output, /6,75|[âÂ]|%62/);
  }
});
test('En yüksek kazanç, maliyete göre en yüksek getiri ve portföydeki pay bağımsızdır', async () => {
  const at = when('2025-01-08T14:00');
  const items = [
    buy('ASELS', { quantity: 90 }),
    buy('THYAO', { quantity: 10 }),
    buy('TUPRS'),
    buy('TRALT'),
    buy('AAAA'),
  ];
  const prices = {
    'bist:ASELS': quote(110, -7.33, at),
    'bist:THYAO': quote(140, -2.19, at),
    'bist:TUPRS': quote(80, 9.47, at),
    'bist:TRALT': quote(90, 1.15, at),
  };
  const r = portfolioData(items, prices, 'bist', at);
  assert.equal(r.winners[0].symbol, 'ASELS');
  assert.equal(r.bestReturns[0].symbol, 'THYAO');
  assert.equal(r.total.missing, 1);
  assert.equal(r.total.pct, (1000 / 12000) * 100);
  const { text, logos } = await printReport(r);
  assert.match(text, /Portföydeki Payı/);
  assert.match(text, /En Yüksek Getiri Oranı\nTHYAO\n\+%40/);
  assert.match(text, /5 Açık Pozisyon · 4 Fiyat Bulundu/);
  assert.match(text, /TRALT\n-%10/);
  assert.doesNotMatch(text, /9,47|7,33|2,19|1,15|Günlük|Değişim|[âÂ]/);
  assert.ok(logos.filter((k) => k === 'bist:THYAO').length >= 4);
  assert.ok(logos.includes('bist:AAAA'));
});
test('ABD hissesinin getirisinde alış kuru, güncel kur ve komisyon birlikte hesaba katılır', () => {
  const at = when('2025-01-08T20:00');
  const report = portfolioData(
    [buy('AAPL', { market: 'us', quantity: 1, price: 99, fee: 1, fx: 30 })],
    { 'us:AAPL': quote(90, -10, at), 'fx:USD': quote(40, 2, at) },
    'us',
    at,
  );
  assert.equal(report.rows[0].pct, 20);
  assert.equal(report.total.pct, 20);
  assert.match(reportCaption(report), /Getiri · \+%20/);
});
test('BIST logoları ağ olmadan gömülür. Tekrar eden logolar çoğaltılmaz, eksik görsel raporu engellemez', async () => {
  const doc = await PDFDocument.create(),
    wasm = readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm');
  const assets = [
    bist,
    bist,
    { ...bist, symbol: 'TUPRS' },
    { ...bist, symbol: 'ALTIN.S1' },
    { market: 'binance', symbol: 'ETH' },
    { market: 'binancetr', symbol: 'ETH' },
    { market: 'us', symbol: 'XYZ' },
  ];
  const seen = [];
  const marks = await reportMarks(doc, assets, wasm, async (url, options) => {
    seen.push(url);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    if (url.includes('/crypto/ETH.'))
      return new Response(readFileSync('web/icons/180.png'), {
        headers: { 'Content-Type': 'image/png' },
      });
    if (url.includes('logoapi.sh')) throw Error('Çevrimdışı');
    return new Response('bozuk', { headers: { 'Content-Type': 'image/png' } });
  });
  assert.equal(marks.get('bist:THYAO').height, 80);
  assert.equal(marks.get('bist:TUPRS').height, 80);
  assert.ok(!marks.has('bist:ALTIN.S1'));
  assert.ok(!marks.has('us:XYZ'));
  assert.ok(marks.has('binance:ETH'));
  assert.equal(marks.get('binance:ETH'), marks.get('binancetr:ETH'));
  assert.equal(seen.filter((url) => url.includes('ETH.')).length, 1);
  assert.ok(!seen.some((url) => /THYAO|ALTIN|TUPRS/.test(url)));
});

test('Açılış, öğle ve kapanış raporlarında dayanak aynı günün açılışıdır. Genel portföy maliyeti korur', async () => {
  const investments = [
    buy('THYAO', { price: 10, quantity: 30 }),
    buy('THYAO', { quantity: 10, side: 'sell', date: '2025-01-03' }),
  ];
  for (const [k, tick, time] of [
    ['open', '10:01', '10:15'],
    ['noon', '12:44', '13:00'],
    ['close', '18:10', '18:25'],
  ]) {
    const at = when('2026-12-22T' + time);
    const prices = {
      'bist:THYAO': { ...quote(12, -40, when('2026-12-22T' + tick)), previous: 20, open: 11 },
    };
    const report = portfolioData(investments, prices, 'bist-' + k, at);
    assert.equal(report.rows[0].quantity, 20);
    assert.equal(report.total.gain, 2000);
    assert.equal(report.total.opening, 22000);
    assert.equal(report.total.pct, (1 / 11) * 100);
    assert.equal(report.total.pct, report.rows[0].pct);
    const caption = reportCaption(report);
    assert.match(caption, /<b>Seansın Özeti<\/b>/);
    assert.match(caption, /1\. <b>THYAO<\/b> · \+%9,09/);
    assert.match(caption, /\n\n<i>/);
    assert.match(caption, k === 'close' ? /Kapanış Değeri/ : /Güncel Değer/);
    const { text } = await printReport(report);
    assert.match(text, /11 TL\n12 TL/);
    for (const s of [text, caption]) {
      assert.match(s, /\+%9,09/);
      assert.doesNotMatch(s, /maliyet|%20|%40|%30/iu);
    }
    assert.equal(portfolioData(investments, prices, 'bist', at).total.pct, 20);
  }
});
test('Seans toplamı açılış değerleriyle ağırlıklandırılır. Eksik açılış, eski zaman ve geçici fiyatlar hariç tutulur', async () => {
  const at = when('2026-12-22T18:25'),
    stamp = when('2026-12-22T18:10');
  const samples = [
    { open: 11, price: 12 },
    { open: 22, price: 20 },
    { open: 0 },
    { open: 10, openDate: '2026-12-21' },
    { open: 10, at: when('2026-12-21T18:10') },
    { open: 10, at: when('2026-12-22T17:45') },
    { open: 10, cached: true },
    { open: 0.4, daily: true },
  ];
  const trades = samples.map((_, i) => buy('SYM' + i, { quantity: i ? 1 : 10 }));
  const prices = Object.fromEntries(
    samples.map((q, i) => ['bist:SYM' + i, { ...quote(99, 30, stamp), ...q }]),
  );
  const r = portfolioData(trades, prices, 'bist-close', at);
  assert.equal(r.total.priced, 2);
  assert.equal(r.total.missing, 6);
  assert.equal(r.total.value, 14000);
  assert.equal(r.total.opening, 13200);
  assert.equal(r.total.gain, 800);
  assert.equal(r.total.pct, (800 / 13200) * 100);
  assert.equal(r.winners[0].symbol, 'SYM0');
  assert.equal(r.losers[0].symbol, 'SYM1');
  assert.equal(r.rows.filter((x) => x.pct == null).length, 6);
  assert.match(reportCaption(r), /En Çok Düşenler/);
  assert.ok(reportCaption(r).length <= 1024);
  const { text } = await printReport(r);
  assert.match(text, /Açılış Eksik/);
  assert.match(text, /Kapanış Eksik/);
  assert.doesNotMatch(text, /maliyet/i);
});
test('Sembol doğrulamasıyla alınan günlük açılış aynı gün yeniden kullanılır. Önceki günün açılışı taşınmaz', async (t) => {
  let at = when('2026-12-22T10:15');
  t.mock.method(Date, 'now', () => at);
  const requests = [],
    cache = new Map(),
    state = { investments: [buy('THYAO')] };
  cache.put = cache.set.bind(cache);
  const previous = when('2026-12-21T10:00') / 1000;
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(url);
    const meta = {
      symbol: 'THYAO.IS',
      currency: 'TRY',
      instrumentType: 'EQUITY',
      regularMarketPrice: 12,
      regularMarketTime: (at - 900000) / 1000,
    };
    if (url.includes('/spark?'))
      return Response.json({ spark: { result: [{ symbol: meta.symbol, response: [{ meta }] }] } });
    const today = when(now(at).date + 'T10:00') / 1000;
    return Response.json({
      chart: {
        result: [
          {
            meta,
            timestamp: [previous, today],
            indicators: {
              quote: [{ open: [111, now(at).date === '2026-12-22' ? 11 : 10], close: [13, 12] }],
            },
          },
        ],
      },
    });
  });
  let r = await sessionSummary(state, 'bist-open', cache);
  assert.equal(r.pdf.rows[0].open, 11);
  assert.equal(requests.length, 2);
  at = when('2026-12-22T18:25');
  r = await sessionSummary(state, 'bist-close', cache);
  assert.equal(requests.length, 3);
  assert.equal(r.pdf.rows[0].open, 11);
  assert.equal(r.pdf.total.gain, 1000);
  at = when('2026-12-23T10:15');
  r = await sessionSummary(state, 'bist-open', cache);
  assert.equal(requests.length, 5);
  assert.equal(r.pdf.rows[0].open, 10);
  assert.equal(r.pdf.total.gain, 2000);
});
test('ABD seansında güncel adet ve aynı kur kullanılır, geçmiş alış kuru sonucu etkilemez', () => {
  const trades = [buy('AAPL', { market: 'us', price: 5, quantity: 10, fx: 17 })];
  const at = when('2027-01-09T00:15');
  const prices = {
    'us:AAPL': { ...quote(12, 35, when('2027-01-09T00:00')), open: 11 },
    'fx:USD': quote(40, 22, at),
  };
  const r = portfolioData(trades, prices, 'us-close', at);
  assert.equal(r.sessionDate, '2027-01-08');
  assert.equal(r.total.gain, 40000);
  assert.equal(r.total.pct, 100 / 11);
  assert.match(reportCaption(r), /08\.01\.2027 · Seans Günü/);
  assert.match(reportCaption(r), /09\.01\.2027 · 00:15 TSİ/);
});

test('Kapanıştan önceki son işlem yalnızca aynı gün ve sembol için yayımlanan arşiv fiyatıyla tamamlanır', async (t) => {
  const at = when('2026-12-22T18:25'),
    q = { open: 11, price: 11.1, at: when('2026-12-22T18:05') };
  const valid = {
    HGDG_HS_KODU: 'THYAO',
    HGDG_TARIH: '22-12-2026',
    END_SEANS: 2,
    HG_KAPANIS: 12,
    HG_HACIM: 105,
  };
  let item = valid;
  const network = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(new URL(url).searchParams.get('hisse'), 'THYAO');
    return Response.json({ ok: true, value: [item] });
  });
  for (const x of [
    { ...q, open: null },
    { ...q, at: at - 900000 },
    { ...q, openDate: '2026-12-21' },
  ])
    assert.equal(await bistClosing(bist, x, at), undefined);
  assert.equal(await bistClosing(bist, q, when('2026-12-22T18:08')), undefined);
  assert.equal(network.mock.callCount(), 0);
  const price = await bistClosing(bist, q, at);
  assert.equal(price.settled, true);
  const result = portfolioData([buy('THYAO')], { 'bist:THYAO': price }, 'bist-close', at);
  assert.equal(result.total.gain, 1000);
  assert.equal(result.total.pct, 100 / 11);
  for (const bad of [
    { END_SEANS: 1 },
    { HGDG_HS_KODU: 'ASELS' },
    { HGDG_TARIH: '21-12-2026' },
    { HG_HACIM: 0 },
    { HG_KAPANIS: null },
  ]) {
    item = { ...valid, ...bad };
    assert.equal(await bistClosing(bist, q, at), undefined);
  }
});
test('Yurt dışı logolarının yedekleri dosya gönderimi için ayrılan istekleri tüketmez', async () => {
  let requests = 0;
  const rows = Array.from({ length: 60 }, (_, i) => ({ market: 'us', symbol: 'T' + (i + 100) }));
  const marks = await reportMarks({}, rows, null, async () => {
    requests++;
    return new Response('', { status: 404 });
  });
  assert.equal(requests, 36);
  assert.equal(marks.size, 0);
});

test('Sertifika kapanışında yalnızca o güne ait ALTINS1 tablosu ve tutarlı fiyatlar geçerlidir', async (t) => {
  const header =
    '<h1>ALTINS1 Tarihsel Veriler</h1><table><thead><th>Tarih</th><th>Açılış</th><th>Yüksek</th><th>Düşük</th><th>Kapanış</th></thead>';
  const html =
    header +
    '<tbody><tr><td>22 Aralık 2026</td><td>11,00</td><td>13,00</td><td>10,95</td><td>12,00</td></tr></tbody></table>';
  let page = html;
  t.mock.method(globalThis, 'fetch', async () => new Response(page));
  const cert = { market: 'bist', symbol: 'ALTIN.S1' };
  const at = when('2026-12-22T18:25');
  const price = await bistClosing(cert, undefined, at);
  assert.equal(price.open, 11);
  assert.equal(price.price, 12);
  assert.equal(price.at, when('2026-12-22T18:10'));
  for (const bad of [
    html.replace('ALTINS1', 'ALTIN'),
    html.replace('22 Aralık', '21 Aralık'),
    html.replace('12,00', '13,90'),
    html.replace('Yüksek', 'Kapanış'),
  ]) {
    page = bad;
    assert.equal(await bistClosing(cert, undefined, at), undefined);
  }
});
