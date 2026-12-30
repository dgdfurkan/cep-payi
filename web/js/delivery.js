import { actions, esc, sheet, toast } from './ui.js';
import { connection, command, onRecord, refresh } from './store.js';
import { sessions, sessionGroups } from './sessions.js';
import { now, short } from './domain.js';
import { icon } from './icons.js';

const dateTime = (at) => {
  const { date, time } = now(at);
  return short(date, true) + ' · ' + time;
};
const labels = {
  sent: 'PDF Gönderildi',
  empty: 'Açık Pozisyon Yok',
  summary: 'Yalnızca Özet Gönderildi',
  unknown: 'Teslim Doğrulanamadı',
  failed: 'Gönderilemedi',
  expired: 'Gönderim Süresi Doldu',
};
const title = (key) =>
  sessions[key] || sessionGroups[key] || (key ? 'Portföy Raporu' : 'Telegram Bildirimi');

export function deliveryWarning(c) {
  const list = c.status?.failed;
  if (!c.paired || !c.checked || !list?.length) return '';
  return list.some((x) => x.status === 'failed')
    ? 'Gönderilemeyen bildirimleri incele.'
    : 'Telegram’dan teslim onayı gelmedi. Ayrıntıları gör.';
}

export function deliveryDetails() {
  const sh = sheet({
    title: 'Gönderim Durumu',
    left: 'Kapat',
    onClose: () => unsubscribe(),
  });
  function draw() {
    const { status, paired } = connection();
    if (!paired) return sh.close();
    const failed = status?.failed || [];
    const history = Object.entries(status?.reports || {})
      .filter(([key, r]) => !failed.some((f) => f.session === key && f.stamp === r.when))
      .sort((a, b) => b[1].when - a[1].when);
    const pending = status?.pending || 0;
    const info = pending
      ? pending + ' bildirim gönderilmeyi bekliyor.'
      : failed.length
        ? 'Aşağıdaki bildirimleri tek tek inceleyebilirsin.'
        : 'Bekleyen bildirim yok.';
    const body = `<div class="form delivery-status">
      <div class="ir-cover"><div>${icon('tg')}<strong>Telegram</strong></div>
      <p>${info}</p>${status?.last?.at ? `<p>Son Gönderim · ${dateTime(status.last.at)}</p>` : ''}</div>
      ${failed
        .map(
          (f) => `<section class="ir-group">
        <strong>${esc(title(f.session))}</strong>
        <p>${dateTime(f.stamp || f.due)} · ${labels[f.status]}</p>
        <p>${f.status === 'unknown' ? 'Mesaj ulaşmış olabilir. Yeniden göndermeden önce Telegram’ı kontrol et.' : 'Telegram bu bildirimi iletemedi. Kaydın korunuyor.'}</p>
        <div class="delivery-buttons"><button class="pill-btn" data-retry="${f.id}">${icon('again')}Yeniden Gönder</button>
        <button class="pill-btn" data-dismiss="${f.id}">Uyarıyı Kapat</button></div>
      </section>`,
        )
        .join('')}
      ${
        history.length
          ? `<div class="section-h">Son Seans Raporları</div><div class="ir-group">
      ${history
        .map(
          ([key, r]) => `<div class="delivery-result">
        <strong>${esc(title(key))}</strong><p>${dateTime(r.when)}</p>
        <span>${icon(r.at ? 'check' : 'clock')}${labels[r.status]}${r.at ? ' · ' + now(r.at).time : ''}</span></div>`,
        )
        .join('')}
      </div><p>Her seansın son raporu İstanbul saatiyle gösterilir. Gönderim süresi dolan raporlar yeniden gönderilmez.</p>`
          : ''
      }
      </div>`;
    if (draw.last !== body) sh.body.innerHTML = draw.last = body;
  }
  const unsubscribe = onRecord(draw);
  sh.body.onclick = async (event) => {
    const b = event.target.closest('[data-retry],[data-dismiss]');
    if (!b || b.disabled) return;
    const retry = b.dataset.retry != null;
    const id = Number(b.dataset.retry || b.dataset.dismiss);
    const f = connection().status?.failed?.find((x) => x.id === id);
    if (!f) return;
    const choice = await actions(
      retry
        ? f.status === 'unknown'
          ? 'Mesaj daha önce ulaşmışsa ikinci kez gelebilir. Kaydın çoğaltılmaz.'
          : 'Yalnızca bu bildirimi yeniden göndermek istiyor musun?'
        : 'Bu bildirim yeniden gönderilmeyecek. Kayıtların ve gelecek bildirimlerin korunacak.',
      [{ label: retry ? 'Yeniden Gönder' : 'Uyarıyı Kapat', value: true }],
    );
    if (!choice || !b.isConnected || sh.closed) return;
    b.disabled = true;
    try {
      const result = await command(retry ? 'retry' : 'dismiss', { id });
      await refresh();
      toast(
        retry
          ? result?.queued
            ? 'Bildirim sıraya alındı.'
            : 'Bu bildirim artık gönderim beklemiyor.'
          : 'Uyarı kapatıldı.',
      );
    } catch {
      toast('İşlem doğrulanamadı. Bağlantını kontrol et.');
    } finally {
      b.disabled = false;
    }
  };
  draw();
  refresh();
}
