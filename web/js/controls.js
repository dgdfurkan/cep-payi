import { $, $$, esc, haptic, sheet, toast, topSheet } from './ui.js';
import { icon } from './icons.js';
import { now, short, monthAt, validDate } from './domain.js';

const glyphs = {
  market: 'exchange',
  metal: 'bullion',
  currency: 'currency',
  direction: 'repeat',
  buy: 'income',
  sell: 'arrow',
  profit: 'invest',
  loss: 'plotline',
  missing: 'clock',
  closed: 'check',
  open: 'wallet',
  performance: 'invest',
  period: 'calendarRange',
  scope: 'tag',
  format: 'report',
  mode: 'repeat',
  report: 'report',
  month: 'cal',
  group: 'widget',
  sort: 'sortDesc',
  day: 'sun',
  week: 'calendarRange',
  payday: 'wallet',
  calendar: 'cal',
  brief: 'notes',
  table: 'table',
  chart: 'plotcolumn',
  both: 'report',
  all: 'widget',
  days: 'cal',
  interval: 'repeat',
  monthly: 'cal',
  once: 'clock',
  previousWeek: 'calendarRange',
  previousMonth: 'cal',
  last7: 'calendarRange',
  last30: 'calendarRange',
  custom: 'sliders',
  pdf: 'report',
  category: 'tag',
  merchant: 'shop',
  time: 'clock',
  recent: 'sortDesc',
  oldest: 'sortAsc',
  high: 'sortDesc',
  low: 'sortAsc',
  name: 'shop',
};
export const fieldName = (symbol, text) =>
  `<span class="field-label"><i>${icon(symbol)}</i>${esc(text)}</span>`;

// Bir menünün verisi onu açan düğmededir. Ekran yeniden çizildiğinde eski seçimler kalmaz.
export function choice(key, name, choices, value, { compact = false, icons = {} } = {}) {
  const rows = Object.entries(choices).map(([id, text]) => [
    id,
    text,
    icons[id] || glyphs[id] || glyphs[key],
  ]);
  const current = rows.find((row) => row[0] === value) || rows[0];
  const label = esc(name + ' · ' + current[1]);
  return `<button type="button" data-select="${key}" data-menu="${esc(JSON.stringify(rows))}" data-caption="${esc(name)}"
   class="${compact ? 'menu-chip' : 'field menu-field'}" value="${esc(current[0])}" aria-haspopup="dialog" aria-expanded="false" aria-label="${label}">
   ${compact ? icon(current[2], 'menu-icon') : fieldName(glyphs[key], name)}
   <span class="menu-value">${esc(current[1])}</span>${icon('chevD', 'menu-caret')}</button>`;
}

function publish(button) {
  for (const name of ['input', 'change']) button.dispatchEvent(new Event(name, { bubbles: true }));
}
function focusAfter(button) {
  button.setAttribute('aria-expanded', 'false');
  if (button.isConnected) button.focus({ preventScroll: true });
}
function menu(button) {
  const rows = JSON.parse(button.dataset.menu);
  const name = button.dataset.caption;
  const sh = sheet({
    title: name,
    full: false,
    left: 'Vazgeç',
    cls: 'choice-sheet',
    body: `<div class="option-list" role="radiogroup" aria-label="${esc(name)}">${rows
      .map(
        ([id, text, symbol]) =>
          `<button type="button" role="radio" data-option="${esc(id)}" aria-checked="${id === button.value}" tabindex="${id === button.value ? 0 : -1}">
     <i>${icon(symbol)}</i><span>${esc(text)}</span>${icon('check', 'option-tick')}</button>`,
      )
      .join('')}</div>`,
    onClose: () => focusAfter(button),
  });
  const items = $$('[data-option]', sh.body);
  const current = $('[aria-checked=true]', sh.body);
  current?.focus({ preventScroll: true });
  if (current) sh.body.scrollTop = Math.max(0, current.offsetTop - sh.body.offsetHeight / 2);
  sh.body.onkeydown = (e) => {
    const at = items.indexOf(e.target),
      last = items.length - 1;
    const dest = {
      ArrowUp: at ? at - 1 : last,
      ArrowDown: at === last ? 0 : at + 1,
      Home: 0,
      End: last,
    }[e.key];
    if (dest != null) {
      e.preventDefault();
      items[dest].focus();
    }
  };
  sh.body.onclick = (e) => {
    const option = e.target.closest('[data-option]');
    if (!option || sh.closed) return;
    const [key, label, symbol] = rows[items.indexOf(option)];
    button.value = key;
    $('.menu-value', button).textContent = label;
    const glyph = $('.menu-icon', button);
    if (glyph) glyph.outerHTML = icon(symbol, 'menu-icon');
    button.setAttribute('aria-label', name + ' · ' + label);
    haptic();
    sh.close();
    publish(button);
  };
}
const pad = (n) => String(n).padStart(2, '0');
const nice = (type, value) => (type === 'date' ? short(value, true) : value);
export function picker(value, type = 'date') {
  return `<button type="button" class="picker" aria-haspopup="dialog" aria-expanded="false" data-picker="${type}" value="${esc(value)}">${esc(nice(type, value))}${icon('chevD', 'menu-caret')}</button>`;
}
export function updatePicker(button) {
  button.firstChild.nodeValue = nice(button.dataset.picker, button.value);
}
function setValue(button, value) {
  button.value = value;
  updatePicker(button);
  publish(button);
}

