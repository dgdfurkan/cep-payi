import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, fold, cleanPrefs, cats, expense } from '../web/js/domain.js';
import { categoryOf, itemDetail, parseExpense } from '../web/js/parse.js';
import { suggestIcon } from '../web/js/symbols.js';
import { icon } from '../web/js/icons.js';
import { scenario } from '../web/js/scenario.js';
import { spokenExpense, SpokenError } from '../worker/siri.js';
const prefs = initial().prefs;
const stamp = { date: '2027-01-05', time: '17:01' };

const cases = {
  market: [
    'A 101’de bir alışveriş yaptım',
    'A101den aldım',
    'A yüz birden alışveriş yaptım',
    'A-101',
    'BİM',
    'B.İ.M.',
    'Şok marketten',
    'Carrefour SA',
    'Çağrı Market',
    'File Market',
    'Migros Jet',
    'semt pazarı',
    'pazar alışverişi',
    'pazardan sebze ve meyve aldım',
    'pazara gittim',
    'manavdan elma aldım',
    'süt ve ekmek',
    'Marketten kahve aldım',
    'Starbucks’tan paket kahve',
    'damacana su',
    'A101’den süt ve yumurta aldım',
    'Kasap',
    'Fırın',
    'Bakkal',
    'Metro Market',
    'Tarım Kredi',
    'Getir Büyük',
    'Şarküteri',
  ],
  egitim: [
    'Kitap alışverişi',
    'D&R’dan kitap aldım',
    'A101’den kitap aldım',
    'kitapçıya verdim',
    'kitaba verdim',
    'kitaplar',
    'kitabım',
    'Kitapyurdu',
    'Kırtasiyeden defter',
    'İnternetten roman aldım',
    'Yemek kitabı',
    'çevrim içi eğitim',
    'dergi aldım',
    'BKM Kitap',
    'sahaf',
    'Kursa yazıldım',
  ],
  giyim: [
    'Kışlık mont aldım',
    'montuma',
    'kaban',
    'tişört',
    't-shirt',
    'kot pantolon',
    'ceket',
    'kazak',
    'ayakkabıya verdim',
    'spor ayakkabı aldım',
    'ayakkabıcıdan',
    'ayakkabı ve mont',
    'pazardan mont aldım',
    'A101’den mont aldım',
    'Pazardan bot aldım',
    'Trendyol’dan ayakkabı aldım',
    'LC Waikiki',
    'FLO',
    'Zara',
    'Koton',
    'DeFacto',
    'çorap',
    'hırka',
    'yağmurluk',
  ],
  ulasim: [
    'Otopark yaptım',
    'otoparka ödedim',
    'otopark ücreti',
    'İSPARK’a',
    'park ücreti',
    'vale',
    'taksiye verdim',
    'toplu taşıma',
    'İstanbulkart’a yükledim',
    'akaryakıt',
    'benzin',
    'motorin',
    'HGS geçiş ücreti',
    'otobüs bileti',
    'uçak bileti',
    'araç kirası',
    'metrobüs',
  ],
  kahve: [
    'Dışarıda bir kahve içtim',
    'Pazar günü kahve içtik',
    'Kafede çay içtim',
    'Türk kahvesi',
    'latte içtim',
    'filtre kahve',
    'Starbaks',
    'Espressolab',
    'Cappuccino',
    'Kahve Dünyası',
    'Mocha',
    'dışarda kahve içtim',
    'Kahveye verdim',
  ],
  yemek: [
    'Dışarıda yemek yedim',
    'Çorba',
    'Pide',
    'Tavuk döner',
    'makarna yedim',
    'Trendyol Yemek',
    'GetirYemek',
    'Aile yemeği',
    'Kafede tost yedim',
    'Sinema sonrası pizza yedim kategorisi yemek',
  ],
  ev: ['Kitaplık', 'Ayakkabılık', 'Kahve makinesi', 'Ev kirası', 'Temizlik hizmeti'],
  fatura: ['Su faturası', 'Elektrik faturası', 'Telefon faturası', 'Ev interneti', 'Doğal gaz faturası'],
  saglik: ['Eczaneden ilaç aldım', 'Diş hekimine gittim', 'hastane'],
  eglence: ['Sinema bileti', 'Konser bileti', 'Tiyatro', 'Steam'],
  abonelik: ['Netflix', 'YouTube Premium', 'Spotify', 'iCloud'],
};

