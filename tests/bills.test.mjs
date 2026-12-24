import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, initial, UID, now, money } from '../web/js/domain.js';
import { localTime } from '../web/js/repeat.js';
import * as B from '../web/js/bills.js';
import { parseBill, parseWhen } from '../web/js/billtext.js';

const id = 'a'.repeat(24),
  rev = 'b'.repeat(24);
const make = (from, to, extra = {}) => {
  const b = {
    ...B.newBill('elektrik', from, to),
    id,
    title: 'Elektrik faturası',
    interval: 1,
    time: '09:00',
    ...extra,
  };
  return B.cleanBill({ first: B.firstCycle(b, '2026-12-24'), ...b }, rev);
};
const at = (day, time = '09:00') => localTime(day, time);
const said = (ts) => now(ts).date + ' ' + now(ts).time;
const op = (kind, value, base = '') => ({ kind, id: UID(), base, value });

test('aralık ay içinde ya da bir sonraki ayda biter', () => {
  const span = (b, key) => Object.values(B.billSpan(b, key)).join(' ');
  assert.equal(span(make(10, 15), '2026-12-01'), '2026-12-10 2026-12-15');
  assert.equal(span(make(28, 5), '2026-12-01'), '2026-12-28 2027-01-05');
  assert.equal(span(make(30, 5), '2027-02-01'), '2027-02-28 2027-03-05');
  assert.equal(span(make(31, 31), '2027-02-01'), '2027-02-28 2027-02-28');
  assert.equal(B.billText(make(28, 5)), "Her ayın 28'i ile sonraki ayın 5'i arası");
  assert.equal(B.billText(make(10, 15)), 'Her ay 10-15 arası');
  assert.equal(B.billText(make(31, 31)), 'Her ay, ayın son günü');
});

test('dönem başladığı aya aittir, yılbaşından sonra da', () => {
  assert.equal(make(10, 15).first, '2027-01-01');
  assert.equal(make(28, 5).first, '2026-12-01');
  assert.equal(B.firstCycle({ from: 28, to: 5 }, '2027-01-02'), '2026-12-01');
  assert.equal(B.cycleNow(make(28, 5), '2027-01-05'), '2026-12-01');
  assert.equal(B.cycleNow(make(28, 5), '2027-01-06'), '2027-01-01');
});

test('aralıktaki her gün hatırlatır, ödenince susar', () => {
  const b = make(28, 5);
  const days = B.billTimes(b, at('2026-12-24'), at('2027-01-20')).map((j) => now(j.due).date.slice(5));
  assert.deepEqual(days, [
    '12-28',
    '12-29',
    '12-30',
    '12-31',
    '01-01',
    '01-02',
    '01-03',
    '01-04',
    '01-05',
    '01-08',
  ]);
  const paid = B.cleanBill(
    { ...b, periods: { '2026-12-01': { status: 'done', paidOn: '2026-12-29' } } },
    rev,
  );
  assert.equal(said(B.nextBill(paid, at('2026-12-29')).due), '2027-01-28 09:00');
});

test('ertelenen ana kadar susar, sonra aralık kaldığı yerden sürer', () => {
  const b = make(28, 5),
    ts = at('2026-12-29', '09:12'),
    until = parseWhen('1 gün 5 saat', ts, true);
  const z = B.cleanBill(
    { ...b, periods: { '2026-12-01': { snooze: B.makeSnooze(b, '2026-12-01', until, ts) } } },
    rev,
  );
  const list = B.billTimes(z, ts + 1, at('2027-01-01')).map((j) => said(j.due));
  assert.deepEqual(list, ['2026-12-30 14:12', '2026-12-31 09:00', '2027-01-01 09:00']);
  assert.equal(B.snoozeOf({ ...z, time: '10:00' }, '2026-12-01'), null, 'saat değişince erteleme düşer');
  assert.equal(B.dueBills(z, at('2026-12-30')).length, 0, 'ertelenen gün sabahı çalmaz');
  assert.equal(
    B.dueBills(z, at('2026-12-31', '08:00'))[0].snoozed,
    true,
    'ertelenen bir gün gecikse de gider',
  );
  assert.equal(B.dueBills(b, at('2026-12-28', '09:29'))[0].due, at('2026-12-28'));
  assert.equal(B.dueBills(b, at('2026-12-28', '09:31')).length, 0);
  // Üst üste binen iki dönem ayrı ayrı gelir, işlenmiş olan yeniden gelmez
  const two = make(1, 3, { first: '2026-12-01', after: [29] });
  assert.deepEqual(
    B.dueBills(two, at('2027-01-01')).map((j) => j.key),
    ['2026-12-01', '2027-01-01'],
  );
  assert.equal(B.dueBills(two, at('2027-01-01', '09:10'), at('2027-01-01', '09:05')).length, 0);
});

