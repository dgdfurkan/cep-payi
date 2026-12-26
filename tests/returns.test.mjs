import test from 'node:test';
import assert from 'node:assert/strict';
import { allocations, isStock, stockTimeline, returnWindow } from '../web/js/returns.js';
import { trade, positions } from '../web/js/invest.js';
import { dailyPrices, marketHistory, symbolForHistory } from '../worker/history.js';
import { logoUrl, logoSources } from '../web/js/logos.js';
const bist = { market: 'bist', symbol: 'THYAO' },
  us = { market: 'us', symbol: 'AAPL' };
const date = (n) => '2025-02-' + String(n).padStart(2, '0');
const sec = (d) => Date.parse(d) / 1000;
const lot = (day, price, quantity = 10, extra = {}) =>
  trade({ ...bist, date: date(day), quantity, price, ...extra });
const quote = (price, day = 7) => ({ price, at: Date.parse(date(day) + 'T14:00:00Z') });
const series = (...rows) => ({ closes: rows.map(([n, p]) => [date(n), p]) });
test('BIST tek başınayken hisselere açılır, piyasa payı ile portföy payı ayrı hesaplanır', () => {
  const base = { market: 'bist', quantity: 1 };
  const a = { ...base, key: 'bist:THYAO', value: 300 },
    b = { ...base, key: 'bist:ASELS', value: 100 };
  const rows = [
    b,
    a,
    { ...base, key: 'bist:XYZ', value: null },
    { ...base, key: 'bist:DEF', value: 300, quantity: 0 },
  ];
  assert.deepEqual(
    allocations(rows).items.map((r) => r.weight),
    [0.75, 0.25],
  );
  assert.equal(allocations(rows, 'markets').items[0].weight, 1);
  rows.push({ market: 'us', key: 'us:AAPL', quantity: 1, value: 600 });
  assert.deepEqual(
    allocations(rows).items.map((r) => [r.key, r.weight]),
    [
      ['us', 0.6],
      ['bist', 0.4],
    ],
  );
  assert.equal(allocations(rows, 'bist').base, 400);
  assert.equal(allocations(rows, 'bist').items[0].weight, 0.75);
  assert.deepEqual(
    allocations(rows, 'assets').items.map((r) => r.weight),
    [0.6, 0.3, 0.1],
  );
  assert.deepEqual(allocations([]).items, []);
});
test('Farklı alışlar ve kısmi satışlar kârı şişirmez, komisyon ve kuruşlar portföyle eşleşir', () => {
  const buys = [lot(3, 10, 10, { fee: 2 }), lot(4, 14, 10, { fee: 2 })];
  const sell = lot(5, 16, 5, { side: 'sell', fee: 1 });
  const rows = positions([sell, ...buys], { 'bist:THYAO': quote(9) });
  const prices = { 'bist:THYAO': series([1, 8], [3, 10], [4, 14], [5, 16], [6, 12], [7, 12], [8, 10]) };
  const { points } = stockTimeline(rows, prices, date(7));
  assert.deepEqual(
    points.map((p) => [p.date, p.gain, p.realized, p.cost]),
    [
      [date(3), -200, 0, 10200],
      [date(4), 3600, 0, 24400],
      [date(5), 7500, 1800, 18300],
      [date(6), 1500, 1800, 18300],
      [date(7), -3000, 1800, 18300],
    ],
  );
  assert.equal(points[2].sell, 1);
  assert.equal(points[1].buy, 1);
  const last = points.at(-1);
  assert.equal(last.open, rows[0].gain);
  assert.equal(last.realized, rows[0].realized);
  assert.equal(last.pct, (last.open / last.cost) * 100);
  assert.equal(last.pct, rows[0].pct);
  assert.equal(points[3].gain, 1500);
  assert.ok(points[3].pct < 0);
  assert.equal(last.latest, true);
  assert.deepEqual(returnWindow(points, '2'), points.slice(-2));
  assert.deepEqual(returnWindow(points, 'all'), points);
});
test('Tam satışla seri biter, yeniden alışta elde tutulmayan günler çizilmez', () => {
  const trades = [lot(3, 10), lot(4, 15, 10, { side: 'sell' })];
  const prices = { 'bist:THYAO': series([3, 11], [4, 18], [5, 20], [6, 21], [7, 25]) };
  const { points } = stockTimeline(positions(trades), prices, date(7));
  assert.deepEqual(
    points.map((p) => p.gain),
    [1000, 5000],
  );
  assert.equal(points[1].value, 0);
  assert.equal(points[1].pct, null);
  const open = stockTimeline(positions([...trades, lot(7, 20)]), prices, date(7)).points;
  assert.equal(open.length, 3);
  assert.ok(open[2].gap);
  assert.equal(open[2].gain, 10000);
  assert.equal(open[2].pct, 25);
});
test('ABD hissesi alış kuruyla maliyetlenir, her güne yalnız o gün bilinen kur uygulanır', () => {
  const rows = positions([lot(3, 20, 2, { ...us, fx: 35, fee: 1 })]);
  const prices = {
    'us:AAPL': series([3, 20], [4, 22], [5, 21], [19, 25]),
    'fx:USD': series([4, 36], [20, 42]),
  };
  const { points, skipped } = stockTimeline(rows, prices, date(20));
  assert.equal(skipped, 2);
  assert.deepEqual(
    points.map((p) => [p.date, p.cost, p.value, p.carried]),
    [
      [date(4), 143500, 158400, false],
      [date(5), 143500, 151200, true],
    ],
  );
  assert.equal(points[1].gain, 7700);
});
test('Karma portföyde eksik hisse sıfır sayılmaz, tatilde bilinen son kapanış taşınır', () => {
  const rows = positions([
    lot(3, 10),
    lot(3, 20, 1, { ...us, fx: 30 }),
    lot(3, 10, 1, { symbol: 'ALTIN.S1' }),
  ]);
  const prices = { 'bist:THYAO': series([3, 10], [4, 11], [6, 14]), 'fx:USD': series([3, 35]) };
  assert.equal(stockTimeline(rows, prices, date(7)).points.length, 0);
  prices['us:AAPL'] = series([3, 20], [6, 24]);
  const data = stockTimeline(rows, prices, date(7));
  assert.deepEqual(
    data.points.map((p) => p.gain),
    [10000, 11000, 28000],
  );
  assert.ok(data.points[1].carried);
  assert.equal(data.points[0].invested, 70000);
  assert.equal(isStock(rows[2]), false);
});
test('Fiyatı bilinen tek gün geçmişe yayılmaz, eski fiyat kapanışı ezmez', () => {
  const rows = positions([lot(3, 10)], { 'bist:THYAO': quote(11, 4) });
  assert.deepEqual(
    stockTimeline(rows, {}, date(6)).points.map((p) => p.date),
    [date(4)],
  );
  const prices = { 'bist:THYAO': { ...series([3, 10], [4, 13], [5, 12]), splits: [date(4)] } };
  const result = stockTimeline(rows, prices, date(6));
  assert.deepEqual(
    result.points.map((p) => p.gain),
    [0, 3000, 2000],
  );
  assert.deepEqual(result.splits, ['THYAO']);
});
test('Sembol, para birimi, fiyat ve tarih doğrulanır. Bölünmeler ayrı işaretlenir', () => {
  const meta = { symbol: 'THYAO.IS', currency: 'TRY', instrumentType: 'EQUITY' };
  const result = {
    meta,
    timestamp: [2, 3, 4, 5, 6, 7, 8].map((n) => sec(date(n))),
    indicators: { quote: [{ close: [18, 15, 0, null, NaN, 13.5, 12] }] },
    events: { splits: { a: { date: sec(date(5)) } } },
  };
  const read = () => dailyPrices(bist, { result: [result] }, date(3), date(7));
  assert.deepEqual(read(), {
    key: 'bist:THYAO',
    closes: [
      [date(3), 15],
      [date(7), 13.5],
    ],
    splits: [date(5)],
  });
  meta.currency = 'USD';
  assert.equal(read(), null);
  meta.currency = 'TRY';
  meta.symbol = 'ABC.IS';
  assert.equal(read(), null);
  assert.equal(symbolForHistory(us), 'AAPL');
  assert.throws(() => symbolForHistory({ ...bist, symbol: 'ALTIN.S1' }));
  assert.throws(() => symbolForHistory({ market: 'fx', symbol: 'EUR' }));
  assert.throws(() => symbolForHistory({ ...us, symbol: '../THYAO' }));
});
test('Londra yaz saati nedeniyle pazar akşamına düşen kur pazartesiye aittir', async () => {
  const a = { market: 'fx', symbol: 'USD' };
  const meta = { symbol: 'TRY=X', currency: 'TRY', instrumentType: 'CURRENCY' };
  const chart = {
    result: [
      {
        meta,
        timestamp: [sec('2024-06-30T23:00:00Z'), sec('2024-12-02T00:00:00Z')],
        indicators: { quote: [{ close: [32, 35] }] },
      },
    ],
  };
  assert.deepEqual(dailyPrices(a, chart, '2024-01-01', '2024-12-31').closes, [
    ['2024-07-01', 32],
    ['2024-12-02', 35],
  ]);
  await assert.rejects(marketHistory({ ...a, year: 1999 }), /yıl/);
});
test('BIST ve ABD logoları piyasa kodunu koruyan yedek kaynaklara sahiptir', () => {
  const original = logoUrl({ ...bist, symbol: 'TRALT' });
  const list = logoSources(original);
  assert.equal(list.length, 3);
  assert.ok(list[0].includes('M-GOK/Bist-Logolar@main/logos/TRALT.png'));
  assert.equal(list[1], original);
  assert.match(list[2], /TRALT\.IS\.png$/);
  assert.match(logoSources(logoUrl({ ...bist, symbol: 'DMLKT' }))[0], /DMLKT\.PNG$/);
  assert.match(logoSources(logoUrl(us))[1], /\/symbol\/AAPL\.png$/);
  assert.equal(logoUrl({ ...bist, symbol: 'ALTIN.S1' }), '');
  const coin = logoUrl({ market: 'binance', symbol: 'BTC' });
  assert.deepEqual(logoSources(coin), [coin]);
});