const months = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];
export function calendar(
  value,
  done,
  min = '2000-01-01',
  max = '2099-12-31',
  title = 'Tarihe Git',
  onClose,
) {
  const today = now().date;
  let active = value.slice(0, 7) + '-01',
    mode = 'days';
  const sh = sheet({ title, full: false, cls: 'choice-sheet', body: '', onClose });
  const inBounds = (date) => validDate(date) && date >= min && date <= max;
  const canView = (d) => d.slice(0, 7) >= min.slice(0, 7) && d.slice(0, 7) <= max.slice(0, 7);
  function paint() {
    const y = Number(active.slice(0, 4)),
      month = Number(active.slice(5, 7)) - 1;
    const byYear = mode === 'months',
      delta = byYear ? 12 : 1;
    const enabled = (dir) =>
      byYear
        ? y + dir >= +min.slice(0, 4) && y + dir <= +max.slice(0, 4)
        : canView(monthAt(active, dir));
    const arrow = (dir) =>
      `<button class="round" data-step="${dir * delta}" ${enabled(dir) ? '' : 'disabled'} aria-label="${dir < 0 ? 'Önceki' : 'Sonraki'} ${byYear ? 'Yıl' : 'Ay'}">${icon(dir < 0 ? 'chevL' : 'chevR')}</button>`;
    const weekday = (new Date(active + 'T12:00Z').getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
    sh.body.innerHTML = `<div class="date-panel">
    <div class="date-top">${arrow(-1)}<button data-view>${byYear ? y : months[month] + ' ' + y}${icon('chevD')}</button>${arrow(1)}</div>
    ${
      byYear
        ? `<div class="months-grid">${months
            .map((name, i) => {
              const d = y + '-' + pad(i + 1) + '-01';
              return `<button data-month="${d}" ${canView(d) ? '' : 'disabled'} aria-pressed="${active === d}">${name}</button>`;
            })
            .join('')}</div>`
        : `<div class="date-grid">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((s) => `<span>${s}</span>`).join('')}
    ${Array.from({ length: count }, (_, i) => {
      const d = active.slice(0, 8) + pad(i + 1);
      return `<button data-date="${d}" aria-label="${short(d, true)}" aria-pressed="${value === d}" ${i === 0 ? 'style="grid-column:' + (weekday + 1) + '"' : ''} ${inBounds(d) ? '' : 'disabled'} ${today === d ? 'aria-current="date"' : ''}>${i + 1}</button>`;
    }).join('')}</div>`
    }
    ${inBounds(today) ? `<button class="pill-btn large" data-date="${today}">Bugün</button>` : ''}</div>`;
  }
  sh.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled || sh.closed) return;
    haptic();
    if (b.dataset.date) {
      sh.close();
      done(b.dataset.date);
      return;
    }
    if (b.dataset.step) active = monthAt(active, Number(b.dataset.step));
    if (b.dataset.month) {
      active = b.dataset.month;
      mode = 'days';
    }
    if (b.hasAttribute('data-view')) mode = mode === 'days' ? 'months' : 'days';
    paint();
  };
  paint();
}
function chooseTime(button) {
  const parts = button.value.split(':');
  const sh = sheet({
    title: 'Saat Seç',
    right: 'Tamam',
    full: false,
    cls: 'choice-sheet',
    onClose: () => focusAfter(button),
    body: `<div class="time-panel"><div class="time-fields">
 ${['Saat', 'Dakika']
   .map(
     (name, i) => `<div class="time-part">
 <button data-spin="1" aria-label="${name} Artır">${icon('plus')}</button>
 <input inputmode="numeric" maxlength="2" aria-label="${name}" value="${parts[i]}" autocomplete="off">
 <button data-spin="-1" aria-label="${name} Azalt">${icon('minus')}</button></div>`,
   )
   .join('<b>:</b>')}</div>
 <div class="minute-chips">${['00', '15', '30', '45'].map((v) => `<button data-minute="${v}">:${v}</button>`).join('')}</div>
 <button class="pill-btn large" data-now>Şimdiki Saat</button></div>`,
    onRight: () => {
      const values = fields.map((f) => f.value);
      if (values.some((v, i) => !/^\d{1,2}$/.test(v) || Number(v) >= (i ? 60 : 24)))
        return toast('Saat 00 ile 23, dakika 00 ile 59 arasında olmalı.');
      sh.close();
      setValue(button, values.map(pad).join(':'));
    },
  });
  const fields = $$('input', sh.body);
  fields.forEach((f) => (f.onfocus = () => f.select()));
  sh.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    haptic();
    if (b.dataset.spin) {
      const input = $('input', b.parentElement),
        n = fields.indexOf(input) ? 60 : 24;
      input.value = pad(((Number(input.value) || 0) + Number(b.dataset.spin) + n) % n);
    }
    if (b.dataset.minute) fields[1].value = b.dataset.minute;
    if (b.hasAttribute('data-now'))
      now()
        .time.split(':')
        .forEach((v, i) => (fields[i].value = v));
  };
}
globalThis.document?.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !topSheet()?.el.classList.contains('choice-sheet')) return;
  e.preventDefault();
  topSheet().close();
});
globalThis.document?.addEventListener(
  'click',
  (e) => {
    const b = e.target.closest('button[data-menu],button[data-picker]');
    if (!b || b.disabled || b.getAttribute('aria-expanded') === 'true') return;
    e.preventDefault();
    e.stopPropagation();
    document.activeElement?.blur();
    haptic();
    b.setAttribute('aria-expanded', 'true');
    if (b.dataset.menu) menu(b);
    else if (b.dataset.picker === 'date')
      calendar(
        b.value,
        (v) => setValue(b, v),
        b.min,
        b.max,
        'Tarih Seç',
        () => focusAfter(b),
      );
    else chooseTime(b);
  },
  true,
);