test('ödeme, tutar ve gün değişikliği birbirini ezmez', () => {
  let s = { ...initial(), bills: [] };
  s = apply(s, op('bill', make(10, 15)));
  s = apply(s, op('period', { id, key: '2027-01-01', patch: { cents: 45230 } }));
  s = apply(s, op('period', { id, key: '2027-01-01', patch: { status: 'done', paidOn: '2027-01-11' } }));
  assert.deepEqual(s.bills[0].periods['2027-01-01'], {
    status: 'done',
    paidOn: '2027-01-11',
    cents: 45230,
    tracked: true,
    entry: s.entries[0].id,
  });
  s = apply(s, op('period', { id, key: '2027-01-01', patch: { status: null, paidOn: null } }));
  assert.throws(() => apply(s, op('bill', s.bills[0], 'eski')), /değişti/);
  s = apply(s, op('bill', { ...s.bills[0], from: 28, to: 5, today: '2026-12-24' }, s.bills[0].rev));
  assert.deepEqual(
    [s.bills[0].first, s.bills[0].periods],
    ['2026-12-01', { '2026-12-01': { cents: 45230 } }],
  );
  assert.equal(apply(s, op('bill-remove', { id }, s.bills[0].rev)).bills.length, 0);
});

test('ödenecekler, yaklaşanlar ve geçmiş tablosu', () => {
  const b = make(28, 5, {
    periods: { '2026-12-01': { status: 'done', paidOn: '2027-01-02', cents: 45230 } },
  });
  assert.equal(B.openBills([make(28, 5)], '2027-01-02')[0].key, '2026-12-01');
  assert.equal(B.openBills([b], '2027-01-02').length, 0);
  assert.equal(B.upcoming(b, '2027-01-02').start, '2027-01-28');
  const t = B.billTable([b], '2027-01-02');
  assert.deepEqual(t.months, ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01']);
  assert.deepEqual(
    t.rows[0].cells.map((c) => c && c.state),
    [null, null, null, 'done', 'next'],
  );
  assert.equal(B.billState(B.periodOf(make(10, 15), '2026-12-01'), '2026-12-24').text, '9 gün gecikti');
});

test('mesajın son satırı', () => {
  const b = make(28, 5),
    ts = at('2026-12-28');
  const dues = B.billTimes(b, ts + 1, at('2027-01-20')).map((j) => j.due);
  assert.equal(B.nextLine(dues, ts), '🔔 Sonraki: Yarın, 30, 31 Aralık, 1, 2, 3 Ocak · 09:00 +3');
  assert.equal(
    B.spanText('2026-12-28', '2027-01-05') + ' · ' + money(45230),
    '28 Aralık - 5 Ocak · 452,30 TL',
  );
});

test('fatura cümlesi', () => {
  const p = (t) => {
    const b = parseBill(t, '2026-12-24');
    return b && [b.title, b.from, b.to, b.first, b.auto].join('|');
  };
  const want = 'Elektrik faturası|28|5|2026-12-01|false';
  assert.equal(p("Elektrik faturası her ayın 28'i ile bir sonraki ayın 5'i arası"), want);
  assert.equal(p('Elektrik faturası 28 Aralık ile 5 Ocak arası'), want);
  assert.equal(p("Spotify her ayın 18'inde çekiliyor"), 'Spotify Premium|18|18|2027-01-01|true');
  for (const t of ['Elektrik faturası 450 TL', 'Migros 245 TL', "Gelecek ayın 5'inde faturayı öde"])
    assert.equal(p(t), null, t);
});

test('yazarak erteleme', () => {
  const ts = at('2026-12-28', '09:12');
  const w = (t, bare = true) => {
    const u = parseWhen(t, ts, bare);
    return u && B.whenText(u, ts);
  };
  const cases = {
    '45 dk': '09:57',
    15: '09:27',
    '1 gün 5 saat': 'Yarın 14:12',
    'bir buçuk saat': '10:42',
    2130: '21:30',
  };
  Object.assign(cases, {
    'akşam 8': '20:00',
    yarın: 'Yarın 09:12',
    "yarın 10'da": 'Yarın 10:00',
    "5'te": '17:00',
  });
  Object.assign(cases, {
    '2 Ocak': '2 Ocak Cumartesi 2027 09:12',
    '5 ocağa ertele': '5 Ocak Salı 2027 09:12',
  });
  for (const [t, label] of Object.entries(cases)) assert.equal(w(t), label, t);
  for (const t of ['Migros 245 TL', 'kahve 120', 'Market', '27 Aralık', 'ertele'])
    assert.equal(w(t), null, t);
  assert.equal(w('15', false), null, 'çıplak sayı yalnız süre beklenirken dakikadır');
});

test('Fatura cümlesinde tutar, saat ve ödeme aralığı birbirine karışmaz', () => {
  const b = parseBill(
    'Elektrik faturası her ayın 28’i ile 5’i arası 452,30 TL saat 10’da hatırlat',
    '2026-12-24',
  );
  assert.equal(b.periods[b.first].cents, 45230);
  assert.equal(b.time, '10:00');
  assert.equal(b.from, 28);
  assert.equal(b.to, 5);
  const sp = parseBill('Spotify her ayın 18’inde iki yüz lira elli kuruş çekiliyor', '2026-12-24');
  assert.equal(sp.periods[sp.first].cents, 20050);
  assert.equal(parseBill('Elektrik faturası 450 TL', '2026-12-24'), null);
});

test('Yıllık sigorta için ay belirtilir, tek seferlik tarih yinelenmez', () => {
  const b = parseBill('Kasko yılda bir 15 Mart’ta', '2026-12-24');
  assert.deepEqual(
    [b.title, b.type, b.first, b.interval, b.from],
    ['Kasko', 'sigorta', '2027-03-01', 12, 15],
  );
  assert.equal(parseBill('Kasko 15 Mart’ta', '2026-12-24'), null);
});
