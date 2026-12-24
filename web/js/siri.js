import { sheet, toast, esc, copyText, confirmDanger, haptic, $ } from './ui.js';
import { icon } from './icons.js';
import { connection, siriCode, model, save } from './store.js';

export function showSiri(openLink) {
  const base = document.querySelector('meta[name="cep-api"]')?.content || location.origin;
  const url = new URL('/harcama-ekle.shortcut', base);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const safari = installed && url.protocol === 'https:' && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const download = safari ? 'x-safari-https://' + url.host + url.pathname : url.href;
  let code = '',
    active = !!connection().status?.siri;
  const sh = sheet({
    title: 'Siri Kestirmesi',
    left: 'Kapat',
    body: '',
    onClose: () => {
      code = '';
      const input = $('[data-manual] input', sh.body);
      if (input) input.value = '';
    },
  });
  function paint() {
    const c = connection();
    sh.body.innerHTML = `<div class="form siri-panel">
 <div class="siri-hero"><i>${icon('voiceWave')}</i><div><strong>Harcama Ekle</strong>
 <p>“Siri, Harcama Ekle” de. Siri dinlemeye başlayınca harcamanı söyle.</p></div></div>
 <div class="siri-demo"><strong>“Migros’ta 245 lira 50 kuruş harcadım. Kategorisi market.”</strong>
 <div>${icon('cart')}Migros · 245,50 TL<span>Market</span></div></div>
 <button class="field" data-siri="auto" role="switch" aria-checked="${model().prefs.siriAuto !== false}">${icon('tag')}<span>Otomatik Kategori</span><i class="switch"></i></button>
 <p>${model().prefs.siriAuto !== false ? 'Ürün, hizmet veya mağaza adından kategori seçilir. “Kategorisiz kaydet” diyerek seçimi sonraya bırakabilirsin.' : 'Yalnızca söylediğin kategori kullanılır. Kategori belirtmezsen seçimi daha sonra yapabilirsin.'} İşleme dokunarak kategoriyi her zaman değiştirebilirsin.</p>
 ${
   !c.paired
     ? `<div class="siri-step"><strong>Önce Cihazını Bağla</strong>
 <p>Kestirmenin hesabına harcama ekleyebilmesi için bir kez Telegram’dan cihazını onayla.</p>
 <button data-siri="link" class="big-btn tg">${icon('tg')}Telegram’a Bağlan</button></div>`
     : `<div class="siri-step"><strong>${active ? 'Siri Kodu Etkin' : 'Siri Bağlantısı'}</strong>
 <p>Bu kod yalnızca yeni harcama ekleyebilir. Kodu ve kurduğun kestirmeyi başkalarıyla paylaşma.</p>
 ${
   code
     ? `<button class="big-btn" data-siri="copy">${icon('copy')}Kodu Kopyala</button>
 <div data-manual hidden><p>Kodu seçip kopyala.</p><input class="single" readonly aria-label="Siri Kodu"></div>
 <div class="siri-ready" aria-live="polite"></div>
 <a class="big-btn" data-install href="${esc(download)}" rel="noopener">${icon('download')}Kestirmeyi İndir</a>
 <p>İnen dosyayı aç. Kestirmeler bağlantı kodunu sorunca yapıştır ve “Kestirmeyi Ekle” seçeneğine dokun.</p>
 ${safari ? `<button class="pill-btn large" data-siri="url">İndirme Adresini Kopyala</button><p>Safari açılmazsa adresi Safari’ye yapıştır.</p>` : ''}`
     : `<button class="big-btn" data-siri="issue">${icon(active ? 'again' : 'shield')}${active ? 'Yeni Kod Oluştur' : 'Siri Kodu Oluştur'}</button>
 <p>${active ? 'Kestirmeyi bu kodla kurduysan kullanmaya devam edebilirsin. Yeni kod oluşturursan eski kod geçersiz olur.' : 'Kodu oluşturduktan sonra kopyala ve kestirmeyi indir.'}</p>`
 }
 </div>
 <p>Kestirme internet bağlantısı gerektirir. İlk kullanımda dikte ve Cep Payı’na bağlanma izinleri istenebilir.</p>
 ${active ? '<button class="delete-link" data-siri="revoke">Siri Erişimini Kaldır</button>' : ''}`
 }
 </div>`;
  }
  sh.body.onclick = async (e) => {
    const b = e.target.closest('[data-siri]');
    if (!b || sh.busy) return;
    const action = b.dataset.siri;
    haptic();
    if (action === 'auto') {
      sh.busy = true;
      try {
        const p = model().prefs;
        await save('prefs', { ...p, siriAuto: p.siriAuto === false });
        if (!sh.closed) paint();
      } catch (err) {
        toast(err.message);
      } finally {
        sh.busy = false;
      }
      return;
    }
    if (action === 'link') {
      sh.close();
      openLink();
      return;
    }
    if (action === 'url')
      return toast((await copyText(url.href)) ? 'Adres kopyalandı.' : 'Adres kopyalanamadı.');
    if (action === 'copy') {
      const ok = await copyText(code);
      if (sh.closed) return;
      $('[data-manual]', sh.body).hidden = ok;
      if (!ok) {
        const input = $('[data-manual] input', sh.body);
        input.value = code;
        input.select();
      } else $('[data-manual] input', sh.body).value = '';
      $('.siri-ready', sh.body).textContent = ok ? 'Kod kopyalandı. Şimdi kestirmeyi indir.' : '';
      return;
    }
    const revoke = action === 'revoke';
    if (
      active &&
      !(await confirmDanger(
        revoke
          ? 'Bu kodla kurulan kestirme artık kayıt ekleyemez.'
          : 'Eski kod geçersiz olacak. Kestirmeyi yeni kodla kurman gerekecek.',
        revoke ? 'Erişimi Kaldır' : 'Yeni Kod Oluştur',
      ))
    )
      return;
    sh.busy = true;
    b.disabled = true;
    try {
      const issued = await siriCode(revoke);
      if (sh.closed) return;
      code = issued || '';
      active = !revoke;
      paint();
      if (revoke) toast('Siri erişimi kaldırıldı.');
    } catch (err) {
      toast(err.message);
    } finally {
      sh.busy = false;
      b.disabled = false;
    }
  };
  paint();
}
