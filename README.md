<p align="center"><img src="web/icons/180.png" alt="Cep Payı logosu" width="88" height="88"></p>

# Cep Payı

**“Migros’ta iki yüz kırk beş lira elli kuruş harcadım.”** Bu cümleyi söyle veya yaz. Cep Payı, **Migros · 245,50 TL** başlıklı bir taslak hazırlar ve **Market** kategorisini seçer. Tutarı, açıklamayı, kategoriyi ve zamanı kontrol ettikten sonra kaydet.

Cep Payı, [Gün Payı](https://github.com/dgdfurkan/gun-payi-telegram) ile aynı görsel dili kullanan kişisel bir harcama defteridir. Telefonun ana ekranından veya kendi Telegram botundan kullanabilirsin.

<p>
  <img src="docs/ekranlar/hareketler.png" alt="Günlük hareketler ve kalan limit" width="30%">
  <img src="docs/ekranlar/ozet.png" alt="Kategori bazında aylık harcama grafiği" width="30%">
  <img src="docs/ekranlar/koyu.png" alt="Koyu görünüm" width="30%">
</p>

Görsellerde örnek kayıtlar kullanıldı. Uygulama boş başlar. [Harcama taslağı](docs/ekranlar/taslak.png) · [Bütçe ekranı](docs/ekranlar/butce.png) · [Telegram grafiği](docs/ekranlar/telegram.png) · [Yüksek çözünürlüklü logo](marka/cep-payi.png)

## Harcama ve bütçe

* **Hareketler** ekranından gün, hafta veya ay seç. Satıra dokunarak kaydı düzenleyebilir, sola kaydırarak silebilirsin. Yeni kayıt için ortadaki artı düğmesine dokun.
* **Bütçe** ekranında günlük, haftalık ve aylık limitleri hem genel bütçe hem de her kategori için ayrı belirle. Boş bıraktığın alanlar hesaplamaya girmez. Sağ üstteki artı düğmesiyle kendi kategorini ekleyebilirsin.
* **Özet** ekranında grafikteki bir kategoriye dokunarak günlük dağılımı gör. Tabloya geçerek işlemleri incele.
* **Ayarlar** bölümünden bütçe dönemini, rapor görünümünü ve temayı seç. Kayıtlarını JSON dosyası olarak dışa aktarabilirsin.

Başlangıç **1 Ocak 2027**, maaş günü **her ayın 5’i**. Tarihler İstanbul saatine göre, tutarlar tam sayı kuruş olarak işlenir. Hafta pazartesi başlar. Aylık limit varsayılan olarak ayın ilk günü yenilenir. Maaş dönemini seçersen ilk dönem 1 ile 4 Ocak arasını, sonraki dönem 5 Ocak ile 4 Şubat arasını kapsar. Başlangıçtan önceki denemeler ilk döneme katılmaz. Maaş günü yalnızca dönemi belirler. Otomatik gelir kaydı veya banka bağlantısı yoktur.

## Telegram

Bir harcama kesinleşince bot, işlemi ve o kayıt için geçerli limitleri özel sohbetine gönderir. Örnek bir bildirim şöyle görünür.

> 🛒 **Migros · 245,50 TL**<br>
> Market · 05.01.2027 · 18:42
>
> **Genel limitler**<br>
> Günlük · 1.000,00 TL · 754,50 TL kaldı
>
> **Market limitleri**<br>
> Aylık · 3.600,00 TL · 3.354,50 TL kaldı

| Yazdığın mesaj | Botun yanıtı |
| --- | --- |
| `Market` | Seçili rapor biçiminde bu ayın market harcamaları |
| `Market bu hafta tablo` | Haftanın market alışverişleri ve toplamı |
| `Bu ay yemek grafiği` | Günlere göre yemek harcamalarını gösteren PNG görseli |
| `Bugün ulaşım` | Bugünkü ulaşım harcamaları |
| `/kategoriler` | Hazır kategoriler ve eklediklerin |
| `/ozet`, `/grafik`, `/tablo` | Tüm kategoriler için aylık rapor |
| `Dün Migros 245,50 TL` | Kaydetmeden önce düzeltebileceğin taslak |

Sesli mesajlar için de önce taslak gelir. Düzeltmek için yeni tutarı yaz veya kategori düğmesine dokun. Son taslak 24 saat geçerlidir. Açık bir tutar bulunamazsa bot açıklama ister. Konuşma tanıma ve kategori tahmini yanılabilir. Kaydetmeden önce bilgileri kontrol et.

## Yerel kurulum

Node.js 22.16 veya daha yeni bir sürüm ve npm gerekir. Depo kökünde çalıştır.

```sh
npm ci
npm run dev
```

Terminalde gösterilen yerel adresi aç. Geliştirme yapılandırması `wrangler.dev.jsonc` dosyasındadır. Harcama, bütçe ve özet ekranları bot olmadan çalışır. Bu sırada veriler tarayıcıdaki IndexedDB alanına yazılır. Tarayıcı verilerini silmek, eşitlenmemiş kayıtları da siler. Yerel adresteki deneme kayıtları canlı adrese kendiliğinden taşınmaz.

## Canlı kurulum ve iPhone

1. [BotFather](https://t.me/BotFather) üzerinden Cep Payı için ayrı bir bot oluştur. Gün Payı’nın botunu kullanma. Hesabının sayısal Telegram kullanıcı kimliğini hazırla. Kullanıcı adı bu alana uygun değildir.
2. `npx wrangler login` ile kendi Cloudflare hesabına giriş yap. `wrangler.jsonc` içindeki `APP_ORIGIN` değerini kullanacağın tam HTTPS adresiyle eşleştir. Sona eğik çizgi ekleme. Yapılandırmada Workers AI ile SQLite kullanan bir Durable Object bulunur.
3. `npm run deploy` ile yayımla. Çıktıdaki adres farklıysa `APP_ORIGIN` değerini düzeltip yeniden yayımla.
4. İki komutu ayrı ayrı çalıştır. Değerleri yalnızca komutlar istediğinde gir. Bot anahtarını kaynak dosyalara, Git geçmişine veya sohbetlere yazma.

```sh
npx wrangler secret put TELEGRAM_USER_ID
npx wrangler secret put BOT_TOKEN
```

5. iPhone’da canlı adresi Safari ile aç. Paylaş menüsünden **Ana Ekrana Ekle** seçeneğine dokun. **Web Uygulaması Olarak Aç** seçeneğini etkinleştir. Sonraki adımları ana ekrandaki Cep Payı simgesinden sürdür.
6. **Ayarlar** bölümünden **Telegram’a bağlan** seçeneğini aç. Telegram’da **Başlat** düğmesine dokun. Uygulamadaki cihaz kodu ile botun gösterdiği kod aynıysa **Cihazı bağla** seçeneğini onayla. Uygulamaya dönüp deneme mesajı gönder. Bağlantı 15 dakika geçerlidir. En son onaylanan beş cihaz erişebilir.
7. İlk bağlantıda mevcut harcamalar ve ayarlar eşitlenir. Eski harcamalar için bildirim gönderilmez. Bundan sonra her yeni kayıtta bot bildirimi sıraya alınır. **Bu cihazın bağlantısını kes** seçeneği o cihazın erişimini sonlandırır. Sunucudaki veriler ve yerel kopya korunur.

`GET /health` yapılandırma durumunu gösterir. Telegram’ın mesajı teslim ettiğini doğrulamak için uygulamadaki deneme mesajını kullan. **Botun başka bir adreste etkin bir webhook bağlantısı varsa kurulum durur.**

## Veriler ve teslimat

* Tarayıcıdaki mikrofon, cihazın desteklediği Türkçe konuşma tanıma özelliğini kullanır. Klavyenin dikte özelliği de kullanılabilir. Telegram’daki sesli mesajlar [Workers AI](https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/) üzerinden metne çevrilir. Sınır 90 saniye ve 5 MB’tır. Cep Payı ses dosyasını veritabanına yazmaz.
* Bağlantıdan sonra kayıtlar Cloudflare’daki kişisel veritabanıyla eşitlenir. Bildirim ve rapor içerikleri [Telegram Bot API](https://core.telegram.org/bots/api) üzerinden iletilir. Grafikler sunucuda üretilir. Ayrı bir grafik hizmeti kullanılmaz.
* Çevrimdışıyken cihazdaki kayıt kuyruğu korunur. Bağlantı geldiğinde uygulama açıksa veya bir sonraki açılışta eşitleme devam eder. Çakışma olursa iki sürüm aynı ekranda gösterilir.
* Bir harcama ile bildirim işi aynı veritabanı işlemi içinde kaydedilir. Aynı işlem veya Telegram güncellemesi tekrarlanırsa harcama yeniden yazılmaz. Geçici hatalarda yeniden deneme yapılır. Telegram’ın hız sınırında bildirdiği süre beklenir. Teslimi belirsiz mesajlar Ayarlar’dan elle yeniden gönderilebilir. Bu durumda mesajın ikinci kez gelmesi mümkündür.

## Doğrulama

```sh
npm run check
npm test
npm run test:worker
npx playwright-core install webkit chromium
npm run test:mobile -- webkit
npm run test:mobile -- chromium
```

Worker testi dağıtım paketini yerel olarak derler. Gerçek SQLite kullanır ve Telegram isteklerini yerel olarak yanıtlar. Mobil testler örnek kayıtlarla üç ekran genişliğini dener, ardından yerel sunucuyu kapatıp kayıtların çevrimdışı kullanılabildiğini doğrular. Ekran görüntüleri `test-results` altında oluşur. Bu komutlar canlıya yayın yapmaz.

`npm run icons` simgeleri yeniden üretir ve ImageMagick gerektirir. Üretilmiş simgeler depodadır. [Plus Jakarta Sans lisansı](web/fonts/OFL.txt) · [Gün Payı incelemesi](docs/gun-payi-incelemesi.md) · [Referans ekranları](docs/gun-payi-ekranlari.html)
