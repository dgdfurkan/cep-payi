import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initial,
  entryTitle,
  UID,
  money,
  parseMoney,
  operation,
  apply,
  available,
  select,
  sum,
  range,
  now,
  balance,
  validDate,
  cleanPrefs,
} from '../web/js/domain.js';
import { parseExpense, parseReport } from '../web/js/parse.js';

const at = { date: '2027-01-05', time: '18:42' };
const p = initial().prefs;
const entry = (date, cents, category = 'market') =>
  operation('add', { date, cents, category, time: at.time, title: 'Migros' });

test('TL tutarları kuruşa kayıpsız çevrilir', () => {
  for (const [s, n] of [
    ['1.234,56 TL', 123456],
    ['0,01', 1],
    ['₺ 25.5', 2550],
    ['1.000', 100000],
    ['1.234.567,89', 123456789],
  ]) {
    assert.equal(parseMoney(s), n);
    assert.equal(parseMoney(money(n)), n);
  }
  for (const s of ['', '0', '-25', '1,234', '5 TL 10 TL', '2e3', '1.2.3', 'NaN', '1000000000'])
    assert.equal(parseMoney(s), null);
});

test('Türkçe ekler, satıcı adları, sesle yazılmış sayılar ve kategori eşleştirmesi', () => {
  for (const [text, title, cents, category] of [
    ['Migros’ta iki yüz kırk beş lira elli kuruş harcadım.', 'Migros', 24550, 'market'],
    ["MİGROS'TAN 1.005,75 TL'lik alışveriş yaptım.", 'Migros', 100575, 'market'],
    ['A 101’den 42,65 TL', 'A101', 4265, 'market'],
    ['Starbaks’ta yüz yirmi beş buçuk lira', 'Starbucks', 12550, 'kahve'],
    ['BİM · 98,05 TL', 'BİM', 9805, 'market'],
    ['Kahveye seksen lira verdim', 'Kahve', 8000, 'kahve'],
    ['Bir kahve aldım, 120 lira ödedim.', 'Kahve', 12000, 'kahve'],
    ['Kira için on iki bin beş yüz TL ödedim', 'Kira', 1250000, 'ev'],
    ['Taksi 50 kuruş', 'Taksi', 50, 'ulasim'],
    ['İlaç 15 TL', 'İlaç', 1500, 'saglik'],
    ['Öğle yemeği 400 TL', 'Öğle Yemeği', 40000, 'yemek'],
  ])
    assert.deepEqual(parseExpense(text, p, at), { ...at, title, cents, category }, text);
  for (const text of [
    'Migros 200 TL taksi 50 TL',
    'Market -5',
    'Migros 0 TL',
    'Market',
    'Market sekiz dokuz TL',
    'Market 30 lira 125 kuruş',
  ])
    assert.equal(parseExpense(text, p, at).cents, null, text);
});
test('Bugün ve dün ifadeleri seçili güne göre kaymaz', () => {
  for (const [prefix, date] of [
    ['Dün', '2027-01-04'],
    ['Bugün', '2027-01-05'],
    ['Önceki gün', '2027-01-03'],
    ['', '2027-01-01'],
  ]) {
    const e = parseExpense(prefix + ' BİM 50 TL', p, at, '2027-01-01');
    assert.equal(e.date, date);
    assert.equal(e.title, 'BİM');
  }
});
test('Telegram hem kategori adını hem de dönem ve görünüm içeren soruları anlar', () => {
  for (const [query, category, period, format] of [
    ['Market', 'market', 'month', 'both'],
    ['Market bu hafta tablo', 'market', 'week', 'table'],
    ['Bu ay yemek grafiği', 'yemek', 'month', 'chart'],
    ['Bu haftaki ulaşım harcamalarımı grafik olarak göster.', 'ulasim', 'week', 'chart'],
    ['Bugün kahve tablosu', 'kahve', 'day', 'table'],
    ['/grafik@cep_bot sağlık', 'saglik', 'month', 'chart'],
    ['/ozet', 'all', 'month', 'both'],
    ['/tablo', 'all', 'month', 'table'],
  ])
    assert.deepEqual(parseReport(query, p, at), { category, period, format, date: at.date }, query);
  assert.equal(parseReport('Dün market', p, at).date, '2027-01-04');
  assert.equal(parseReport('Market 30 TL', p, at), null);
  assert.equal(parseReport('Market', { ...p, report: 'chart' }, at).format, 'chart');
});
test('Özel kategori aynı adla iki kez eklenemez ve raporda kullanılabilir', () => {
  const id = UID();
  const prefs = cleanPrefs(
    { ...p, custom: { [id]: ['Evcil hayvan'] }, limits: { [id]: { month: 25000 } } },
    UID(),
  );
  assert.equal(parseReport('Evcil hayvan tablo', prefs, at).category, id);
  assert.equal(parseExpense('Evcil hayvan 250 TL', prefs, at).category, id);
  for (const name of ['SaGLIK', 'Market', 'evcil hayvan', '<b>', 'Genel'])
    assert.throws(() => cleanPrefs({ ...prefs, custom: { ...prefs.custom, [UID()]: [name] } }, UID()));
});
test('İstanbul gece yarısı, artık yıl ve pazartesi başlangıcı', () => {
  assert.deepEqual(now(Date.parse('2026-12-31T21:00:00.000Z')), { date: '2027-01-01', time: '00:00' });
  assert.equal(validDate('2027-02-29'), false);
  assert.equal(validDate('2028-02-29'), true);
  assert.deepEqual(range(p, '2027-01-01', 'week'), { from: '2027-01-01', to: '2027-01-03' });
  assert.deepEqual(range(p, '2027-01-04', 'week'), { from: '2027-01-04', to: '2027-01-10' });
  assert.deepEqual(range(p, '2028-02-02', 'month'), { from: '2028-02-01', to: '2028-02-29' });
});
test('İlk dört gün, maaş dönemi ve takvim ayı birbirinden ayrılır', () => {
  const payroll = { ...p, month: 'payday' };
  assert.deepEqual(range(payroll, '2026-12-31', 'month'), { from: '2026-12-05', to: '2026-12-31' });
  assert.deepEqual(range(payroll, '2027-01-01', 'month'), { from: '2027-01-01', to: '2027-01-04' });
  assert.deepEqual(range(payroll, '2027-01-05', 'month'), { from: '2027-01-05', to: '2027-02-04' });
  assert.deepEqual(range(p, '2027-01-05', 'month'), { from: '2027-01-01', to: '2027-01-31' });
});
test('Yalnızca tanımlanmış limitler gösterilir ve aşım doğru hesaplanır', () => {
  const s = [
    entry('2027-01-04', 75625),
    entry(at.date, 24550),
    entry(at.date, 12000, 'ulasim'),
    entry('2026-12-31', 50000),
  ].reduce(apply, initial());
  assert.deepEqual(available(s, at.date, 'market'), []);
  const state = apply(
    s,
    operation('prefs', {
      ...s.prefs,
      limits: { all: { day: 100000, week: 150000 }, market: { month: 100000 } },
    }),
  );
  const rows = available(state, at.date, 'market');
  assert.deepEqual(
    rows.map((v) => v.left),
    [63450, 37825, -175],
  );
  assert.equal(balance(rows[2].left), '1,75 TL aşıldı');
  assert.equal(balance(0), 'Limit doldu');
  assert.equal(sum(select(state, at.date, 'month')), 112175);
  assert.equal(available(state, at.date, 'ulasim').length, 2);
});
test('Eski bir sürüm yeni değişikliği ezemez', () => {
  const s = apply(initial(), entry(at.date, 10));
  const e = s.entries[0];
  const revised = apply(s, operation('edit', { ...e, cents: 35 }));
  assert.throws(() => apply(revised, operation('remove', e)), /başka/);
  assert.throws(() => apply(revised, operation('edit', { ...e, cents: 45 })), /başka/);
  assert.equal(apply(revised, operation('remove', revised.entries[0])).entries.length, 0);
  assert.equal(s.entries[0].cents, 10);
  for (const invalid of [
    { category: '__proto__' },
    { date: '2027-02-30' },
    { cents: 0 },
    { time: '25:00' },
    { title: ' ' },
  ])
    assert.throws(() => apply(s, operation('edit', { ...e, ...invalid })));
});

