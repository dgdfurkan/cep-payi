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
import { contractDraft, feeAmount, feePart, partOf, planLabel, stage } from './contract.js';
import { connection, model, onRecord, save, saveBatch } from './store.js';
import { calendar, fieldName, picker, updatePicker } from './controls.js';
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
const line = (title, value) => `<div class="pay-line"><span>${title}</span><b>${value}</b></div>`;
const toggle = (key, ic, title, active) =>
  `<button class="field" role="switch" aria-checked="${!!active}" data-yts-switch="${key}">${fieldName(ic, title)}<i class="switch"></i></button>`;
const dateField = (name, title, date) =>
  `<div class="field" data-when="${name}">${fieldName('cal', title)}${picker(date)}</div>`;
const numberField = (key, title, n) =>
  `<label class="field">${fieldName('repeat', title)}<input aria-label="${title}" data-yts="${key}" inputmode="numeric" maxlength="3" value="${n || ''}" placeholder="Ay"></label>`;
function importPlan(done) {
  const sh = sheet({
    title: 'Planı İçe Aktar',
    full: false,
    body: `<div class="form yts">
  <p>Plan dosyanı seç veya içeriğini yapıştır. Bilgiler önce düzenleme ekranında açılır. Kaydetmeden önce tutarları ve tarihleri kontrol et.</p>
  <label class="big-btn">${icon('download')}Dosya Seç<input data-contract-file type="file" accept=".json,application/json,text/plain" hidden></label>
  <textarea data-contract-paste aria-label="Ödeme Planı" placeholder="Planı buraya yapıştır"></textarea>
  <button class="pill-btn" data-contract-read>Planı Ön İzle</button></div>`,
  });
  function read(s) {
    try {
      const draft = contractDraft(s);
      sh.close();
      done(draft);
    } catch (error) {
      toast(error instanceof SyntaxError ? 'Dosyadaki plan okunamadı.' : error.message);
    }
  }
  $('[data-contract-read]', sh.body).onclick = () => read($('textarea', sh.body).value);
  $('input', sh.body).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 32000) return toast('Plan dosyası çok büyük.');
    try {
      read(await file.text());
    } catch {
      toast('Dosya okunamadı.');
    }
  };
}
function editor(saved, onSaved, draft) {
  const p = draft?.plan || saved?.plan;
  const f = p?.fee,
    a = p?.allocation;
  const paidFirstFee = Object.entries(saved?.periods || {}).some(
    ([k, r]) => partOf(k) === 'firstFee' && r.status,
  );
  const imported = !!draft;
  const first =
    draft?.first ||
    (saved ? billSpan({ ...saved, plan: undefined }, saved.first).start : add(now().date, 1));
  const id = saved?.id || UID();
  let mode = p?.mode || 'extra';
  const title = saved?.title || freshTitle('sinpas', model().bills);
  const early = Array.from({ length: 5 }, (_, i) => ({ ...p?.early[i] }));
  const enabled = !saved?.plan.muted;
  const sh = sheet({
    title: saved ? 'Planı Düzenle' : 'Konut Finansmanı',
    right: 'Kaydet',
    onRight: commit,
    body: `<div class="form yts">
    <div class="yts-head">${sinpasLogo('wide')}<span><b>Ödeme Planı</b><small>Sinpaş Yapı Tasarruf Sandığı</small></span></div>
    ${!saved || (!saved.plan.moves?.length && !Object.values(saved.periods).some((r) => r.status)) ? '<button class="pill-btn" data-import-contract>' + icon('download') + ' Planı İçe Aktar</button>' : ''}
    ${imported ? '<p class="yts-note">Taslak hazır. İlk organizasyon taksiti için ödediğin tutarı aşağıya girebilirsin. Kaydetmeden hiçbir ödeme işlenmez.</p>' : ''}
    <div class="fields">
     <label class="field">${fieldName('home', 'Plan Adı')}<input data-yts="title" value="${esc(title)}" maxlength="42"></label>
     ${amountField('principal', 'Sözleşme Tutarı', p?.principal)}
     ${amountField('monthly', 'Aylık Taksit', p?.monthly, 'card')}
     <label class="field">${fieldName('repeat', 'Taksit Sayısı')}<input data-yts="count" aria-label="Taksit Sayısı" inputmode="numeric" maxlength="3" value="${p?.count || ''}" placeholder="Ay"></label>
     ${dateField('signed', 'Sözleşme Tarihi', p?.signed || (first < now().date ? first : now().date))}
     <div class="field yts-first">${fieldName('cal', 'İlk Ana Taksit')}${picker(first)}</div>
    </div>
    <button class="pill-btn" data-estimate hidden></button>
    <p>İki tutarı birlikte girmek için Sözleşme Tutarı alanına “tutar / aylık taksit” biçiminde yapıştırabilirsin.</p>
    <p>Seçtiğin gün o ayda yoksa vade ayın son günüdür.</p>
    <div class="section-h">Organizasyon Ücreti</div>
    <div class="fields">
     ${toggle('fee', 'receipt', 'Ücreti Ayrı İzle', f)}
     <div class="yts-fields" data-block="fee">
       ${amountField('feeTotal', 'Toplam Ücret', f?.total)}
       ${amountField('initialFee', 'İlk Taksit', f?.initialFee)}
       <p>İlk organizasyon taksitinin vadesi sözleşme günüdür. Kalan ücret eşit taksitlere bölünür.</p>
       ${numberField('feeCount', 'Kalan Taksit', f?.count ?? 5)}
       ${dateField('feeFirst', 'İkinci Taksit', f?.first || first)}
     </div>
    </div>
    <div class="yts-preview" data-fee-summary></div>
    <div class="fields" data-first-fee>
      ${toggle('paid', 'check', 'İlk Ücret Taksitini Ödedim', false)}
      <div class="yts-fields" data-block="paid">
        ${amountField('firstFeePaid', 'Ödenen Tutar', null)}
        ${dateField('firstFeePaid', 'Ödeme Tarihi', f?.due || now().date)}
        <p>Yalnızca ödediğin tutarı gir. İlk taksitin kalan kısmı ayrı görünür. Bu ödemeyi daha önce harcama olarak girdiysen iki kez kaydetme.</p>
      </div>
    </div>
    <div class="section-h">Tahsisat ve Finansman</div>
    <div class="fields">
      ${toggle('allocation', 'home', 'Tahsisatı İzle', a)}
      <div class="yts-fields" data-block="allocation">
        ${numberField('fromMonth', 'En Erken Ay', a?.from)}
        ${numberField('targetMonth', 'Öngörülen Ay', a?.month)}
        ${dateField('allocation', 'Tahsisat Günü', a?.date || first)}
        ${amountField('savings', 'Asgari Tasarruf', a?.savings)}
        ${toggle('revised', 'calendarRange', 'Güncellenen Tarih', a?.revised)}
        <div data-block="revised">${dateField('revised', 'Yeni Tarih', a?.revised || a?.date || first)}</div>
      </div>
    </div>
    <div data-allocation-summary class="yts-preview"></div>
    <details class="yts-other" ${!f || p?.early?.some(Boolean) ? 'open' : ''}>
    <summary>İlk Beş Ay İçin Diğer Ödemeler</summary>
    <p>Organizasyon ücretini yukarıda girdiysen burada tekrar ekleme.</p>
    <div class="seg yts-mode" style="--n:2"><button data-early="extra">Ek Taksit</button><button data-early="replace">Farklı Tutar</button></div>
    <p data-explain></p>
    <div class="fields yts-early">${early.map((r, i) => `<div class="field" data-part="${i}"><button data-early-date="${i}"></button><input inputmode="decimal" aria-label="${i + 1}. Ayın Tutarı" maxlength="16" value="${amountInput(r.cents)}" placeholder="İsteğe bağlı"><b>TL</b></div>`).join('')}</div>
    <button class="pill-btn" data-copy-early>İlk Tutarı Boş Aylara Uygula</button>
    <button class="pill-btn" data-clear-early>Ek Tutarları Temizle</button>
    </details>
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
  const date = (k) => get('[data-when="' + k + '"] button').value;
  const countOf = (k) => Number(input(k).value);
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
        signed: date('signed'),
        ...(p?.moves ? { moves: p.moves } : {}),
        ...(active('fee')
          ? {
              fee: {
                total: value('feeTotal'),
                initialFee: value('initialFee'),
                count: value('feeTotal') === value('initialFee') ? 0 : countOf('feeCount'),
                first: date('feeFirst'),
              },
            }
          : {}),
        ...(active('allocation')
          ? {
              allocation: {
                from: countOf('fromMonth'),
                month: countOf('targetMonth'),
                date: date('allocation'),
                savings: value('savings'),
                revised: active('revised') ? date('revised') : null,
              },
            }
          : {}),
        muted: !active('remind'),
      },
    };
  }
  function paint() {
    for (const el of $$('[data-block]', sh.body)) el.hidden = !active(el.dataset.block);
    const fee = active('fee'),
      alloc = active('allocation'),
      total = value('feeTotal'),
      firstAmount = value('initialFee') || 0,
      countFee = countOf('feeCount');
    get('[data-first-fee]').hidden = !fee || !firstAmount || paidFirstFee;
    input('feeCount').closest('label').hidden = get('[data-when=feeFirst]').hidden =
      !!total && total === firstAmount;
    const feeBox = get('[data-fee-summary]');
    feeBox.hidden = !fee;
    const rest = total - firstAmount;
    feeBox.innerHTML =
      total && rest >= 0 && (!rest || (countFee >= 1 && countFee <= 360))
        ? line('İlk Taksit · ' + fmt(date('signed')), money(firstAmount)) +
          line('Kalan Ücret', money(rest)) +
          (rest
            ? line(
                'Ücret Taksitleri',
                countFee +
                  ' × ' +
                  money(feeAmount({ total, initialFee: firstAmount, count: countFee }, 0)),
              ) +
              (rest % countFee
                ? line(
                    'Son Taksit',
                    money(feeAmount({ total, initialFee: firstAmount, count: countFee }, countFee - 1)),
                  )
                : '')
            : '')
        : 'Toplam ücreti, ilk taksitin tutarını ve kalan taksit sayısını gir.';
    const info = get('[data-allocation-summary]');
    info.hidden = !alloc;
    const principal = value('principal'),
      savings = value('savings'),
      month = countOf('targetMonth');
    info.innerHTML =
      principal > savings && savings && month > 0 && countOf('count') >= month
        ? line('Öngörülen Finansman', money(principal - savings)) +
          line('Geri Ödeme Süresi', countOf('count') - month + ' Ay')
        : 'Sözleşmendeki tahsisat ve tasarruf bilgilerini gir.';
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
    const preview = get('.yts-preview[aria-live]');
    try {
      const b = cleanBill({ ...read(), periods: saved?.periods }, id),
        rows = planPeriods(b);
      const firstTotal = sum(rows.filter((o) => monthKey(o.start) === b.first));
      const all = sum(rows);
      preview.innerHTML = `<div class="pay-line"><b>İlk Taksit Ayı</b><strong>${money(firstTotal)}</strong></div>
       <div class="pay-line">Plan Toplamı<b>${money(all)}</b></div><div class="pay-line">Son Taksit<b>${fmt(rows.at(-1).end)}</b></div>
       <small>${fee ? 'Organizasyon ücreti plan toplamına dahildir. ' : ''} Sözleşmendeki taksit sayısını ve tarihleri kontrol et.</small>`;
    } catch (error) {
      preview.textContent =
        count && principal
          ? error.message
          : 'Plan özetini görmek için tutarları ve taksit sayısını gir.';
    }
  }
  async function commit() {
    if (sh.busy) return;
    sh.busy = true;
    sh.setRight(true);
    try {
      const item = read();
      const candidate = cleanBill({ ...item, periods: saved?.periods }, id);
      if (
        !saved &&
        model().bills.some(
          (b) => b.plan?.principal === candidate.plan.principal && b.first === candidate.first,
        ) &&
        !(await confirmDanger(
          'Aynı ay başlayan ve aynı tutarı taşıyan bir sözleşme var. İkinci bir plan oluşturulsun mu?',
          'İkinci Planı Kaydet',
        ))
      )
        return;
      if (
        candidate.plan.fee &&
        item.plan.early.some(Boolean) &&
        item.plan.mode === 'extra' &&
        !(await confirmDanger(
          'İlk beş aydaki ek tutarlar organizasyon ücretine ayrıca eklenecek. İki ayrı ödeme olduğundan emin misin?',
          'İkisini de Kaydet',
        ))
      )
        return;
      const ops = [['bill', item]];
      if (!get('[data-first-fee]').hidden && active('paid')) {
        const cents = value('firstFeePaid'),
          paidOn = date('firstFeePaid');
        if (
          !cents ||
          cents > candidate.plan.fee.initialFee ||
          paidOn > now().date ||
          paidOn < item.plan.signed
        )
          throw Error('İlk organizasyon taksiti için ödediğin tutarı ve tarihi kontrol et.');
        ops.push([
          'period',
          {
            id,
            key: planPeriods(candidate).find((o) => partOf(o.key) === 'firstFee').key,
            patch: { ...paidPatch('done'), cents, paidOn },
          },
        ]);
      }
      await saveBatch(ops);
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
  sh.body.oninput = (e) => {
    if (e.target.closest('[data-when=signed]') && !paidFirstFee && !active('paid')) {
      const button = get('[data-when=firstFeePaid] button');
      button.value = date('signed');
      updatePicker(button);
    }
    paint();
  };
  sh.body.onclick = async (e) => {
    const el = e.target.closest('button');
    if (!el || el.dataset.picker) return;
    const d = el.dataset;
    if ('importContract' in d)
      return importPlan((data) => {
        sh.close();
        editor(saved, onSaved, data);
      });
    if ('clearEarly' in d) for (const row of parts) $('input', row).value = '';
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

function allocationInfo(b, rows) {
  const p = b.plan,
    a = p.allocation,
    f = p.fee;
  if (!a && !f) return '';
  const savings = a
    ? sum(
        rows.filter(
          (o) => partOf(o.key) === 'main' && o.status === 'done' && o.key < monthAt(b.first, a.month),
        ),
      )
    : 0;
  const percent = (n) => ((100 * n) / p.principal).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const feeDue = f ? sum(rows.filter((o) => feePart(o.key) && o.status === 'pending')) : 0;
  return `<details class="yts-other"><summary>Organizasyon ve Tahsisat</summary>
 ${
   f
     ? `<div class="yts-preview fee-info">
 <div class="yts-section">${icon('receipt')}Organizasyon Ücreti</div>
 ${line('Toplam Ücret', money(f.total) + ' · %' + percent(f.total))}
 <div class="cash-summary"><span>Ödenen<b>${money(f.total - feeDue)}</b></span><span>Kalan<b>${money(feeDue)}</b></span></div></div>`
     : ''
 }
 ${
   a
     ? `<div class="yts-preview allocation-info">
 <div class="yts-section">${icon('home')}Tahsisat Takvimi</div>
 ${line('Öngörülen Tarih', fmt(a.date))}
 ${line('Tahsisat Aralığı', a.from + '. ay ile ' + a.month + '. ay arası')}
 ${a.revised ? line('Güncel Tarih', fmt(a.revised)) : ''}
 ${line('Asgari Tasarruf', money(a.savings) + ' · %' + percent(a.savings))}
 <div class="track"><i style="width:${Math.min(100, (100 * savings) / a.savings)}%"></i></div>
 <small>${money(savings)} birikti. Organizasyon ücreti tasarrufa dahil edilmez.</small>
 ${line('Öngörülen Finansman', money(p.principal - a.savings))}
 ${line('Geri Ödeme Süresi', p.count - a.month + ' Ay')}
 <small>${p.moves?.length ? 'Ertelemenin tahsisata etkisini kurumdan teyit et. Yeni tarihi Düzenle bölümüne girebilirsin.' : 'Tahsisat tarihi sözleşmedeki öngörüdür. Kesin tarihi kurum bildirir.'}</small>
 </div>`
     : ''
 }</details>
 ${a ? `<small class="yts-date">${a.revised ? 'Güncel' : 'Öngörülen'} Tahsisat · ${fmt(a.revised || a.date)}</small>` : ''}`;
}
function moveHistory(b) {
  const moves = b.plan.moves;
  if (!moves?.length) return '';
  return `<div class="yts-preview yts-history">
 <div class="yts-section">${icon('calendarRange')}Vade Değişiklikleri</div>
 ${moves
   .map(
     (
       m,
       i,
     ) => `<div class="yts-move"><span><b>${planLabel(b, m.key)} · ${m.months} Ay ${m.scope === 'freeze' ? 'Dondurma' : 'Erteleme'}</b>
 <small>${m.scope === 'freeze' ? 'Bu ve sonraki ana taksitler' : 'Yalnızca bu ödeme'} · ${fmt(billSpan(b, m.key).start)}</small></span>
 ${!b.periods[m.key]?.status ? `<button data-revert-move="${i}" aria-label="Vade Değişikliğini Geri Al">${icon('undo')}Geri Al</button>` : ''}</div>`,
   )
   .join('')}
 </div>`;
}
async function undoMove(b, i) {
  if (
    !(await confirmDanger(
      'Bu değişiklik geri alınsın mı? Ödenmiş tutarlar ve vadeler korunur.',
      'Geri Al',
    ))
  )
    return;
  const current = find(b.id);
  if (!current || current.rev !== b.rev || current.periods[b.plan.moves[i].key]?.status)
    return toast('Takvim değişti. Tekrar kontrol et.');
  try {
    await save('bill', {
      ...current,
      today: now().date,
      plan: { ...b.plan, moves: b.plan.moves.filter((_, index) => index !== i) },
    });
    toast('Ödeme takvimi güncellendi.');
  } catch (error) {
    toast(error.message);
  }
}
function postpone(b, key, done) {
  const main = partOf(key) === 'main',
    scope = main ? 'freeze' : 'single',
    months = 1;
  const o = periodOf(b, key);
  const sh = sheet({ title: 'Vadeyi Değiştir', left: 'Vazgeç', full: false });
  const changed = () => ({
    ...b,
    today: now().date,
    plan: { ...b.plan, moves: [...(b.plan.moves || []), { scope, key, months }] },
  });
  function draw() {
    const next = changed(),
      date = billSpan(next, key).start;
    const rows = planPeriods(next).filter((r) => r.status === 'pending');
    const same = rows.filter((r) => monthKey(r.start) === monthKey(date));
    sh.body.innerHTML = `<div class="form yts">
 <div class="yts-head">${sinpasLogo()}<span><b>${planLabel(b, key)}</b><small>${money(o.cents)} · ${fmt(o.start)}</small></span></div>

 <p>${scope === 'single' ? 'Yalnızca bu ödeme ileri taşınır. Aynı aya gelen ödemeler ayrı görünür.' : 'Bu taksit ve sonraki tüm ödenmemiş ana taksitler bir ay ileri alınır. Organizasyon ücretinin vadesi değişmez.'}</p>
 <div class="yts-preview">
 ${line('Erteleme Süresi', '1 Ay')}
 ${line('Yeni Vade', fmt(date))}${line('O Ay Bekleyen', money(sum(same)))}
 ${line('Son Ödeme', fmt(rows.at(-1).start))}
 </div>
 <p>Bu değişiklik yalnızca Cep Payı takvimini ve hatırlatmalarını günceller. Kurumdan onay aldığın vadeyi kaydet.</p>
 <button class="big-btn" data-move-save>${icon(scope === 'freeze' ? 'pause' : 'calendarRange')}${scope === 'freeze' ? 'Ayı Dondur' : 'Ödemeyi Ertele'}</button>
 </div>`;
  }
  sh.body.onclick = async (e) => {
    const d = e.target.closest('button')?.dataset;
    if (!d || sh.busy) return;
    if ('moveSave' in d) {
      sh.busy = true;
      try {
        const current = find(b.id);
        if (!current || current.rev !== b.rev || current.periods[key]?.status)
          throw Error('Taksit değişti. Güncel takvimi kontrol et.');
        await save('bill', changed());
        sh.close();
        done();
        toast('Yeni vade ve hatırlatmalar kaydedildi.');
      } catch (error) {
        toast(error.message);
      } finally {
        sh.busy = false;
      }
      return;
    }
    draw();
  };
  draw();
}
function scheduleList(b, shown, tab) {
  if (!shown.length)
    return `<div class="group"><p>${tab === 'pending' ? 'Bekleyen ödeme yok.' : 'Henüz ödeme yapılmadı.'}</p></div>`;
  const today = now().date;
  const groups = new Map();
  for (const o of shown) {
    const month = monthKey(tab === 'paid' ? o.paidOn : o.start);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(o);
  }
  return Array.from(
    groups,
    ([month, items]) => `<section class="yts-month">
 <div class="pay-line"><b>${fmt(month).replace(/^1\s/, '')}</b><strong>${money(sum(items))}</strong></div>
 <div class="group">${items
   .map((o) => {
     const fee = feePart(o.key);
     const label = stage(b, o.key),
       paid = o.status === 'done';
     const moved = o.original ? `<small class="yts-later">İlk Vade · ${fmt(o.original)}</small>` : '';
     return `<button class="yts-row" data-payment-key="${o.key}">
 <span class="tile" style="--c:${fee || extraPayment(o.key) ? '#ba2872' : 'var(--accent)'}">${icon(paid ? 'check' : fee ? 'receipt' : extraPayment(o.key) ? 'plus' : 'home')}</span>
 <span><b>${planLabel(b, o.key)}</b>${label ? `<small>${label}</small>` : ''}
 <small class="${!paid && o.start < today ? 'bad' : ''}">${fmt(paid ? o.paidOn : o.start)}${paid ? ' · Ödendi' : o.start < today ? ' · Gecikti' : o.original ? ' · Ertelendi' : ''}</small>${moved}</span>
 <strong>${money(o.cents)}</strong>${icon('chevR')}</button>`;
   })
   .join('')}</div></section>`,
  ).join('');
}
function payment(b, key) {
  const o = periodOf(b, key),
    paid = o.status === 'done';
  const sh = sheet({
    title: paid ? 'Ödeme Ayrıntısı' : 'Taksit Ödemesi',
    left: 'Kapat',
    full: false,
    body: `<div class="form yts">
    <div class="yts-head">${sinpasLogo()}<span><b>${esc(installmentTitle(b, key))}</b><small>Vade · ${fmt(o.start)}</small>${paid ? '' : '<small>Planlanan · ' + money(o.cents) + '</small>'}</span></div>
    ${
      paid
        ? `<div class="yts-preview"><strong>${money(o.cents)}</strong><p>${fmt(o.paidOn)} · ${o.paidTime || b.time} · Ödendi</p></div>
    <button data-undo-plan class="delete-link">Ödemeyi Geri Al</button>`
        : `<div class="fields">${amountField('paid', 'Ödenen Tutar', partOf(key) === 'firstFee' ? null : o.cents)}<div class="field">${fieldName('cal', 'Ödeme Tarihi')}${picker(partOf(key) === 'firstFee' && o.start < now().date ? o.start : now().date)}</div></div>
    <p>${b.track ? 'Bu tutar ödeme gününde Ev kategorisine eklenecek.' : 'Bu ödeme harcamalara eklenmeyecek.'}</p>
    ${partOf(key) === 'firstFee' ? '<p>İlk organizasyon taksiti için ödediğin tutarı gir. Kalan tutar açık kalır.</p>' : ''}
    ${!feePart(key) ? `<button class="pill-btn large" data-move>${icon('calendarRange')}${partOf(key) === 'main' ? 'Bir Ay Dondur' : 'Ödemeyi Ertele'}</button>` : ''}
    <button class="big-btn" data-pay-plan>${icon('check')}Ödedim</button>`
    }
  </div>`,
  });
  sh.body.onclick = async (e) => {
    if (!sh.busy && e.target.closest('[data-move]')) return postpone(b, key, () => sh.close());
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
    const shown =
      tab === 'pending' ? pending : [...paid].sort((a, b) => b.paidOn.localeCompare(a.paidOn));
    const y = sh.body.scrollTop;
    sh.body.innerHTML = `<div class="form yts">
      <div class="yts-head">${sinpasLogo('wide')}<span><b>${esc(b.title)}</b><small>Sözleşme · ${money(b.plan.principal)}</small>${b.plan.signed ? `<small>${fmt(b.plan.signed)}</small>` : ''}</span></div>
      <div class="yts-preview">
        <div class="cash-summary"><span>Ödenen<b>${money(sum(paid))}</b></span><span>Bekleyen Taksitler<b>${money(sum(pending))}</b></span></div>
        <div class="track"><i style="width:${(100 * paid.length) / rows.length}%"></i></div>
        <small>${paid.length} / ${rows.length} Ödeme · ${b.plan.count} Ay</small>
        <small>${esc(nextText(b))}</small>
        ${line('Son Vade', fmt(rows.at(-1).start))}
      </div>
      ${moveHistory(b)}
      ${allocationInfo(b, rows)}
      <div class="seg" style="--n:2;--i:${tab === 'pending' ? 0 : 1}">
        <button data-pay-tab="pending" aria-pressed="${tab === 'pending'}">Bekleyenler</button>
        <button data-pay-tab="paid" aria-pressed="${tab === 'paid'}">Ödenenler</button>
      </div>
       ${scheduleList(b, shown, tab)}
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
    if (d?.revertMove != null) return undoMove(find(id), Number(d.revertMove));
    if (d?.paymentKey) payment(find(id), d.paymentKey);
  };
  render();
  if (origin && isCycle(saved, origin)) payment(saved, origin);
}