for (const [category, names] of Object.entries(cases)) {
  test(cats(prefs)[category][0] + ' için yazı ve dikte aynı sonucu verir', () => {
    for (const phrase of names) {
      const s = phrase + ' 175,50 TL';
      const e = parseExpense(s, prefs, stamp);
      assert.equal(e.category, category, s);
      assert.equal(e.cents, 17550, s);
      const v = spokenExpense(s, prefs, stamp);
      assert.equal(v.category, category, s);
      assert.equal(v.cents, e.cents, s);
    }
  });
}
test('Örnek ayın elli harcamasının kategorisi başlıklarından çıkarılır', () => {
  const rows = scenario().entries.filter(expense);
  assert.equal(rows.length, 50);
  for (const e of rows) assert.equal(categoryOf(e.title, prefs), e.category, e.title);
});
test('Benzer sözcükler, gün adları ve karışık alışverişler yanlış yorumlanmaz', () => {
  for (const s of [
    'Pazartesi',
    'Pazar sabahı',
    'Pazar günü',
    'Pazarlama',
    'Montaj',
    'Sokak',
    'Taksim',
    'Evren',
    'Suluk',
    'Kitaplıkçı',
    'Kahverengi',
    'Kaşıklık',
    'İnternetten alışveriş',
  ])
    assert.equal(categoryOf(s, prefs), 'diger', s);
  for (const s of ['A101’den kitap ve mont aldım 950 TL', 'Kategorisiz kaydet Migros 120 TL']) {
    assert.equal(parseExpense(s, prefs, stamp).category, 'uncategorized', s);
    assert.equal(spokenExpense(s, prefs, stamp).category, 'uncategorized', s);
  }
});
test('Ürün ve süre adedi tutar olarak kaydedilmez', () => {
  for (const [s, amount] of [
    ['2 saat otopark 90 TL', 9000],
    ['İki kitap aldım 350 TL', 35000],
    ['3 kahve 375 TL', 37500],
    ['A101’den iki çift ayakkabı aldım bin lira', 100000],
    ['42 numara ayakkabı 950 TL', 95000],
    ['A 101’den 2 adet süt 98,50 TL', 9850],
  ]) {
    assert.equal(parseExpense(s, prefs, stamp).cents, amount, s);
    assert.equal(spokenExpense(s, prefs, stamp).cents, amount, s);
  }
  for (const s of ['İki kitap aldım', 'Bir mont aldım', 'İki kahve içtim']) {
    assert.equal(parseExpense(s, prefs, stamp).cents, null, s);
    assert.throws(() => spokenExpense(s, prefs, stamp), SpokenError, s);
  }
});
test('Elle belirtilen kategori, özel kategori, alacak ve gelir anahtar kelimelerin önüne geçer', () => {
  const id = 'ozelkitaplar1234';
  const p = cleanPrefs({ ...prefs, custom: { [id]: ['Çocuk Kitapları', 'book', '#008080'] } }, '');
  for (const [s, key] of [
    ['A101’den mont aldım 900 TL kategorisi market', 'market'],
    ['Kategori: Yemek. Migros 150 TL', 'yemek'],
    ['A101 130 TL eğitim kategorisine ekle', 'egitim'],
    ['Kitap 75 TL kategorisi çocuk kitapları', id],
  ]) {
    assert.equal(parseExpense(s, p, stamp).category, key, s);
    assert.equal(spokenExpense(s, p, stamp).category, key, s);
  }
  assert.equal(parseExpense('Taksi için Ali’ye 200 TL borç verdim', p, stamp).category, 'loan');
  assert.equal(parseExpense('Gelir kitap satışı 250 TL', p, stamp).category, 'income');
  assert.equal(itemDetail('Mont', 'market'), null);
  assert.equal(itemDetail('Kitap', id), null);
  const off = cleanPrefs({ ...p, siriAuto: false }, '');
  assert.equal(spokenExpense('A101 300 TL', off, stamp).category, 'uncategorized');
  assert.equal(spokenExpense('A101 300 TL kategorisi market', off, stamp).category, 'market');
});
test('Ürüne özgü simge, ana kategorinin rengini ve limitini değiştirmez', () => {
  for (const [title, category, glyph] of [
    ['A101', 'market', 'cart'],
    ['Semt Pazarı', 'market', 'stall'],
    ['Otopark', 'ulasim', 'parking'],
    ['Spor Ayakkabı', 'giyim', 'shoe'],
    ['Mont', 'giyim', 'coat'],
    ['Çorap', 'giyim', 'shirt'],
    ['Kitap', 'egitim', 'book'],
    ['Kahve', 'kahve', 'coffee'],
    ['Benzin', 'ulasim', 'fuel'],
    ['Otobüs', 'ulasim', 'bus'],
  ]) {
    assert.equal(itemDetail(title, category).glyph, glyph, title);
    assert.equal(suggestIcon(fold(title)), glyph, title);
    assert.match(icon(glyph), /<path /, glyph);
  }
});

