import { UID, add, amountInput, money, monthAt, now, parseMoney, short, sum } from './domain.js';
import {
  billSpan,
  cleanBill,
  extraPayment,
  freshTitle,
  installmentTitle,
  isCycle,
  monthKey,
  nextBill,
  paidPatch,
  periodOf,
  planPeriods,
} from './bills.js';
import { $, $$, esc, sheet, toast, confirmDanger } from './ui.js';
import { connection, model, onRecord, save } from './store.js';
import { calendar, fieldName, picker } from './controls.js';
import { icon, sinpasLogo } from './icons.js';

const find = (id) => model().bills.find((b) => b.id === id && b.plan);
const fmt = (d) => short(d, true);
const day = (d) => Number(d.slice(-2));
const atTime = (ms) => fmt(now(ms).date) + ' · ' + now(ms).time;
function nextText(b) {
  if (b.plan.muted) return 'Hatırlatmalar Kapalı';
  const next = nextBill(b, Date.now());
  return next ? 'Sonraki Hatırlatma · ' + atTime(next.due) : 'Planlanmış Hatırlatma Yok';
}
export function housingCard(bills) {
  const list = bills.filter((b) => b.plan);
  return (list.length ? list : [null])
    .map((b) => {
      const rows = b ? planPeriods(b) : [];
      const paid = rows.filter((o) => o.status === 'done');
      const next = rows.find((o) => o.status === 'pending');
      const caption = b
        ? next
          ? fmt(next.start) + ' · ' + money(next.cents)
          : 'Ödeme Planı Tamamlandı'
        : 'Konut Ödeme Planı Ekle';
      return `<button class="yts-card" data-act="housing" data-id="${b?.id || ''}">
    ${sinpasLogo()}<span><b>${esc(b?.title || 'Sinpaş YTS')}</b><small>${caption}</small>
    ${b ? `<i><i style="width:${(100 * paid.length) / rows.length}%"></i></i>` : ''}</span>${icon(b ? 'chevR' : 'plus')}</button>`;
    })
    .join('');
}
const amountField = (id, label, value, ic = 'wallet') =>
  `<label class="field">${fieldName(ic, label)}<input data-yts="${id}" aria-label="${label}" inputmode="decimal" maxlength="18" value="${amountInput(value)}" placeholder="0,00"><b>TL</b></label>`;
