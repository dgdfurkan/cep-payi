import { $, $$, sheet, toast, haptic } from './ui.js';
import { picker } from './controls.js';
import { model, connection, save, sendInvestmentReport } from './store.js';
import { now, short } from './domain.js';
import { positions, marketIcons } from './invest.js';
import { sessions, phases, sessionGroups, offsets, nextReport, defaultTime } from './sessions.js';
import { hues } from './allocation.js';
import { icon } from './icons.js';

const option = (key, value) => value ?? defaultTime(key);
const nextStamp = (key, value) => {
  const { date, time } = now(nextReport(key, Date.now(), { [key]: value }));
  return short(date) + ' · ' + time;
};
const setting = (v) =>
  typeof v === 'number' ? (v === 0 ? 'Seans Saati' : '+' + v + ' dk.') : v || '13:00 NY';

function timeSettings(key, initial, done) {
  const phase = key.split('-')[1];
  const relative = phase === 'open' || phase === 'close';
  const ny = key === 'us-noon';
  let current = option(key, initial);
  let clock =
    typeof current === 'string' ? current : now(nextReport(key, Date.now(), { [key]: current })).time;
  const sh = sheet({
    title: 'Rapor Saati',
    full: false,
    right: 'Uygula',
    onRight: () => {
      sh.close();
      done(current);
    },
  });
  function draw() {
    const fixed = typeof current === 'string';
    sh.body.innerHTML = `<div class="form ir-time">
    <strong>${sessions[key]}</strong>
    ${relative || ny ? `<div class="iv-switch"><button data-timing="auto" aria-pressed="${!fixed}">${ny ? 'New York Saati' : 'Seansa Göre'}</button><button data-timing="fixed" aria-pressed="${fixed}">Sabit Saat</button></div>` : ''}
    ${
      fixed
        ? `<div class="single"><div class="field">${icon('clock')}İstanbul Saati${picker(clock, 'time')}</div></div>`
        : ny
          ? '<p>Rapor, New York saatiyle 13.00’te hazırlanır. Yaz ve kış saati değişimlerinde İstanbul saati kendiliğinden güncellenir.</p>'
          : `<p>${phase === 'open' ? 'Açılıştan' : 'Kapanıştan'} kaç dakika sonra gönderilsin?</p><div class="ir-offsets">${offsets.map((n) => `<button data-offset="${n}" aria-pressed="${current === n}">${n ? n + ' dk.' : 'Hemen'}</button>`).join('')}</div><p>Fiyatlar gecikmeli gelebilir. Başlangıç ayarı 15 dakikadır.</p>`
    }
    ${fixed && key === 'us-close' ? '<p>00.00 ile 05.59 arasındaki saatler, ABD seansından sonraki İstanbul gününe aittir.</p>' : ''}
    <div class="ir-next">${icon('clock')}Sıradaki Gönderim<b>${nextStamp(key, current)}</b></div>
    <button class="pill-btn large" data-default>Varsayılan Saate Dön</button>
    </div>`;
  }
  sh.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.timing) current = b.dataset.timing === 'fixed' ? clock : defaultTime(key);
    else if (b.dataset.offset != null) current = Number(b.dataset.offset);
    else if (b.hasAttribute('data-default')) {
      current = defaultTime(key);
      if (typeof current === 'string') clock = current;
    } else return;
    haptic();
    draw();
  };
  sh.body.onchange = (e) => {
    if (e.target.dataset.picker === 'time') {
      current = clock = e.target.value;
      $('.ir-next b', sh.body).textContent = nextStamp(key, current);
    }
  };
  draw();
}
const instant = (market, text) =>
  `<button type="button" data-report-now="${market}" aria-label="${sessionGroups[market] || 'Tüm Portföy'} PDF Raporunu Şimdi Gönder">${icon('send')}${text}</button>`;
