// Girdi, fold ile sadeleştirilmiş Türkçedir. Ürün adları ve mağazalar aynı
// cümlede geçebilir. Satıcının varsayılan kategorisi en son değerlendirilir.
// Türkçe karakterler sadeleştirildikten sonra iyelik, çoğul ve durum ekleri.
// Tam sözcük sınırını koru. Örneğin "montaj" sözcüğünden "mont" çıkarma.
const endings =
  '(?:lar|ler)?(?:(?:[iu]?m|[iu]?n)(?:[iu]z)?|[s]?[iu])?(?:[yn]?[aeiu]|n?[dt][ae](?:n|ki|y?di[mk]?)?|[iyu]?l[ae]|n?[iu]n)?';
const phrase = (names) => new RegExp('(?:^| )(?:' + names + ')' + endings + '(?= |$)');
const rule = (category, glyph, detail, names) => ({ category, glyph, detail, pattern: phrase(names) });
const normalized = (text) =>
  text
    .replace(/\ba[ -]*101\b/g, 'a101')
    .replace(/\b(?:a yuz ?bir|a bir sifir bir|a 1 0 1)(?=(?:[dt][ae]n?)?\b)/g, 'a101')
    .replace(/\bb[. ]+i[. ]+m\b/g, 'bim')
    .replace(/\bcig ?kofte/g, 'cig kofte')
    .replace(/\bd\s*(?:&|ve)\s*r\b/g, 'drkitap')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const stores = [
  ['market', 'Migros Jet', 'migros jet'],
  ['market', 'Migros', 'migros(?: hemen| sanal market)?|mikros|migroz'],
  ['market', 'Macrocenter', 'macro ?center'],
  ['market', 'BİM', 'bim'],
  ['market', 'Şok', 'sok|cepte sok'],
  ['market', 'A101', 'a ?101|a yuz ?bir|a101 plus'],
  ['market', 'CarrefourSA', 'carrefour(?: ?sa)?|karfur(?:sa)?'],
  ['market', 'FİLE', 'file'],
  ['market', 'Getir', 'getir(?: buyuk|buyuk| market)?'],
  ['market', 'Happy Center', 'happy center'],
  ['market', 'Çağrı Market', 'cagri market'],
  ['market', 'Tarım Kredi', 'tarim kredi(?: kooperatif)?'],
  ['kahve', 'Starbucks', 'star ?(?:bucks|baks|box|baks coffee)'],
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
  ['market', 'Bizim Toptan', 'bizim toptan'],
  ['market', 'Hakmar', 'hakmar(?: express)?'],
  ['market', 'Çağdaş Market', 'cagdas market'],
  ['market', 'GİMSA', 'gimsa'],
  ['market', 'Onur Market', 'onur market'],
  ['market', 'Yunus Market', 'yunus market'],
  ['market', 'GROSS', 'metro gross|gross market|gross ?market'],
  ['market', 'Seç Market', 'sec market'],
  ['kahve', 'Kahve Diyarı', 'kahve diyari'],
  ['kahve', 'Kahveci', 'kahveci'],
  ['kahve', 'Coffee Lab', 'coffee ?lab|kofi ?lab'],
  ['kahve', 'Mackbear', 'mack ?bear|makber coffee'],
  ['kahve', 'Caribou Coffee', 'caribou(?: coffee)?'],
  ['kahve', 'Kahveci Hacıbaba', 'kahveci hacibaba'],
  ['yemek', 'KFC', 'kfc|kentucky fried chicken'],
  ['yemek', 'Popeyes', 'popeyes|popays'],
  ['yemek', 'Domino’s', 'domino(?:s|z)(?: pizza)?'],
  ['yemek', 'Tavuk Dünyası', 'tavuk dunyasi'],
  ['yemek', 'Komagene', 'komagene'],
  ['yemek', 'Simit Sarayı', 'simit sarayi'],
  ['yemek', 'Köfteci Yusuf', 'kofteci yusuf'],
  ['yemek', 'Dönerci', 'donerci'],
  ['giyim', 'Mavi', 'mavi jeans'],
  ['giyim', 'Hotiç', 'hotic'],
  ['giyim', 'Decathlon', 'decathlon|dekatlon'],
  ['giyim', 'adidas', 'adidas'],
  ['giyim', 'Nike', 'nike'],
  ['giyim', 'Penti', 'penti'],
  ['giyim', 'Derimod', 'derimod'],
  ['giyim', 'Colin’s', 'colins'],
  ['giyim', 'Kiğılı', 'kigili'],
  ['egitim', 'İşler Kitabevleri', 'isler kitabevleri'],
  ['egitim', 'Kitapseç', 'kitap ?sec'],
  ['ulasim', 'İSPARK', 'is park'],
  ['ulasim', 'Martı TAG', 'marti tag'],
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

  rule(
    'egitim',
    'book',
    'Kitap',
    '(?:sesli |elektronik )?kitap (?:siparis|alisveris)|kitapci|kitabevi|kitabim|yayin evi',
  ),
  rule(
    'market',
    'cart',
    'Market Alışverişi',
    '(?:sanal|online|zincir) market|haftalik mutfak|mutfak (?:masrafi|alisverisi|ihtiyaci)|temel gida|dondurulmus gida|bakkaliye|kuru gida',
  ),
  rule(
    'ev',
    'home',
    'Ev Eşyası',
    'camasir makin(?:e|a)si|bulasik makin(?:e|a)si|kombi bakimi|su tesisati|elektrikci|mutfak esyasi|ev esyasi|camasir kurutma|klima bakimi',
  ),
  rule(
    'yemek',
    'food',
    'Yemek',
    'seyler yedi[mk]|birseyler yedi[mk]|(?:disarida|disarda|lokantada|restoranda|kafede) (?:bir seyler |biseyler )?(?:yedi[mk]|atistirdi[mk])|(?:yemek|yemegi|corba|doner|durum|burger|pizza|kebap|lahmacun|kofte|tatli|cig kofte) (?:siparis|soyle|yedi)[a-z]*|(?:esnaf|ev yemekleri) lokantasi|(?:oglen|ogle|aksam|sabah) yemegim|yemege (?:cikti[mk]|gitti[mk])|paket servis',
  ),
  rule(
    'kahve',
    'coffee',
    'Kahve',
    '(?:cay|kahve|kahvesi|kahveler|latte|americano|espresso|kapucino|cappuccino|salep) (?:ic[eit][a-z]+|isme|keyfi|molasi)|kahve (?:dukkani|dunyasi)|(?:disarida|disarda|kafede|cafede) (?:bir )?(?:turk |filtre |soguk )?kahve',
  ),
  rule(
    'ulasim',
    'fuel',
    'Akaryakıt',
    '(?:depoyu|deposunu|depo|arabayi|araci|tanki) (?:fulle|doldur|doldurt)[a-z]*|(?:araca|arabaya|arabamin|arabanin|istasyondan) (?:tup|gaz|yakit)|(?:elektrikli arac|arac|otomobil) sarj|benzinci|akaryakit',
  ),
  rule(
    'ulasim',
    'car',
    'Araç Giderleri',
    '(?:araba|arac|araba[mn]?[i]?|araci(?:mi)?) (?:yikat|yika|bakim|tamir)[a-z]*|arac muayenesi|oto kuafor|taksici|yol parasi',
  ),
  rule(
    'ulasim',
    'car',
    'Araç Giderleri',
    'arac muayenesi|trafik cezasi|hiz siniri cezasi|oto servis|araba bakimi|oto yikama|lastik degisimi|yag degisimi|kopru gecisi|ucretli yol|arac sigortasi|trafik sigortasi|kasko|mtv|hgs|otoyol|tuvturk',
  ),
  rule(
    'ulasim',
    'bus',
    'Toplu Taşıma',
    '(?:otobus|metro|ulasim|ankara|izmirim|istanbul|ego|ulasim) kart(?:im|i)?|kentkart|mavi kart|abonman|ego bilet|dolmus parasi|marmaray',
  ),
  rule('ulasim', 'plane', 'Uçuş', '(?:ucak|ucus) bileti?|turk hava yollari|thy|pegasus|a ?jet'),
  rule('fatura', 'wifi', 'İnternet', '(?:fiber |ev )?internet fatura[a-z]*'),
  rule(
    'fatura',
    'mobile',
    'Telefon',
    '(?:cep )?telefon fatura[a-z]*|(?:gsm|cep|telefon|hat|mobil) (?:hatti|ucreti|fatura|paket|kontor|tarife)|kontor|tl yukleme|turkcell|vodafone',
  ),
  rule(
    'fatura',
    'wifi',
    'İnternet',
    '(?:ev|fiber) interneti|internet (?:ucreti|paketi|fatura)|turk ?net|super ?online|turk telekom|turk telekomunikasyon|ttnet|kablo ?net|millenicom',
  ),
  rule(
    'fatura',
    'flame',
    'Doğal Gaz',
    '(?:dogal ?gaz|isinma|gaz) (?:ucret|bedel|fatura)[a-z]*|baskent ?gaz|izmir ?gaz',
  ),
  rule('fatura', 'drop', 'Su Faturası', '(?:su|atik su) fatura[a-z]*|izsu|buski'),
  rule(
    'fatura',
    'bolt',
    'Elektrik',
    'enerji ?sa|elektrik (?:ucreti|aboneligi|fatura[a-z]*)|bedas|ck bogazici',
  ),
  rule(
    'abonelik',
    'sub',
    'Dijital Abonelik',
    '(?:apple|youtube|google|disney|amazon|chat ?gpt) (?:one|tv|muzik|music|premium|prime|plus)|canva pro|adobe|claude pro|dijital (?:platform|uyelik)|bein (?:connect|sports)|digi ?turk|d ?smart|tivibu',
  ),
  rule(
    'diger',
    'paw',
    'Evcil Hayvan',
    '(?:kedi|kopek|kus|evcil hayvan) (?:mamasi|kumu|asi|bakimi|veteriner)|veteriner|pet ?shop|mama (?:aldim|parasi)',
  ),
  rule(
    'diger',
    'sparkle',
    'Kişisel Bakım',
    'sac (?:kesimi|tirasi|bakimi|boyasi)|(?:sac|sakal) tiras|saci(?:m|mi) kestir[a-z]*|berber|kuafor|manikur|pedikur|tiras|kozmetik|parfum|cilt bakimi|gratis|watsons|rossmann',
  ),
  rule(
    'diger',
    'charity',
    'Yardımlaşma',
    'zekat|zekati|sadaka|fitre|fidye|infak|bagis|bagisla[dt][a-z]+|yardim parasi|hayir isi|kurban bagisi',
  ),
  rule('diger', 'mosque', 'İbadet', 'ibadet|umre|hac masrafi|cami yardimi'),
  rule(
    'diger',
    'gift',
    'Hediye',
    'hediye|dogum gunu hediyesi|dugun takisi|dugunde (?:altin|para)|cicek sepeti',
  ),
  rule(
    'diger',
    'phone',
    'Teknoloji',
    'telefon (?:kilifi|sarj aleti|tamiri|ekrani)|kulaklik|sarj (?:kablosu|aleti)|bilgisayar|tablet|laptop|klavye|monitor|elektronik|powerbank|media ?markt|teknosa|vatan bilgisayar',
  ),
  rule(
    'eglence',
    'run',
    'Spor',
    'spor salonu|spor uyeligi|fitness|hali saha|pilates|macfit|yuzme havuzu',
  ),
  rule('diger', 'plane', 'Konaklama', 'otel|pansiyon|konaklama|air ?bnb|tatil rezervasyonu'),

  rule(
    'yemek',
    'food',
    'Yemek',
    'tavuk dunyasi|burger king|kofteci yusuf|(?:et|balik|tavuk|kebap|pide|kofte) restoran[i]?|kebapci|lokantasi|sulu yemek|yeme icme',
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
    'otopark|otoparki|otoparkcilik|oto park|is ?park|otoparg|otoparkci|araba park|park (?:ucreti|bedeli|parasi)|arac park|vale',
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
    'ayakkabi|ayakkabim|bot|cizme|terlik|sandalet|sneaker[s]?|spor ayakkabi|ayakkabici|kundura|krampon|sneaker|ayakkabisi',
  ),
  rule(
    'giyim',
    'shirt',
    'Giyim',
    'giyim|kiyafet|giysi|elbise|pantolon|esofman|kazak|t ?shirt|t ?isort|tisort|gomlek|kapusonlu|esofman takimi|sweatshirt|sweat|sort|etek|bluz|kot pantolon|kot|jean[s]?|pijama|corap|ic camasiri|atki|bere|sapka|eldiven|takim elbise|basortu|esarp|kravat|kemer|terzi|kuru temizleme',
  ),
  rule(
    'egitim',
    'book',
    'Kitap',
    'kitap|kitab|kitapci|kitabevi|sahaf|roman|dergi|ansiklopedi|hikaye kitabi|yayinlari|cizgi roman|ders kitabi|yayin evi|kitabevleri|yayin|kitabc[i]|deneme kitabi',
  ),
  rule(
    'egitim',
    'notes',
    'Kırtasiye',
    'kirtasiye|defter|kalem|silgi|fotokopi|okul malzemeleri|kirtasiyeci|cikti merkezi',
  ),
  rule(
    'egitim',
    'book',
    'Eğitim',
    'egitim|kurs|okul|ders|seminer|universite|sinav|okul taksiti|okul ucreti|ozel ders|dershane|kres|harc ucreti|etut|udemy|online egitim',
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
  rule(
    'saglik',
    'pill',
    'Eczane',
    'eczane|ilac|ilaclar|ilacim|ilaclarim|recete|eczaci|agri kesici|serum|vitamin|antibiyotik',
  ),
  rule(
    'saglik',
    'heart',
    'Sağlık',
    'saglik|doktor|hastane|klinik|muayene|disci|dis (?:hekimi|muayenesi|tedavisi)|tahlil|tedavi|fizik tedavi|psikolog|psikiyatri|ameliyat|gozluk|optik|dis doktoru|dislerimi|dis tasi|dis dolgusu|dis temizligi|ortodonti|fizyoterapi|saglik ocagi|muayenehane',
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
    'su|ekmek|sut|unlu mamuller|yumurta|peynir|yogurt|tereyag[i]?|sebze|meyve|domates|biber|patates|sogan|muz|elma|salatalik|karpuz|portakal|mandalina|cilek|sut urunleri|un|seker|zeytinyagi|aycicek yagi|soda|icecek|biskuvi|cikolata|cips|kuruyemis|cerez|balik|pirzola|et urunleri|camasir suyu|kagit havlu|pirinc|bulgur|makarna|bakliyat|zeytin|tavuk|kiyma|kirmizi et|gida|erzak|deterjan|temizlik malzemesi|tuvalet kagidi',
  ),
  rule(
    'yemek',
    'food',
    'Yemek',
    'yemek|yemeg|lokanta|restoran|restaurant|doner|pizza|burger|hamburger|kebap|kebab|kahvalti|pide|lahmacun|corba|tost|sandvic|durum|tatli|baklava|dondurma|simit|pogaca|tantuni|kofte|iskender|mant[i]|sushi|cig kofte|cig kofteci|donerci|tantunici|dondurmaci|tatlici|pastane|brunch|kumru|kokorec|kumpir|pideci|kofteci|durumcu|pizzaci|yemekhane|iskenderci|kebapci|noodle|menemen|gozleme|borek|waffle|magnolya|kunefe|tavuk sis|pilavci|pilav ustu|ev yemekleri',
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
    'market|supermarket|hipermarket|manav|kasap|bakkal|firin|sarkuteri|kuruyemisci|mandira|balikci|tekel bayi|grosmarket|gros market|gross|hiper market|super market|bakkaliye',
  ),
];
const cafe = rule(
  'kahve',
  'coffee',
  'Kahve',
  'kahve|kahvehane|kahveci|kahvesi|kafe|cafe|kafeterya|latte|espresso|ekspresso|americano|cappuccino|kapucino|cappucino|mocha|moka|macchiato|flat white|cold brew|cay|sahlep|salep|kahvem|cayci|cay ocagi|turk kahvesi|kahveci|kahveciye|kahvehanesi|nescafe|frappe|ice latte|matcha',
);
const other = [
  rule('fatura', 'wifi', 'İnternet', 'internet faturasi|internet ucreti|internet paketi'),
  rule('fatura', 'mobile', 'Telefon', 'telefon faturasi|telefon ucreti|telefon paketi'),
  rule('ulasim', 'fuel', 'Akaryakıt', 'petrol ofisi|opet|shell|total energies|aytemiz|bp istasyonu'),
  rule(
    'diger',
    'users',
    'Aile Desteği',
    'esime|esim|aileme|ailem|anneme|babama|cocuguma|kardesime|ogluma|kizima|harclik|ev harcligi',
  ),
  rule(
    'diger',
    'bag',
    'Alışveriş',
    'trendyol|hepsi ?burada|amazon|n11|ciceksepeti|pazarama|aliexpress|temu|online alisveris|avm|magaza',
  ),
  rule('diger', 'shield', 'Güvence', 'sigorta|dask|hayat sigortasi'),
  rule('ev', 'home', 'Ev', 'ev|temizlik|konut|sinpas|sim pas|simpas|ev sahibi|site yonetimi'),
  rule('ulasim', 'car', 'Ulaşım', 'arac|bilet'),
];
function matches(rules, x) {
  return rules.filter((r) => r.pattern.test(x));
}
export function classify(value) {
  const x = normalized(value)
    .replace(/\btaksim\b/g, '')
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

// Kullanıcı böyle bir kategori oluşturmuşsa önce kendi adını kullan.
// Dar kapsamlı bir tercihi (ör. Zekat) bütün yardımlara genelleme.
const themes = {
  fuel: ['akaryakit', 'yakit', 'benzin', 'arac giderleri', 'otomobil'],
  parking: ['otopark', 'park ucreti', 'arac giderleri'],
  bus: ['toplu tasima', 'toplu ulasim'],
  car: ['arac giderleri', 'otomobil'],
  plane: ['seyahat', 'tatil'],
  pill: ['eczane', 'ilaclar'],
  book: ['kitaplar', 'kitap', 'okuma'],
  notes: ['kirtasiye'],
  shoe: ['ayakkabi', 'ayakkabilar'],
  stall: ['semt pazari', 'pazar'],
  sparkle: ['kisisel bakim', 'bakim', 'kozmetik'],
  charity: ['bagis', 'yardim', 'yardimlasma', 'hayir', 'dini harcama', 'dini harcamalar'],
  mosque: ['ibadet', 'dini harcama', 'dini harcamalar'],
  users: ['aile', 'aile destegi', 'aile giderleri', 'harclik'],
  gift: ['hediye', 'hediyeler'],
  paw: ['evcil hayvan', 'evcil hayvanlar', 'pati'],
  phone: ['teknoloji', 'elektronik'],
  shield: ['guvence', 'sigorta'],
  bag: ['alisveris', 'online alisveris', 'internet alisverisi'],
  run: ['spor', 'fitness'],
  game: ['oyun', 'oyunlar'],
  sub: ['dijital', 'dijital abonelikler'],
};
export function customMatch(text, custom, hit) {
  if (!custom.length) return;
  const x = normalized(text);
  const candidates = custom.map(([id, title]) => [id, normalized(title)]);
  for (const [id, name] of candidates) {
    if (!name || (name === 'aile' && hit && hit.glyph !== 'users')) continue;
    // Yalnızca sadeleştirilmiş harf, rakam ve boşluklar kalır.
    if (phrase(name).test(x)) return id;
  }
  const names = themes[hit?.glyph];
  const similar = names && candidates.filter(([, name]) => names.includes(name));
  if (similar?.length === 1) return similar[0][0];
}
