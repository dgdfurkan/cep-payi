import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initial, apply, operation, now, UID, select, learningKey } from '../web/js/domain.js';
import {
  assetKey,
  instrument,
  trade,
  importRows,
  positions,
  orderPositions,
  totals,
  tradeCents,
  withRates,
  unit,
} from '../web/js/invest.js';
import { nextSession } from '../web/js/sessions.js';
import { categoryOf, parseExpense } from '../web/js/parse.js';
import { firstLink, reconcile } from '../web/js/sync.js';
import { spokenExpense } from '../worker/siri.js';
import { supplementQuotes } from '../web/js/coinquotes.js';
import { readListing, catalog } from '../worker/listings.js';
import { logoUrl } from '../web/js/logos.js';
import { pricesFor, sessionSummary, certificateQuote, alternateQuote } from '../worker/market.js';
const buy = { market: 'bist', symbol: 'thyao.is', price: 100, date: '2025-03-03', quantity: 10 };
const quote = (price) => ({ price });
test('Düzeltilen kategori aynı açıklamada öğrenilir, açık ifade önceliklidir ve tercih unutulabilir', () => {
  let s = apply(
    initial(),
    operation('add', {
      category: 'market',
      title: 'Migros',
      date: buy.date,
      time: '10:00',
      cents: 12000,
    }),
  );
  assert.equal(s.prefs.learned.length, 0);
  const stale = s.prefs;
  s = apply(s, operation('edit', { ...s.entries[0], category: 'ev' }));
  s = apply(s, operation('prefs', { ...stale, payday: 12 }));
  assert.equal(categoryOf('MİGROS!', s.prefs), 'ev');
  assert.equal(parseExpense('Migros’ta 42 lira ödedim', s.prefs).category, 'ev');
  assert.equal(spokenExpense('Migros 112 TL', s.prefs).category, 'ev');
  assert.equal(parseExpense('Migros 100 TL kategorisi giyim', s.prefs).category, 'giyim');
  assert.equal(categoryOf('Migros mont', s.prefs), 'giyim');
  assert.equal(categoryOf('A101', s.prefs), 'market');
  s = apply(s, operation('edit', { ...s.entries[0], category: 'diger' }));
  assert.equal(s.prefs.learned.length, 1);
  assert.equal(spokenExpense('Migros 112 TL', s.prefs).category, 'diger');
  s = apply(s, operation('prefs', { ...s.prefs, forgetKey: learningKey('Migros') }));
  assert.equal(categoryOf('Migros', s.prefs), 'market');
  assert.equal(s.entries[0].category, 'diger');
});
test('Kategorisiz seçimi kuralı kaldırır. Gelire ve alacağa kural eklenmez', () => {
  let s = apply(
    initial(),
    operation('add', {
      category: 'kahve',
      title: 'Cadde',
      date: buy.date,
      time: '10:00',
      cents: 12000,
      learn: true,
    }),
  );
  assert.equal(firstLink(s).state.prefs.learned[0].category, 'kahve');
  for (const category of ['uncategorized', 'income', 'loan']) {
    s = apply(s, operation('edit', { ...s.entries[0], category, learn: true }));
    assert.deepEqual(s.prefs.learned, []);
  }
});
test('Birim, kur ve komisyon hesaba katılır. Kesirli tutarlar kuruşa bir kez yuvarlanır', () => {
  assert.equal(tradeCents({ price: 10.075, quantity: 1 }), 1008);
  const row = trade({
    ...buy,
    market: 'us',
    symbol: 'aapl',
    quantity: 2.5,
    price: 199,
    fx: 39.85,
    fee: 1,
  });
  const [a] = positions([row], { 'us:AAPL': quote(165), 'fx:USD': quote(42) });
  assert.equal(a.avg, 199.4);
  assert.equal(a.cost, 1986523);
  assert.equal(a.value, 1732500);
  assert.equal(a.gain, -254023);
  assert.equal(a.pct.toFixed(2), '-12.79');
  assert.equal(positions([row], { 'us:AAPL': quote(165) })[0].value, null);
});
test('Alışlar tarihe göre ağırlıklandırılır. Satıştan sonra gerçekleşen getiri ayrı kalır', () => {
  const t = trade(buy),
    second = trade({ ...buy, date: '2025-03-04', price: 200 }),
    sold = trade({ ...buy, date: '2025-03-05', side: 'sell', quantity: 5, price: 180, fee: 2 });
  const [a] = positions([sold, second, t], { 'bist:THYAO': quote(165) });
  assert.deepEqual(
    [a.quantity, a.avg, a.cost, a.realized, a.gain, a.pct],
    [15, 150, 225000, 14800, 22500, 10],
  );
  const [closed] = positions([t, { ...sold, quantity: 10 }]);
  assert.deepEqual([closed.cost, closed.value, closed.realized, closed.pct], [0, 0, 79800, null]);
  assert.throws(() => positions([sold]), /aşıyor/);
});
test('Eksik fiyatlar kayıp oluşturmaz. Filtreli portföyün yalnızca fiyatlanan kısmı değerlenir', () => {
  const list = [
    trade(buy),
    trade({ ...buy, market: 'altın', symbol: 'gram altın', quantity: 2, price: '4.500,50' }),
  ];
  const t = totals(positions(list, { 'bist:THYAO': quote(104) }));
  assert.deepEqual(t, {
    cost: 100000,
    allCost: 1000100,
    gain: 4000,
    realized: 0,
    pct: 4,
    value: 104000,
    missing: 1,
    priced: 1,
  });
  assert.equal(totals(positions(list)).pct, null);
});
test('İçe aktarma satır, tarih, kur, hisse, altın ve referans doğrulaması yapar', () => {
  const sample = readFileSync('docs/yatirim-ornek.json', 'utf8');
  const { rows } = importRows(sample);
  assert.deepEqual(rows.map(assetKey), [
    'bist:THYAO',
    'us:AAPL',
    'gold:GRA',
    'gold:CEYREKALTIN',
    'fx:USD',
  ]);
  assert.equal(importRows(sample, rows).duplicates, 5);
  assert.equal(importRows([buy, buy, { ...buy, ref: '2' }]).rows.length, 2);
  assert.equal(
    importRows([
      { ...buy, ref: 'a' },
      { ...buy, price: 90, ref: 'a' },
    ]).duplicates,
    1,
  );
  for (const bad of [
    { market: 'us', symbol: 'AAPL' },
    { symbol: null },
    { quantity: 0 },
    { quantity: -1 },
    { price: Infinity },
    { price: 0 },
    { time: '24:04' },
    { date: '2025-02-29' },
    { market: 'gold', symbol: 'çeyrek', quantity: 0.4 },
  ]) {
    assert.throws(() => importRows([buy, { ...buy, ...bad }]), /2\. satır/);
  }
});
test('İşlem zamanı ve yönü denetlenir. Önceki alış kaldırılırsa açık satış korunur', () => {
  assert.throws(
    () => trade({ ...buy, time: '11:01' }, UID(), { date: buy.date, time: '11:00' }),
    /Gelecek/,
  );
  const { rows } = importRows([{ ...buy, date: '2025-03-04', side: 'sell' }, buy]);
  const s = apply(initial(), operation('trade-import', { rows }));
  assert.equal(s.investments.length, 2);
  assert.throws(() => apply(s, operation('trade-remove', s.investments[1])), /aşıyor/);
  assert.equal(select(s, buy.date, 'month').length, 0);
  assert.equal(firstLink(s).state.investments.length, 2);
  const other = apply(s, operation('trade', { ...s.investments[1], quantity: 20 }));
  const local = operation('trade', { ...s.investments[1], quantity: 25 });
  assert.throws(() => apply(other, local), /başka/);
  assert.equal(reconcile(other, [local], true).state.investments.at(-1).quantity, 25);
  assert.equal(reconcile(other, [local], false).state.investments.at(-1).quantity, 20);
});
test('Seans saati yılbaşı, resmî tatil, yarım gün, yaz saati ve gece yarısında doğrudur', () => {
  const next = (key, stamp) => now(nextSession(key, Date.parse(stamp + ':00+03:00')));
  assert.deepEqual(next('bist-open', '2026-12-31T16:10'), { date: '2027-01-04', time: '10:00' });
  assert.deepEqual(next('bist-close', '2027-03-08T10:00'), { date: '2027-03-08', time: '12:40' });
  assert.deepEqual(next('bist-open', '2027-03-08T11:00'), { date: '2027-03-12', time: '10:00' });
  assert.deepEqual(next('us-open', '2027-01-18T08:00'), { date: '2027-01-19', time: '17:30' });
  assert.deepEqual(next('us-close', '2027-01-08T19:00'), { date: '2027-01-09', time: '00:00' });
  assert.deepEqual(next('us-open', '2027-06-03T10:00'), { date: '2027-06-03', time: '16:30' });
  assert.deepEqual(next('us-close', '2027-11-25T18:00'), { date: '2027-11-26', time: '21:00' });
});
test('Fiyat isteği yalnız izin verilen varlıkları içerir. Piyasa yanıtsız kalırsa özet kısmi gösterilir', async (t) => {
  assert.throws(() => instrument('us', 'abc/xx'));
  await assert.rejects(pricesFor({ assets: Array(13).fill(buy) }));
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    if (url.includes('truncgil'))
      return Response.json({
        meta: { base: 'TRY', updated_at: '2025-10-20 18:30:01' },
        data: { USD: { buying: 40, selling: 41 }, GRA: { buying: 5000, selling: 5010 } },
      });
    if (url.includes('THYAO.IS'))
      return Response.json({
        chart: {
          result: [
            {
              meta: {
                symbol: 'THYAO.IS',
                currency: 'TRY',
                instrumentType: 'EQUITY',
                regularMarketPrice: 105,
                regularMarketTime: 1748957400,
              },
            },
          ],
        },
      });
    throw Error('timeout');
  });
  const assets = [buy, { market: 'fx', symbol: 'USD' }, { market: 'gold', symbol: 'GRA' }];
  const { prices } = await pricesFor({ assets });
  assert.equal(prices['gold:GRA'].price, 5000);
  assert.equal(prices['fx:USD'].ask, 41);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((s) => !s.includes('quantity')));
  const result = await sessionSummary(
    { investments: [trade(buy), trade({ ...buy, symbol: 'ASELS' })] },
    'bist-open',
  );
  assert.match(result.text, /1 varlık/);
  assert.match(result.text, /50,00 TL/);
  assert.match(result.text, /%5/);
  const past = await pricesFor({ assets: assets.slice(2), at: Date.parse('2025-06-02') });
  assert.deepEqual(past.prices, {});
});

