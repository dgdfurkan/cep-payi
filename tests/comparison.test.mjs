import test from 'node:test';
import assert from 'node:assert/strict';
import { positions, orderPositions, trade } from '../web/js/invest.js';
import {
  compareFrom,
  comparePosition,
  compareTotals,
  recordSamples,
  localPrices,
} from '../web/js/comparison.js';
import { referenceBar, goldReference, certificateReference, references } from '../worker/reference.js';

const ts = (s) => Date.parse(s + ':00+03:00');
const current = ts('2027-03-31T15:10');
const from = compareFrom('day', current);
const a = { market: 'bist', symbol: 'ABC' };
const tx = (price, quantity, date = '2027-03-25', custom = {}) =>
  trade({ ...a, price, quantity, date, ...custom }, undefined, { date: '2027-03-31', time: '15:10' });
const q = (price, at = current) => ({ price, at });
const holding = (entries, price = 12) => positions(entries, { 'bist:ABC': q(price) })[0];

test('Dönem başı İstanbul saatine göre son 24 saat, yedi gün ve takvim ayı kadar geridedir', () => {
  assert.equal(from, ts('2027-03-30T15:10'));
  assert.equal(compareFrom('week', current), ts('2027-03-24T15:10'));
  assert.equal(compareFrom('month', current), ts('2027-02-28T15:10'));
  assert.equal(compareFrom('month', ts('2028-03-31T00:10')), ts('2028-02-29T00:10'));
  assert.equal(compareFrom('cost', current), null);
});

test('Dönem değişimi ek alımı kazanç, kısmi satışı kayıp saymaz. Yeniden açılan pozisyon eski fiyatı gerektirmez', () => {
  const old = tx(4, 10);
  const fresh = tx(11, 10, '2027-03-31', { fee: 2 });
  const sale = tx(13, 5, '2027-03-31', { side: 'sell', time: '10:00' });
  const row = holding([old, fresh, sale]);
  const compare = comparePosition(row, { 'bist:ABC': q(10, from) }, from);
  assert.equal(compare.base, 15900);
  assert.equal(compare.value, 18000);
  assert.equal(compare.gain, 2100);
  assert.equal(compare.pct, (2100 / 15900) * 100);
  assert.equal(comparePosition(row, {}, null).gain, 6600);
  assert.equal(comparePosition(holding([fresh]), {}, from).gain, 800);
  const reopened = holding([old, tx(8, 10, '2027-03-30', { side: 'sell', time: '16:00' }), fresh]);
  assert.equal(comparePosition(reopened, {}, from).gain, 800);
});

test('Döviz kuru ve varlık fiyatı aynı döneme aittir. Toplam getiri ağırlıklıdır. Eksik fiyat iki yönde de sona alınır', () => {
  const entries = [
    tx(5, 10),
    tx(7, 2, '2027-03-25', { market: 'us', symbol: 'USA', fx: 33 }),
    tx(4, 3, '2027-03-25', { symbol: 'OTHER' }),
  ];
  const rows = positions(entries, {
    'bist:ABC': q(12),
    'bist:OTHER': q(3),
    'us:USA': q(9),
    'fx:USD': q(41),
  });
  const past = {
    'bist:ABC': q(10, from),
    'us:USA': q(10, from),
    'fx:USD': q(40, from),
    'bist:OTHER': q(6, from + 1),
  };
  const list = rows.map((r) => comparePosition(r, past, from));
  const total = compareTotals(list);
  assert.equal(total.base, 90000);
  assert.equal(total.gain, -4200);
  assert.equal(total.pct, (-4200 / 90000) * 100);
  assert.equal(total.known, 2);
  assert.equal(total.missing, 1);
  for (const dir of ['asc', 'desc'])
    for (const field of ['gain', 'pct'])
      assert.equal(orderPositions(list, field, dir).at(-1).key, 'bist:OTHER');
  delete past['fx:USD'];
  assert.equal(
    comparePosition(
      rows.find((r) => r.market === 'us'),
      past,
      from,
    ).gain,
    null,
  );
  assert.equal(compareTotals([]).gain, null);
});

test('Hisse karşılaştırması yalnız geçmiş fiyatı kullanır. Tamamlanmamış mumun kapanışı ve yanlış sembol elenir', () => {
  const chart = {
    meta: { symbol: 'ABC.IS', currency: 'TRY', instrumentType: 'EQUITY' },
    timestamp: [from / 1000 - 300, from / 1000 + 300],
    indicators: { quote: [{ open: [8, 13], close: [9, 14] }] },
  };
  assert.equal(referenceBar(a, chart, from).price, 9);
  assert.equal(referenceBar(a, chart, from - 60 * 1000).price, 8);
  assert.equal(referenceBar({ ...a, symbol: 'OTHER' }, chart, from), undefined);
  assert.equal(referenceBar(a, chart, from - 600000), undefined);
  chart.meta.currency = 'USD';
  assert.equal(referenceBar(a, chart, from), undefined);
});
test('Altın arşivi tarih, ürün ve alış sütununu doğrular. Sertifikada kapanmamış gün kullanılmaz', async () => {
  const html =
    '<a href="https://altin.in/arsiv-fiyat/gram-altin/2027/03/26">Gram Altın</a></h2></li><li class="midrow alis">4500.35</li><li class="midrow satis">4580</li>';
  assert.equal(goldReference(html, 'GRA', '2027-03-26').price, 4500.35);
  assert.equal(goldReference(html, 'GRA', '2027-03-25'), undefined);
  assert.equal(goldReference(html, 'GRA', '2027-03-28').at, Date.parse('2027-03-26T23:59:59+03:00'));
  assert.equal(goldReference(html, 'GRA', '2027-04-01'), undefined);
  assert.equal(goldReference(html, 'CEYREKALTIN', '2027-03-26'), undefined);
  const cert =
    '<span>ALTINS1</span><table><tr>Tarih Kapanış Değişim Açılış</tr><tr>30 Mar 2027 Sal 71,0000 %1</tr><tr>29 Mar 2027 Pzt 70,0000 %1</tr></table>';
  assert.equal(certificateReference(cert, from).price, 70);
  assert.equal(certificateReference(cert, current).price, 71);
  assert.equal(certificateReference(cert.replace('ALTINS1', 'ABC'), from), undefined);
  await assert.rejects(references({ assets: [a], compareAt: Date.now() }));
  await assert.rejects(references({ assets: Array(13).fill(a), compareAt: Date.now() - 86400000 }));
});
test('Cihaz geçmişi yalnız altın ve sertifika fiyatlarını saklar. Daha yeni veya elle girilen fiyat dönem başına taşınmaz', (t) => {
  const memory = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = { setItem: (k, v) => memory.set(k, v), getItem: (k) => memory.get(k) };
  t.after(() => {
    if (previous) globalThis.localStorage = previous;
    else delete globalThis.localStorage;
  });
  t.mock.method(Date, 'now', () => current);
  const asset = { market: 'gold', symbol: 'GRA' };
  recordSamples({ 'gold:GRA': q(10, from - 60000), 'bist:ABC': q(8, from) });
  recordSamples({ 'gold:GRA': { ...q(11, from), source: 'Elle girildi' } });
  recordSamples({ 'gold:GRA': q(12, current) });
  assert.equal(localPrices([asset], from)['gold:GRA'].price, 10);
  assert.deepEqual(localPrices([a], from), {});
});
