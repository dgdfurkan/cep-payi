import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, money, sum } from '../web/js/domain.js';
import { analyze, breakdown, order, pct, initialFilters } from '../web/js/analytics.js';
import { chart } from '../web/js/charts.js';

const state = initial();
const date = '2027-01-05';
state.entries = [
  { id: 'a', date, time: '10:45', category: 'market', title: 'Migros', note: 'Çiğ köfte', cents: 24550 },
  { id: 'b', date: '2027-01-04', time: '09:12', category: 'market', title: 'MİGROS', cents: 75625 },
  { id: 'c', date, time: '17:12', category: 'ulasim', title: 'Taksi', cents: 12000 },
  { id: 'd', date, time: '10:11', category: 'kahve', title: 'Çay & <Kahve>', cents: 11500 },
  { id: 'e', date, time: '12:00', category: 'income', title: 'Prim', cents: 600000 },
  { id: 'f', date, time: '10:38', category: 'loan', title: 'Deniz', cents: 84000 },
  { id: 'g', date: '2026-12-31', time: '10:00', category: 'market', title: 'Migros', cents: 1900 },
];
const report = (filters = {}, excluded = []) =>
  analyze(state, date, 'month', { ...initialFilters(), ...filters }, new Set(excluded));
test('Özet yalnız seçilen dönemin harcamalarını toplar', () => {
  const r = report();
  assert.equal(r.count, 4);
  assert.equal(money(r.total), '1.236,75 TL');
  assert.equal(r.peak.id, 'b');
  assert.equal(r.average, 30919);
  assert.equal(r.merchants, 3);
  assert.equal(r.distinctDays, 2);
  for (const group of ['merchant', 'category', 'time']) {
    const list = breakdown(r, group);
    assert.equal(sum(list.flatMap((g) => g.rows)), r.total);
    assert.deepEqual(
      list.map((g) => g.index),
      list.map((_, i) => i),
    );
  }
});
test('İş yeri ve not aranabilir, Türkçe yazım farkları eşleşir', () => {
  assert.equal(report({ query: 'migros' }).count, 2);
  assert.equal(report({ query: 'cig kofte' }).total, 24550);
  assert.equal(report({ query: 'ULASIM' }).total, 12000);
  assert.equal(breakdown(report(), 'merchant')[0].total, 100175);
});
test('Kategori, tutar ve tarih sınırları birlikte uygulanır', () => {
  const f = { categories: ['market', 'ulasim'], min: 12000, max: 24550, from: date, to: date };
  assert.equal(report(f).total, 36550);
  assert.equal(report({ ...f, excludeCategories: true, min: null }).total, 11500);
  assert.equal(report({ ...f, query: 'Migros' }).total, 24550);
  assert.equal(report({ to: '2027-01-04' }).total, 75625);
});
test('Hariç tutulan kayıtlar rapordan çıkar, bütçe ve asıl işlemler değişmez', () => {
  const previous = structuredClone(state);
  const r = report({ categories: ['market'] }, ['a', 'c']);
  assert.equal(r.total, 75625);
  assert.equal(r.unfiltered, 123675);
  assert.equal(r.candidates.length, 2);
  assert.deepEqual(
    r.excluded.map((e) => e.id),
    ['a'],
  );
  assert.equal(breakdown(r, 'category')[0].count, 1);
  assert.equal(report().total, 123675);
  assert.deepEqual(state, previous);
});
test('Günlük raporda boş saatler, aylık raporda boş günler görünür', () => {
  const h = breakdown(analyze(state, date, 'day'), 'time');
  assert.equal(h.length, 24);
  assert.equal(h[10].count, 2);
  assert.equal(h[11].total, 0);
  const t = breakdown(report(), 'time');
  assert.equal(t.length, 31);
  assert.equal(t[0].total, 0);
  assert.equal(t[3].total, 75625);
  assert.equal(t[4].total, 48050);
  assert.notEqual(t[3].color, t[4].color);
  const ring = chart('ring', h, 48050, false);
  assert.match(ring, /10:00/);
  const inverted = breakdown(report({ categories: ['ulasim', 'market'], min: 10000 }), 'time');
  assert.match(chart('line', inverted, 112175, true), /1\.121,75 TL/);
  assert.match(chart('line', inverted, 112175, false), /756,25 TL/);
});
test('Maaş döneminin günleri ay sınırında doğru gruplanır', () => {
  const copy = structuredClone(state);
  copy.prefs.month = 'payday';
  const r = analyze(copy, date, 'month');
  assert.equal(r.from, date);
  assert.equal(r.to, '2027-02-04');
  assert.equal(r.total, 48050);
  assert.equal(breakdown(r, 'time')[30].key, '2027-02-04');
});
test('Tablo sıralanırken kaynak kayıtların sırası korunur', () => {
  const { included } = report();
  const ids = (rows) => rows.map((e) => e.id).join('');
  assert.equal(ids(order(included, 'oldest')), 'bdac');
  assert.equal(ids(order(included, 'high')), 'bacd');
  assert.equal(ids(order(included, 'low')), 'dcab');
  assert.equal(ids(included), 'cadb');
});
test('Grafikler tek kayıt, boş sonuç ve özel karakterleri işler', () => {
  const r = report({ categories: ['kahve'] });
  const groups = breakdown(r, 'merchant');
  for (const kind of ['pie', 'ring', 'column']) {
    const svg = chart(kind, groups, r.total);
    assert.ok(!svg.includes('<Kahve>'));
    assert.ok(svg.includes('&lt;Kahve&gt;'));
    assert.doesNotMatch(svg, /NaN|undefined/);
  }
  assert.match(chart('pie', groups, r.total), /<circle /);
  assert.equal(pct(r.total, r.total), '%100');
  assert.equal(chart('ring', [], 0), '');
  assert.equal(report({ min: 1000000 }).peak, null);
});
test('Halka merkezinde ilk dilim yerine en yüksek tutar görünür', () => {
  const t = breakdown(report(), 'time');
  const r = chart(
    'ring',
    t.map((g) => (g.index === 4 ? { ...g, total: 80000 } : g)),
    155625,
  );
  assert.match(r, /<strong>5 Ocak<\/strong>/);
});
