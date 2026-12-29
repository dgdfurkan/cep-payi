import { $, $$, sheet, toast, esc, confirmDanger, haptic } from './ui.js';
import { icon, sinpasLogo } from './icons.js';
import { picker, updatePicker, fieldName } from './controls.js';
import { abortDictation, startDictation, stopDictation, listening, voiceSupported } from './voice.js';
import { openBill } from './billsview.js';
import { parseBill } from './billtext.js';
import { billText } from './bills.js';
import { spokenExpense, SpokenError } from './spoken.js';
import { parseExpense, categoryOf, itemDetail, suggestedCategory } from './parse.js';
import {
  entryTitle,
  amountInput,
  parseMoney,
  cats,
  UID,
  label,
  PERIODS,
  now,
  money,
  short,
} from './domain.js';
import { model, save, connection } from './store.js';
import { remindersOf, fold, remaining, SPECIAL, add } from './domain.js';
import { suggestIcon, SYMBOLS, COLORS } from './symbols.js';
import { localTime } from './repeat.js';

export function tile(code, title) {
  if (code === 'ev' && title && /^sinpas yts\b/.test(fold(title))) return sinpasLogo('sm');
  const [, glyph, color] = SPECIAL[code] || cats(model().prefs)[code] || ['Genel', 'card', '#008568'];
  const symbol = itemDetail(title, code)?.glyph || glyph;
  return `<span class="tile" data-glyph="${symbol}" style="--c:${color}">${icon(symbol)}</span>`;
}
export function categories(selected, all = false) {
  return Object.entries({ ...(all ? { all: ['Tümü'] } : {}), ...cats(model().prefs) })
    .map(
      ([k, v]) =>
        `<button type="button" class="cat" data-key="${k}" aria-pressed="${selected === k}">${tile(k)}<span>${esc(v[0])}</span></button>`,
    )
    .join('');
}
export function chooseCategory(current, callback, all = false) {
  const sh = sheet({
    title: 'Kategori Seç',
    left: 'Kapat',
    full: false,
    body: `<div class="cat-grid">${categories(current, all)}<button class="cat" data-key="new"><span class="tile" style="--c:var(--accent)">${icon('plus')}</span>Kategori Ekle</button></div>`,
  });
  sh.body.onclick = (e) => {
    const b = e.target.closest('[data-key]');
    if (b) {
      haptic();
      sh.close();
      if (b.dataset.key === 'new') newCategory(callback);
      else callback(b.dataset.key);
    }
  };
}
function persist(sh, fn) {
  return async () => {
    if (sh.busy) return;
    sh.busy = true;
    sh.setRight(true);
    try {
      await fn();
      haptic('success');
      sh.close();
    } catch (e) {
      toast(e.message || 'İşlem tamamlanamadı.');
      sh.setRight(false);
    } finally {
      sh.busy = false;
    }
  };
}
export function editPrefs(title, body, read, done) {
  const prefs = structuredClone(model().prefs);
  const sh = sheet({
    title,
    full: false,
    right: 'Kaydet',
    body: `<div class="form">${body}</div>`,
    onRight: (a) =>
      persist(a, async () => {
        const value = read(prefs, a.body);
        await save('prefs', value);
        toast('Ayarlar kaydedildi.');
        done?.(value);
      })(),
  });
  return sh;
}
export function editLimits(key) {
  const { prefs } = model(),
    limits = prefs.limits[key] || {};
  const rows = Object.entries(PERIODS)
    .map(
      ([k, v]) =>
        `<label class="field"><span>${v}</span><input aria-label="${v} Limit" inputmode="decimal" data-limit="${k}" placeholder="Sınır yok" value="${amountInput(limits[k])}"><b>TL</b></label>`,
    )
    .join('');
  const sh = editPrefs(
    key === 'all' ? 'Genel Limitler' : label(prefs, key) + ' Limitleri',
    `<div class="fields">${rows}</div><p>Kullanmayacağın limitleri boş bırak. Hafta pazartesi günü başlar.</p>`,
    (p, el) => {
      const values = {};
      for (const input of $$('[data-limit]', el)) {
        if (!input.value.trim()) continue;
        const k = parseMoney(input.value);
        if (!k) throw Error('Limit için sıfırdan büyük bir tutar yaz.');
        values[input.dataset.limit] = k;
      }
      if (Object.keys(values).length) p.limits[key] = values;
      else delete p.limits[key];
      return p;
    },
  );
  if (prefs.custom[key]) {
    const b = document.createElement('button');
    b.className = 'pill-btn large';
    b.textContent = 'Kategoriyi Düzenle';
    b.onclick = () => {
      sh.close();
      newCategory(null, key);
    };
    $('.form', sh.body).append(b);
  }
}

