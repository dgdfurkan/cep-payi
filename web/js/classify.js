// Girdi, fold ile sadeleştirilmiş Türkçedir. Ürün adları ve mağazalar aynı
// cümlede geçebilir. Satıcının varsayılan kategorisi en son değerlendirilir.
const endings =
  '(?:lar|ler)?(?:im|um|imiz|umuz|si|su|sini|sunu|sine|sina|sin[dt][ae]n?|i|u|[iu]m[aeiu]|[iu]m[dt][ae]n?|in|un|ini|unu|ina|ine|una|une|[yn]?[aeiu]|n?[dt][ae]n?|[iyu]?la|[iyu]?le)?';
const phrase = (names) => new RegExp('(?:^| )(?:' + names + ')' + endings + '(?= |$)');
const rule = (category, glyph, detail, names) => ({ category, glyph, detail, pattern: phrase(names) });
const normalized = (text) =>
  text
    .replace(/\ba[ -]*101\b/g, 'a101')
    .replace(/\bd\s*(?:&|ve)\s*r\b/g, 'drkitap')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const stores = [
  ['market', 'Migros Jet', 'migros jet'],
  ['market', 'Migros', 'migros(?: hemen| sanal market)?|mikros'],
  ['market', 'Macrocenter', 'macro ?center'],
  ['market', 'BİM', 'bim'],
  ['market', 'Şok', 'sok|cepte sok'],
  ['market', 'A101', 'a ?101|a yuz bir|a101 plus'],
  ['market', 'CarrefourSA', 'carrefour(?: ?sa)?|karfur(?:sa)?'],
  ['market', 'FİLE', 'file'],
  ['market', 'Getir', 'getir(?: buyuk|buyuk| market)?'],
  ['market', 'Happy Center', 'happy center'],
  ['market', 'Çağrı Market', 'cagri market'],
  ['market', 'Tarım Kredi', 'tarim kredi(?: kooperatif)?'],
  ['kahve', 'Starbucks', 'star ?(?:bucks|baks)'],
  ['kahve', 'Espressolab', 'espresso ?lab'],
  ['kahve', 'Kahve Dünyası', 'kahve dunyasi'],
  ['kahve', 'Gloria Jean’s', 'gloria jeans'],
  ['kahve', 'Caffè Nero', 'caffe nero|cafe nero'],
  ['kahve', 'Arabica', 'arabica(?: coffee house)?'],
  ['yemek', 'Yemeksepeti', 'yemek ?sepeti'],
  ['yemek', 'GetirYemek', 'getir ?yemek'],
  ['yemek', 'Trendyol Yemek', 'trendyol yemek'],
  ['yemek', 'Burger King', 'burger king'],
  ['yemek', 'McDonald’s', 'mc ?donalds'],
  ['giyim', 'LC Waikiki', 'lc ?waikiki|lcw'],
  ['giyim', 'DeFacto', 'de ?facto'],
  ['giyim', 'Koton', 'koton'],
  ['giyim', 'Boyner', 'boyner'],
  ['giyim', 'Zara', 'zara'],
  ['giyim', 'FLO', 'flo'],
  ['giyim', 'H&M', 'h m'],
  ['giyim', 'Beymen', 'beymen'],
  ['giyim', 'Pull&Bear', 'pull ?(?:and )?bear'],
  ['egitim', 'D&R', 'drkitap'],
  ['egitim', 'Kitapyurdu', 'kitap ?yurdu'],
  ['egitim', 'BKM Kitap', 'bkm ?kitap'],
  ['egitim', 'İdefix', 'idefix'],
  ['abonelik', 'Netflix', 'netfli(?:ks|x)'],
  ['abonelik', 'Spotify', 'spotify'],
  ['abonelik', 'iCloud', 'i ?cloud'],
  ['abonelik', 'YouTube Premium', 'youtube premium'],
  ['abonelik', 'ChatGPT', 'chat ?gpt'],
  ['ulasim', 'Uber', 'uber'],
  ['ulasim', 'BiTaksi', 'bi ?taksi'],
  ['ulasim', 'İSPARK', 'ispark'],
  ['ulasim', 'İstanbulkart', 'istanbul ?kart'],
  ['ulasim', 'Akbil', 'akbil'],
  ['ev', 'IKEA', 'ikea'],
  ['ev', 'Koçtaş', 'koctas'],
].map(([category, title, pattern]) => ({
  category,
  title,
  whole: new RegExp('^(?:' + pattern + ')(?:[dt][ae]n?|y?[aeiu]|n[aiu]n?|n[dt][ae]n?)?$'),
  pattern: phrase(pattern),
}));

