import { $, $$, sheet, toast, esc, confirmDanger, haptic } from './ui.js';
import { icon } from './icons.js';
import { abortDictation, startDictation, stopDictation, listening, voiceSupported } from './voice.js';
import { parseExpense, categoryOf } from './parse.js';
import { amountInput, parseMoney, cats, UID, label, PERIODS, now, money, short } from './domain.js';
import { model, save } from './store.js';

export function tile(code) {
  const [, glyph, color] = cats(model().prefs)[code] || ['Genel', 'card', '#008568'];
  return `<span class="tile" style="--c:${color}">${icon(glyph)}</span>`;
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
    title: 'Kategori seç',
    left: 'Kapat',
    full: false,
    body: `<div class="cat-grid">${categories(current, all)}</div>`,
  });
  sh.body.onclick = (e) => {
    const b = e.target.closest('[data-key]');
    if (b) {
      haptic();
      sh.close();
      callback(b.dataset.key);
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
export function picker(value, type = 'date') {
  const date = type === 'date';
  return `<span class="picker"><span aria-hidden="true">${date ? short(value, true) : value}</span><input aria-label="${date ? 'Tarih' : 'Saat'}" type="${type}" required ${date ? 'min="2000-01-01" max="2099-12-31"' : ''} value="${value}"></span>`;
}
function updatePicker(input) {
  if (!input.closest('.picker')) return;
  input.previousElementSibling.textContent = !input.value
    ? 'Seç'
    : input.type === 'date'
      ? short(input.value, true)
      : input.value;
}
document.addEventListener('input', (e) => updatePicker(e.target));
document.addEventListener('click', (e) => {
  const input = e.target;
  if (input.matches('.picker input') && input.showPicker)
    try {
      input.showPicker();
    } catch {}
});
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
        `<label class="field"><span>${v}</span><input aria-label="${v} limit" inputmode="decimal" data-limit="${k}" placeholder="Sınır yok" value="${amountInput(limits[k])}"><b>TL</b></label>`,
    )
    .join('');
  editPrefs(
    key === 'all' ? 'Genel limitler' : label(prefs, key) + ' limitleri',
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
}
export function newCategory(done) {
  let id = UID();
  editPrefs(
    'Yeni kategori',
    '<input class="single" aria-label="Kategori adı" placeholder="Kategori adı" maxlength="20" autocomplete="off">',
    (p, el) => {
      const title = $('input', el).value.trim();
      p.custom[id] = [title.charAt(0).toLocaleUpperCase('tr') + title.slice(1)];
      return p;
    },
    () => done?.(id),
  );
}
export function calendar(date, done) {
  const sh = sheet({
    title: 'Tarihe git',
    full: false,
    right: 'Göster',
    body: `<div class="form"><label class="field">${icon('cal')}${picker(date)}</label></div>`,
    onRight: () => {
      const field = $('input', sh.body);
      if (field.value && field.checkValidity()) {
        done(field.value);
        sh.close();
      } else toast('Geçerli bir tarih seç.');
    },
  });
}
export async function removeEntry(entry) {
  if (
    !(await confirmDanger(
      `${entry.title} · ${money(entry.cents)} kaydını silmek istiyor musun?`,
      'Kaydı sil',
    ))
  )
    return false;
  await save('remove', entry);
  toast('Harcama silindi.');
  return true;
}
export function compose({ entry, day, category, dictate = false, onSave } = {}) {
  const stamp = now(),
    initial = entry || {
      date: day || stamp.date,
      time: stamp.time,
      category: category || 'diger',
      title: '',
      cents: null,
    };
  let code = initial.category,
    manual = Boolean(entry || category),
    dirty = false;
  const voice = voiceSupported();
  const sh = sheet({
    title: entry ? 'Harcamayı düzenle' : 'Harcama ekle',
    full: false,
    left: 'Vazgeç',
    onClose: abortDictation,
    body: `<div class="form editor">
 ${
   entry
     ? ''
     : `<div class="speech"><textarea rows="2" maxlength="250" aria-label="Harcama cümlesi" placeholder="Migros’ta 245 lira harcadım."></textarea>${voice ? `<button class="record" aria-label="Konuş">${icon('mic')}</button>` : ''}</div>
 <div class="feedback" role="status">${voice ? 'Yaz veya mikrofona dokun.' : 'Yaz veya klavyedeki mikrofonu kullan.'}</div>`
 }
 <div class="fields">
 <label class="field amount"><span>Tutar</span><input aria-label="Tutar" inputmode="decimal" enterkeyhint="done" maxlength="16" placeholder="0,00" value="${amountInput(initial.cents)}"><b>TL</b></label>
 <label class="field"><input class="title" maxlength="64" aria-label="İş yeri veya açıklama" placeholder="İş yeri veya açıklama" value="${esc(initial.title)}"></label>
 <button class="field category-field"></button>
 </div>
 <div class="temporal"><label>${icon('cal')}${picker(initial.date)}</label>
 <label>${icon('clock')}${picker(initial.time, 'time')}</label></div>
 <button class="big-btn commit">${icon('check')}Kaydet</button>
 ${entry ? '<button class="delete-link">Harcamayı sil</button>' : ''}
 </div>`,
  });
  const $e = (s) => $(s, sh.body);
  const field = $e('textarea'),
    mic = $e('.record'),
    feedback = $e('.feedback'),
    price = $e('.amount input'),
    name = $e('.title'),
    date = $e('[type=date]'),
    time = $e('[type=time]'),
    submit = $e('.commit');
  const paint = () => {
    $e('.category-field').innerHTML =
      tile(code) + `<span>${esc(label(model().prefs, code))}</span>${icon('chevR', 'chev')}`;
  };
  paint();
  $e('.category-field').onclick = () =>
    chooseCategory(code, (k) => {
      manual = true;
      code = k;
      paint();
    });
  name.oninput = () => {
    if (!manual) {
      code = categoryOf(name.value, model().prefs);
      paint();
    }
  };
  function preview() {
    const result = parseExpense(field.value, model().prefs, stamp, initial.date);
    name.value = result.title;
    price.value = amountInput(result.cents);
    if (!manual) code = result.category;
    if (!dirty) {
      date.value = result.date;
      updatePicker(date);
    }
    paint();
    if (!listening())
      feedback.textContent = result.cents
        ? 'Bilgileri kontrol edip kaydet.'
        : 'Tek bir tutar söyle veya tutarı aşağıya yaz.';
  }
  date.oninput = () => {
    dirty = true;
  };
  if (field) field.oninput = preview;
  if (mic)
    mic.onclick = () => {
      if (listening()) {
        stopDictation();
        return;
      }
      document.activeElement?.blur();
      haptic();
      startDictation({
        onText: (text) => {
          if (!sh.closed && text) {
            field.value = text;
            preview();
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
                ? 'Dinliyorum…'
                : field.value
                  ? 'Bilgileri kontrol edip kaydet.'
                  : 'Yaz veya mikrofona dokun.';
        },
      });
    };
  if (dictate && mic) mic.click();
  submit.onclick = persist(sh, async () => {
    const cents = parseMoney(price.value);
    if (!cents) {
      price.focus();
      throw Error('Tutarı kontrol et. Örneğin 245,50 yazabilirsin.');
    }
    if (!name.value.trim()) {
      name.focus();
      throw Error('İş yeri veya açıklama yaz.');
    }
    const item = {
      ...initial,
      title: name.value.trim(),
      cents,
      date: date.value,
      time: time.value,
      category: code,
    };
    await save(entry ? 'edit' : 'add', item);
    onSave?.(item);
    toast(entry ? 'Harcama güncellendi.' : 'Harcama kaydedildi.');
  });
  if (entry)
    $e('.delete-link').onclick = async () => {
      try {
        if (await removeEntry(entry)) sh.close();
      } catch (e) {
        toast(e.message);
      }
    };
}