test('Kısa işlem adlarındaki ekler ve süreler Türkçe gösterilir', () => {
  for (const [s, title] of [
    ['Dışarıda bir kahve içtim', 'Dışarıda Kahve'],
    ['Kitaba', 'Kitap'],
    ['Pazardan', 'Pazar Alışverişi'],
    ['Semt pazarından', 'Semt Pazarı'],
    ['Otoparka iki saat için', 'İki Saatlik Otopark'],
    ['1 saat otopark', '1 Saatlik Otopark'],
    ['bir saatlik otopark', 'Bir Saatlik Otopark'],
    ['Spor ayakkabıya', 'Spor Ayakkabı'],
  ]) {
    const e = parseExpense(s + ' 120 TL', prefs, stamp);
    assert.equal(e.title, title, s);
    assert.equal(e.cents, 12000, s);
  }
});

test('Günlük konuşma, marka, çekim ekleri ve alt kategori adları üç kanalda aynı sonuca ulaşır', () => {
  for (const [category, sentences] of Object.entries({
    ulasim: [
      'Arabamın deposunu doldurdum',
      'Aracıma mazot aldım',
      'Oto parka ödedim',
      'Shell’den aldım',
      'Kentkartıma yükledim',
      'Arabamı yıkattım',
      'Gişede ödedim kategori yakıt',
      'Kategori otopark',
    ],
    yemek: [
      'İş çıkışı bir şeyler yedik',
      'Tavuk Dünyası',
      'Dün akşam yemeğe çıktık',
      'Migros Yemek’ten çiğköfte söyledik',
      'Komagene',
      'Arkadaşlarla dürümcüdeydim',
      'Dışarıda bir şeyler yedik',
      'Tantunici',
      'Pazar günü balık yedik',
    ],
    market: [
      'A bir sıfır birden alışveriş yaptım',
      'A 1 0 1 den aldım',
      'Marketten filtre kahve aldım',
      'Hakmar',
      'Pazardaki alışverişim',
      'Haftalık mutfak alışverişi',
      'Shell’den su aldım',
    ],
    egitim: [
      'Kitaplarımı aldım',
      'Kitabevinden roman aldım',
      'Dershaneye verdim',
      'A101’de yemek kitabı aldım',
    ],
    giyim: [
      'Montumu aldım',
      'Ayakkabımı aldım',
      'A101’de kışlık bot aldım',
      'Mont aldım kategorisi kıyafet',
    ],
    kahve: ['Kahvemi içtim', 'Dışarıda kahvelerimizi içtik', 'Coffee Lab', 'Türk kahvesi'],
    fatura: [
      'Türk Telekom internet faturamı ödedim',
      'Vodafone',
      'Başkentgaz',
      'Enerjisa',
      'Kontör aldım',
      'Turkcell faturamı ödedim',
    ],
    saglik: ['İlaçlarımı aldım', 'Dişlerimi yaptırdım', 'Optikten gözlük aldım'],
    diger: [
      'Veterinere ödedim',
      'Berbere gittim',
      'Eşime para gönderdim',
      'Kedi maması',
      'Zekat verdim',
      'Telefon kılıfı',
    ],
  })) {
    for (const text of sentences) {
      const phrase = text + ' üç yüz lira';
      const result = spokenExpense(phrase, prefs, stamp);
      assert.equal(result.category, category, text);
      assert.equal(result.cents, 30000, text);
      assert.equal(parseExpense(phrase, prefs, stamp).category, category, text);
    }
  }
});
test('Kendi kategorilerim ve düzeltmelerim öncelikli. Eksik bilgide tutar ya da kategori uydurulmaz', () => {
  const p = cleanPrefs(
    {
      ...prefs,
      custom: {
        myfuel111111: ['Yakıt'],
        mypets111111: ['Evcil Hayvan'],
        mycare111111: ['Kişisel Bakım'],
        myhelp111111: ['Yardımlaşma'],
        myfamily1111: ['Aile Desteği'],
      },
      learned: [{ title: 'Opet', category: 'market' }],
    },
    '',
  );
  for (const [text, expected] of [
    ['Shell’den benzin aldım', 'myfuel111111'],
    ['Köpek maması', 'mypets111111'],
    ['Kuaföre verdim', 'mycare111111'],
    ['Fitremi verdim', 'myhelp111111'],
    ['Anneme gönderdim', 'myfamily1111'],
    ['Eşimle kahve içtik', 'kahve'],
    ['Opet', 'market'],
    ['Opet kategorisi ulaşım', 'ulasim'],
    ['Opet kategorisiz kaydet', 'uncategorized'],
    ['Bir harcama yaptım', 'uncategorized'],
    ['Orada bir şey aldım', 'uncategorized'],
  ])
    assert.equal(spokenExpense(text + ' 300 lira', p, stamp).category, expected, text);
  assert.equal(
    spokenExpense('300 TL harcadım. Not: veteriner kontrolü', p, stamp).category,
    'mypets111111',
  );
  assert.equal(spokenExpense('300 TL mont aldım. Not: kitap da alacağım', p, stamp).category, 'giyim');
});