test('Sertifika tüm yazım biçimlerinde aynı varlıktır ve gram altınla birleştirilmez', () => {
  for (const symbol of ['altın s1', 'ALTINS1', 'ALTIN.S1', 'ALTIN-S1.IS']) {
    const t = trade({ ...buy, symbol });
    assert.equal(assetKey(t), 'bist:ALTIN.S1');
    assert.equal(unit(t), 'sertifika');
  }
  assert.equal(instrument('bist', 'TSTXYZ').symbol, 'TSTXYZ');
  assert.throws(() => trade({ ...buy, symbol: 'ALTINS1', quantity: 1.2 }), /tam sayı/);
  assert.throws(() => instrument('bist', 'ALTIN.S2'));
  const { rows } = importRows([
    { ...buy, symbol: 'ALTINS1' },
    { ...buy, symbol: 'ALTIN.S1' },
    { ...buy, market: 'gold', symbol: 'gram altın' },
  ]);
  assert.deepEqual(rows.map(assetKey), ['bist:ALTIN.S1', 'gold:GRA']);
});
test('Sertifika fiyatı yalnız doğru başlıktan, açık fiyat ve geçerli İstanbul zamanı ile alınır', () => {
  const card =
    '<h1 class="mr">DARPHANE ALTIN SERTIFIKASI (ALTINS1) Hisse Senedi</h1><div class="x unit-price"><div class="data-value"><span></span> 64,19 </div><span>Son: 3 Nisan 2025 12:08</span>';
  const parsed = certificateQuote(card);
  assert.equal(parsed.price, 64.19);
  assert.equal(parsed.at, Date.parse('2025-04-03T09:08:00Z'));
  for (const bad of [
    card.replace('ALTINS1', 'GRA'),
    card.replace('64,19', '64,19 21,55'),
    card.replace('12:08', '24:03'),
    card.replace('3 Nisan', '31 Nisan'),
  ])
    assert.equal(certificateQuote(bad), undefined);
});
test('Alış günleri ve miktarları farklı olduğunda kur ve birim maliyeti ayrı ağırlıklandırılır', () => {
  const pair = (market, symbol, more) => trade({ ...buy, market, symbol, ...more });
  const fx = positions([
    pair('fx', 'USD', { quantity: 100, price: 30 }),
    pair('fx', 'USD', { date: '2025-04-03', quantity: 300, price: 40 }),
  ])[0];
  assert.equal(fx.avgTL, 37.5);
  const us = positions([
    pair('us', 'AAPL', { date: '2025-04-02', quantity: 3, price: 120, fx: 40 }),
    pair('us', 'AAPL', { quantity: 1, price: 100, fx: 30 }),
  ])[0];
  assert.deepEqual([us.avg, us.avgTL, us.cost], [115, 4350, 1740000]);
  const rows = [
    trade({ ...buy, quantity: 3, price: 30, fee: 1 }),
    trade({ ...buy, date: '2025-04-02', quantity: 7, price: 40, fee: 2 }),
    trade({ ...buy, date: '2025-04-03', side: 'sell', quantity: 4, price: 50, fee: 1 }),
  ];
  const [a] = positions(rows.reverse());
  assert.deepEqual([a.quantity, a.avgTL, a.cost, a.realized], [6, 37.3, 22380, 4980]);
});
test('İki Binance hesabı ayrı kalır. Aynı borsadaki alışlar işlem gününün USDT kuru ile birleşir', () => {
  const { rows } = importRows(readFileSync('docs/yatirim-kripto-ornek.json', 'utf8'));
  assert.equal(rows.length, 4);
  assert.deepEqual(withRates(rows).map(assetKey), [
    'bist:ALTIN.S1',
    'binancetr:USDT',
    'binance:BTC',
    'binancetr:BTC',
  ]);
  const st = apply(initial(), operation('trade-import', { rows }));
  assert.equal(st.investments.length, 4);
  assert.equal(importRows(rows, st.investments).duplicates, 4);
  const prices = {
    'binance:BTC': quote(100000),
    'binancetr:USDT': quote(39),
    'binancetr:BTC': quote(3750000),
  };
  const [, globalBTC, localBTC] = positions(rows, prices);
  assert.deepEqual(
    [globalBTC.quantity, globalBTC.avg, globalBTC.avgTL, globalBTC.value, globalBTC.gain],
    [0.004, 87500, 3285000, 1560000, 246000],
  );
  assert.deepEqual([localBTC.quantity, localBTC.avg, localBTC.value], [0.002, 3400000, 750000]);
  assert.equal(positions(rows, { 'binance:BTC': quote(100000), 'fx:USD': quote(39) })[1].value, null);
  assert.equal(instrument('Binance TR', 'btc_try').symbol, 'BTC');
  assert.throws(() => instrument('Binance', 'BTC/TRY'), /borsayla/);
  assert.throws(() => trade({ ...buy, market: 'binance', symbol: 'BTC' }), /USDT/);
  assert.equal(
    tradeCents(
      trade({
        ...buy,
        market: 'binance',
        symbol: 'SHIB',
        quantity: 1000000,
        price: 0.00001234,
        fx: 40,
        fee: 0.001,
      }),
    ),
    49364,
  );
});
test('İki kripto piyasasında doğru parite seçilir, geçmişte yalnız seçilen dakikanın açılışı kullanılır', async (t) => {
  const at = Date.parse('2025-05-02T09:34:00Z');
  t.mock.method(Date, 'now', () => at + 120000);
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = new URL(url),
      pair = u.searchParams.get('symbol'),
      past = Number(u.searchParams.get('startTime'));
    const candle = {
      BTCUSDT: [at, 84000, 0, 0, 85000],
      BTCTRY: [at, 3250000, 0, 0, 3260000],
      USDTTRY: [at, 38.37, 0, 0, 38.38],
    }[pair];
    if (!candle || (past && Number(u.searchParams.get('endTime')) !== past + 59999))
      return Response.json([]);
    return Response.json([candle]);
  });
  const assets = withRates([{ market: 'binance', symbol: 'BTC' }]);
  const from = await pricesFor({ assets, at });
  assert.equal(from.prices['binance:BTC'].price, 84000);
  assert.equal(from.prices['binancetr:USDT'].price, 38.37);
  assert.deepEqual((await pricesFor({ assets, at: at + 60000 })).prices, {});
  const live = await pricesFor({ assets: [...assets, { market: 'binancetr', symbol: 'BTC' }] });
  assert.equal(live.prices['binancetr:BTC'].price, 3260000);
  assert.equal(live.prices['binance:BTC'].price, 85000);
});
test('Piyasa dizinleri hisse sınıflarını ayırır, test kayıtlarını ve ters pariteleri göstermez', () => {
  assert.deepEqual(
    readListing('bist', String.raw`{\"kapMemberTitle\":\"DENEME A.Ş.\",\"stockCode\":\"ABCDE,ABCDEF\"}`),
    [
      ['ABCDE', 'DENEME'],
      ['ABCDEF', 'DENEME'],
    ],
  );
  assert.deepEqual(
    readListing(
      'us',
      'Symbol|Security Name|Market Category|Test Issue\nAAPL|Apple Inc. - Common Stock|Q|N\nXXXX|Test|Q|Y',
    ),
    [['AAPL', 'Apple Inc.']],
  );
  assert.deepEqual(
    readListing(
      'us',
      'ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue\nBRK.B|Berkshire|N|BRKB|N|100|N',
    ),
    [['BRK-B', 'Berkshire']],
  );
  assert.deepEqual(
    readListing(
      'binancetr',
      JSON.stringify({
        data: {
          list: [
            { quoteAsset: 'TRY', baseAsset: 'BTC' },
            { quoteAsset: 'USDT', baseAsset: 'ETH' },
          ],
        },
      }),
    ),
    [['BTC', '']],
  );
  assert.deepEqual(
    readListing(
      'binance',
      JSON.stringify([
        { symbol: 'BTCUSDT', volume: 3 },
        { symbol: 'ETHUSDT', volume: 0 },
        { symbol: 'BTCTRY', volume: 1 },
      ]),
    ),
    [['BTC', '']],
  );
});
test('Logo adreslerinde yalnız geçerli semboller kullanılır. İşlem bilgisi ve not gönderilmez', () => {
  assert.match(logoUrl({ ...buy, symbol: 'THYAO', note: 'özel' }), /\/THYAO\.png$/);
  assert.equal(logoUrl({ market: 'us', symbol: 'AAPL' }), 'https://logoapi.sh/ticker/AAPL.png');
  assert.equal(logoUrl({ market: 'binancetr', symbol: 'BTC' }), 'https://logoapi.sh/crypto/BTC.png');
  for (const [market, symbol] of [
    ['bist', 'ALTIN.S1'],
    ['bist', 'ALTINS1'],
    ['fx', 'USD'],
    ['us', '../../ABC'],
  ])
    assert.equal(logoUrl({ market, symbol }), '');
});