export function merchantName(value) {
  const x = normalized(value);
  return stores.find((s) => s.whole.test(x))?.title;
}

// Birleşik adların anlamı içerdikleri tek sözcükten farklı olabilir.
const specific = [
  rule(
    'yemek',
    'food',
    'Yemek',
    '(?:yemek|makarna|salata|tavuk|balik|et|corba|doner|pizza|burger|kebap|disarida) (?:yedim|yedik|soyledim|soyledik|siparisi)|(?:tavuk|et) (?:doner|durum)|tavuklu pilav',
  ),
  rule('ulasim', 'bus', 'Toplu Taşıma', '(?:otobus|metro|ulasim) karti|toplu tasima'),
  rule('market', 'cart', 'Market', 'metro (?:toptan|market)'),
  rule(
    'market',
    'cart',
    'Market Alışverişi',
    '(?:camasir|bulasik) deterjani|(?:sivi|kati) sabun|dondurulmus pizza',
  ),
  rule(
    'ev',
    'home',
    'Ev Eşyası',
    'kitaplik|ayakkabilik|ayakkabi dolabi|kahve makin(?:e|a)si|kahve fincani|caydanlik|cay makin(?:e|a)si|su aritma cihazi|elektrikli supurge|mikrodalga firin|firin tepsisi|yemek masasi|yemek takimi',
  ),
  rule(
    'egitim',
    'book',
    'Kitap',
    '(?:yemek|kahve|saglik|okul|ders|test|boyama|oyun|sesli|cocuk|sinav) kitabi|e kitap',
  ),
  rule(
    'ulasim',
    'parking',
    'Otopark',
    'otopark|otoparki|otoparkcilik|oto park|ispark|park (?:ucreti|bedeli|parasi)|arac park|vale',
  ),
  rule('ulasim', 'car', 'Araç Kiralama', '(?:arac|araba|otomobil) kira(?:si|lama)|rent a car'),
  rule('egitim', 'book', 'Kurs', '(?:yemek|surucu|ehliyet|dil|ingilizce|muzik|dans) kursu'),
  rule(
    'yemek',
    'food',
    'Yemek',
    'getir ?yemek|trendyol yemek|yemek ?sepeti|migros yemek|(?:ogle|aksam|sabah|aile|is|ev) yemegi',
  ),
  rule(
    'market',
    'cart',
    'Market Alışverişi',
    '(?:paket|paketli|ce(?:k|g)irdek|kutu|kilo|gram) (?:turk |filtre )?(?:kahve|cay)|kahve cekirdeg[iu]|kahve paketi|cay paketi|damacana(?: su)?|maden suyu|meyve suyu|icme suyu|sise su|su sisesi',
  ),
  rule(
    'kahve',
    'coffee',
    'Kahve',
    '(?:kahve|cay|latte|espresso|americano|kapucino|cappuccino) (?:ictim|ictik|icmeye|molasi)|(?:disarida|kafede|cafede|kahvecide) (?:bir )?(?:kahve|cay)',
  ),
  rule(
    'eglence',
    'film',
    'Etkinlik',
    '(?:sinema|mac|konser|tiyatro|festival|muze|sergi|opera|stand up) bileti?',
  ),
  rule('ulasim', 'plane', 'Uçak Bileti', 'ucak bileti?'),
  rule('ulasim', 'bus', 'Yolculuk', '(?:otobus|tren|feribot|vapur|metro|hizli tren) bileti?'),
  rule('fatura', 'drop', 'Su Faturası', 'su faturasi|su bedeli|iski|aski'),
  rule('fatura', 'bolt', 'Elektrik', 'elektrik faturasi|elektrik bedeli'),
  rule('fatura', 'wifi', 'İnternet', 'internet faturasi|internet aboneligi|ev interneti'),
  rule(
    'fatura',
    'mobile',
    'Telefon',
    'telefon faturasi|gsm faturasi|hat faturasi|cep telefonu faturasi',
  ),
  rule(
    'abonelik',
    'sub',
    'Dijital Abonelik',
    '(?:youtube|spotify) premium|amazon prime|apple music|google one|playstation plus|xbox game pass',
  ),
];
const products = [
  rule(
    'giyim',
    'coat',
    'Dış Giyim',
    'mont|kaban|polar|palto|pardesu|trenckot|ceket|parka mont|yagmurluk|hirka|yelek|dis giyim',
  ),
  rule(
    'giyim',
    'shoe',
    'Ayakkabı',
    'ayakkabi|ayakkabim|bot|cizme|terlik|sandalet|sneaker[s]?|spor ayakkabi|ayakkabici|kundura|krampon',
  ),
  rule(
    'giyim',
    'shirt',
    'Giyim',
    'giyim|kiyafet|giysi|elbise|pantolon|esofman|kazak|t ?shirt|t ?isort|tisort|gomlek|sweatshirt|sweat|sort|etek|bluz|kot pantolon|kot|jean[s]?|pijama|corap|ic camasiri|atki|bere|sapka|eldiven|takim elbise|basortu|esarp|kravat|kemer|terzi|kuru temizleme',
  ),
  rule(
    'egitim',
    'book',
    'Kitap',
    'kitap|kitab|kitapci|kitabevi|sahaf|roman|dergi|ansiklopedi|hikaye kitabi|yayinlari|cizgi roman|ders kitabi',
  ),
  rule('egitim', 'notes', 'Kırtasiye', 'kirtasiye|defter|kalem|silgi|fotokopi|okul malzemeleri'),
  rule(
    'egitim',
    'book',
    'Eğitim',
    'egitim|kurs|okul|ders|seminer|universite|sinav|harc ucreti|etut|udemy',
  ),
  rule(
    'ulasim',
    'fuel',
    'Akaryakıt',
    'benzin|benzinlik|benzinlig|akaryakit istasyonu|mazot|motorin|dizel|akaryakit|yakit|lpg|otogaz|arac sarj',
  ),
  rule(
    'ulasim',
    'bus',
    'Toplu Taşıma',
    'otobus|metrobus|metro|tramvay|dolmus|minibus|vapur|feribot|marmaray|istanbul ?kart|akbil|ankarakart|izmirim kart|tren|toplu tasima',
  ),
  rule(
    'ulasim',
    'car',
    'Ulaşım',
    'ulasim|taksi|bi ?taksi|uber|kopru|otoyol|hgs|ogs|gecis ucreti|otoban|araba yikama|oto yikama|arac bakimi|lastik',
  ),
  rule('ulasim', 'plane', 'Uçuş', 'ucak|ucus'),
  rule(
    'eglence',
    'film',
    'Etkinlik',
    'eglence|sinema|konser|tiyatro|opera|festival|muze|sergi|akvaryum|lunapark|bowling|stand up',
  ),
  rule('eglence', 'game', 'Oyun', 'oyun|steam|playstation|xbox'),
  rule('saglik', 'pill', 'Eczane', 'eczane|ilac|ilaclar|recete|vitamin|antibiyotik'),
  rule(
    'saglik',
    'heart',
    'Sağlık',
    'saglik|doktor|hastane|klinik|muayene|disci|dis (?:hekimi|muayenesi|tedavisi)|tahlil|tedavi|fizik tedavi|psikolog|ameliyat|gozluk',
  ),
  rule(
    'ev',
    'home',
    'Konut',
    'kira|aidat|apartman aidati|mobilya|koltuk|perde|hali|yatak|beyaz esya|buzdolabi|tadilat|tesisatci|ev temizligi|temizlik hizmeti',
  ),
  rule('fatura', 'flame', 'Doğal Gaz', 'dogal ?gaz|igdas'),
  rule('fatura', 'bolt', 'Fatura', 'fatura|elektrik|su faturasi|cep hatti|dogalgaz faturasi'),
  rule(
    'abonelik',
    'sub',
    'Abonelik',
    'abonelik|netflix|spotify|icloud|youtube|disney|chat ?gpt|exxen|blutv|mubi|gain aboneligi',
  ),
  rule(
    'market',
    'cart',
    'Gıda',
    'su|ekmek|sut|unlu mamuller|yumurta|peynir|yogurt|tereyag[i]?|sebze|meyve|domates|biber|patates|sogan|muz|elma|pirinc|bulgur|makarna|bakliyat|zeytin|tavuk|kiyma|kirmizi et|gida|erzak|deterjan|temizlik malzemesi|tuvalet kagidi',
  ),
  rule(
    'yemek',
    'food',
    'Yemek',
    'yemek|yemeg|lokanta|restoran|restaurant|doner|pizza|burger|hamburger|kebap|kebab|kahvalti|pide|lahmacun|corba|tost|sandvic|durum|tatli|baklava|dondurma|simit|pogaca|tantuni|kofte|iskender|mant[i]|sushi|cig kofte',
  ),
];
const outlets = [
  rule(
    'market',
    'stall',
    'Semt Pazarı',
    'pazar|pazari|pazarci|pazar yeri|semt pazari|halk pazari|sosyete pazari|pazar alisverisi',
  ),
  rule(
    'market',
    'cart',
    'Market',
    'market|supermarket|hipermarket|manav|kasap|bakkal|firin|sarkuteri|kuruyemisci|mandira|balikci',
  ),
];
const cafe = rule(
  'kahve',
  'coffee',
  'Kahve',
  'kahve|kahvehane|kahveci|kahvesi|kafe|cafe|kafeterya|latte|espresso|ekspresso|americano|cappuccino|kapucino|cappucino|mocha|moka|macchiato|flat white|cold brew|cay|sahlep|salep',
);
const other = [
  rule('fatura', 'wifi', 'İnternet', 'internet faturasi|internet ucreti|internet paketi'),
  rule('fatura', 'mobile', 'Telefon', 'telefon faturasi|telefon ucreti|telefon paketi'),
  rule('ev', 'home', 'Ev', 'ev|temizlik'),
  rule('ulasim', 'car', 'Ulaşım', 'arac|bilet'),
];
function matches(rules, x) {
  return rules.filter((r) => r.pattern.test(x));
}
export function classify(value) {
  const x = normalized(value)
    .replace(/\bpazar (?:gunu|aksami|sabahi|oglen|gecesi)\b/g, '')
    .trim();
  if (!x) return null;
  if (x === 'telefon' || x === 'internet')
    return { category: 'fatura', glyph: x === 'telefon' ? 'mobile' : 'wifi' };
  const exact = specific.find((r) => r.pattern.test(x));
  if (exact) return exact;
  const hits = matches(products, x);
  const store = stores.find((s) => s.pattern.test(x));
  const outlet = outlets.find((r) => r.pattern.test(x));
  if (hits.length) {
    const first = hits[0];
    if (hits.some((h) => h.category !== first.category)) {
      // Bir tutarda iki bağımsız ürün varsa paylarını uydurma.
      if (/\b(?:ve|ile|birlikte|ayrica)\b/.test(x)) return { category: 'uncategorized' };
    }
    if (first.category === 'market' && outlet?.glyph === 'stall') return outlet;
    if (first.category === 'giyim' && hits.length > 1)
      return { category: 'giyim', glyph: 'shirt', detail: 'Giyim' };
    return first;
  }
  if (cafe.pattern.test(x)) {
    if ((outlet || store?.category === 'market') && !/\b(?:ictim|ictik|icmeye|fincan|bardak)\b/.test(x))
      return outlet || { category: 'market', glyph: 'cart' };
    return cafe;
  }
  if (outlet) return outlet;
  if (store)
    return { category: store.category, glyph: store.category === 'market' ? 'cart' : undefined };
  return other.find((r) => r.pattern.test(x)) || null;
}
