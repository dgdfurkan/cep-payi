import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { workflow } from '../scripts/shortcut.mjs';
import { spokenExpense, SpokenError } from '../worker/siri.js';
import { initial, cleanPrefs, operation, apply, select, sum, available } from '../web/js/domain.js';

const at = { date: '2027-01-05', time: '12:03' };
const id = 'aileharcamasi123';
const p = cleanPrefs(
  {
    ...initial().prefs,
    custom: { [id]: ['Aile Desteği', 'users', '#238247'] },
    limits: { all: { day: 50000 }, market: { day: 10000 } },
  },
  '',
);
const parse = (text) => spokenExpense(text, p, at);

test('Siri ürünü ve mağazayı tanır, kullanıcının söylediği kategoriye öncelik verir', () => {
  for (const [text, title, cents, category] of [
    ['migros yemek çiğ köfte 300 TL yemek kategorisi', 'Migros Yemek Çiğ Köfte', 30000, 'yemek'],
    [
      'Migros’ta iki yüz kırk beş lira elli kuruş harcadım. Kategorisi market.',
      'Migros',
      24550,
      'market',
    ],
    ['Migros’ta iki yüz kırk beş lira elli kuruş harcadım.', 'Migros', 24550, 'market'],
    ['Migros’ta 250 TL harcadım, kategorisi yemek.', 'Migros', 25000, 'yemek'],
    ['Kategori ulaşım. Taksiye 225 TL ödedim.', 'Taksi', 22500, 'ulasim'],
    ['MİGROS 1.000,05 lira market kategorisine ekle', 'Migros', 100005, 'market'],
    ['A 101’den 2 bin 350 TL harcama yaptım.', 'A101', 235000, 'market'],
    ['500 TL’lik bir alışveriş yaptım.', 'Harcama', 50000, 'uncategorized'],
    ['Harcama ekle, 250 lira harcadım.', 'Harcama', 25000, 'uncategorized'],
    ['Kira için 12 bin beş yüz lira ödedim', 'Kira', 1250000, 'ev'],
    ['Eşime 1.500 lira verdim. Kategorisi aile desteği olsun.', 'Eşime', 150000, id],
    ['150 lira harcama yaptım kategori market', 'Market', 15000, 'market'],
    ['Öğle yemeği için 400 TL ödedim, kategorisi de yemek olsun', 'Öğle Yemeği', 40000, 'yemek'],
    ['Kahveye 85 buçuk lira verdim', 'Kahve', 8550, 'kahve'],
    ['Kahve 50 kuruş', 'Kahve', 50, 'kahve'],
    ['Starbucks 120 lira, kategori olarak kahve seç', 'Starbucks', 12000, 'kahve'],
    ['BİM 1 lira', 'BİM', 100, 'market'],
  ])
    assert.deepEqual(parse(text), { ...at, title, category, cents }, text);
});
test('Tanınmayan kategori notta kalır, tanınan ayakkabı Giyim altında kaydedilir', () => {
  const text = 'Ayakkabı için 675 lira verdim. Kategorisi spor kıyafeti.';
  const e = parse(text);
  assert.equal(e.note, text);
  assert.equal(e.category, 'giyim');
  assert.equal(e.title, 'Ayakkabı');
  assert.equal(Object.keys(p.custom).length, 1);
});
test('Adet, kişi sayısı ve nottaki sayılar harcama tutarına karışmaz', () => {
  assert.deepEqual(parse('İki kişilik yemek için 450 TL harcadım. Kategorisi yemek. Not: 3. masa'), {
    ...at,
    title: 'İki Kişilik Yemek',
    cents: 45000,
    category: 'yemek',
    note: '3. masa',
  });
  assert.equal(parse('3 tane kahve 225 TL').cents, 22500);
  assert.throws(() => parse('2 paket kahve'), SpokenError);
  assert.throws(() => parse('Yemek 500 TL kategori market kategori yemek'), SpokenError);
});
test('Dün, önceki gün ve saat ifadeleri', () => {
  assert.deepEqual(parse('Dün saat 18.45’te Migros 153,70 TL'), {
    title: 'Migros',
    date: '2027-01-04',
    time: '18:45',
    cents: 15370,
    category: 'market',
  });
  assert.equal(parse('Önceki gün 14:10 çay 40 TL').date, '2027-01-03');
  assert.equal(parse('Çay 14.10 TL').cents, 1410);
});
test('Tutar yoksa, belirsizse, işlem harcama değilse kayıt oluşmaz', () => {
  for (const text of [
    'Bir kahve içtim',
    'Bir harcama yaptım.',
    '0 TL',
    'Migros',
    'İki üç lira',
    'Taksi 20 TL kahve 70 TL',
    'Maaşım 25000 TL yattı',
    'Deniz’e 400 lira borç verdim',
    'eksi 200 TL',
    '- 25 TL',
    '50 TL harcamadım',
    'saat 25:30 kahve 90 TL',
    '',
    'x'.repeat(241),
    null,
    32,
  ]) {
    assert.throws(() => parse(text), SpokenError, String(text));
  }
});
test('Kategorisiz kayıt genel limite girer, düzenleme aynı kaydı günceller', () => {
  let state = apply(
    { ...initial(), prefs: p },
    operation('add', parse('Migros 90 lira kategorisiz kaydet')),
  );
  assert.equal(sum(select(state, at.date, 'day')), 9000);
  assert.equal(sum(select(state, at.date, 'day', 'market')), 0);
  assert.equal(available(state, at.date, 'uncategorized')[0].left, 41000);
  const prev = state.entries[0];
  state = apply(
    state,
    operation('edit', { ...prev, category: 'market', title: 'Migros Jet', cents: 9100 }),
  );
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].id, prev.id);
  assert.equal(sum(select(state, at.date, 'day', 'market')), 9100);
  assert.equal(available(state, at.date, 'market').at(-1).left, 900);
});
test('Kestirme Türkçe dikteyi kişisel kodu içermeyen tek bir POST isteğine bağlar', () => {
  const origin = JSON.parse(readFileSync('wrangler.jsonc')).vars.APP_ORIGIN;
  const w = workflow(origin);
  const [token, dictation, post, notify] = w.WFWorkflowActions.map((a) => a.WFWorkflowActionParameters);
  assert.equal(token.WFTextActionText, 'KOD');
  assert.equal(w.WFWorkflowImportQuestions[0].DefaultValue, '');
  assert.equal(dictation.WFSpeechLanguage, 'tr-TR');
  assert.equal(post.WFURL, origin + '/api/quick');
  assert.equal(post.WFHTTPMethod, 'POST');
  const first = (v) => v.Value.WFDictionaryFieldValueItems[0];
  assert.equal(first(post.WFHTTPHeaders).WFKey.Value.string, 'Authorization');
  assert.equal(first(post.WFJSONValues).WFKey.Value.string, 'text');
  const source = (v) => Object.values(v.Value.attachmentsByRange)[0].OutputUUID;
  assert.equal(source(first(post.WFHTTPHeaders).WFValue), token.UUID);
  assert.equal(source(first(post.WFJSONValues).WFValue), dictation.UUID);
  assert.equal(source(notify.WFNotificationActionBody), post.UUID);
  assert.equal(readFileSync('web/harcama-ekle.shortcut').subarray(0, 4).toString(), 'AEA1');
});
