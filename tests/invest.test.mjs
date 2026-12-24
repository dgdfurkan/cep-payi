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
  totals,
  tradeCents,
} from '../web/js/invest.js';
import { nextSession } from '../web/js/sessions.js';
import { categoryOf, parseExpense } from '../web/js/parse.js';
import { firstLink, reconcile } from '../web/js/sync.js';
import { spokenExpense } from '../worker/siri.js';
import { pricesFor, sessionSummary } from '../worker/market.js';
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
