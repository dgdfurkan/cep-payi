import { $, $$, sheet, esc, toast, confirmDanger, haptic } from './ui.js';
import { UID, now, cats, label, cleanPrefs } from './domain.js';
import { icon } from './icons.js';
import { model, save, connection } from './store.js';
import { picker } from './forms.js';
import { DAYS, WINDOWS, OUTPUTS, repeatText, nextText, snapshot } from './repeat.js';

function options(obj, selected) {
  return Object.entries(obj)
    .map(([k, v]) => `<option value="${k}" ${selected === k ? 'selected' : ''}>${esc(v)}</option>`)
    .join('');
}
function pick(key, name, choices, value) {
  return `<label class="field"><span>${name}</span><select data-select="${key}" aria-label="${name}">${options(choices, value)}</select></label>`;
}
export function plans() {
  const sh = sheet({ title: 'Bildirim planları', left: 'Kapat', body: '', full: true });
  function draw() {
    const p = model().prefs,
      c = connection(),
      rules = p.schedules || [];
    sh.body.innerHTML = `<div class="form register">
   <div class="delivery">${icon('tg')}<span>${c.paired ? (c.pending || c.error ? 'Değişiklikler henüz sunucuya ulaşmadı.' : 'Özel Telegram sohbetin · İstanbul saati') : 'Planlarını kaydedebilirsin. Bildirim almak için Ayarlar’dan Telegram’a bağlan.'}</span></div>
   <button class="field" data-receipt role="switch" aria-checked="${p.receipt !== false}"><span>İşlem sonrası bildirim</span><i class="switch"></i></button>
   <div class="pay-line"><strong>Planlarım</strong><button class="pill-btn" data-create>${icon('plus')}Plan ekle</button></div>
   ${!rules.length ? `<p>Haftalık bütçeni her pazar, aylık harcamalarını üç günde bir alabilirsin. Her plan için farklı bir saat seçebilirsin.</p>` : ''}
   ${rules
     .map(
       (r) => `<div class="account-item plan-item" data-rule="${r.id}">
   <button class="plan-open" data-edit><strong>${esc(label(p, r.scope))} · ${WINDOWS[r.period]}</strong>
   <span>${repeatText(r)}</span>
   <small>${OUTPUTS[r.format]}</small><small>${r.enabled ? 'Sıradaki gönderim · ' : ''}${nextText(r)}</small></button>
   <button data-toggle class="toggle" role="switch" aria-checked="${r.enabled}" aria-label="Planı etkinleştir"><i class="switch"></i></button></div>`,
     )
     .join('')}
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
      format: 'brief',
    };
  const kinds = { days: 'Haftanın günleri', interval: 'Gün aralığı' };
  const scopes = {
    all: 'Genel',
    ...Object.fromEntries(Object.entries(cats(p)).map(([k, v]) => [k, v[0]])),
  };
  const sh = sheet({
    title: existing ? 'Planı düzenle' : 'Yeni plan',
    right: 'Kaydet',
    full: true,
    body: `<div class="form schedule-editor">
 <div class="fields">${pick('period', 'Hesap dönemi', WINDOWS, r.period)}${pick('scope', 'Kategori', scopes, r.scope)}${pick('format', 'İçerik', OUTPUTS, r.format)}</div>
 <div class="fields">${pick('mode', 'Tekrar', kinds, r.mode)}
 <div class="weekday-choices">${DAYS.map((day, i) => `<button data-weekday="${i + 1}" aria-pressed="${r.days.includes(i + 1)}">${day}</button>`).join('')}</div>
 <label class="field interval"><span>Kaç günde bir?</span><input aria-label="Gün aralığı" type="number" inputmode="numeric" min="1" max="365" value="${r.mode === 'days' ? 3 : r.step}"></label>
 <label class="field"><span>İlk tarih</span>${picker(r.start)}</label>
 <label class="field"><span>Gönderim saati</span>${picker(r.time, 'time')}</label></div>
 <p class="plan-next" aria-live="polite"></p>
 <div class="example"></div>
 ${existing ? '<button class="delete-link" data-drop>Planı sil</button>' : ''}
 </div>`,
    onRight: () => storePlan(false),
  });
  const field = (key) => $('[data-select=' + key + ']', sh.body);
  function read() {
    const draft = {
      id: r.id,
      enabled: r.enabled,
      days: $$('[data-weekday][aria-pressed=true]', sh.body).map((b) => Number(b.dataset.weekday)),
      time: $('[type=time]', sh.body).value,
      start: $('[type=date]', sh.body).value,
      step: Number($('[type=number]', sh.body).value),
    };
    for (const key of ['period', 'scope', 'format', 'mode']) draft[key] = field(key).value;
    return cleanPrefs({ ...p, schedules: [draft] }, p.rev).schedules[0];
  }
  function paint() {
    const interval = field('mode').value === 'interval';
    $('.weekday-choices', sh.body).hidden = interval;
    $('.interval', sh.body).hidden = !interval;
    const next = $('.plan-next', sh.body),
      box = $('.example', sh.body);
    try {
      const rule = read();
      next.textContent = rule.enabled
        ? 'Sıradaki gönderim · ' + nextText(rule) + ' · İstanbul saati'
        : 'Bu plan duraklatıldı.';
      box.innerHTML =
        '<span class="kicker">Şu anki durum</span>' +
        snapshot(model(), rule, now())
          .summary.map((s) => '<span>' + esc(s) + '</span>')
          .join('');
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
    if (b.dataset.weekday) {
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      haptic();
      paint();
    }
    if (
      b.hasAttribute('data-drop') &&
      (await confirmDanger('Bu bildirim planı silinsin mi?', 'Planı sil'))
    )
      await storePlan(true);
  };
  sh.body.oninput = paint;
  sh.body.onchange = paint;
  paint();
}