function ruleButtons(label, key, selected) {
  return `<div class="yts-rules"><b>${label}</b>${[1, 3, 7].map((n) => `<button data-rule="${key}" value="${n}" aria-pressed="${selected.includes(n)}">${n} Gün</button>`).join('')}</div>`;
}
function editor(saved, onSaved) {
  const p = saved?.plan;
  const first = saved ? billSpan({ ...saved, plan: undefined }, saved.first).start : add(now().date, 1);
  const id = saved?.id || UID();
  let mode = p?.mode || 'extra';
  const title = saved?.title || freshTitle('sinpas', model().bills);
  const early = Array.from({ length: 5 }, (_, i) => ({ ...p?.early[i] }));
  const enabled = p ? !p.muted : true;
  const sh = sheet({
    title: saved ? 'Planı Düzenle' : 'Konut Finansmanı',
    right: 'Kaydet',
    onRight: commit,
    body: `<div class="form yts">
    <div class="yts-head">${sinpasLogo('wide')}<span><b>Ödeme Planı</b><small>Sinpaş Yapı Tasarruf Sandığı</small></span></div>
    <div class="fields">
     <label class="field">${fieldName('home', 'Plan Adı')}<input data-yts="title" value="${esc(title)}" maxlength="42"></label>
     ${amountField('principal', 'Finansman', p?.principal)}
     ${amountField('monthly', 'Aylık Taksit', p?.monthly, 'card')}
     <label class="field">${fieldName('repeat', 'Taksit Sayısı')}<input data-yts="count" aria-label="Taksit Sayısı" inputmode="numeric" maxlength="3" value="${p?.count || ''}" placeholder="Ay"></label>
     <div class="field yts-first">${fieldName('cal', 'İlk Taksit')}${picker(first)}</div>
    </div>
    <button class="pill-btn" data-estimate hidden></button>
    <p>İki tutarı birlikte girmek için Finansman alanına “finansman / aylık taksit” biçiminde yapıştırabilirsin.</p>
    <p>Seçtiğin gün o ayda yoksa vade ayın son günüdür.</p>
    <div class="section-h">İlk Beş Ay</div>
    <div class="seg yts-mode" style="--n:2"><button data-early="extra">Ek Taksit</button><button data-early="replace">Farklı Tutar</button></div>
    <p data-explain></p>
    <div class="fields yts-early">${early.map((r, i) => `<div class="field" data-part="${i}"><button data-early-date="${i}"></button><input inputmode="decimal" aria-label="${i + 1}. Ayın Tutarı" maxlength="16" value="${amountInput(r.cents)}" placeholder="İsteğe bağlı"><b>TL</b></div>`).join('')}</div>
    <button class="pill-btn" data-copy-early>İlk Tutarı Boş Aylara Uygula</button>
    <div class="section-h">Telegram Hatırlatmaları</div>
    <div class="fields">
     <button class="field" role="switch" aria-checked="${enabled}" data-yts-switch="remind">${fieldName('bell', 'Hatırlat')}<i class="switch"></i></button>
     <div class="field yts-time">${fieldName('clock', 'İstanbul Saati')}${picker(saved?.time || '09:00', 'time')}</div>
    </div>
    <div class="yts-options">
     ${ruleButtons('Vadeden Önce', 'before', saved?.before || [1])}
     ${ruleButtons('Vadeden Sonra', 'after', saved?.after || [])}
     <p>Vade günü de hatırlatılır. Ödenen taksit için başka bildirim gelmez.${connection().paired ? '' : ' Bildirimler için Telegram bağlantısı gerekir.'}</p>
    </div>
    <button class="field yts-track" role="switch" aria-checked="${saved?.track !== false}" data-yts-switch="track">${fieldName('wallet', 'Harcamalara Ekle')}<i class="switch"></i></button>
    <p>Bu seçenek açıksa yalnızca ödediğin taksitler, ödeme gününde Ev kategorisine eklenir.</p>
    <div class="yts-preview" aria-live="polite"></div>
    <button data-save-plan class="big-btn">${icon('check')}Planı Kaydet</button>
    ${saved ? '<button class="delete-link" data-remove-plan>Planı Sil</button>' : ''}</div>`,
  });
  const get = (s) => $(s, sh.body);
  const input = (key) => get('[data-yts="' + key + '"]');
  const value = (key) => parseMoney(input(key).value);
  const active = (key) => get('[data-yts-switch="' + key + '"]').getAttribute('aria-checked') === 'true';
  const start = () => get('.yts-first button').value;
  const parts = $$('[data-part]', sh.body);
  const plannedDate = (i) => monthAt(start(), i, early[i].day || day(start()));
  const days = (key) =>
    $$('[data-rule="' + key + '"][aria-pressed=true]', sh.body).map((x) => Number(x.value));
  function read() {
    const count = Number(input('count').value);
    const rows = parts.map((el, i) => {
      const text = $('input', el).value.trim();
      if (!text || i >= count) return null;
      const cents = parseMoney(text);
      if (!cents) throw Error(i + 1 + '. ayın tutarını kontrol et.');
      return { day: day(plannedDate(i)), cents };
    });
    return {
      id,
      rev: saved?.rev || '',
      type: 'sinpas',
      title: input('title').value,
      first: monthKey(start()),
      from: day(start()),
      to: day(start()),
      interval: 1,
      auto: false,
      tgPhoto: false,
      before: days('before'),
      after: days('after'),
      track: active('track'),
      time: get('.yts-time button').value,
      today: now().date,
      plan: {
        principal: value('principal'),
        monthly: value('monthly'),
        count,
        mode,
        early: rows,
        muted: !active('remind'),
      },
    };
  }
  function paint() {
    for (const b of $$('[data-early]', sh.body))
      b.setAttribute('aria-pressed', mode === b.dataset.early);
    get('.yts-mode').style.setProperty('--i', mode === 'extra' ? 0 : 1);
    get('[data-explain]').textContent =
      mode === 'extra'
        ? 'Yazdığın her tutar aylık taksite eklenir ve ayrıca hatırlatılır. Tarihe dokunarak ek taksitin gününü seçebilirsin.'
        : 'Yazdığın tutar ve seçtiğin gün o ayın normal taksitinin yerini alır. Boş bıraktığın aylar değişmez.';
    const count = Number(input('count').value);
    parts.forEach((el, i) => {
      el.hidden = count > 0 && i >= count;
      $('button', el).innerHTML = icon('cal') + esc(fmt(plannedDate(i)));
    });
    get('.yts-options').hidden = get('.yts-time').hidden = !active('remind');
    const n = value('principal') / value('monthly');
    get('[data-estimate]').hidden = !!count || !Number.isInteger(n) || n < 1 || n > 360;
    get('[data-estimate]').textContent = n + ' Aylık Plan Seç';
    const preview = get('.yts-preview');
    try {
      const b = cleanBill({ ...read(), periods: saved?.periods }, id),
        rows = planPeriods(b);
      const firstTotal = sum(rows.filter((o) => monthKey(o.key) === b.first));
      const all = sum(rows);
      preview.innerHTML = `<div class="pay-line"><b>İlk Ay</b><strong>${money(firstTotal)}</strong></div>
       <div class="pay-line">Plan Toplamı<b>${money(all)}</b></div><div class="pay-line">Son Taksit<b>${fmt(rows.at(-1).end)}</b></div>
       <small>Finansman tutarı ile ödeme planı ayrı izlenir. Sözleşmendeki taksit sayısını ve tarihleri kontrol et.</small>`;
    } catch {
      preview.textContent = 'Plan özetini görmek için tutarları ve taksit sayısını gir.';
    }
  }
  async function commit() {
    if (sh.busy) return;
    sh.busy = true;
    sh.setRight(true);
    try {
      const item = read();
      cleanBill(item, id);
      await save('bill', item);
      sh.close();
      onSaved?.();
      toast(
        connection().paired
          ? 'Ödeme planı kaydedildi.'
          : 'Plan bu cihaza kaydedildi. Hatırlatmalar için Telegram’a bağlan.',
      );
    } catch (e) {
      toast(e.message);
    } finally {
      sh.busy = false;
      sh.setRight(false);
    }
  }
  // İki tutarı tek yapıştırmayla doldur. Vade sayısı ve takvim kullanıcıya aittir.
  input('principal').onpaste = (e) => {
    const parts = e.clipboardData
      ?.getData('text')
      ?.split('/')
      .map((t) => parseMoney(t.trim()));
    if (parts?.length !== 2 || !parts.every(Boolean)) return;
    e.preventDefault();
    input('principal').value = amountInput(parts[0]);
    input('monthly').value = amountInput(parts[1]);
    paint();
  };
  sh.body.oninput = paint;
  sh.body.onclick = async (e) => {
    const el = e.target.closest('button');
    if (!el || el.dataset.picker) return;
    const d = el.dataset;
    if (d.early) mode = d.early;
    if ('earlyDate' in d) {
      const i = Number(d.earlyDate);
      return calendar(
        plannedDate(i),
        (date) => {
          early[i].day = day(date);
          paint();
        },
        monthAt(start(), i),
        monthAt(start(), i, 31),
        'Taksit Günü',
      );
    }
    if ('copyEarly' in d) {
      const v = $('input', parts[0]).value;
      if (!parseMoney(v)) return toast('Önce ilk ayın tutarını gir.');
      for (const row of parts) if (!row.hidden && !$('input', row).value) $('input', row).value = v;
    }
    if ('estimate' in d) input('count').value = value('principal') / value('monthly');
    if (d.ytsSwitch) el.setAttribute('aria-checked', !active(d.ytsSwitch));
    if (d.rule) el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');
    if ('savePlan' in d) return commit();
    if ('removePlan' in d) {
      if (
        await confirmDanger(
          'Plan ve hatırlatmaları silinsin mi? Önceki harcama kayıtların korunur.',
          'Planı Sil',
        )
      ) {
        try {
          await save('bill-remove', { id, rev: saved.rev });
          sh.close();
          onSaved?.();
        } catch (error) {
          toast(error.message);
        }
      }
      return;
    }
    paint();
  };
  paint();
}