export function openInvestmentPlans(commit) {
  const prefs = model().prefs,
    enabled = new Set(prefs.sessions || []),
    times = { ...prefs.sessionTimes };
  const held = positions(model().investments || []).filter((r) => r.quantity);
  const sh = sheet({
    title: 'Yatırım Raporları',
    right: 'Kaydet',
    onRight: () =>
      commit(
        sh,
        () => save('prefs', { ...model().prefs, sessions: [...enabled], sessionTimes: times }),
        connection().paired
          ? 'Rapor ayarları kaydedildi.'
          : 'Ayarlar kaydedildi. Gönderim için Telegram’ı bağla.',
      ),
  });
  function slot(key) {
    const active = enabled.has(key),
      v = option(key, times[key]);
    return `<button role="switch" data-session="${key}" aria-label="${sessions[key]}" aria-checked="${active}"><i class="switch"></i><span>${phases[key.split('-')[1]]}<small>${active ? nextStamp(key, v) : 'Kapalı'}</small></span></button>
   <button class="ir-when" data-time-slot="${key}" aria-label="${sessions[key]} Rapor Saati · ${setting(v)}">${icon('clock')}${setting(v)}${icon('chevD')}</button>`;
  }
  const groups = Object.entries(sessionGroups)
    .map(([market, name]) => {
      const count = held.filter((r) => r.market === market).length;
      const keys = Object.keys(sessions).filter((k) => k.startsWith(market + '-'));
      return `<section class="ir-group">
    <div class="ir-head"><i class="iv-icon" style="--h:${hues[market]}">${icon(marketIcons[market])}</i>
    <div><strong>${name}</strong><small>${count ? count + ' Açık Pozisyon' : 'Açık Pozisyon Yok'}</small></div>
    ${instant(market, 'Şimdi Gönder')}</div>
    ${keys.map((k) => `<div class="ir-slot" data-slot="${k}">${slot(k)}</div>`).join('')}
    </section>`;
    })
    .join('');
  sh.body.innerHTML = `<div class="form ir-plans">
 <div class="ir-cover"><div>${icon('invest')}<strong>Telegram PDF Raporları</strong></div>
 <p>Her piyasa için almak istediğin raporları seç. Gönderim saatini değiştirmek için saatin üzerine dokun.</p>
 ${instant('all', 'Tüm Portföyü Şimdi Gönder')}</div>
 ${connection().paired ? '' : '<p class="ir-note">Raporları alabilmek için Ayarlar’dan Telegram’ı bağla.</p>'}
 <p class="ir-schedule"></p>
 <p>Borsa İstanbul ve ABD seans raporlarında değişim, günün açılışından son fiyata veya kapanışa kadar hesaplanır. Anlık portföy raporunda alış maliyetin esas alınır.</p>
 ${groups}
 <p>Yalnızca açık pozisyonun bulunan piyasalar için rapor gönderilir. Gönderim saatleri İstanbul saatine göre gösterilir. ABD seanslarında New York saati esas alınır. Yarım günlerde seans kapandıktan sonraya denk gelen öğle raporu gönderilmez.</p>
 <p>Borsa İstanbul, altın, döviz ve kripto para raporlarında Türkiye’deki işlem günleri, ABD hisselerinde ABD borsa takvimi kullanılır. Tatil takvimleri Türkiye için 2027, ABD için 2028 sonuna kadar kayıtlıdır.</p>
 </div>`;
  function update(key) {
    if (key) $('[data-slot="' + key + '"]', sh.body).innerHTML = slot(key);
    $('.ir-schedule', sh.body).textContent = enabled.size + ' Etkin Rapor · Hafta İçi · Tatiller Hariç';
  }
  update();
  sh.body.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { session, timeSlot, reportNow } = b.dataset;
    if (session) {
      haptic();
      if (enabled.has(session)) enabled.delete(session);
      else enabled.add(session);
      update(session);
      $('[data-session="' + session + '"]', sh.body).focus({ preventScroll: true });
    }
    if (timeSlot)
      timeSettings(timeSlot, times[timeSlot], (value) => {
        if (value === defaultTime(timeSlot)) delete times[timeSlot];
        else times[timeSlot] = value;
        update(timeSlot);
      });
    if (reportNow) {
      if (!connection().paired) return toast('Önce Ayarlar’dan Telegram’ı bağla.');
      if (!held.some((r) => reportNow === 'all' || r.market === reportNow))
        return toast('Bu seçimde açık pozisyonun yok.');
      if (b.disabled) return;
      b.disabled = true;
      b.setAttribute('aria-busy', 'true');
      try {
        await sendInvestmentReport(reportNow);
        toast('PDF raporu Telegram için sıraya alındı.');
      } catch (err) {
        toast(err.message);
      } finally {
        b.disabled = false;
        b.removeAttribute('aria-busy');
      }
    }
  };
}