test('İşlem adında Türkçe harfler, marka yazımı ve kesme işareti korunur. Notun yazımı değişmez', () => {
  for (const [source, expected] of [
    ['migros yemek çiğ köfte', 'Migros Yemek Çiğ Köfte'],
    ["BİM'den içecek ve ıslak mendil", "BİM'den İçecek ve Islak Mendil"],
    ['a101’de çocuk için çorap', 'A101’de Çocuk için Çorap'],
    ['iPhone kılıfı / şarj kablosu', 'iPhone Kılıfı / Şarj Kablosu'],
    ['İBB otopark ücreti', 'İBB Otopark Ücreti'],
  ]) {
    assert.equal(entryTitle(source), expected);
    assert.equal(entryTitle(expected), expected);
  }
  const voice = parseExpense('migros yemek çiğ köfte 300 TL yemek kategorisi', p, at);
  assert.deepEqual(voice, { ...at, title: 'Migros Yemek Çiğ Köfte', category: 'yemek', cents: 30000 });
  const note = 'bu not olduğu gibi kalsın.';
  const op = operation('add', { ...voice, title: 'iş çıkışı yemek', note });
  const e = apply(initial(), op).entries[0];
  assert.equal(e.title, 'İş Çıkışı Yemek');
  assert.equal(e.note, note);
});
