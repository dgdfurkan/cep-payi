# Gün Payı incelemesi ve Cep Payı için öneriler

21 Aralık 2026 · [Gün Payı 5.10.0, 624158f](https://github.com/dgdfurkan/gun-payi-telegram/tree/624158fbfd3659f054f60b5b78b35b0331a6d089) · [20 ekranı incele](gun-payi-ekranlari.html)

**Önerim, Gün Payı’nın hızlı girişini ve Telegram bağlantısını koruyup bütçeyi ayrı bir işlem geçmişi üzerinden hesaplamak.** Her kesinleşen harcama bakiyeyi bir kez değiştirmeli. Telegram gecikse bile harcama kayıtlı kalmalı. Kullanıcı kaydın ve bildirimin durumunu ayrı ayrı görebilmeli.

Gün Payı bir ajanda. Fatura tutarı, fotoğraf, ödeme günü ve “Ödedim” desteği var. Kaynakta banka hareketi alma, serbest metinden harcama tutarı çıkarma veya kullanılabilir bütçeyi hesaplama akışı bulunmuyor. Bir ödeme planının tamamlanması, mali kaydın oluştuğu anlamına gelmiyor.

## 1. Ocak başlangıcı için bildiklerimiz

| Konu | Durum |
| --- | --- |
| Başlangıç | 1 Ocak. Yılı, inceleme tarihinden sonraki ilk Ocak olan 2027 olarak varsaydım. |
| Maaş | Her ayın 5’i. Tutar ve paranın hesaba geçtiği saat henüz belirlenmedi. |
| Telefon | iOS ana ekranından açılan PWA. Gün Payı’nın görsel dili ve tek elle kullanım biçimi korunacak. |
| Telegram | Harcama sonrasında işlem ayrıntısı ve limit bilgisi. Bildirim için kullanılacak limitin kapsamı açık. |
| İlk dört gün | 1 ile 4 Ocak işlemleri tarihçeye girmeli. Bu günler için açılış bakiyesi ve limit hesabı birlikte belirlenecek. |
| Karar bekleyenler | Kaydın hangi kanaldan geleceği, bütçenin takvim ayına mı maaş dönemine mi göre yenileneceği, günlük ve kategori limitlerinin kullanılıp kullanılmayacağı. |

**Maaşın yattığı gün bütçenin de yenileneceği anlamına gelmiyor.** Örneğin 3 Ocak tarihli market harcaması her durumda Ocak takviminde görünür. Dönem 5 Ocak ile 4 Şubat seçilirse bu işlem yeni döneme yüklenmez. Bu seçenekte 1 ile 4 Ocak için ayrı bir başlangıç hesabı gerekir. Hesaba henüz geçmemiş maaşı “beklenen gelir” olarak ayrı göstermeyi öneriyorum.

## 2. Arayüzün ayırt edici özellikleri

Galerideki görüntüler güncel kaynak koduyla, örnek veriler ve 5 Ocak 2027 tarihi kullanılarak üretildi. Depodaki eski sürümlere ait görselleri kullanmadım. Galeride görüntünün üstüne dokunarak büyütebilir, oklarla ekranlar arasında gezinebilirsin.

| Gün Payı’nda gözlem | Harcama’ya uyarlama önerisi |
| --- | --- |
| [Plan, Notlar, Özet ve Ayarlar](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/app.js#L13-L59) arasında yükseltilmiş bir **+** var. Her sekme kendi kaydırma konumunu tutuyor. | İlk taslakta Hareketler, Bütçe, **+**, Özet ve Ayarlar düşünülebilir. Her görünümden aynı kısa giriş açılır. Bunlar geçici isimler. |
| [Gün, hafta ve ay](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/plan.js#L96-L181) arasında geçerken seçili gün korunuyor. Günlük ilerleme kartı listenin üstünde. | Gün ve tarih aralığı görünür kalsın. Üste kalan tutar, altına harcanan ve toplam limit, ardından hareketler gelsin. Örneğin gün görünümünde aylık limit varsa “Bu ay kalan” yazsın. |
| Sol tarafta renkli kategori simgesi, ortada başlık ve kısa etiketler, sağda sabit genişlikli saat veya eylem var. [Kart stilleri](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/app.css#L143-L189) | Saatin yerine sağa hizalı tutar gelsin. Açıklama ve ödeme yöntemi ikinci satırda kalsın. Limit aşımı hem yazıyla hem renkle anlatılsın. |
| [Ekleme paneli](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/compose.js#L22-L121) açılınca klavye kendiliğinden yükselmiyor. Tarih, saat ve simge dokunularak değişiyor. | Tutar ve açıklamayı tek alanda girmek, kategori ve tarihi kaydetmeden düzeltmek mümkün olsun. Sık kullanılan tutar girişinde ondalık klavyeyi de sunabiliriz. |
| [Kaydırma](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/plan.js#L310-L365) kısa harekette düğmeyi açıyor. Sağda %30 eşiği tamamlama, solda %50 eşiği silme akışını başlatıyor. | Sağa çekince düzenleme, sola çekince iptal seçeneği açılabilir. Kazara silmeyi önlemek için kesinleşmiş harekette onay ve geri alma öneriyorum. |
| [Faturalar](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/billsview.js#L47-L87) ödeme bekleyenler, sıradaki dönem ve son ödenenleri ayırıyor. | Beklenen ödeme ile gerçekleşen gider ayrı gösterilsin. Kart harcaması ve daha sonra ödenen kart ekstresi aynı gideri iki defa artırmasın. |
| [Ayarlar](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/pages.js#L80-L133) profil, renk, görünüm ve Telegram durumunu grupluyor. | Aynı bölümde bağlı hesap, son başarılı Telegram isteği, bekleyen bildirimler ve yalnız bildirimi yeniden deneme eylemi yer alsın. |

### Görsel ölçüler

- [Renkler ve tipografi](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/app.css#L1-L71) için varsayılan yüzey `#FAF8FF`, kart beyaz, ana metin `#131B2E`. Yeşil geçiş `#006C49` ile `#10B981` arasında. Yeşil, indigo, mor, mavi ve gün batımı renkleri açık, koyu ve sistem modlarıyla eşleşiyor. Plus Jakarta Sans yüklenemezse sistem yazı tipi kullanılıyor.
- [Üst ve alt çubuklar](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/app.css#L85-L121) için temel yükseklikler 60 ve 64 px. Sayfa kenarı 20 px, blok arası 16 px, üst başlık 24 px, ana başlık 27 px, ikisi de 800 kalınlıkta. Ekleme düğmesi 56 px çapında ve alt çubuktan 20 px taşıyor. Buzlu zemin, küçük gölgeler ve renkli simgeler yalnız ilgili alanlarda kullanılıyor.
- Kartların köşesi 18 px, [açılır panelin](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/app.css#L569-L578) üst köşeleri 28 px. [Klavye ve sürükleme](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/ui.js#L84-L122) için `visualViewport` izleniyor. Başlığı 110 px’den fazla aşağı çekmek paneli kapatıyor. Hareketi azaltma tercihi ve ekranın güvenli alanları hesaba katılıyor.
- 375 × 667 denemesinde kurulum ipucuyla açılan ilk sayfanın alt yedek bağlantısı kısmen görünüm dışında kaldı. Telegram sayfasında ise kod hazırlanır hazırlanmaz, kullanıcı henüz bağlantıyı açmadan “Telegram’ı tekrar aç” yazdı. [Bağlantı hazırlığı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/api.js#L39-L58) ve [düğme durumu](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/app.js#L112-L121) ayrı tutulursa ilk kurulum daha anlaşılır olur.

## 3. PWA, veri ve güncellemeler

[Cloudflare yapılandırması](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/wrangler.jsonc) aynı adreste statik dosyaları, API’yi ve Telegram webhook’unu sunuyor. Tarayıcı ve sunucu tarih, plan, tekrar, fatura ve zamanlama hesaplarını aynı JavaScript modüllerinden alıyor. Harcama için aynı yaklaşımla tutar okuma, dönem seçme, limit hesaplama ve Türkçe para gösterimi ortak tutulabilir.

1. **Kurulum.** [Manifest](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/manifest.webmanifest) uygulamayı dikey ve bağımsız pencerede açıyor. [HTML](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/index.html#L5-L23) ilk boyamadan önce temayı uyguluyor, ana ekran simgesini ve iki küçük ekran boyutu için başlangıç görsellerini tanımlıyor. Safari’de Paylaş → Ana Ekrana Ekle → Web Uygulaması Olarak Aç yolu var. [Apple’ın iPhone kılavuzu](https://support.apple.com/tr-tr/guide/iphone/iph42ab2f3a7/ios)
2. **İnternetsiz kullanım.** [Service worker](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/sw.js) sürümlü önbelleğe kabuğu alıyor. Yazı tipleri ayrı tutuluyor. API, Telegram, sağlık kontrolü ve Kısayol dosyası bu önbelleğe girmiyor. Testte kabukta 28 kayıt ve sıfır API isteği gördüm. Tarayıcı çevrimdışıyken eklediğim plan, sayfayı yenilediğimde de görünüyordu.
3. **Kalıcılık.** [IndexedDB](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/store.js#L4-L82) içinde `gun-payi / local / state` kullanılıyor. Değişiklikler sırayla yazılıyor. Depo açılamazsa yalnız bellekte çalışılabiliyor. Harcamada böyle bir durumda kalıcı kayıt doğrulanmadan “Kaydedildi” gösterilmemeli.
4. **Yedek ve taşıma.** [Normal yedek](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/store.js#L104-L135) planları, notları, değerlendirmeleri ve tercihleri içeriyor. [Simge taşıma](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/move.js#L19-L54) bağlantıyı, profil görselini ve son olay numarasını da ekliyor. Fatura fotoğrafının kendisi iki aktarımda da yer almıyor. Harcama için geri yükleme testi, ek dosya kapsamı ve kayıp telefon senaryosu baştan tanımlanmalı. Gizli bağlantı anahtarının sıradan bir dışa aktarma dosyasına girmesini önleyelim.
5. **Sürüm geçişi.** Paket, uygulama ve service worker sürümleri birlikte değişiyor. [Açılış kodu](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/app.js#L146-L180) yeni sürüm erken etkinleşirse açık formu kesmeden yenilemeye çalışıyor. Sunucu [eski eşitleme sürümlerinin](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L160-L180) yeni fatura alanlarını silmesini engelliyor. Harcama için aynı koruma tutar, iade, işlem kimliği ve dönem alanlarını kapsamalı.

## 4. Telegram’a bağlantı

1. Kullanıcı kurulumun ikinci adımına veya Ayarlar’a gelince [uygulama bağlantı hazırlar](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/pages.js#L135-L165). `POST /api/link/start` botun adını, kısa bir eşleştirme kodunu ve cihaza özel gizli anahtarı döndürür. Bot tokenı tarayıcıya gitmez.
2. [Sunucudaki ortak nesne](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L44-L97) botu tanır. Gerekirse `setWebhook` ve `setMyCommands` çağrılarını yapar. Kod 12 karakterlidir ve sunucudaki talep süresi 15 dakikadır. Uygulama 13 dakika içinde aynı bağlantıyı kullanabilir, bekleyen bilgiyi 14 dakika saklar.
3. Kullanıcı `t.me/<bot>?start=<kod>` bağlantısını açıp Başlat’a basar. [Telegram başlangıç bağlantıları](https://core.telegram.org/bots/features#deep-linking) bu kodu bota iletir. [Webhook](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/index.js#L61-L82) gizli başlığı ve özel sohbeti kontrol eder, kodu sohbet kimliğiyle eşleştirir. Eşitleme ve alarm durumu sohbet başına ayrı `ReminderHub` nesnesindedir.
4. Kullanıcı bağlantıya dokunduktan sonra uygulama ön plandayken 2,5 saniyede bir `/api/link/check` çağırır. Geri gelince de kontrol eder. Bu sıklık yalnız bağlantı kurulurken geçerli. Bağlandıktan sonra uygulama sürekli Telegram sorgulamaz.
5. [Tarayıcı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/api.js#L4-L55) bağlantıyı yerelde, [sunucu](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L126-L149) cihaz anahtarının özetini tutar. Bir sohbet için son beş anahtar kalabilir. Son cihazın [bağlantısı kesildiğinde](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L472-L483) sunucu o sohbetin verisini temizler. Harcama geçmişinin saklanması bot bağlantısından bağımsız olmalı.

**Mevcut botu koruma önerisi.** Yeni projeye ayrı bir bot ve ayrı veri alanı ayıralım. Gün Payı, bağlantı kurulurken kendi webhook adresini ayarlıyor. Aynı tokenı ikinci bir sunucuda kullanıp tekrar [setWebhook](https://core.telegram.org/bots/api#setwebhook) çağırmak ajandanın gelen mesajlarını yeni adrese yönlendirebilir. Tek bot seçilirse iki uygulama için ortak bir giriş noktası tasarlanmalı.

## 5. Telegram mesajları ve zamanlama

### Kullanıcı bota yazdığında

- [Metin veya ses](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L543-L611) aynı akışta işlenir. Ses `getFile` ile alınır ve [Whisper](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/ai.js#L15-L23) ile Türkçe yazıya çevrilir. Metin önce yerel Türkçe kurallardan geçer. Belirsizlikte Workers AI devreye girebilir. Web tarafında da bağlı kullanıcının belirsiz metni [900 ms beklemenin ardından](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/compose.js#L56-L77) ayrıştırma için sunucuya gidebilir.
- Normal plan önce [taslak](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L655-L704) olur. Ekle onayında plan ile değişiklik olayı yazılır, alarm kurulur, aynı mesaj güncellenir ve ara mesajlar temizlenir. Notlar ve [Kısayol girişi](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L526-L541) doğrudan kayıt yapabilir. Harcamada onay öncesi bütçe etkisi olmamasını öneriyorum.
- Son eşitlemeden sonra Telegram’da yapılan ekleme, silme ve güncellemeler önce [telefona uygulanır](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/store.js#L85-L102). Ardından [uygulama](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/api.js#L70-L123) tüm planları, tercihleri ve son olay numarasını gönderir. [Sunucu](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L152-L189) bekleyen olay kalmadığında plan kopyasını değiştirir. Olay kuyruğu 500 kayıtla sınırlıdır.
- Normal kayıt sonrası eşitleme 1,5 saniye bekleyebilir. Fatura kaydetme gibi bazı yollar hemen eşitler. Arka plana geçişte bekleyen değişiklik gönderilmeye çalışılır. Açılışta ve son başarı üzerinden 20 saniyeden fazla geçmişse öne dönüşte de eşitleme tetiklenir. Bu, her 20 saniyede bir çalışan zamanlayıcı değildir.

### Sunucu bildirim gönderdiğinde

- [Zamanlama kodu](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/jobs.js#L44-L100) plan, tekrar, fatura ve erteleme için iş kimliği ve gönderim zamanı üretir. [Sunucu](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L878-L906) sekiz günlük pencereyi tarar, en yakın iş, deneme ve sabah özeti arasından bir alarm seçer. Uzak tarihler için en geç altı gün sonra tekrar hesaplar. Saat dilimi tercihten gelir, varsayılan `Europe/Istanbul`.
- [Alarm çalışınca](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L908-L965) beş saniye sonrasına kadar yaklaşmış işler de seçilebilir. Aynı planın aynı gerçekleşmesine ait birkaç hatırlatma gecikmişse sonuncusu kalır. Bir turda en çok 20 normal hatırlatma işlenir. Gönderim bilgileri üç gün tutulur. Bu birleştirme kuralı her ayrı harcama için istenen bildirime taşınmamalı.
- [Mesaj](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/telegram.js#L48-L92) kısa başlık, saat veya fatura dönemi ve varsa tutarı içerir. Sonraki hatırlatmalar aynı kartın altında kalır. “Ödedim”, “Çekildi”, “Tamamlandı” ve “Ertele” düğmeleri doğrudan işlem yapar. [Fotoğraf](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L191-L255) izinli ve hazırsa fotoğraflı mesaj gönderilir. Sonraki gönderimlerde dosya kimliği kullanılır. Uygun hata durumlarında düz metne dönülür.
- [Cloudflare alarmı](https://developers.cloudflare.com/durable-objects/api/alarms/) aynı işi tekrar çalıştırabilir. İşleyiciden dışarı çıkan hatalarda hizmetin kendi yeniden denemeleri vardır. Gün Payı’nın yakaladığı Telegram hataları için uygulamanın ayrı kuralları işler. [Telegram’ın başarılı gönderim yanıtı](https://core.telegram.org/bots/api#sendmessage) bir mesaj nesnesi döndürür. Bu yanıt tek başına iPhone’un bildirim gösterdiği saati kanıtlamaz.

### Fatura bilgisinin harcama hesabındaki yeri

- [Fatura tanımı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/bills.js#L98-L122) türü, başlangıç ve bitiş gününü, otomatik çekim işaretini ve hatırlatma günlerini tutar. Örneğin 25 Ocak ile 5 Şubat aralığı, başladığı ay üzerinden izlenir. Aralık boyunca her gün hatırlatma üretilebilir. Ödenen dönem kapanır ve sıradaki dönem kendi durumuyla başlar.
- [Tutar ve fotoğraf kimliği](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/core.js#L240-L253) ilgili dönemin kaydında yer alır. [Fotoğrafın küçük JPEG kopyası](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/photo.js#L15-L34) telefonda ayrıca saklanır. Sunucu, gerekli fotoğraf kimliklerini döndürür. İstemci [tek seferde en fazla altı tanesini](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/api.js#L103-L116) gönderir.
- “Ödedim” düğmesi [dönemin durumunu değiştirir](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L802-L827). Hesaptan para çekildiğini bankadan doğrulamaz. Harcama’ya taşınırsa aynı faturanın o dönemiyle bağlı tek ödeme kaydı tutulmalı. Vade 31 Ocak, ödeme 2 Şubat ise beklenen ödeme tarihini ve paranın çıktığı tarihi ayrı saklamak raporlama için yararlı olur.

## 6. Yerel deneyler ve sonuçları

Güncel kaynak dosyalarını geçici dizinde GitHub’daki dosya kimlikleriyle karşılaştırdım. Node.js 22.19.0 ile `npm run check` sonucunda 35 JavaScript dosyası doğrulandı. `npm test` ile 113 test geçti, hata ve atlama olmadı. GitHub’daki [doğrulama](https://github.com/dgdfurkan/gun-payi-telegram/actions/runs/50779240124) ve [canlı sürüm kontrolü](https://github.com/dgdfurkan/gun-payi-telegram/actions/runs/50779240097) de aynı commit için başarılıydı.

21 Aralık’ta [canlı durum adresi](https://gun-payi-telegram.frkngndz60.workers.dev/health) 5.10.0 sürümünü döndürdü. `alarm`, `bot` ve `ai` alanlarının üçü de açıktı. [Bu kontrol](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/index.js#L84-L92) yapılandırmanın varlığına bakıyor. Canlı Gün Payı hizmetine yalnızca bu okuma isteğini gönderdim.

Yayın adımında belgeler arasında bir fark var. [AGENTS.md](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/AGENTS.md#L3-L5) otomatik yayın bekliyor. [README](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/README.md#L14-L20) ve [devir notu](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/docs/HANDOFF.md#L7-L13) ise yerel yayın komutunu belirtiyor. [GitHub’daki canlı kontrol görevi](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/.github/workflows/check-deployment.yml) sürümü kontrol ediyor. Bu çalışmada hangi mekanizmanın yayını başlattığını doğrulamadım.

### Depodaki testlere ek olarak çalıştırdığım sekiz senaryo

Aşağıdaki denemeler [deponun test düzeneği](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/tests/worker.test.mjs#L10-L81) ve [sanal saat](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/tests/worker.test.mjs#L374-L419) kullanılarak çalıştırıldı. Telegram, Cloudflare depolaması ve saat test ortamında canlandırıldı. Bazı senaryolarda amaç hatanın gözlenebildiğini doğrulamaktı.

| Deney | Gözlem | Harcama için sonucu |
| --- | --- | --- |
| 1. Her ayın 5’inde 09:00 planı ve aynı alarmın tekrar çalıştırılması | 5 Ocak, 5 Şubat ve 5 Mart 2027’de birer deneme mesajı oluştu. | Aylık zamanlama kullanılabilir. Gelirin hesaba geçmesi ayrı izlenmeli. |
| 2. Aynı Telegram güncellemesini iki kez gönderme | Tek taslak oluştu. [Son 60 güncellemenin kimliği saklanıyor.](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L543-L550) | İşlem için ayrıca kalıcı ve benzersiz kimlik kullanılmalı. |
| 3. İlk gönderim 09:00’da başarısız oldu. İkinci iş 09:00:30’da hazırdı. | İkisi de 09:01’de gönderildi. İlk hata ikinci işi 30 saniye geciktirdi. | Bir bildirimin yeniden denenmesi yeni harcamaların ilk gönderimini geciktirmemeli. |
| 4. Arka arkaya üç sunucu hatası | 09:00, 09:01 ve 09:02 denemelerinden sonra mesaj ulaşmadan kimlik `sent` listesine girdi. Son hata mevcut, yeni deneme yok. | Başarısız ve gönderilmiş durumlarını ayırmak gerekiyor. [İlgili kod](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L914-L935) |
| 5. Telegram 429 ile 90 saniye bekleme istedi | 60 saniye sonra tekrar denendi. [Gönderim katmanı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/telegram.js#L8-L25) bekleme bilgisini taşımıyor. | [Telegram’ın retry_after değeri](https://core.telegram.org/bots/api#responseparameters) kullanılsın. |
| 6. Tek seferlik, vaktinde hatırlatma altı dakika geç çalıştı | Mesaj çıkmadı. Genel 30 dakikalık pencereye ek olarak bu tür işlerde [başlangıçtan sonraki beş dakika sınırı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/jobs.js#L6-L8) var. | Kesinleşmiş harcamanın bildirimi yalnız zaman geçtiği için kaybolmamalı. |
| 7. İkinci cihaz aynı sohbete bağlanıp boş liste gönderdi | İlk cihazın planı telefonda kaldı. Sunucudaki kopya bir kayıttan sıfıra indi. | İkinci cihaz açılışta geçmişi almalı. Boş bir liste geçmişi silememeli. |
| 8. Güncelleme kimliği yazıldıktan sonra not kaydında hata ve yeniden başlatma | Webhook 200 döndü. Aynı güncelleme yeniden verildiğinde kayıt oluşmadı. [Güncelleme işleme](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/hub.js#L544-L561) ve [hata yanıtı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/worker/index.js#L61-L82) | Kalıcı kayıt veya kuyruk kabulü tamamlandıktan sonra başarılı yanıt verilmeli. Telegram [başarısız istekleri yeniden deneyebiliyor](https://core.telegram.org/bots/api#setwebhook). |

### Arayüz ile Worker’ı birlikte çalıştırdığımda

- **Tarayıcı.** Chromium’da dokunmatik 375 × 667 ve 390 × 844 görünümlerinde gün, hafta, ay, hızlı ekleme, tarih ve saat seçicileri, kategori, kaydırma, not, özet, fatura ve ayar akışlarını inceledim. Ekranlar örnek verili. Galerinin kendisini ayrıca 320, 375, 820 ve 1366 px genişlikte kontrol ettim.
- **Eşleştirme ve mesaj.** Arayüzden oluşturulan başlangıç koduyla yerel webhook’u çalıştırdım. Bağlantı doğrulandı ve ilk eşitleme yapıldı. Uygulamada yeni bir plan eklenmesi hemen bildirim oluşturmadı. Ayarlar’daki anlık denemeden sonra 60 saniyelik denemeyi kurdum, sekmeyi kapattım ve sanal saati ilerlettim. Sunucu, taklit Telegram servisine beklenen isteği yaptı.
- **Ters yön.** Telegram’dan “Bugün 16:30 ekmek al, 15 dakika önce hatırlat” gönderildiğinde taslak oluştu. Ekle’ye basınca aynı mesaj güncellendi. Uygulama yeniden açıldığında plan listede bir kez göründü.
- **Kesinti.** Bağlantı kapalıyken girilen kayıt telefonda kaldı. Ağ geri geldiğinde açık sekmede 2,6 saniyelik gözlemde eşitleme isteği çıkmadı. Sayfa yeniden yüklendiğinde sunucuya ulaştı. [İstemcide](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/api.js#L70-L123) ve [uygulama olaylarında](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/app.js#L84-L90) ağın geri gelmesine özel tetikleyici bulunmuyor.
- **Tutar.** Fatura alanına yazdığım `1.234,56` sunucuya `1234.56` ulaştı. [Mevcut ayrıştırıcı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/bills.js#L62-L78) `1,005` girdisini 1005 TL sayıyor. [Genel cümle ayrıştırıcısı](https://github.com/dgdfurkan/gun-payi-telegram/blob/624158fbfd3659f054f60b5b78b35b0331a6d089/web/js/parse.js#L208-L244) “Migros 245 TL” ve “Markete 285,50 TL harcadım” cümlelerini başlık olarak tuttu. Bir harcama tutarı üretmedi. Belirsiz yazımda tutar kesinleşmeden önce açıkça gösterilmeli.

**Kapsam sınırı.** Fiziksel iPhone’da ana ekrana kurulum, canlı Telegram teslimatı, mikrofon izni, klavye davranışı, Kısayol kurulumu, gerçek ses tanıma ve saat bildirimi denenmedi. Bu deneylerle telefonda bildirimin ne zaman görüneceğini ölçemiyoruz. Kaynak depo, üretim verisi, bot ve webhook ayarları değiştirilmedi.

## 7. Harcama kaydından Telegram mesajına önerilen akış

1. **Hareket oluşur.** PWA, Telegram taslağı veya ileride seçilecek bir işlem kaynağı tutar, zaman, açıklama ve varsa kategoriyi verir. Otomatik bir veri kaynağı eklenene kadar uygulama alışverişi ancak sen kaydettiğinde öğrenebilir.
2. **Tutar kesinleşir.** Kullanıcı “Migros 245,50 TL” girişinde tutarı, kategoriyi ve tarihi doğrular. Tutar tam sayı kuruşla saklanır. 245,50 TL için değer 24.550 kuruştur. İade ve düzeltme asıl işleme bağlanır. Tekrarlanan onay, aynı işlem kimliğini ikinci kez kaydedemez.
3. **Kayıt ve limit beraber hesaplanır.** Aynı bütçedeki işlemler sırayla işlenir. Harcama, geçerli dönem, işlemden sonraki kalan tutar ve gönderilecek bildirim veritabanına birlikte yazılır. Yazma yarıda kalırsa hiçbirinin tek başına işlenmemesi sağlanır. Sonradan gelen başka bir harcama, önceki mesajın işlem anındaki tutarını değiştirmez.
4. **Bağlantı varsa hemen gönderim denenir.** Uygulama zamanlayıcısı beklenmez. Başarıda Telegram mesaj kimliği tutulur. Kullanıcı Telegram’da taslağı onaylamışsa mevcut mesajın sonuç kartına çevrilmesi sohbeti kısa tutar. Başka bir kanaldan gelen harcama yeni mesaj oluşturur.
5. **Ağ yoksa işlem görünür şekilde bekler.** Cihazdaki kalıcı kuyruk, ağ geri geldiğinde uygulama açıksa veya sonraki açılışta yeniden denenir. Kayıt sunucuya ulaşınca sunucu, telefon kapalıyken de gönderimi yeniden deneyebilir. Başarısızlıkta kullanıcı “Tekrar gönder” diyebilir. Bu eylem bütçeye ikinci kez dokunmaz.
6. **Yanıt gelmezse durum ayrıca gösterilir.** Telegram isteği kabul eder ve yanıt yolda kaybolursa ikinci bir mesaj olasılığı vardır. Bilinen hatayla yanıtı gelmeyen isteği ayırmak, son durumu göstermek ve aynı işlemi iki kez yazmamak öncelikli. “Kaydedildi”, “Gönderim bekliyor” ve “Telegram kabul etti” durumları birbirinden ayrılır.
7. **Finansal veriyi sınırla.** Sunucuya giden alanlar ve saklama süresi önceden belirlenmeli. İşlem notu, hesap tanımlayıcısı veya fiş fotoğrafı otomatik olarak Telegram’a eklenmemeli. Bot ayrılırsa geçmiş korunmalı. Kilit ekranında tutarların görünmesini istemeyen kullanıcı için kısa mesaj seçeneği sunulabilir.

### Örnek bildirim

Aşağıdaki rakamlar sadece biçimi göstermek için seçildi. Örnekte işlemden önce 1.500 TL kullanılabilir limit var ve 245,50 TL harcanıyor.

> **Migros · 245,50 TL**<br>
> Market · 5 Ocak, 18:42<br>
> **İşlem sonrası kalan 1.254,50 TL**<br>
> Dönem 5 Ocak ile 4 Şubat<br>
> Düzenle · Geri al

Dönem seçimi ve gerçek limit henüz belirlenmedi. Kalan tutar sıfırın altına düşerse aşım miktarı açıkça yazılmalı. Gecikmiş bir mesajda işlem tarihi ve saati korunmalı.

### Uygulamaya geçmeden önce kararlaştırılacaklar

- **Harcama kaynağı.** PWA’ya elle giriş, Telegram’a yazma veya konuşma, iOS Kısayolu ve banka hareketinin otomatik alınması farklı başlangıç noktaları. İlk hedef, bildirimi tam olarak hangi olayın başlatacağını seçmek.
- **Limit.** Mesajda günlük harcanabilir tutar, kategori limiti, dönem bütçesi veya kartın kullanılabilir limiti mi yer alacak? Birden fazla limit varsa en önemli olanı ilk satıra alabiliriz.
- **Başlangıç.** 1 Ocak’taki kullanılabilir bakiye, 1 ile 4 Ocak’ın hesabı, ayın 5’inde maaş girişinin nasıl doğrulanacağı, sabit ödemeler ve devir kuralı netleşmeli.

### İlk sürüm için doğrulama listesi

- [ ] 1, 4 ve 5 Ocak kayıtları ile 4 Şubat gecesi ve 5 Şubat sabahı doğru döneme düşüyor. Geriye dönük kayıtta işlem tarihi esas alınıyor.
- [ ] Aynı düğmeye iki kez basıldığında veya aynı Telegram isteği tekrarlandığında harcama bir kez yazılıyor. Tutarı aynı olan iki ayrı alışveriş ayrı kalıyor.
- [ ] Arka arkaya iki harcamada her mesaj kendi işleminden sonraki kalanı gösteriyor. Düzenleme, geri alma, kısmi iade ve limit aşımı doğru hesaplanıyor.
- [ ] Sunucuda kabul edilmiş kayıt PWA kapalıyken gönderiliyor. Çevrimdışı kayıt açılışta yeniden deneniyor. 429, geçici hata, kalıcı hata ve belirsiz yanıt ayrı test ediliyor.
- [ ] İkinci cihaz, sürüm değişikliği, yedekten dönüş ve bot bağlantısını kesme sırasında işlem geçmişi korunuyor.
- [ ] Gerçek iPhone’da ana ekran, dar ekran, klavye, açık ve koyu tema, çevrimdışı açılış ve canlı Telegram akışı doğrulanıyor. İşlem zamanı, sunucu kabulü, Telegram yanıtı ve telefonda ilk görünme zamanı ayrı ölçülüyor.

Bu inceleme ve galeri, proje başlamadan önce hazırlandı. Güncel özellikler ve kurulum adımları [Cep Payı kılavuzunda](../README.md) yer alıyor.