test('Servis yanıt vermezse borsaların son listeleri ayrı ayrı kullanılabilir', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  for (const m of ['binance', 'binancetr']) {
    const { asOf, rows } = await catalog(m);
    assert.match(asOf, /^\d{4}-\d{2}-\d{2}$/);
    const codes = rows.map(([s]) => instrument(m, s).symbol);
    assert.ok(codes.includes('BTC'));
    assert.equal(codes.includes('USDT'), m === 'binancetr');
    assert.equal(new Set(codes).size, codes.length);
  }
  await assert.rejects(catalog('fake'));
});
test('İkincil fiyat aynı Binance çiftine ve yakın bir zamana ait olmalı, cihazda borsanın verisi önceliklidir', async (t) => {
  const asset = { market: 'binancetr', symbol: 'BTC' };
  const current = Date.now() - 30000,
    last_traded_at = new Date(current).toISOString();
  const data = {
    market: { identifier: 'binance' },
    base: 'BTC',
    target: 'TRY',
    last: 2500000,
    last_traded_at,
  };
  const q = alternateQuote(asset, [data]);
  assert.equal(q.indicative, true);
  for (const bad of [
    { target: 'USD' },
    { target: 'USDT' },
    { market: { identifier: 'other' } },
    { last: 0 },
    { is_stale: true },
    { is_anomaly: true },
    { last_traded_at: '2020-01-01' },
  ]) {
    assert.equal(alternateQuote(asset, [{ ...data, ...bad }]), undefined);
  }
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return Response.json([[current, 2450000, 0, 0, 2500123]]);
  });
  const prices = { 'binancetr:BTC': q, 'binance:BTC': quote(80000) };
  await supplementQuotes([asset, { market: 'binance', symbol: 'BTC' }, buy], undefined, prices);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(new URL(calls[0].url).searchParams.get('symbol'), 'BTCTRY');
  assert.equal(prices['binancetr:BTC'].price, 2500123);
  assert.equal(prices['binance:BTC'].price, 80000);
});