function payment(b, key) {
  const o = periodOf(b, key),
    paid = o.status === 'done';
  const sh = sheet({
    title: paid ? 'Ödeme Ayrıntısı' : 'Taksit Ödemesi',
    left: 'Kapat',
    full: false,
    body: `<div class="form yts">
    <div class="yts-head">${sinpasLogo()}<span><b>${esc(installmentTitle(b, key))}</b><small>Vade · ${fmt(o.start)}</small></span></div>
    ${
      paid
        ? `<div class="yts-preview"><strong>${money(o.cents)}</strong><p>${fmt(o.paidOn)} · ${o.paidTime || b.time} · Ödendi</p></div>
    <button data-undo-plan class="delete-link">Ödemeyi Geri Al</button>`
        : `<div class="fields">${amountField('paid', 'Ödenen Tutar', o.cents)}<div class="field">${fieldName('cal', 'Ödeme Tarihi')}${picker(now().date)}</div></div>
    <p>${b.track ? 'Bu tutar ödeme gününde Ev kategorisine eklenecek.' : 'Bu ödeme harcamalara eklenmeyecek.'}</p>
    <button class="big-btn" data-pay-plan>${icon('check')}Ödedim</button>`
    }
  </div>`,
  });
  sh.body.onclick = async (e) => {
    if (sh.busy || !e.target.closest('[data-pay-plan],[data-undo-plan]')) return;
    sh.busy = true;
    try {
      if (
        paid &&
        !(await confirmDanger(
          'Ödeme geri alınsın mı? Bu taksite bağlı harcama da kaldırılır.',
          'Ödemeyi Geri Al',
        ))
      )
        return;
      const current = find(b.id);
      if (
        !current ||
        current.rev !== b.rev ||
        JSON.stringify(current.periods[key]) !== JSON.stringify(b.periods[key])
      )
        throw Error('Taksit değişti. Güncel kaydı tekrar aç.');
      const patch = paidPatch(paid ? null : 'done');
      if (!paid) {
        patch.cents = parseMoney($('input', sh.body).value);
        patch.paidOn = $('[data-picker=date]', sh.body).value;
        if (!patch.cents) throw Error('Ödeme tutarını kontrol et.');
        if (patch.paidOn > now().date) throw Error('Ödeme tarihi bugünden sonra olamaz.');
      }
      await save('period', { id: b.id, key, patch });
      sh.close();
      toast(paid ? 'Ödeme geri alındı.' : 'Taksit ödendi.');
    } catch (err) {
      toast(err.message);
    } finally {
      sh.busy = false;
    }
  };
}
export function housing({ saved, origin, onSaved } = {}) {
  if (!saved) return editor(null, onSaved);
  const id = saved.id;
  let tab = 'pending',
    snapshot = '';
  const sh = sheet({
    title: 'Ödeme Takvimi',
    left: 'Kapat',
    right: 'Düzenle',
    onRight: () =>
      editor(find(id), () => {
        if (!find(id)) sh.close();
      }),
    onClose: () => off(),
  });
  function render() {
    const b = find(id);
    if (!b) return sh.close();
    snapshot = JSON.stringify(b);
    const rows = planPeriods(b),
      paid = rows.filter((r) => r.status === 'done'),
      pending = rows.filter((r) => r.status === 'pending');
    const shown = tab === 'pending' ? pending : [...paid].reverse();
    const y = sh.body.scrollTop;
    sh.body.innerHTML = `<div class="form yts">
      <div class="yts-head">${sinpasLogo('wide')}<span><b>${esc(b.title)}</b><small>Finansman · ${money(b.plan.principal)}</small></span></div>
      <div class="yts-preview">
        <div class="cash-summary"><span>Ödenen<b>${money(sum(paid))}</b></span><span>Bekleyen Taksitler<b>${money(sum(pending))}</b></span></div>
        <div class="track"><i style="width:${(100 * paid.length) / rows.length}%"></i></div>
        <small>${paid.length} / ${rows.length} Ödeme · ${b.plan.count} Ay</small>
        <small>${esc(nextText(b))}</small>
      </div>
      <div class="seg" style="--n:2;--i:${tab === 'pending' ? 0 : 1}">
        <button data-pay-tab="pending" aria-pressed="${tab === 'pending'}">Bekleyenler</button>
        <button data-pay-tab="paid" aria-pressed="${tab === 'paid'}">Ödenenler</button>
      </div>
      <div class="group">${
        shown
          .map(
            (o) => `<button class="yts-row" data-payment-key="${o.key}">
        <span class="tile" style="--c:${extraPayment(o.key) ? '#ba2872' : 'var(--accent)'}">${icon(o.status === 'done' ? 'check' : extraPayment(o.key) ? 'plus' : 'home')}</span>
        <span><b>${esc(installmentTitle(b, o.key).slice(b.title.length + 3))}</b>
        <small class="${o.start < now().date && o.status === 'pending' ? 'bad' : ''}">${fmt(o.start)}${o.status === 'done' ? ' · Ödendi' : o.start < now().date ? ' · Gecikti' : ''}</small></span>
        <strong>${money(o.cents)}</strong>${icon('chevR')}</button>`,
          )
          .join('') || `<p>${tab === 'pending' ? 'Bekleyen taksit yok.' : 'Henüz ödeme yapılmadı.'}</p>`
      }</div>
    </div>`;
    sh.body.scrollTop = y;
  }
  const off = onRecord(() => {
    if (JSON.stringify(find(id)) !== snapshot) render();
  });
  sh.body.onclick = (e) => {
    const d = e.target.closest('button')?.dataset;
    if (d?.payTab) {
      tab = d.payTab;
      render();
    }
    if (d?.paymentKey) payment(find(id), d.paymentKey);
  };
  render();
  if (origin && isCycle(saved, origin)) payment(saved, origin);
}
