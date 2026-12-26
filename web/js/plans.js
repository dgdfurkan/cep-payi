import { $, $$, sheet, esc, toast, confirmDanger, haptic } from './ui.js';
import { UID, now, cats, label, cleanPrefs, span, monthAt } from './domain.js';
import { icon } from './icons.js';
import { model, save, connection } from './store.js';
import { choice, fieldName, picker } from './controls.js';
import { DAYS, WINDOWS, OUTPUTS, repeatText, nextText, nextRun, snapshot } from './repeat.js';

export function plans() {
  const sh = sheet({ title: 'Bildirim Planları', left: 'Kapat', body: '', full: true });
  function planRow(r, p) {
    const expired = r.mode === 'once' && !nextRun({ ...r, enabled: true });
    const title = r.period === 'custom' ? span(r) : WINDOWS[r.period];
    return `<div class="account-item plan-item" data-rule="${r.id}">
   <button class="plan-open" data-edit><strong>${esc(label(p, r.scope))} · ${title}</strong>
   <span>${repeatText(r)}</span>
   <small>${OUTPUTS[r.format]}</small><small>${!expired && r.enabled ? 'Sıradaki Gönderim · ' : ''}${expired ? 'Gönderim zamanı geçti.' : nextText(r)}</small></button>
   ${expired ? '<button data-edit class="pill-btn">Düzenle</button>' : `<button data-toggle class="toggle" role="switch" aria-checked="${r.enabled}" aria-label="Planı Etkinleştir"><i class="switch"></i></button>`}</div>`;
  }
  function draw() {
    const p = model().prefs,
      c = connection(),
      rules = p.schedules || [];
    sh.body.innerHTML = `<div class="form register">
   <div class="delivery">${icon('tg')}<span>${c.paired ? (c.pending || c.error ? 'Değişiklikler henüz sunucuya ulaşmadı.' : 'Özel Telegram sohbetin · İstanbul saati') : 'Planlarını kaydedebilirsin. Bildirim almak için Ayarlar’dan Telegram’a bağlan.'}</span></div>
   <button class="field" data-receipt role="switch" aria-checked="${p.receipt !== false}">${fieldName('bell', 'İşlem Sonrası Bildirim')}<i class="switch"></i></button>
   <div class="pay-line"><strong>Planlarım</strong><button class="pill-btn" data-create>${icon('plus')}Plan Ekle</button></div>
   ${!rules.length ? `<p>Her pazar bu haftanın, her ayın ilk günü de geçen ayın raporunu alabilirsin. Dilersen iki tarih seçip tek seferlik bir gönderim planlayabilirsin.</p>` : ''}
   ${rules.map((r) => planRow(r, p)).join('')}
   <div class="example"><span class="kicker">Telegram’dan Anında Rapor</span><span>/rapor hafta</span><span>/rapor geçen ay</span><span>/rapor 01.01.2027 15.01.2027</span></div>
   <p>Planlar birbirinden bağımsızdır. Düzenlemek veya silmek için plana dokun. Yalnızca sunucuyla eşitlenen kayıtlar rapora girer.</p>
   </div>`;
  }
  draw();
  sh.body.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const id = b.closest('[data-rule]')?.dataset.rule;
    const p = structuredClone(model().prefs),
      r = p.schedules?.find((r) => r.id === id);
    if (b.hasAttribute('data-create') || b.hasAttribute('data-edit')) return editor(r, draw);
    if (b.hasAttribute('data-receipt')) p.receipt = p.receipt === false;
    else if (r && b.hasAttribute('data-toggle')) r.enabled = !r.enabled;
    else return;
    b.disabled = true;
    try {
      await save('prefs', p);
      haptic();
      draw();
    } catch (err) {
      toast(err.message);
      b.disabled = false;
    }
  };
}
function editor(existing, done) {
  const p = structuredClone(model().prefs),
    r = existing || {
      id: UID(),
      enabled: true,
      mode: 'days',
      days: [7],
      step: 3,
      start: now().date < p.start ? p.start : now().date,
      time: '20:00',
      scope: 'all',
      period: 'week',
      format: 'pdf',
    };
  const kinds = {
    once: 'Bir Kez',
    days: 'Haftanın Günleri',
    monthly: 'Her Ay',
    interval: 'Gün Aralığı',
  };
  const today = now().date;
  let from = r.from || monthAt(today, 0),
    to = r.to || today;
  const scopes = {
    all: 'Genel',
    ...Object.fromEntries(Object.entries(cats(p)).map(([k, v]) => [k, v[0]])),
  };
  const sh = sheet({
    title: existing ? 'Planı Düzenle' : 'Yeni Plan',
    right: 'Kaydet',
    full: true,
    body: `<div class="form schedule-editor">
 <div class="fields">${choice('period', 'Hesap Dönemi', WINDOWS, r.period)}${choice('scope', 'Kategori', scopes, r.scope, { icons: Object.fromEntries(Object.entries(cats(p)).map(([k, v]) => [k, v[1]])) })}${choice('format', 'İçerik', OUTPUTS, r.format)}</div>
 <div class="fields" data-dates hidden></div>
 <p data-content></p>
 <div class="fields">${choice('mode', 'Tekrar', kinds, r.mode)}
 <div class="weekday-choices">${DAYS.map((day, i) => `<button data-weekday="${i + 1}" aria-pressed="${r.days.includes(i + 1)}">${day}</button>`).join('')}</div>
 <label class="field interval">${fieldName('calendarRange', 'Kaç günde bir?')}<input aria-label="Gün Aralığı" type="number" inputmode="numeric" min="1" max="365" value="${r.mode === 'interval' ? r.step : 3}"></label>
 <label class="field" data-first>${fieldName('cal', 'İlk Tarih')}${picker(r.start)}</label>
 <button class="field" data-month-end role="switch" aria-checked="${!!r.monthEnd}" hidden>${fieldName('calendarRange', 'Ayın Son Günü')}<i class="switch"></i></button>
 <label class="field">${fieldName('clock', 'Gönderim Saati')}${picker(r.time, 'time')}</label></div>
 <p data-explain hidden></p>
 <p class="plan-next" aria-live="polite"></p>
 <div class="example"></div>
 ${existing ? '<button class="delete-link" data-drop>Planı Sil</button>' : ''}
 </div>`,
    onRight: () => storePlan(false),
  });
  const field = (key) => $('[data-select=' + key + ']', sh.body);
  function read() {
    const draft = {
      id: r.id,
      enabled: r.enabled,
      days: $$('[data-weekday][aria-pressed=true]', sh.body).map((b) => Number(b.dataset.weekday)),
      time: $('[data-picker=time]', sh.body).value,
      start: $('[data-first] button', sh.body).value,
      monthEnd: $('[data-month-end]', sh.body).getAttribute('aria-checked') === 'true',
      from,
      to,
      step: Number($('[type=number]', sh.body).value),
    };
    for (const key of ['period', 'scope', 'format', 'mode']) draft[key] = field(key).value;
    const clean = cleanPrefs({ ...p, schedules: [draft] }, p.rev).schedules[0];
    if (clean.enabled && clean.mode === 'once' && !nextRun(clean))
      throw Error('Tek seferlik gönderim için ileri bir tarih ve saat seç.');
    return clean;
  }
  function paint() {
    const mode = field('mode').value,
      period = field('period').value,
      pdf = field('format').value === 'pdf';
    $('.weekday-choices', sh.body).hidden = mode !== 'days';
    $('.interval', sh.body).hidden = mode !== 'interval';
    $('[data-month-end]', sh.body).hidden = mode !== 'monthly';
    $('[data-first] .field-label', sh.body).outerHTML = fieldName(
      'cal',
      mode === 'once' ? 'Gönderim Tarihi' : 'İlk Tarih',
    );
    const dates = $('[data-dates]', sh.body);
    dates.hidden = period !== 'custom';
    if (!dates.hidden && !dates.childElementCount)
      dates.innerHTML = `<label class="field" data-from>${fieldName('cal', 'Rapor Başlangıcı')}${picker(from)}</label>
    <label class="field" data-to>${fieldName('cal', 'Rapor Bitişi')}${picker(to)}</label>`;
    if (dates.hidden) dates.replaceChildren();
    const hint = $('[data-content]', sh.body);
    hint.textContent = [
      pdf
        ? field('scope').value === 'all'
          ? 'PDF’de gelir, harcama, fatura ve işlem ayrıntılarını grafiklerle birlikte görürsün.'
          : 'PDF yalnızca seçtiğin kategorinin harcamalarını ve ilgili ödemeleri içerir.'
        : '',
      period === 'custom'
        ? mode === 'once'
          ? 'Rapor, başlangıç ve bitiş günlerini de kapsar.'
          : 'Her gönderimde aynı iki tarih kullanılır. Aralığın ilerlemesi için Son 7 Gün veya Son 30 Gün seç.'
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    hint.hidden = !hint.textContent;
    const explanation = $('[data-explain]', sh.body);
    explanation.hidden = mode !== 'monthly';
    const end = $('[data-month-end]', sh.body).getAttribute('aria-checked') === 'true';
    const day = Number($('[data-first] button', sh.body).value.slice(-2));
    explanation.textContent =
      end || day === 31
        ? 'Her ayın son günü gönderilir.'
        : 'Rapor her ayın ' +
          day +
          '. günü gönderilir.' +
          (day > 28 ? ' Bu gün yoksa ayın son günü kullanılır.' : '');
    const next = $('.plan-next', sh.body),
      box = $('.example', sh.body);
    try {
      const rule = read();
      const due = nextRun({ ...rule, enabled: true });
      next.textContent = rule.enabled
        ? 'Sıradaki Gönderim · ' + nextText(rule) + ' · İstanbul saati'
        : 'Bu plan duraklatıldı.';
      if (!due) {
        box.innerHTML = '';
        return;
      }
      const info = snapshot(model(), rule, now(due));
      box.innerHTML =
        '<span class="kicker">İlk Raporun Kapsamı</span>' +
        info.summary.map((s) => '<span>' + esc(s) + '</span>').join('') +
        '<small>Ön izleme mevcut kayıtlarına dayanır. Rapor, gönderim saatine kadar eşitlenen işlemleri kapsar.</small>';
    } catch (e) {
      next.textContent = e.message;
      box.innerHTML = '';
    }
  }
  async function storePlan(remove) {
    if (sh.busy) return;
    sh.busy = true;
    sh.setRight(true);
    try {
      const schedules = (p.schedules || []).filter((x) => x.id !== r.id);
      if (!remove) schedules.push(read());
      await save('prefs', { ...p, schedules });
      sh.close();
      done();
      toast(remove ? 'Plan silindi.' : 'Plan kaydedildi.');
    } catch (e) {
      toast(e.message);
    } finally {
      sh.busy = false;
      sh.setRight(false);
    }
  }
  sh.body.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.weekday || b.hasAttribute('data-month-end')) {
      const attr = b.dataset.weekday ? 'aria-pressed' : 'aria-checked';
      b.setAttribute(attr, b.getAttribute(attr) !== 'true');
      haptic();
      paint();
    }
    if (
      b.hasAttribute('data-drop') &&
      (await confirmDanger('Bu bildirim planı silinsin mi?', 'Planı Sil'))
    )
      await storePlan(true);
  };
  sh.body.oninput = (e) => {
    if (e.target.matches('input')) paint();
  };
  sh.body.onchange = (e) => {
    if (e.target.closest('[data-from]')) from = e.target.value;
    if (e.target.closest('[data-to]')) to = e.target.value;
    paint();
  };
  paint();
}