export function newCategory(done, existing) {
  const id = existing || UID(),
    current = model().prefs.custom[id];
  let glyph = current?.[1] || 'card',
    color = current?.[2] || COLORS[0],
    picked = !!current,
    colored = !!current;
  const sh = editPrefs(
    existing ? 'Kategoriyi Düzenle' : 'Yeni Kategori',
    `
  <div class="cat-name"><span class="tile"></span><input class="single" aria-label="Kategori Adı" placeholder="Kategori Adı" maxlength="20" autocomplete="off" value="${esc(current?.[0] || '')}"></div>
  <p>Bir ad yazdığında uygun bir simge önerilir. Simgeyi ve rengi değiştirebilirsin.</p>
  <div class="symbol-grid">${Object.entries(SYMBOLS)
    .map(
      ([key, [name]]) =>
        `<button type="button" data-symbol="${key}" style="--mark:${COLORS[SYMBOLS[key][3]]}" aria-label="${name}" title="${name}">${icon(key)}</button>`,
    )
    .join('')}</div>
  <div class="color-grid">${COLORS.map((v, i) => `<button type="button" data-swatch="${v}" aria-label="${['Turkuaz', 'Yeşil', 'Mavi', 'Mor', 'Pembe', 'Kırmızı', 'Turuncu', 'Kahverengi', 'Gri'][i]}" style="--dot:${v}">${icon('check')}</button>`).join('')}</div>`,
    (p, el) => {
      const title = $('input', el).value.trim();
      p.custom[id] = [entryTitle(title), glyph, color];
      return p;
    },
    () => done?.(id),
  );
  function paint() {
    const tile = $('.tile', sh.body);
    tile.innerHTML = icon(glyph);
    tile.style.setProperty('--c', color);
    sh.body.style.setProperty('--c', color);
    for (const b of $$('[data-symbol]', sh.body))
      b.setAttribute('aria-pressed', b.dataset.symbol === glyph);
    for (const b of $$('button[data-swatch]', sh.body))
      b.setAttribute('aria-pressed', b.dataset.swatch === color);
  }
  $('input', sh.body).oninput = (e) => {
    if (!picked) glyph = suggestIcon(fold(e.target.value));
    if (!colored) color = COLORS[SYMBOLS[glyph][3]];
    paint();
  };
  sh.body.onclick = (e) => {
    const b = e.target.closest('button[data-symbol],button[data-swatch]');
    if (!b || !sh.body.contains(b)) return;
    if (b.dataset.symbol) {
      glyph = b.dataset.symbol;
      picked = true;
      if (!colored) color = COLORS[SYMBOLS[glyph][3]];
    } else {
      color = b.dataset.swatch;
      colored = true;
    }
    haptic();
    paint();
  };
  paint();
}
export async function removeEntry(entry) {
  if (
    !(await confirmDanger(
      `${entryTitle(entry.title)} · ${money(entry.cents)} kaydını silmek istiyor musun?`,
      'Kaydı Sil',
    ))
  )
    return false;
  await save('remove', entry);
  toast('Kayıt silindi.');
  return true;
}