test('Portföy sıralaması tutar ve yüzdeyi ayırır, eksik fiyatları her iki yönde en sona alır', () => {
  const data = [
    ['CCC', 0, -50, -4],
    ['AAA', 4900, -100, -2],
    ['DDD', null, null, null],
    ['BBB', 100, 10, 11],
    ['EEE', 30, 20, 8],
  ].map(([symbol, value, gain, pct]) => ({
    key: 'bist:' + symbol,
    market: 'bist',
    symbol,
    quantity: 1,
    value,
    gain,
    pct,
  }));
  const all = data.map((x) => x.symbol);
  const symbols = (field, dir) => orderPositions(data, field, dir).map((x) => x.symbol);
  for (const [field, sorted] of [
    ['value', ['CCC', 'EEE', 'BBB', 'AAA']],
    ['gain', ['AAA', 'CCC', 'BBB', 'EEE']],
    ['pct', ['CCC', 'AAA', 'EEE', 'BBB']],
  ]) {
    assert.deepEqual(symbols(field, 'asc'), [...sorted, 'DDD']);
    assert.deepEqual(symbols(field, 'desc'), [...sorted.reverse(), 'DDD']);
  }
  assert.deepEqual(symbols('name', 'asc'), ['AAA', 'BBB', 'CCC', 'DDD', 'EEE']);
  assert.deepEqual(symbols('name', 'desc'), ['EEE', 'DDD', 'CCC', 'BBB', 'AAA']);
  assert.deepEqual(
    data.map((x) => x.symbol),
    all,
  );
  const closed = { ...data[0], quantity: 0, realized: 250, gain: 0, pct: null };
  assert.equal(orderPositions([closed, data[3]], 'gain', 'desc')[0], closed);
  assert.equal(orderPositions([closed, data[3]], 'pct', 'asc')[1], closed);
});
test('Elle yenilemede hisse, sertifika, kur ve kripto istekleri yeni veri ister. Olağan istekte önbellek korunur', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return Response.json({});
  });
  const assets = withRates([
    buy,
    { market: 'us', symbol: 'AAPL' },
    { market: 'bist', symbol: 'ALTIN.S1' },
    { market: 'binance', symbol: 'BTC' },
  ]);
  await pricesFor({ assets });
  assert.ok(calls.length >= assets.length);
  assert.ok(calls.every((c) => c.options.cf?.cacheEverything === true));
  calls.length = 0;
  await pricesFor({ assets, refresh: true });
  assert.ok(calls.length >= assets.length);
  assert.ok(calls.every((c) => c.options.cache === 'no-store' && !c.options.cf));
  calls.length = 0;
  await pricesFor({ assets: [buy], at: Date.parse('2025-07-04T12:00:00Z'), refresh: true });
  assert.equal(calls[0].options.cf.cacheEverything, true);
  calls.length = 0;
  await supplementQuotes(assets, null, {}, true);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.options.cache === 'no-store' && c.options.credentials === 'omit'));
});
