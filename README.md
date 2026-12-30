<p align="center"><img src="web/icons/180.png" alt="Cep Payı logosu" width="88" height="88"></p>

# Cep Payı

[Uygulamayı GitHub Pages’te aç](https://dgdfurkan.github.io/cep-payi/) · [Telegram hizmetinin durumu](https://cep-payi.frkngndz60.workers.dev/health)

**“Migros’ta iki yüz kırk beş lira elli kuruş harcadım.”** Boş bir harcama formunda mikrofona dokunup bu cümleyi söylediğinde Cep Payı, konuşma tanıma tamamlanınca **Migros · 245,50 TL** kaydını **Market** kategorisine ekler. Yarım kalan bir dikteyi veya elle doldurmaya başladığın formu kontrol edip **Kaydet** düğmesine dokunabilirsin.

Cep Payı, [Gün Payı](https://github.com/dgdfurkan/gun-payi-telegram) ile aynı görsel dili kullanan kişisel bir harcama defteridir. Telefonun ana ekranından veya kendi Telegram botundan kullanabilirsin.

<p>
  <img src="docs/ekranlar/hareketler.png" alt="Günlük hareketler ve kalan limit" width="30%">
  <img src="docs/ekranlar/ozet.png" alt="Kategori bazında aylık harcama grafiği" width="30%">
  <img src="docs/ekranlar/koyu.png" alt="Koyu görünüm" width="30%">
</p>

Görsellerde örnek kayıtlar kullanıldı. Uygulama boş başlar. [Harcama taslağı](docs/ekranlar/taslak.png) · [Bütçe ekranı](docs/ekranlar/butce.png) · [Telegram grafiği](docs/ekranlar/telegram.png) · [Yüksek çözünürlüklü logo](marka/cep-payi.png)

## Finans ve Portföy

**Bütçe → Finans · Portföyüm** seçeneği ayrı bir sayfa açar. Sağ üstteki **Yatırım Ekle** düğmesine dokun. Piyasayı seç, şirketin adını ara veya listeden varlığa dokun. Yıldızla işaretlediğin varlıklar bu cihazdaki listenin başına gelir. Daha önce işlem yaptıkların da ayrı bir bölümde görünür.

İşlem yönünü, tarihi, İstanbul saatini, miktarı, gerçekleşen birim fiyatı ve varsa komisyonu gir. Fiyat kartında şirket adı, kaynak ve veri zamanı görünür. **Fiyatı Kullan** ile karttaki fiyatı forma aktarabilirsin. Veri sonradan gelirse seçtiğin varlık ve yazdığın fiyat korunur. Aldığın varlığa dokunarak yeni alış veya satış ekleyebilirsin. Geçmişteki bir işlemi düzenlemek ya da silmek için işlem satırına dokun. Yatırım kayıtları harcama limitlerini ve gelir gider raporlarını etkilemez.

<p>
  <img src="docs/ekranlar/finans.png" alt="Örnek portföyün getirisi" width="30%">
  <img src="docs/ekranlar/portfoy-dagilim.png" alt="Örnek varlık dağılımı" width="30%">
  <img src="docs/ekranlar/bist-dagilim.png" alt="Borsa İstanbul içindeki varlıkların payları" width="30%">
</p>

<p>
  <img src="docs/ekranlar/hisse-gecmis.png" alt="İlk alıştan bu yana bir hissenin örnek getiri grafiği" width="30%">
  <img src="docs/ekranlar/bist-gecmis.png" alt="Seçili hisselerin örnek toplam getirisi" width="30%">
  <img src="docs/ekranlar/yatirim-ekle.png" alt="Örnek avro alımı" width="30%">
</p>

<p>
  <img src="docs/ekranlar/hisse-ara.png" alt="Şirket logolarıyla hisse seçimi" width="30%">
  <img src="docs/ekranlar/altin-sertifikasi.png" alt="Darphane Altın Sertifikası alışı" width="30%">
  <img src="docs/ekranlar/bitcoin.png" alt="Binance üzerinden örnek Bitcoin alışı" width="30%">
</p>

* **Hisse Arama** için [KAP](https://www.kap.org.tr/tr/bist-sirketler) ve [Nasdaq Trader](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs) listelerinden yararlanılır. Sık kullanılan seçenekler hemen açılır. Arama cihazda yapılır. Listeler bir gün boyunca cihazda saklanır.
* **Şirket Logoları** için Borsa İstanbul’da önce [M-GOK arşivi](https://github.com/M-GOK/Bist-Logolar), sonra [ikinci BIST arşivi](https://github.com/ahmeterenodaci/Istanbul-Stock-Exchange--BIST--including-symbols-and-logos) denenir. ABD hisselerinde ilk kaynak [Logo API](https://github.com/logoapi/logo-api), iki piyasada da son seçenek [Financial Modeling Prep](https://site.financialmodelingprep.com/developer/docs) görselleridir. Kripto paralarda Logo API ve [Kripto Para Simgeleri](https://github.com/spothq/cryptocurrency-icons) kullanılır. Ekrana yaklaşan logolar arka planda, aynı anda en çok dört istekle yüklenir. Uygulama sakladığı logoları bir hafta sonra yeniden kontrol eder. Önbellek temizliğinde portföyündeki varlıkların logolarını korur. Görsel bulunamazsa hisse kodunun ilk harfleri veya varlığın simgesi görünür. Görsel sağlayıcısı IP adresini ve istenen sembolü görebilir. Miktar, maliyet, not ve hesap bilgileri gönderilmez.
* **ALTIN.S1** için BIST altında `Darphane`, `ALTINS1` veya `Altın S1` ara. [Darphane Altın Sertifikası](https://borsaistanbul.com/katilim-finans/darphane-altin-sertifikasi) adetle izlenir. Güncel değer için [Mynet Finans](https://finans.mynet.com/borsa/hisseler/altins1-darphane-altin-sertifikasi/) üzerindeki gecikmeli işlem fiyatı kullanılır. Gram altın ayrı izlenir. Geçmiş sertifika işleminin fiyatını dekontundan gir.
* **Kripto Paralar** için [Binance](https://developers.binance.com/en/docs/products/spot/rest-api) işlemlerini USDT, [Binance TR](https://www.binance.tr/apidocs/) işlemlerini TL olarak gir. Her borsanın miktarı ve maliyeti ayrı hesaplanır. Binance işlemleri için USDT/TL kuru kullanılır. Geçmişe dönük fiyat, varsa seçilen dakikanın açılışıdır. Borsaya doğrudan istek gerektiğinde tarayıcı sembolü ve varsa işlem dakikasını iletir. Hesap bağlantısı gerekmez.
* **Fiyat Kaynağı** olarak borsa verisi önceliklidir. Sunucu borsaya ulaşamadığında güncel fiyat için [CoinGecko](https://docs.coingecko.com/reference/exchanges-id-tickers) ve [CoinLore](https://www.coinlore.com/cryptocurrency-data-api) üzerindeki Binance işlem çiftleri kullanılabilir. Bu kanallar da yanıt vermezse aynı işlem çifti için [BtcTurk](https://docs.btcturk.com/docs/public-endpoints/ticker/) veya [OKX](https://tr.okx.com/docs-v5/) verisi **Gösterge** olarak işaretlenir. En fazla on dakikalık, işlem hacmi bulunan fiyatlar alınır. Bunlarla değerlenen pozisyonlar toplamda yer alır ancak raporda öne çıkarılmaz. USDT yerine USD kullanılmaz. Geçmiş işlem fiyatları için bu yöntem uygulanmaz. Cihaz borsadan ek veri alabilir. Telegram yalnızca sunucunun erişebildiği fiyatları kullanır. Borsa listesi alınamazsa **Kayıtlı Liste** açılır. Bu listeyi yenilemek için `node scripts/coin-list.mjs` komutu kullanılır.
* **Sıralama** için **Varlıklar** başlığının yanından **Toplam Değer**, **Kazanç / Kayıp (TL)**, **Getiri (%)** veya **Varlık Adı** seçeneklerinden birini seç. Yanındaki düğmeyle yönü değiştir. Liste ve getiri grafiği aynı sırayı izler. Fiyatı eksik olanlar sayısal sıralamalarda en sonda kalır. Son seçimin bu cihazda saklanır.
* **Yenile** düğmesi varlık ayrıntısında seçili varlığın fiyatını, gerekiyorsa kurunu ve desteklenen varlıklarda logosunu yeniden ister. Fiyat ve logo birbirini beklemez. Sonuç satırındaki saat kontrolün yapıldığı anı, fiyatın altındaki saat kaynağın bildirdiği zamanı gösterir. Bir istek başarısız olursa önceki fiyat veya doğrulanmış logo korunur. Portföy sayfasındaki yenileme açık pozisyonların fiyatlarını birlikte sorgular.
* [Getiri Dönemi](docs/ekranlar/portfoy-24-saat.png) menüsünden veya **Varlıklar** başlığının altından **Son 24 Saat**, **Son 1 Hafta**, **Son 1 Ay** ya da **Maliyete Göre** seç. Bu cihaz son seçimi hatırlar. Dönem değişince getiri grafiği, artıda ve ekside filtreleri, varlık satırları, sıralama ve ayrıntılar birlikte güncellenir. Geçmiş grafiğinin kendi tarih aralığı korunur.
* **Dönem Değişimi** elinde kalan miktarı esas alır. Bir hafta yedi gün, bir ay ise önceki takvim ayında aynı gün ve saattir. O gün yoksa ayın son günü kullanılır. Başlangıçta elindeki miktar o saatteki veya öncesindeki son fiyat ve kurla değerlenir. Dönem içindeki alımlar komisyon dahil alış tutarıyla eklenir. Satılan paylar ağırlıklı ortalama üzerinden düşülür. Toplam yüzde, karşılaştırılabilen varlıkların TL farkının toplam karşılaştırma tutarına oranıdır. Eksik geçmiş fiyatlar **Verisi Eksik** filtresinde görünür.
* Hisse ve döviz karşılaştırması [Yahoo Finance](https://finance.yahoo.com/) verilerini beş dakikalık aralıklarla, kripto para karşılaştırması ilgili borsanın dakika fiyatını kullanır. Altın için [Altin.in günlük alış fiyatları](https://altin.in/arsiv), ALTIN.S1 için [sertifikanın kendi kapanışı](https://canlidoviz.com/borsa/darphane-altin-sertifikasi/gecmis-veriler?donem=3ay) kullanılır. Bu iki grupta cihazın son 40 günde aldığı, elle girilmemiş daha yakın fiyatlar da kullanılabilir. Başlangıç saatinden sonraki fiyatlar başlangıca taşınmaz. Varlık ayrıntısında fiyatın kaynağını ve zamanını görebilirsin.
* **Maliyete Göre** seçildiğinde **Getiri** sekmesinde görünen tutar, elindeki varlığın TL cinsinden güncel değeri ile alış maliyeti arasındaki farktır. Yüzde hesabında bu fark kalan alış maliyetine bölünür. Komisyon alışta maliyete eklenir, satışta tutardan düşülür. Kısmi satışta eldeki miktarın ağırlıklı ortalama maliyeti esas alınır. İşlemler tarih ve saat sırasına göre, aynı dakika içindeyse önce alışlar işlenir. Satışla gerçekleşen sonuç ayrı gösterilir. Temettü, bölünme ve vergiler kendiliğinden eklenmez.
* **Dağılım** açık ve fiyatı bilinen varlıkların TL değerlerini esas alır. Tek piyasa varsa doğrudan varlıkları görürsün. Birden fazla piyasa varsa örneğin **Borsa İstanbul** dilimine veya satırına dokunarak her hissenin bu piyasa içindeki payını inceleyebilirsin. **Piyasalar** ile geri dön. **Tüm Varlıklar** ile her varlığın seçili portföydeki payını gör. Bir hisseye dokunduğunda ayrıntıları açılır. Piyasayı, pozisyon durumunu veya tek tek varlıkları seçtiğinde toplamlar, grafik ve liste birlikte değişir. Alış fiyatıyla güncel fiyat ayrı saklanır. ABD hisselerinde maliyet işlem kuruyla, güncel değer son USD/TL kuruyla hesaplanır. Varlık ayrıntısında dolar bazında getiri de görünür.
* **Fiyatlar** gecikmeli olabilir. Hisseler için [Yahoo Finance](https://finance.yahoo.com/), altın ve döviz için [Trunçgil Finans](https://finans.truncgil.com/), geçmiş ve bazı günlük kurlar için [Frankfurter](https://frankfurter.dev/) kullanılır. Altın ve dövizin TL değeri piyasanın alış fiyatına dayanır. Alış işlemi için gösterilen piyasa satış fiyatı yalnızca referanstır. İşlem fiyatını ve kuru kendi dekontuna göre kontrol et.
* **Geçmiş fiyat** için hisse verisi varsa son 58 günde işlem saatine kadar olan beş dakikalık aralığın açılışı, daha eski tarihlerde günün kapanışı gösterilir. Geçmiş altın fiyatı otomatik gelmez. Günlük kur en son yayımlanan iş gününe ait olabilir. Sağlayıcıya sembol ve gerekli tarih bilgisiyle sorgu yapılır. Kişisel işlem tutarları fiyat sağlayıcılarına gönderilmez.
* **Çevrimdışı kullanım** sırasında cihazdaki son fiyat ve zamanı gösterilir. Fiyat veya kur hiç alınamadıysa ilgili varlık piyasa değeri ve getiri hesabı dışında kalır. Varlık ayrıntısında **Elle Fiyat Gir** ile bu cihazda sonraki güncellemeye kadar geçerli bir fiyat girebilirsin.

### Hisselerin Getiri Geçmişi

**Finans → Geçmiş** seçili Borsa İstanbul ve ABD hisselerini birlikte gösterir. Tek hisse için varlığın ayrıntısını aç. Grafikte parmağını kaydırarak bir gün seç. **En Düşük** ve **En Yüksek** düğmeleri o aralıktaki uç değerlere götürür. Klavyeyle sağ ve sol okları, ilk ve son gün için Home ve End tuşlarını kullanabilirsin.

* **30 Gün**, **90 Gün**, **1 Yıl** ve **Tümü** grafikte gösterilen tarih aralığını belirler. **TL** görünümünde, her tarihte açık pozisyonların kazanç veya kaybı ile o tarihe kadar yapılan satışların sonucu toplanır. **%** görünümünde yalnızca o gün elde kalan payların getirisi gösterilir. Satışla kapanan pozisyonların yüzdesi hesaplanmaz. Yeniden alış yaptığında oran yeni maliyet üzerinden hesaplanır.
* [Günlük kapanışlar](https://finance.yahoo.com/quote/THYAO.IS/history/) ve [dolar kuru](https://finance.yahoo.com/quote/TRY%3DX/history/) için Yahoo Finance kullanılır. Hesapta alış ve satışlar kendi işlem kurlarıyla, eldeki ABD hisseleri ilgili günün kuruyla değerlendirilir. Son noktada varsa güncel fiyat kullanılır. Piyasaların tatilleri farklıysa önceki kapanış veya kur en fazla yedi gün taşınır. Eksik fiyatlar sıfır sayılmaz. Son satışla kapanan pozisyonun grafiği o gün biter.
* Temettü, vergi ve bölünme nedeniyle değişen pay adedi otomatik eklenmez. Bölünme kaydı varsa uyarıyı ve pay adetlerini kontrol et. ALTIN.S1, fiziksel altın, döviz ve kripto paralar dağılımda görünür. Hisse geçmişi bu varlıkları kapsamaz.
* Tarihsel fiyat isteğinde yalnızca piyasa, sembol ve ilk alış yılı gönderilir. İşlem ayrıntılarının hesabı cihazda yapılır. Günlük fiyatlar bir saat boyunca yeniden kullanılır. Bağlantı kurulamazsa önceki seri varsa ekranda belirtilir. Buradaki ekran görüntüleri örnek fiyat ve işlemlerle oluşturuldu.

### Geçmiş Yatırımları İçe Aktarma

**Ayarlar → Finans → Yatırımları İçe Aktar** bölümüne [örnek JSON listesindeki](docs/yatirim-ornek.json) yapıda en fazla 250 işlem yapıştır. [Sertifika ve kripto para örneği](docs/yatirim-kripto-ornek.json) iki farklı tarihteki Bitcoin alışlarını ve Binance TR’deki ayrı işlemi de içerir. Örneklerdeki tutarlar kurgusaldır. **Önizle** ile yeni kayıtları ve atlanan tekrarları kontrol et. **Ekle** ile onayla. Hatalı satırda tüm aktarım durur. Kişisel JSON dosyanı herkese açık depoya koyma.

| Alan | Değer |
| --- | --- |
| `market`, `symbol` | `bist` için `THYAO` veya `ALTIN.S1`, `us` için `AAPL`, `fx` için `USD`, `gold` için `GRA` veya `CEYREKALTIN`, `binance` ya da `binancetr` için `BTC` gibi |
| `date`, `time` | `2025-06-10` ve `11:24`. Saat verilmezse `00:00` |
| `side` | `buy` alış, `sell` satış. Varsayılan işlem alış |
| `quantity`, `price` | Miktar ve birim fiyat. Sertifika ve gram dışındaki fiziksel altın türlerinde miktar tam sayı olmalı |
| `fee`, `fx` | Komisyon isteğe bağlıdır. ABD hisselerinde fiyat ve komisyon USD, zorunlu `fx` değeri işlem anındaki USD/TL kurudur. Binance için birim USDT, `fx` değeri USDT/TL kurudur. Binance TR için birim TL’dir |
| `ref`, `note` | Her piyasa içinde benzersiz, isteğe bağlı işlem referansı ve not. Aynı dakika içinde aynı tutardaki farklı işlemler için ayrı referanslar kullan |

### Yatırım Raporları

**Ayarlar → Finans → Yatırım Raporları** ekranında veya portföydeki zil düğmesinde her piyasa için üç ayrı rapor seçebilirsin. Saat düğmesine dokun, gönderim zamanını ayarla ve **Kaydet** ile onayla. Önceden açık olan seans bildirimleri PDF olarak sürer. Yeni seçenekler başlangıçta kapalıdır. Telegram bağlantısı ve eşitleme sonrasında, seçili piyasada açık pozisyon varsa rapor gönderilir.

| Piyasa | Açılış veya Sabah | Öğle | Kapanış veya Akşam |
| --- | --- | --- | --- |
| Borsa İstanbul | 10.15 | 13.00 | 18.25 |
| ABD Borsaları, New York Saati | 09.45 | 13.00 | 16.15 |
| Binance, Binance TR, Altın, Döviz | 09.00 | 13.00 | 18.00 |

Tabloda olağan işlem günlerindeki başlangıç ayarları yer alır. ABD satırı dışında saatler İstanbul saatidir. Açılış ve kapanış raporlarında seansla birlikte değişen bir bekleme süresi seçebilirsin. Varsayılan süre 15 dakikadır. Bütün raporlarda sabit bir İstanbul saati de seçebilirsin. Sıradaki gönderim zamanı İstanbul saatiyle gösterilir.

* [Borsa İstanbul işlem saatleri](https://www.borsaistanbul.com/files/pay-piyasasi-proseduru.pdf#page=154) ve [tatil takvimi](https://www.borsaistanbul.com/files/pay-piyasas%C4%B1-2027-y%C4%B1l%C4%B1-tatil-tablosu.pdf) esas alınır. Yarım günlerde varsayılan kapanış raporu 12.55’te gönderilir. Seans bittikten sonraya denk gelen öğle raporu atlanır. Altın, döviz ve iki kripto para borsasının düzenli raporları da Türkiye’deki işlem günlerini izler.
* [ABD borsalarının işlem takvimi](https://www.nyse.com/trade/hours-calendars) için New York yaz saati ve erken kapanışlar dikkate alınır. Cuma kapanışı İstanbul’da cumartesiye sarkabilir. Türkiye için 2027, ABD için 2028 sonuna kadar tatil ve yarım günler tanımlıdır. Sonraki yıllarda `web/js/sessions.js` güncellenene kadar olağan hafta içi saatleri geçerlidir.
* **Şimdi Gönder** ile tek piyasanın, **Tüm Portföyü Şimdi Gönder** ile bütün açık pozisyonların PDF’sini dilediğin zaman isteyebilirsin. Telegram’da `/portfoy` tüm portföyü gösterir. `/portfoy bist`, `/portfoy abd`, `/portfoy altın`, `/portfoy döviz`, `/portfoy binance` ve `/portfoy binance tr` yalnızca ilgili piyasayı kapsar. `/portfoy kripto` iki kripto para borsasını birlikte gösterir.

<p>
  <img src="docs/ekranlar/yatirim-raporlari.png" alt="Piyasa ve saat bazında rapor seçenekleri" width="32%">
  <img src="docs/ekranlar/rapor-saati.png" alt="Kapanıştan sonra bekleme süresi seçimi" width="32%">
</p>

#### Rapordaki Tutarları Okuma

**Seans Raporları** Borsa İstanbul ve ABD hisselerinde o işlem gününün açılışını esas alır. Sabah ve öğle raporlarında son fiyat, kapanış raporunda seans sonundaki fiyat kullanılır. Kapanıştan önceye ayarlanan rapor, o andaki değişimi gösterir. İşlem günü ilgili borsanın yerel tarihine göre belirlenir.

**Seans Değişimi** = (Son Fiyat − Açılış Fiyatı) ÷ Açılış Fiyatı × 100

Örneğin 11 TL’den açılıp 12 TL’den kapanan bir hissenin değişimi +%9,09’dur. Elinde 100 pay varsa fark +100 TL olur. Her iki fiyat için de rapor anındaki pay adedi ve aynı döviz kuru kullanılır. Gün içinde aldığın ya da sattığın paylar varsa bu tutar, elinde kalan miktarın seans boyunca nasıl değiştiğini gösterir. Portföy yüzdesi, toplam farkın aynı pozisyonların toplam açılış değerine bölünmesiyle hesaplanır.

Telegram iletisinde seans özeti, en çok yükselen ve düşen hisseler ile eksik veriler ayrı bölümlerde yer alır. PDF her açık pozisyonu gösterir. Aynı seansa ait açılış fiyatı veya kur doğrulanamazsa ilgili hisse toplamın dışında tutulur. Son işlem seansın son dakikasından önceyse Borsa İstanbul hisselerinde [İş Yatırım](https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/default.aspx) gün sonu verisi kontrol edilir. ALTIN.S1 için [Döviz.com](https://borsa.doviz.com/hisseler/altins1-darphane-altin-sertifikasi/tarihsel-veri) ve [Canlı Döviz](https://canlidoviz.com/borsa/darphane-altin-sertifikasi/gecmis-veriler?donem=3ay) arşivleri kullanılır. Sembol ve işlem günü eşleşmezse fiyat hesaba katılmaz.

**Portföy Raporları** için **Şimdi Gönder** veya `/portfoy` komutunu kullan. Bu raporlarda getiri, elindeki payların güncel TL değeri ile komisyon dahil kalan alış maliyeti arasındaki farkın bu maliyete oranıdır. Önceki satışların sonucu bu oranı değiştirmez. **Portföydeki Payı** sütunu, varlığın fiyatı bilinen toplam değer içindeki oranını gösterir.

Hisseler için [Yahoo Finance](https://finance.yahoo.com/) verileri toplu ve gerektiğinde tek tek sorgulanır. BIST’te [Mynet Finans](https://finans.mynet.com/borsa/hisseler/) da kullanılır. Veriler gecikebilir. Yeni veri alınamazsa maliyete dayalı raporlarda son yedi gün içinde kaydedilmiş bir fiyat kullanılabilir. Eski fiyatlar işaretlenir ve öne çıkanlara alınmaz. Fiyatı veya kuru bulunamayan pozisyonun hem değeri hem maliyeti toplamın dışında tutulur.

PDF’deki şirket simgeleri tek seferde belgeye gömülür. [BIST arşivindeki](https://github.com/M-GOK/Bist-Logolar/tree/0a85f6fa6ad5ec810b4d190b20357c1024bdc3fa) 631 simge ile [TradingView](https://tr.tradingview.com/markets/stocks-turkey/) şirket sayfalarındaki [ek simgeler](scripts/bist-additions.json) birlikte hazırlanır. [Arşiv lisansı](web/icons/BIST-LICENSE.txt) simgelerle birlikte dağıtılır. Logolar ilgili marka sahiplerine aittir. Uygulama, çevrim içi kaynaklarda bulamadığı BIST logoları için de bu arşive başvurur. Arşivde bulunmayan hisse ve kripto varlıklar için yalnızca sembol kullanılarak görsel istenir. Görsel bulunamazsa kodun ilk iki karakteri gösterilir. ALTIN.S1 ayrı bir altın simgesiyle işaretlenir.

Arşivi yenilemek için yukarıdaki sürümü bir klasöre açıp `npm run icons:bist -- <klasör>` komutunu çalıştır. Hazır arşiv depoda yer aldığından normal kurulumda bu adım gerekmez.

`npm run example:invest` komutu kurgusal verilerle [BIST kapanış raporunu](output/pdf/Cep-Payi-Ornek-BIST-Kapanis.pdf) ve [tüm portföy raporunu](output/pdf/Cep-Payi-Ornek-Portfoy.pdf) üretir.

## Sinpaş YTS Ödeme Takvimi

**Bütçe → Sinpaş YTS** bölümünde sözleşme tarihini ve ilk ana taksitin vadesini ayrı ayrı seç. Sözleşme tutarını, aylık taksiti ve taksit sayısını gir. **Sözleşme Tutarı** alanına iki tutarı birlikte `sözleşme tutarı / aylık taksit` biçiminde yapıştırabilirsin. Seçtiğin gün bir ayda yoksa o ayın son günü kullanılır.

* **Planı İçe Aktar** ile Cep Payı konut planı dosyasını seç veya JSON metnini yapıştır. Alanları gözden geçirip **Kaydet** düğmesine dokunana kadar hiçbir ödeme işlenmez. Ödeme veya erteleme içeren mevcut planları **Düzenle** bölümünden güncelle.
* **Organizasyon Ücreti** sözleşme günü ödenmesi gereken ilk taksitle başlar. **Kalan Taksit** alanına ilk taksitten sonraki taksit sayısını, **İkinci Taksit** alanına bunların ilk vadesini gir. Kalan ücret eşit bölünür. Bölünemeyen kuruşlar son taksite eklenir. Ana taksitler ve ücret taksitleri ayrı görünür, ay toplamı ikisini de içerir.
* **İlk Ücret Taksitini Ödedim** seçeneğini açarsan ödediğin tutarı ve tarihi gir. İlk taksiti kısmen ödediysen kalan tutar aynı taksitin bakiyesi olarak görünür. Telegram’da ilk ücret taksitinin **Ödedim** düğmesi de ödediğin tutarı sorar. Tutarı 15 dakika içinde gir veya `/atla` ile kaydetmeden çık. Ücretler tasarruf tutarına eklenmez.
* **Bir Ay Dondur** seçtiğin taksiti ve sonraki ödenmemiş ana taksitleri bir ay ileri taşır. Yeni vadeyi, o ay bekleyen toplam ödemeyi ve son vadeyi kontrol edip **Ayı Dondur** düğmesine dokun. Ödenen taksitler ve organizasyon ücreti takvimi korunur. **Vade Değişiklikleri** bölümünde geçmiş değişiklikleri ve geri alınabilecek ertelemeleri görebilirsin.
* **Tahsisat ve Finansman** bölümünde tahsisat aralığını, öngörülen tarihi ve asgari tasarrufu kaydet. Erteleme, sözleşmedeki öngörüyü değiştirmez. Kurum yeni tarih bildirirse **Güncellenen Tarih** seçeneğini aç. Takvimde her iki tarih de görünür.
* **İlk Beş Ay İçin Diğer Ödemeler** bölümündeki **Ek Taksit** ve **Farklı Tutar** seçenekleri diğer özel ödemeler içindir. Ayrı izlediğin organizasyon ücretini buraya tekrar ekleme.
* **Telegram Hatırlatmaları** açıkken her vade için seçtiğin İstanbul saatinde bildirim planlanır. Varsayılan olarak bir gün önce de hatırlatılır. Vadenin 1, 3 ve 7 gün öncesini ve sonrasını ayrı ayrı seçebilirsin. **Ödeme Takvimi** ekranında bir sonraki hatırlatmanın tarihi ve saati görünür. Ödenen taksitin uyarıları sona erer.
* Finansman tutarı tek başına gelir veya harcama oluşturmaz. **Harcamalara Ekle** açıkken yalnızca onayladığın ödeme, ödeme gününde **Ev** kategorisine bir kez eklenir. **Ödenenler** sekmesinden bir ödemeyi geri alırsan bağlı harcama da kaldırılır. Planı silersen önceki harcamaların korunur.

[Örnek Tahsisat Takvimi](docs/ekranlar/konut-tahsisat.png) · [Bir Ay Dondurma](docs/ekranlar/konut-ertele.png)

[Sinpaş YTS logosu](https://cdn.sinpasyts.com/assets/images/yts-white-logo.png) kurumun kendi sitesinden alınmıştır. Cep Payı bu planı girdiğin bilgilere göre takip eder. Kurumdaki hesaba bağlanmaz ve ödeme talimatı vermez.

## Faturalar ve Abonelikler

**Bütçe → Faturalar** bölümünde 33 ödeme türü arasından seçim yapabilir veya **Cümleyle Ekle** düğmesiyle bir taslak hazırlayabilirsin. Örneğin “Elektrik faturası her ayın 28’i ile 5’i arası, 452,30 TL” yaz. Aynı türden birden fazla faturaya farklı adlar verebilirsin.

<p>
  <img src="docs/ekranlar/fatura.png" alt="Ödeme aralığı ve fatura fotoğrafı" width="30%">
  <img src="docs/ekranlar/odemeler.png" alt="Şimdi ödenecek faturalar" width="30%">
  <img src="docs/ekranlar/gecmis.png" alt="Dönemlere göre ödeme geçmişi" width="30%">
</p>

* **Ödeme Günleri** bölümünde tek bir gün veya sonraki aya taşan bir aralık seç. Aralıktaki her gün İstanbul saatine göre seçtiğin saatte bildirim gelir. Öncesi ve sonrası için ek günler belirleyebilirsin. 31 seçeneği kısa aylarda ayın son gününü ifade eder.
* **Sabit Tutar** açıkken gelecek dönemler son belirlediğin tutarla başlar. Kapalıyken önceki ödemen tutar alanında ipucu olarak görünür. **Otomatik Çekim** yalnızca bir takip ayarıdır. Cep Payı bankadan para çekmez. Çekimi kendin onaylarsın.
* **Ödedim** ya da **Çekildi** seçildiğinde o dönemin hatırlatmaları sona erer. Tutar varsa ödeme günü için tek bir harcama oluşur. Tutar yoksa bir kez sorulur. İstersen daha sonra **Geçmiş** bölümünden ekleyebilirsin. Ödemeyi geri alırsan bağlı harcama da geri alınır. Faturanın tamamını silersen geçmiş harcamalar korunur.
* **Yaklaşan Ödemeler** kullanılabilir limiti azaltmaz. Kredi kartı ekstreleri ödeme geçmişinde görünür ve harcama toplamına girmez. Ödemeyi daha önce elle harcama olarak kaydettiysen ikinci kez sayılmaması için ilgili faturada **Harcamalara Ekle** seçeneğini kapat.
* **Geçmiş** tablosunun sütunları dönemin başladığı ayı gösterir. 28 Aralık ile 5 Ocak arasındaki faturayı 2 Ocak’ta ödersen fatura Aralık sütununda, harcama Ocak raporunda görünür. Varsayılan takip başlangıcı olan 1 Ocak 2027’den önceki ödemeler ilk bütçeye taşınmaz.
* **Fotoğrafı Telegram’da Gönder** açık ve cihaz bağlıysa yalnızca ilgili, bekleyen dönemin sıkıştırılmış fotoğrafı sunucuya iletilir. Ödeme onaylandığında, dönem atlandığında veya seçenek kapandığında sunucu kopyası silinir. Telefonda saklanan fotoğraflar JSON yedeğine eklenmez.
* **Telegram** üzerinden `/odenecek` bekleyen ödemeleri listeler. “Faturalar” yazarsan harcama kategorisinin raporunu alırsın. Son hatırlatmayı ertelemek için “45 dk”, “yarın 10’da” veya “2 Ocak” yazabilir ya da sesli mesaj gönderebilirsin. Birden çok hatırlatma varsa ilgili mesaja yanıt ver. Tutar sorusunu geçmek için `/atla` yaz.

Gün Payı’ndaki eski kayıtlar korunur. İki uygulamada da aynı faturanın hatırlatması açıksa iki bottan da mesaj gelebilir.

## Ayrıntılı Raporlar

**Özet** ekranında **Aylık Rapor** veya **Haftalık Rapor** düğmesine dokun. Açılan ekranda haftayı, ayı ya da **Tarih Aralığı** seçeneğiyle iki tarih arasını incele. Kategori satırlarına veya grafikteki bir sütuna dokunarak ilgili işlemleri görebilirsin. Aylık görünüm uygulamadaki takvim ayı veya maaş dönemi tercihini izler.

Telegram’da `/rapor` yazıp bir dönem seçebilir, istersen iki tarih belirtebilirsin. Ayrıntılı PDF’de harcamalar, gelirler, kategori dağılımı, fatura ödemeleri ve işlem dökümü yer alır. Kategori seçilirse yalnızca o kategorinin harcamaları gösterilir. Rapor sunucuda hazırlanır.

[Haftalık PDF Örneği](output/pdf/Cep-Payi-04-10-Ocak-2027.pdf) · [Özel Tarih Aralığı Örneği](output/pdf/Cep-Payi-10-25-Ocak-2027.pdf)

Telegram için hazırlanan iki örneği kurmaca kayıtlarla yeniden üretmek için `npm run example:reports` komutunu çalıştırabilirsin.

[Örnek Ayı Aç](https://dgdfurkan.github.io/cep-payi/#ornek-ay) · [Üç Sayfalık Örnek Rapor](output/pdf/Cep-Payi-Ocak-2027.pdf)

Ocak 2027 örneğindeki iki gelir ve 50 harcama yalnızca bellekte oluşturulur. Örnek hiçbir kişisel kaydı değiştirmez ve Telegram bildirimi üretmez. PDF aynı kurmaca verilerden `npm run example` ile oluşturulur. Mobil fatura testleri için `npm run test:bills`, konut planı ile borç ve alacak testleri için `npm run test:housing` komutunu kullanabilirsin.

## Harcama ve Bütçe

* **Hareketler** ekranından gün, hafta veya ay seç. Seçtiğin dönem sekmeler arasında ve uygulamayı yeniden açtığında korunur. Satıra dokunarak kaydı düzenleyebilir, sola kaydırarak silebilirsin. Yeni kayıt için ortadaki artı düğmesine dokun.
* **Bütçe** ekranında günlük, haftalık ve aylık limitleri hem genel bütçe hem de her kategori için ayrı belirle. Boş bıraktığın alanlar hesaplamaya girmez. Sağ üstteki artı düğmesiyle kendi kategorini ekleyebilirsin.
* **Özet** ekranına veya Hareketler’in yanındaki **Grafik** düğmesine dokun. Toplam harcamayı, işlem sayısını, ortalamayı ve en yüksek harcamayı gör.
* **Ayarlar** bölümünden bütçe dönemini, rapor görünümünü ve temayı seç. Kayıtlarını JSON dosyası olarak dışa aktarabilirsin.

Başlangıç **1 Ocak 2027**, maaş günü **her ayın 5’i**. Tarihler İstanbul saatine göre, tutarlar tam sayı kuruş olarak işlenir. Hafta pazartesi başlar. Aylık limit varsayılan olarak ayın ilk günü yenilenir. Maaş dönemini seçersen ilk dönem 1 ile 4 Ocak arasını, sonraki dönem 5 Ocak ile 4 Şubat arasını kapsar. Başlangıçtan önceki denemeler ilk döneme katılmaz. Maaş günü yalnızca dönemi belirler. Otomatik gelir kaydı veya banka bağlantısı yoktur.

## Harcama Analizi

**Hareketler** ekranında günün dört zaman dilimini, haftanın yedi gününü veya aylık harcama takvimini görebilirsin. Takvimde bir güne dokunduğunda o günün toplamı ve saat sırasına göre işlemler açılır. Düzenlemek için işleme, o tarihe yeni kayıt eklemek için **Ekle** düğmesine dokun. **Özet** ekranında **Saatler**, **Günler** veya **Takvim** bölümünde aynı görünümü filtrelerine göre inceleyebilirsin.

[Harcama Takvimi](docs/ekranlar/ay-takvim.png) · [Gün Özeti](docs/ekranlar/gun-karti.png)

<p>
  <img src="docs/ekranlar/pasta.png" alt="Aylık harcamaların kategorilere göre payı" width="30%">
  <img src="docs/ekranlar/filtre.png" alt="Kategori, tutar ve tarih filtreleri" width="30%">
  <img src="docs/ekranlar/tablo.png" alt="Market işlemlerinin dökümü" width="30%">
</p>

* **Grafik** görünümünde halka, pasta, sütun, çizgi ve yatay çubuk seçenekleri var. Harcamaları kategoriye, iş yerine, güne veya saate göre grupla. Çizgi grafiğinde **Birikimli** seçeneği o ana kadar harcanan toplamı gösterir. Dilime, sütuna, noktaya veya ilgili satıra dokunarak ayrıntıları görebilirsin.
* **Filtrele** ile iş yeri, kategori veya not ara. Birden fazla kategoriyi özete ekleyebilir veya özetin dışında tutabilirsin. Alt ve üst tutar sınırları belirleyebilir, seçili dönem içinde tarih aralığını daraltabilirsin.
* **Tablo** görünümünde işlemleri tarihe, tutara veya iş yerine göre sırala. Bir işlemi düzenlemek için adına dokun. Göz simgesi o harcamayı bu cihazdaki özetten çıkarır. **Geri Al** ile yeniden ekleyebilirsin.
* **CSV** düğmesi yalnızca özete eklediğin harcamaları indirir. Filtreler ve hariç tutma tercihleri asıl kayıtları, bütçe hesaplarını veya Telegram raporlarını değiştirmez. Gelirler ve verdiğin borçlar harcama toplamına girmez.

## Gelirler, Borçlar, Alacaklar ve Notlar

Ortadaki artı düğmesinden işlem türünü seç. Her kayda bir not ve birden fazla Telegram hatırlatması ekleyebilirsin.

* **Harcama** seçeneğini geri ödeme beklemediğin para çıkışları için kullan. Örneğin eşine verdiğin parayı Aile kategorisinde izleyebilirsin. Kategori seçerken **Kategori ekle** seçeneğiyle kendi kategorini oluştur. Zekat, aile ve hediye gibi adlara uygun simgeler önerilir. Simgeyi ve rengi değiştirebilirsin.
* **Gelir** seçeneğinde maaş, ek iş, prim veya başka bir kaynak yaz. Maaş gününü 1 ile 31 arasında değiştirebilirsin. Seçtiğin gün o ayda yoksa ayın son günü kullanılır. Gelirler harcama limitlerini değiştirmez.
* **Bütçe → Alacaklar** bölümünde borç verdiğin kişiyi ve tutarı kaydet. Para geri geldikçe **Tahsilat Ekle** ile tutarı ve tarihi gir.
* **Bütçe → Borçlar** bölümünde borç aldığın kişiyi ve tutarı kaydet. Her kısmi veya tam geri ödemeyi **Ödeme Ekle** ile işle. İki listede de kalan tutar ve sıradaki hatırlatma görünür. Hatalı ödemeyi kayıttan kaldırabilirsin.
* **Hatırlat** seçeneğiyle ilk tarihi ve saati ayarla. **Hatırlatma Ekle** ile toplam 24 farklı tarih ve saat seçebilirsin. Telegram bağlantısı kurulduktan ve kayıtlar eşitlendikten sonra bildirimler İstanbul saatine göre yalnızca hesap sahibine gönderilir. Kısmi ödemede güncel bakiye gösterilir. Borç veya alacak kapandığında bekleyen hatırlatmalar iptal edilir. Telegram’da **Ödedim** veya **Tahsil Ettim** ile kalan tutarın tamamını onaylayabilirsin.
* **Dönem Farkı** hesabında gelirler, tahsilatlar ve alınan borçlar nakit girişidir. Harcamalar, verilen borçlar ve geri ödemeler nakit çıkışıdır. Borç hareketleri gelir ve harcama toplamlarını ya da harcama limitlerini değiştirmez. Önceki dönem bakiyesi dönem farkına katılmaz.

## Bildirim Planları

**Bütçe** veya **Ayarlar** bölümünden **Bildirim Planları** ekranını aç. Birbirinden bağımsız planlar oluşturabilir, duraklatabilir, düzenleyebilir veya silebilirsin. Örneğin çarşamba ve pazar akşamları haftalık genel limitini, üç günde bir de ay başından beri markete ne kadar harcadığını görebilirsin.

**Plan Ekle** ile en fazla 64 bağımsız plan kaydedebilirsin. **Hesap Dönemi** raporun hangi günleri kapsadığını, **Tekrar** ise ne zaman gönderileceğini belirler. **İçerik** bölümünde **Ayrıntılı Rapor (PDF)**, kısa özet, tablo ve grafik seçenekleri bulunur.

| İstediğin Rapor | Hesap Dönemi | Tekrar ve Saat |
| --- | --- | --- |
| Pazar akşamına kadar yapılan harcamalar | Hafta Başından Beri | Haftanın Günleri, Paz, 20.00 |
| Pazartesi sabahı tamamlanan hafta | Geçen Hafta | Haftanın Günleri, Pzt, 09.00 |
| Her ayın ilk günü tamamlanan takvim ayı | Geçen Ay | Her Ay, ilk tarih ayın 1’i, 09.00 |
| 1 ile 15 Ocak arasındaki işlemler | Özel Tarih Aralığı | Bir Kez, 16 Ocak, 09.00 |

Saatler İstanbul saatidir. Hafta pazartesi başlar. **Ayın Son Günü** seçeneği kısa ayları da gözetir. Başlangıç günü 30 ise şubatta son gün, martta yeniden 30’u kullanılır. **Son 7 Gün** ve **Son 30 Gün** gönderim gününü içerir. Özel aralığın ilk ve son günleri hesaba katılır ve tekrarlandığında tarihler değişmez.

Telegram’a bağlandıktan ve planı eşitledikten sonra uygulama kapalıyken de rapor alabilirsin. Rapor gönderim saatine kadar eşitlenen kayıtları kapsar. Gün bitmeden istersen o saatin ardından yapılan işlemler rapora girmez. İşlem sonrası bildirimleri kapatsan da planların çalışır.

[Simge seçimi](docs/ekranlar/simge.png) · [Alacaklar](docs/ekranlar/alacaklar.png) · [Bildirim Planları](docs/ekranlar/planlar.png)

## Otomatik Kategori ve İşlem Simgeleri

Uygulama, Telegram ve Siri aynı Türkçe eşleştirme kurallarını kullanır. Önce açıkça belirttiğin kategori, sonra aynı açıklama için kaydettiğin son tercih, ardından ürün veya hizmet ve mağaza adı dikkate alınır. **Ayarlar → Öğrenilen Kategoriler** ekranında son 500 tercihi görebilirsin. **Unut** ile bir tercihi kaldırdığında eski harcamaların değişmez. Kategorisiz, gelir, borç, alacak ve bağlı fatura ödemeleri için tercih oluşturulmaz. İşlem simgeleri ayrıntıyı gösterir. Tutarlar bütçede ve raporlarda ana kategoriye bir kez eklenir.

| Örnek | Kategori | Simge |
| --- | --- | --- |
| A101’de alışveriş | Market | Alışveriş arabası |
| Semt pazarından sebze | Market | Semt Pazarı |
| A101’den kitap | Eğitim | Kitap |
| İSPARK otopark ücreti | Ulaşım | Otopark levhası |
| Kışlık mont | Giyim | Mont |
| Spor ayakkabı | Giyim | Ayakkabı |
| Dışarıda kahve | Kahve | Fincan |

“Arabamın deposunu doldurdum” ifadesi akaryakıt olarak tanınır. Özel bir **Yakıt** kategorisi oluşturduysan oraya, yoksa **Ulaşım** kategorisine kaydedilir. “Kuaföre gittim” ifadesi **Kişisel Bakım** kategorin varsa onunla eşleştirilir. Özel bir kategori açmadığında bu tür giderler ayrıntıları ve simgeleriyle **Diğer** altında gösterilir.

“Pazar günü” ifadesi tek başına market harcaması sayılmaz. “A101’den mont aldım, kategorisi market” dediğinde belirttiğin kategori korunur. Otomatik seçim yalnızca yeni işlemlere uygulanır. Mevcut bir kaydın kategorisini değiştirmek için kayda dokun.

[Yedi Örnek Harcama](docs/ekranlar/otomatik-kategori.png) · [Mağaza ve Ürün Birlikte Söylendiğinde](docs/ekranlar/ayakkabi.png)

## Siri ile Harcama Ekleme

<p>
  <img src="docs/ekranlar/siri.png" alt="Siri kurulumu ve örnek cümle" width="30%">
  <img src="docs/ekranlar/plan.png" alt="Bildirim planı düzenleyicisi" width="30%">
  <img src="docs/ekranlar/donem.png" alt="Hesap dönemi seçenekleri" width="30%">
</p>

1. iPhone’da Telegram’a bağladığın Cep Payı’nı aç. **Ayarlar → Siri Kestirmesi → Siri Kodu Oluştur** yolunu izle.
2. **Kodu Kopyala** düğmesine, ardından **Kestirmeyi İndir** düğmesine dokun. Safari açılmazsa indirme adresini kopyalayıp Safari’ye yapıştır.
3. İnen **Harcama Ekle.shortcut** dosyasını aç. Kestirmeler kodu sorduğunda yapıştır ve **Kestirmeyi Ekle** seçeneğine dokun. İlk kullanımda dikte ve Cep Payı’na bağlanma izinleri istenebilir.
4. “Siri, Harcama Ekle” de. Siri dinlemeye başladığında harcamanı tek cümleyle söyle. Kestirmenin adını değiştirirsen Siri’ye yeni adını söyle.

| Örnek | Kaydedilen işlem |
| --- | --- |
| “Migros’ta iki yüz kırk beş lira elli kuruş harcadım. Kategorisi market.” | Migros · 245,50 TL · Market |
| “Dün taksiye 175 lira verdim.” | Taksi · 175,00 TL · Ulaşım |
| “Eşime 2 bin lira verdim. Kategorisi aile desteği.” | Eşime · 2.000,00 TL · Aile Desteği, bu özel kategori varsa |
| “350 lira harcama yaptım.” | Harcama · 350,00 TL · Kategorisiz |

**Ayarlar → Siri Kestirmesi → Otomatik Kategori** varsayılan olarak açıktır. Kapattığında Siri yalnızca söylediğin kategoriyi kullanır. Açıkken tek seferlik bir istisna için “Kategorisiz kaydet” diyebilirsin. Söylediğin kategori tanınmazsa sesli kayıttaki özgün cümle notta korunur. Otomatik seçim açıkken ürün, hizmet veya mağaza adı değerlendirilir. Yeterli ipucu olmayan harcamalar ve birden çok kategoriye ait tek tutarlı alışverişler kategorisiz kalabilir. **Hareketler → Kategorisiz Harcamalar** tüm dönemlerdeki bu kayıtları gösterir. İşleme dokunarak başlığını, tutarını, tarihini ve kategorisini düzenleyebilirsin. Kategorisiz bir kaydı açtığında uygun öneri varsa **Uygula** ile seçip kaydedebilirsin. Düzeltme yeni bir harcama oluşturmaz.

Kestirme internet bağlantısı gerektirir. Harcamayı doğrudan kaydeder. Tutarı anlayamazsa ekleme yapmaz. Aynı koddan on saniye içinde arka arkaya gelen aynı cümle tek işlem sayılır. Telegram’daki işlem bildirimlerini **Bildirim Planları** ekranından yönetebilirsin.

Kişisel kod sadece harcama ekler. Kodunu veya kurduğun kestirmeyi başkalarıyla paylaşma. **Siri Erişimini Kaldır** bu cihazın kodunu iptal eder. Yeni kod oluşturduğunda eski kod da geçersiz olur. Depodaki imzalı dosya kişisel kod içermez. Worker adresini değiştirenler için `npm run shortcut` komutu macOS’ta yeni bir dosya üretir ve [Apple’ın Kestirmeler aracıyla imzalar](https://support.apple.com/tr-tr/guide/shortcuts-mac/apd455c82f02/mac).

## Telegram

Bir harcama kesinleşince bot, işlemi ve o kayıt için geçerli limitleri özel sohbetine gönderir. Örnek bir bildirim şöyle görünür.

> 🛒 **Migros · 245,50 TL**<br>
> Market · 05.01.2027 · 18:42
>
> **Genel Limitler**<br>
> Günlük · 1.000,00 TL · 754,50 TL kaldı
>
> **Market Limitleri**<br>
> Aylık · 3.600,00 TL · 3.354,50 TL kaldı

**Harcama kaydedildi** yazan bildirimde ayrıca onay vermen gerekmez. **Adı Düzenle** veya **Tutarı Düzenle** düğmesine dokunup yeni değeri yaz. **Kategoriyi Düzenle** ile listeden seçim yapabilir, kategori adını yazabilir veya **Yeni Kategori** seçeneğini kullanabilirsin. Düzenleme isteği on dakika geçerlidir. **Vazgeç** seçeneğiyle işlemi iptal edebilirsin. Düzenleme aynı mesajda görünür. **Kaydı Sil** seçeneği ayrıca onay ister. Fatura, borç ve alacak kartlarında **Ödedim** ve **Tahsil Ettim** seçenekleri korunur.

| Yazdığın mesaj | Botun yanıtı |
| --- | --- |
| `/limit hafta`, `/limit ay`, `/limit maas` | Dönemin harcaması, limiti ve kalanı |
| `/portfoy` | Tüm açık pozisyonların PDF raporu. Tek piyasa için örneğin `/portfoy bist` |
| `/alacaklar` | Açık alacaklar, kalan tutarlar ve sıradaki hatırlatmalar |
| `/borclar` | Açık borçlar, kalan tutarlar ve sıradaki hatırlatmalar |
| `/rapor` | Ayrıntılı PDF için dönem seçimi |
| `/rapor hafta`, `/rapor geçen hafta` | Hafta başından bu yana veya geçen haftanın tamamı |
| `/rapor ay`, `/rapor geçen ay`, `/rapor maaş` | Takvim ayı, tamamlanan ay veya son maaş gününden itibaren |
| `/rapor 01.01.2027 15.01.2027` | İki tarih arasındaki ayrıntılı rapor |
| `/rapor market geçen ay` | Yalnızca market harcamaları |
| `/gelirler` | Aylık gelir raporu |
| `Gelir ek iş 3.000 TL` | Gelir taslağı |
| `Alacak Deniz 2.000 TL` | Alacak taslağı |
| `Borç Selin 900 TL` | Borç taslağı |
| `Market` | Seçili rapor biçiminde bu ayın market harcamaları |
| `Market bu hafta tablo` | Haftanın market alışverişleri ve toplamı |
| `Bu ay yemek grafiği` | Günlere göre yemek harcamalarını gösteren PNG görseli |
| `Bugün ulaşım` | Bugünkü ulaşım harcamaları |
| `/kategoriler` | Hazır kategoriler ve eklediklerin |
| `/ozet`, `/grafik`, `/tablo` | Tüm kategoriler için aylık rapor |
| `Dün Migros 245,50 TL` | Kaydetmeden önce düzeltebileceğin taslak |

Telegram’a gönderdiğin sesli mesajdan tek bir harcama ve tutar anlaşıldığında bot kaydı doğrudan ekler. Örneğin “migros yemek çiğ köfte 300 TL yemek kategorisi” ifadesi **Migros Yemek Çiğ Köfte · 300,00 TL** olarak **Yemek** kategorisine kaydedilir. Tutar eksikse veya birden çok tutar varsa bot açıklama ister. Telegram’a yazarak eklediğin işlemler ile gelir, borç ve alacak girişleri için taslak gösterilir. Bu taslağı 24 saat içinde onaylayabilirsin.

## Yerel Kurulum

Node.js 22.16 veya daha yeni bir sürüm ve npm gerekir. Depo kökünde çalıştır.

```sh
npm ci
npm run dev
```

Terminalde gösterilen yerel adresi aç. Geliştirme yapılandırması `wrangler.dev.jsonc` dosyasındadır. Harcama, bütçe ve özet ekranları bot olmadan çalışır. Bu sırada veriler tarayıcıdaki IndexedDB alanına yazılır. Tarayıcı verilerini silmek, eşitlenmemiş kayıtları da siler. Yerel adresteki deneme kayıtları canlı adrese kendiliğinden taşınmaz.

## Canlı Kurulum ve iPhone

GitHub Pages, ana daldan yalnızca uygulama dosyalarını yayımlar. Cloudflare Worker, Telegram ve eşitleme hizmetlerini çalıştırır. Worker güncellemeleri için ayrıca dağıtım gerekir. iPhone’da aynı [GitHub Pages adresini](https://dgdfurkan.github.io/cep-payi/) kullan. Cihazdaki kayıt alanı site adresine göre değişir.

### Telegram’ı Bağlama

Cep Payı’nın kendi Worker’ı yayındaysa ilk dört adımı yalnızca bir kez uygula.

1. Telegram’da [BotFather](https://t.me/BotFather) ile konuş. `/newbot` komutuyla Cep Payı için yeni bir bot oluştur. Gün Payı botunu kullanma.
2. Projenin bulunduğu Mac’te `Telegram-Kurulumu.command` dosyasını aç veya proje klasöründe `npm run telegram` komutunu çalıştır. Bot anahtarını yalnızca kendi terminalindeki gizli giriş alanına yapıştır. Anahtarı GitHub’a veya sohbetlere yazma.
3. Terminaldeki tek kullanımlık bağlantıyı yalnızca kendi Telegram hesabında aç. **Başlat** düğmesine dokun. Bu bağlantıyı paylaşma.
4. Kurulum, özel sohbetteki kimliği doğrular. `TELEGRAM_USER_ID` ile `BOT_TOKEN` doğrudan Cloudflare’ın gizli değişkenlerine kaydedilir. Kurulum komutu anahtarı bir dosyaya yazmaz. Uygulamadan cihazını ayrıca eşleştir.
5. iPhone’da canlı adresi Safari ile aç. Paylaş menüsünden **Ana Ekrana Ekle** seçeneğine dokun. **Web Uygulaması Olarak Aç** seçeneğini etkinleştir. Sonraki adımları ana ekrandaki Cep Payı simgesinden sürdür.
6. **Ayarlar** bölümünden **Telegram’a Bağlan** seçeneğini aç. **Bağlantıyı Hazırla** ve ardından **Telegram’ı Aç** düğmesine dokun. Telegram’da **Başlat** düğmesine dokun. Uygulamadaki cihaz kodu ile botun gösterdiği kod aynıysa **Cihazı Bağla** seçeneğini onayla. Uygulamaya dönüp **Telegram Bağlı** satırını kontrol et. İstersen **Deneme Mesajı Gönder** düğmesini kullan. Bağlantı 15 dakika geçerlidir. En son onaylanan beş cihaz erişebilir.
7. İlk bağlantıda mevcut harcamalar ve ayarlar eşitlenir. Eski harcamalar için bildirim gönderilmez. İşlem sonrası bildirimler açıksa her yeni kayıt için bot bildirimi sıraya alınır. **Bu Cihazın Bağlantısını Kes** seçeneği o cihazın erişimini sonlandırır. Sunucudaki veriler ve yerel kopya korunur.

Kendi Cloudflare hesabında yeni dağıtım yapacaksan önce `npx wrangler login` ile oturum aç. `wrangler.jsonc` içinde `APP_ORIGIN` değerini Worker’ın HTTPS adresine, `PAGES_ORIGIN` değerini GitHub Pages alan adına ayarla. İki değer de yol ve son eğik çizgi içermemeli. Ardından `npm run deploy` ile yayımla. Gün Payı’nın Worker’ı ve botu ayrı çalışır.

`GET /health` yapılandırma durumunu gösterir. Telegram’ın mesajı teslim ettiğini doğrulamak için uygulamadaki deneme mesajını kullan. **Botun başka bir adreste etkin bir webhook bağlantısı varsa kurulum durur.**

## Veriler ve Teslimat

* Tarayıcıdaki mikrofon, cihazın desteklediği Türkçe konuşma tanıma özelliğini kullanır. Klavyenin dikte özelliği de kullanılabilir. Telegram’daki sesli mesajlar [Workers AI](https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/) üzerinden metne çevrilir. Sınır 90 saniye ve 5 MB’tır. Cep Payı ses dosyasını veritabanına yazmaz.
* Bağlantıdan sonra kayıtlar Cloudflare’daki kişisel veritabanıyla eşitlenir. Bildirim ve rapor içerikleri [Telegram Bot API](https://core.telegram.org/bots/api) üzerinden iletilir. Grafikler sunucuda üretilir. Ayrı bir grafik hizmeti kullanılmaz.
* Çevrimdışıyken bekleyen değişiklikler cihazda saklanır. Bağlantı geri geldiğinde veya uygulamayı yeniden açtığında eşitleme devam eder. **Ayarlar → Telegram Bağlı → Şimdi Eşitle** ile de kayıtları yenileyebilirsin.
* Önceki sürümde gelir bildirimi yüzünden bekleyen işlemler aynı kimlikle yeniden gönderilir. Maaşını yeniden girmene gerek yok. Aynı kayıt iki yerde değiştiyse **Kayıtları Karşılaştır** ile iki sürümü inceleyip hangisini koruyacağını seçebilirsin. Bu sırada bağımsız hareketler eşitlenmeye devam eder. Eşitlenmemiş kayıtların varken site verilerini silme.
* **Ayarlar → Telegram → Gönderim Durumu** bölümünde son gönderimi ve her seansın son raporunu görebilirsin. **Teslim Doğrulanamadı** yazıyorsa önce Telegram’ı kontrol et. Yalnızca ilgili bildirimi yeniden gönderebilir veya **Uyarıyı Kapat** seçeneğini kullanabilirsin. Bu işlemler harcamalarını ve gelecek raporlarını değiştirmez. Yarım saatini dolduran seans raporları uyarı listesinden çıkar. Sonuçları, aynı seansın yeni raporuna kadar görünür.
* Büyük portföylerde fiyatlar sekizerli gruplar halinde alınır. Her grup tamamlandığında ilerleme sunucuya kaydedilir. PDF ayrı bir adımda gönderilir. PDF hazırlanamazsa veya Telegram belgeyi reddederse mümkün olduğunda metin özeti gönderilir.
* Bir harcama ile bildirim işi aynı veritabanı işlemi içinde kaydedilir. Aynı işlem veya Telegram güncellemesi tekrarlanırsa harcama yeniden yazılmaz. Geçici hatalarda yeniden deneme yapılır. Telegram’ın hız sınırında bildirdiği süre beklenir. Teslimi belirsiz mesajlar Ayarlar’dan elle yeniden gönderilebilir. Bu durumda mesajın ikinci kez gelmesi mümkündür.

## Doğrulama

```sh
npm run check
npm test
npm run test:worker
node scripts/smoke.mjs --alarm
npx playwright-core install webkit chromium
npm run test:mobile -- webkit
npm run test:mobile -- chromium
npm run test:sync
npm run test:reports
npm run test:invest
npm run test:categories
```

Worker testi dağıtım paketini yerel olarak derler. Gerçek SQLite kullanır ve Telegram isteklerini yerel olarak yanıtlar. Mobil testler örnek kayıtlarla üç ekran genişliğini dener, ardından yerel sunucuyu kapatıp kayıtların çevrimdışı kullanılabildiğini doğrular. Ekran görüntüleri `test-results` altında oluşur. Bu komutlar canlıya yayın yapmaz.

`npm run icons` komutu [vektör logodan](marka/cep-payi.svg) 180, 192, 512 ve 1024 piksel boyutlarında simgeler üretir. Üretilmiş simgeler depodadır. [Plus Jakarta Sans lisansı](web/fonts/OFL.txt) · [Gün Payı incelemesi](docs/gun-payi-incelemesi.md) · [Referans ekranları](docs/gun-payi-ekranlari.html)