export function compose({ entry, day, category, dictate = false, onSave, kind = 'expense' } = {}) {
  const stamp = now(),
    initial = entry || {
      date: day || stamp.date,
      time: stamp.time,
      category: category || 'uncategorized',
      title: '',
      cents: null,
    };
  let mode = entry ? (SPECIAL[entry.category] ? entry.category : 'expense') : kind;
  let code = SPECIAL[initial.category] ? 'uncategorized' : initial.category;
  let pickedCategory = false;
  let manual = !!(entry || category),
    fixed = !!(entry || category || kind !== 'expense'),
    dirty = false;
  const payments = structuredClone(initial.payments || []);
  const voice = voiceSupported();
  const remind = initial.reminder || { date: add(stamp.date, 1), time: '10:00' };
  const modes = { expense: 'Harcama', income: 'Gelir', loan: 'Alacak', debt: 'Borç' };
  const personalMode = () => mode === 'loan' || mode === 'debt';
  const reminderRow = (r) =>
    `<div class="temporal alarm-row"><label>${icon('cal')}${picker(r.date)}</label><label>${icon('clock')}${picker(r.time, 'time')}</label><button data-drop-alarm aria-label="Hatırlatmayı Kaldır">${icon('x')}</button></div>`;
  const initialAlarms = remindersOf(initial);
  const sh = sheet({
    title: entry ? 'Kaydı Düzenle' : 'İşlem Ekle',
    full: false,
    left: 'Vazgeç',
    onClose: abortDictation,
    body: `<div class="form editor">
 <div class="seg type-seg" style="--n:4">${Object.entries(modes)
   .map(([key, t]) => `<button data-kind="${key}" ${entry ? 'disabled' : ''}>${t}</button>`)
   .join('')}</div>
 ${
   entry
     ? ''
     : `<div class="speech"><textarea rows="2" maxlength="250" aria-label="İşlem Cümlesi"></textarea>${voice ? `<button class="record" aria-label="Konuş">${icon('mic')}</button>` : ''}</div>
 <div class="feedback" role="status">${voice ? 'Yaz veya mikrofona dokun.' : 'Yaz veya klavyedeki mikrofonu kullan.'}</div>`
 }
 <div class="fields">
 <label class="field amount">${fieldName('wallet', 'Tutar')}<input aria-label="Tutar" inputmode="decimal" enterkeyhint="done" maxlength="16" placeholder="0,00" value="${amountInput(initial.cents)}"><b>TL</b></label>
 <label class="field">${icon('notes', 'entry-label')}<input class="title" maxlength="64" value="${esc(entryTitle(initial.title))}"></label>
 <button class="field category-field"></button>
 <button type="button" class="field category-suggestion" hidden></button>
 </div>
 <div class="sources">${['Maaş', 'Ek İş', 'Prim', 'Kira'].map((x) => `<button class="pill-btn" data-source="${x}">${x}</button>`).join('')}</div>
 <div class="temporal when"><label>${icon('cal')}${picker(initial.date)}</label>
 <label>${icon('clock')}${picker(initial.time, 'time')}</label></div>
 <div class="collections"></div>
 <div class="entry-options"><button data-expand="note" aria-expanded="${!!entry?.note}">${icon('notes')}Not</button>
 <button data-expand="reminder" aria-expanded="${!!entry?.reminder}">${icon('bell')}Hatırlat</button></div>
 <textarea class="single memo" aria-label="Not" rows="2" maxlength="240" placeholder="Hatırlamak istediğin ayrıntıları yaz.">${esc(entry?.note || '')}</textarea>
 <div class="reminder"><div class="alarm-list">${(initialAlarms.length ? initialAlarms : [remind]).map(reminderRow).join('')}</div>
 <button class="pill-btn" data-more-alarm>${icon('plus')} Hatırlatma Ekle</button>
 <p>${connection().paired ? 'Hatırlatmalar İstanbul saatine göre Telegram’a gelir. Eşitleme tamamlandığında uygulamayı kapatabilirsin.' : 'Hatırlatmaların Telegram’a gelmesi için Ayarlar bölümünden bağlantı kur.'}</p></div>
 <button class="big-btn commit">${icon('check')}Kaydet</button>
 ${entry ? '<button class="delete-link">Kaydı Sil</button>' : ''}</div>`,
  });
  const find = (s) => $(s, sh.body);
  const field = find('.speech textarea'),
    mic = find('.record'),
    feedback = find('.feedback'),
    price = find('.amount input'),
    name = find('.title'),
    date = find('.when [data-picker=date]'),
    time = find('.when [data-picker=time]'),
    submit = find('.commit');
  const expanded = (k) => find('[data-expand=' + k + ']').getAttribute('aria-expanded') === 'true';
  function alarms() {
    return $$('.alarm-row', sh.body).map((row) => ({
      date: $('[data-picker=date]', row).value,
      time: $('[data-picker=time]', row).value,
    }));
  }
  find('[data-more-alarm]').onclick = () => {
    const list = alarms();
    if (list.length >= 24) return toast('En fazla 24 hatırlatma ekleyebilirsin.');
    const last = list.at(-1);
    const next = last.date < stamp.date ? remind : { ...last, date: add(last.date, 1) };
    find('.alarm-list').insertAdjacentHTML('beforeend', reminderRow(next));
    find('[data-more-alarm]').scrollIntoView({ block: 'nearest' });
  };
  find('.alarm-list').onclick = (e) => {
    const row = e.target.closest('[data-drop-alarm]')?.closest('.alarm-row');
    if (!row) return;
    row.remove();
    if (!alarms().length) {
      find('.alarm-list').innerHTML = reminderRow(remind);
      find('[data-expand=reminder]').setAttribute('aria-expanded', 'false');
      find('.reminder').hidden = true;
    }
  };
  const left = () => remaining({ cents: parseMoney(price.value) || 0, payments });
  function collections() {
    const box = find('.collections');
    const owing = mode === 'debt';
    box.hidden = !personalMode();
    if (box.hidden) return;
    box.innerHTML = `<p>${owing ? 'Aldığın borç gelir sayılmaz. Geri ödemeler nakit akışına yansır.' : 'Verdiğin borç harcama limitinden düşmez.'}</p>
  ${payments.map((p, i) => `<div class="pay-line"><span>${short(p.date, true)} · ${money(p.cents)}</span><button aria-label="${owing ? 'Ödemeyi Kaldır' : 'Tahsilatı Kaldır'}" data-undo="${i}">${icon('x')}</button></div>`).join('')}
  <div class="pay-line"><strong>${left() === 0 && payments.length ? (owing ? 'Ödendi' : 'Tahsil Edildi') : left() < 0 ? 'Tutarı kontrol et' : 'Kalan · ' + money(left())}</strong><button class="pill-btn" type="button" data-payment ${left() <= 0 ? 'disabled' : ''}>${owing ? 'Ödeme Ekle' : 'Tahsilat Ekle'}</button></div>`;
    if (!left() && payments.length)
      find('[data-expand=reminder]').setAttribute('aria-expanded', 'false');
    find('.reminder').hidden = !expanded('reminder');
  }
  function paintCategory() {
    const suggest = find('.category-suggestion');
    suggest.hidden = true;
    if (
      mode === 'expense' &&
      code === 'uncategorized' &&
      entry?.category === 'uncategorized' &&
      !pickedCategory
    ) {
      const guess = suggestedCategory(name.value, model().prefs);
      if (guess !== 'uncategorized') {
        suggest.hidden = false;
        suggest.innerHTML =
          tile(guess, name.value) +
          '<span>Öneri · ' +
          esc(label(model().prefs, guess)) +
          '</span><b>Uygula</b>';
        suggest.onclick = () => pick(guess);
      }
    }
    const parent = label(model().prefs, code);
    const detail = itemDetail(name.value, code)?.detail;
    const text = detail && parent !== detail ? parent + ' · ' + detail : parent;
    find('.category-field').innerHTML =
      tile(code, name.value) + `<span>${esc(text)}</span>${icon('chevR', 'chev')}`;
  }
  function paint() {
    find('.type-seg').style.setProperty('--i', Object.keys(modes).indexOf(mode));
    for (const b of $$('[data-kind]', sh.body)) b.setAttribute('aria-pressed', b.dataset.kind === mode);
    if (field)
      field.placeholder = {
        expense: 'Migros’ta 245 lira harcadım.',
        income: 'Ek işten 3.000 lira geldi.',
        debt: 'Deniz’den 2.000 lira borç aldım.',
        loan: 'Deniz’e 2.000 lira borç verdim.',
      }[mode];
    name.placeholder = {
      expense: 'İş yeri veya açıklama',
      income: 'Gelir kaynağı',
      loan: 'Kime borç verdin?',
      debt: 'Kimden borç aldın?',
    }[mode];
    name.setAttribute('aria-label', name.placeholder);
    find('.category-field').hidden = mode !== 'expense';
    paintCategory();
    find('.sources').hidden = mode !== 'income';
    find('.memo').hidden = !expanded('note');
    find('.reminder').hidden = !expanded('reminder');
    collections();
  }
  paint();
  for (const b of $$('[data-kind]', sh.body))
    b.onclick = () => {
      if (mode !== b.dataset.kind && payments.length)
        return toast('İşlem türünü değiştirmek için önce ödeme kayıtlarını kaldır.');
      mode = b.dataset.kind;
      fixed = true;
      haptic();
      paint();
    };
  for (const b of $$('[data-source]', sh.body))
    b.onclick = () => {
      name.value = b.dataset.source;
    };
  for (const b of $$('[data-expand]', sh.body))
    b.onclick = () => {
      const k = b.dataset.expand;
      if (k === 'reminder' && personalMode() && payments.length && left() === 0)
        return toast(mode === 'debt' ? 'Bu borcun tamamı ödendi.' : 'Bu alacağın tamamı tahsil edildi.');
      if (k === 'note' && expanded(k) && find('.memo').value.trim()) {
        find('.memo').focus();
        return;
      }
      b.setAttribute('aria-expanded', !expanded(k));
      paint();
      if (expanded(k)) {
        const el = find(k === 'note' ? '.memo' : '.reminder');
        if (k === 'note') el.focus();
        el.scrollIntoView({ block: 'nearest' });
      }
    };
  function pick(k) {
    pickedCategory = true;
    manual = true;
    fixed = true;
    code = k;
    paint();
  }
  find('.category-field').onclick = () => chooseCategory(code, pick);
  name.oninput = () => {
    if (mode !== 'expense') return;
    if (!manual) code = categoryOf(name.value, model().prefs);
    paintCategory();
  };
  price.oninput = () => {
    if (personalMode()) collections();
  };
  find('.collections').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const owing = mode === 'debt';
    if (b.dataset.undo !== undefined) {
      if (
        await confirmDanger(
          owing
            ? 'Bu ödemeyi kayıttan çıkarmak istiyor musun?'
            : 'Bu tahsilatı kayıttan çıkarmak istiyor musun?',
          owing ? 'Ödemeyi Kaldır' : 'Tahsilatı Kaldır',
        )
      ) {
        payments.splice(Number(b.dataset.undo), 1);
        paint();
      }
      return;
    }
    if (!b.hasAttribute('data-payment')) return;
    if (!date.value || date.value > now().date)
      return toast('Önce borcun başlangıç tarihini kontrol et.');
    const pay = sheet({
      title: owing ? 'Ödeme Ekle' : 'Tahsilat Ekle',
      right: 'Ekle',
      full: false,
      body: `<div class="form"><p>${owing ? 'Kalan Borç' : 'Kalan Alacak'} · ${money(left())}</p><div class="fields"><label class="field"><span>Tutar</span><input aria-label="${owing ? 'Ödeme Tutarı' : 'Tahsilat Tutarı'}" inputmode="decimal" value="${amountInput(left())}"><b>TL</b></label><label class="field"><span>Tarih</span>${picker(now().date)}</label></div><p>${owing ? 'Ödemeyi ekledikten sonra borç kaydını kaydet.' : 'Tahsilatı ekledikten sonra alacak kaydını kaydet.'}</p></div>`,
      onRight: () => {
        const cents = parseMoney($('[inputmode=decimal]', pay.body).value),
          d = $('[data-picker=date]', pay.body).value;
        if (!cents || cents > left()) return toast('Tutar kalan bakiyeyi aşamaz.');
        if (!d || d < date.value || d > now().date)
          return toast('Borcun başlangıcı ile bugün arasında bir tarih seç.');
        payments.push({ date: d, cents });
        pay.close();
        paint();
      },
    });
  };
  let billDraft = null;
  const normalSave = submit.innerHTML;
  function preview() {
    billDraft = parseBill(field.value, stamp.date);
    submit.innerHTML = billDraft ? icon('bill') + 'Faturayı İncele' : normalSave;
    if (billDraft) {
      name.value = billDraft.title;
      price.value = '';
      feedback.textContent = billText(billDraft) + ' · ' + billDraft.time;
      return;
    }
    const result = parseExpense(field.value, model().prefs, stamp, initial.date);
    const oldMode = mode,
      oldCode = code;
    name.value = result.title;
    price.value = amountInput(result.cents);
    if (!fixed) mode = SPECIAL[result.category] ? result.category : 'expense';
    if (!manual && !SPECIAL[result.category]) code = result.category;
    if (!dirty && date.value !== result.date) {
      date.value = result.date;
      updatePicker(date);
    }
    if (oldMode !== mode || oldCode !== code) paint();
    else if (personalMode()) collections();
    else if (mode === 'expense') paintCategory();
    if (!listening())
      feedback.textContent = result.cents
        ? mode === 'expense' && code === 'uncategorized'
          ? 'İstersen kaydetmeden önce bir kategori seçebilirsin.'
          : 'Bilgileri kontrol edip kaydet.'
        : 'Tek bir tutar söyle veya tutarı aşağıya yaz.';
  }
  date.oninput = () => {
    dirty = true;
  };
  if (field) field.oninput = preview;
  let allowAuto = false;
  sh.body.addEventListener('input', () => {
    allowAuto = false;
  });
  if (mic)
    mic.onclick = () => {
      if (listening()) {
        stopDictation();
        return;
      }
      document.activeElement?.blur();
      haptic();
      allowAuto =
        mode === 'expense' &&
        !manual &&
        !fixed &&
        !dirty &&
        !field.value &&
        !price.value &&
        !name.value &&
        !expanded('note') &&
        !expanded('reminder') &&
        time.value === stamp.time;
      let warning = '';
      startDictation({
        onText: (text, finished, final) => {
          if (sh.closed || !text) return;
          field.value = text;
          preview();
          if (
            !finished ||
            !final ||
            !allowAuto ||
            billDraft ||
            mode !== 'expense' ||
            manual ||
            fixed ||
            expanded('note') ||
            expanded('reminder') ||
            document.hidden
          )
            return;
          allowAuto = false;
          try {
            const e = spokenExpense(text, { ...model().prefs, siriAuto: true }, stamp, initial.date);
            name.value = e.title;
            price.value = amountInput(e.cents);
            code = e.category;
            date.value = e.date;
            time.value = e.time;
            if (e.note) find('.memo').value = e.note;
            paintCategory();
            updatePicker(date);
            updatePicker(time);
            commitEntry();
          } catch (error) {
            warning = error instanceof SpokenError ? error.message : 'Bilgileri kontrol edip kaydet.';
          }
        },
        onState: (state, msg) => {
          const busy = ['listening', 'starting'].includes(state);
          mic.classList.toggle('on', busy);
          mic.setAttribute('aria-label', busy ? 'Durdur' : 'Konuş');
          mic.innerHTML = icon(busy ? 'stop' : 'mic');
          submit.disabled = busy;
          feedback.textContent =
            state === 'error'
              ? msg
              : busy
                ? allowAuto
                  ? 'Dinliyorum. Tutarı net olan harcamanı kaydedeceğim.'
                  : 'Dinliyorum…'
                : warning ||
                  (field.value ? 'Bilgileri kontrol edip kaydet.' : 'Yaz veya mikrofona dokun.');
        },
      });
    };
  submit.onclick = () => {
    if (billDraft) {
      return openBill({ draft: billDraft, onSaved: () => sh.close() });
    }
    return commitEntry();
  };
  const commitEntry = persist(sh, async () => {
    const cents = parseMoney(price.value);
    if (!cents) {
      price.focus();
      throw Error('Tutarı kontrol et. Örneğin 245,50 yazabilirsin.');
    }
    if (!name.value.trim()) {
      name.focus();
      throw Error(name.placeholder + ' alanını doldur.');
    }
    const selectedAlarms = expanded('reminder') ? alarms() : [];
    for (const a of selectedAlarms) {
      if (!a.date || !a.time) throw Error('Hatırlatma tarihini ve saatini seç.');
      if (
        !initialAlarms.some((r) => r.date === a.date && r.time === a.time) &&
        localTime(a.date, a.time) <= Date.now()
      )
        throw Error('Hatırlatma için ileri bir saat seç.');
    }
    const item = {
      ...initial,
      title: name.value.trim(),
      learn: pickedCategory,
      cents,
      date: date.value,
      time: time.value,
      category: mode === 'expense' ? code : mode,
      payments,
      note: find('.memo').value,
      reminder: selectedAlarms[0] || null,
      moreReminders: selectedAlarms.slice(1),
    };
    await save(entry ? 'edit' : 'add', item);
    onSave?.(item);
    toast(modes[mode] + (entry ? ' güncellendi.' : ' kaydedildi.'));
  });
  if (dictate && mic) mic.click();
  if (entry)
    find('.delete-link').onclick = async () => {
      try {
        if (await removeEntry(entry)) sh.close();
      } catch (e) {
        toast(e.message);
      }
    };
}
