import {
  entryTitle,
  add,
  cats,
  dayName,
  expense,
  income,
  label,
  personal,
  debt,
  money,
  now,
  short,
  sum,
} from './domain.js';
import { esc, sheet, $ } from './ui.js';
import { tile } from './forms.js';
import { icon } from './icons.js';

const compact = (n) => {
  const lira = n / 100;
  if (lira < 1) return '<1';
  if (lira < 1000) return Math.floor(lira).toString();
  return new Intl.NumberFormat('tr-TR', {
    notation: 'compact',
    maximumFractionDigits: lira < 10000 ? 1 : 0,
  })
    .format(lira)
    .replace(/\s/g, '');
};
const windows = ['Gece', 'Sabah', 'Öğle', 'Akşam'];
const slot = (e) => Math.floor(Number(e.time.slice(0, 2)) / 6);
const upper = (s) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
function grouped(rows, palette) {
  const by = new Map();
  for (const e of rows) if (expense(e)) by.set(e.category, (by.get(e.category) || 0) + e.cents);
  return [...by]
    .sort((a, b) => b[1] - a[1])
    .map(([k, total]) => ({
      total,
      color: palette[k]?.[2] || 'var(--pc)',
      name: palette[k]?.[0] || 'Diğer',
    }));
}
function track(g, base) {
  return `<span class="sp-track"><i style="width:${base ? (g.total / base) * 100 : 0}%">${g.parts.map((c) => `<b style="background:${c.color};flex:${c.total}"></b>`).join('')}</i></span>`;
}
export function spendingDays(rows, { from, to }, prefs) {
  const palette = cats(prefs),
    days = new Map();
  for (let d = from; d <= to; d = add(d, 1)) days.set(d, []);
  for (const e of rows) days.get(e.date)?.push(e);
  return [...days].map(([date, items]) => ({
    date,
    items,
    total: sum(items.filter(expense)),
    parts: grouped(items, palette),
  }));
}
function attribute(g) {
  return `data-act="spending-day" data-id="${g.date}" aria-label="${short(g.date, true)} · ${money(g.total)} · ${g.items.length} işlem"`;
}
export function spending({ rows, period, from, to, selected, prefs }) {
  const days = spendingDays(rows, { from, to }, prefs),
    today = now().date;
  const peak = Math.max(...days.map((g) => g.total), 1);
  if (period === 'day') {
    const expenses = rows.filter(expense),
      palette = cats(prefs);
    if (!expenses.length) return '';
    const groups = windows.map((name, i) => {
      const items = expenses.filter((e) => slot(e) === i);
      return { name, total: sum(items), parts: grouped(items, palette) };
    });
    const max = Math.max(...groups.map((g) => g.total), 1);
    return `<section class="sp-card sp-hours">
   <div class="sp-head"><h3>${icon('clock')}Günlük Dağılım</h3><button data-act="spending-day" data-id="${from}">Gün Özeti${icon('chevR')}</button></div>
   <div class="sp-slots">${groups
     .map(
       (
         g,
         i,
       ) => `<button data-act="spending-slot" data-id="${i}" ${g.total ? '' : 'disabled'} aria-label="${g.name} · ${money(g.total)}">
     <strong>${g.total ? (g.total < 100000 ? money(g.total).replace(',00 TL', ' TL') : esc(compact(g.total)) + ' TL') : '0 TL'}</strong>${track(g, max)}<span>${g.name}</span>
   </button>`,
     )
     .join('')}</div></section>`;
  }
  if (period === 'week') {
    return `<section class="sp-card sp-week"><div class="sp-head"><h3>${icon('calendarRange')}Haftalık Dağılım</h3><small>${days.filter((g) => g.total).length} Harcama Günü</small></div>
   ${days
     .map(
       (g) => `<button class="sp-weekday ${g.date === today ? 'current' : ''}" ${attribute(g)}>
      <b>${Number(g.date.slice(-2))}</b><span><span>${dayName(g.date)}${g.date === today ? '<em>Bugün</em>' : ''}</span>${track(g, peak)}</span>
      <strong>${g.total ? money(g.total) : g.items.length ? g.items.length + ' işlem' : 'Harcama Yok'}</strong>${icon('chevR')}</button>`,
     )
     .join('')}
   </section>`;
  }
  const start = add(from, -((new Date(from + 'T12:00Z').getUTCDay() + 6) % 7));
  const end = add(to, (7 - new Date(to + 'T12:00Z').getUTCDay()) % 7);
  const map = new Map(days.map((g) => [g.date, g]));
  const month = (d) =>
    upper(new Date(d + 'T12:00Z').toLocaleDateString('tr-TR', { month: 'long', timeZone: 'UTC' }));
  const title =
    from.slice(0, 7) === to.slice(0, 7)
      ? month(from) + ' ' + from.slice(0, 4)
      : month(from) + ' / ' + month(to);
  const weekdays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const cells = [];
  for (let d = start; d <= end; d = add(d, 1)) {
    const g = map.get(d),
      n = Number(d.slice(-2));
    if (!g) {
      cells.push(`<span class="sp-out">${n}</span>`);
      continue;
    }
    const boundary = n === 1 && d !== from;
    cells.push(`<button class="sp-date ${d === selected ? 'chosen' : ''} ${d === today ? 'current' : ''}" ${attribute(g)} aria-pressed="${d === selected}">
     <b style="--level:${Math.round((g.total / peak) * 19)}%">${boundary ? '1 ' + month(d).slice(0, 3) : n}</b>
     <span class="sp-dots">${
       g.parts
         .slice(0, 3)
         .map((c) => `<i style="background:${c.color}"></i>`)
         .join('') || (g.items.length ? '<i></i>' : '')
     }</span>
     <small>${g.total ? esc(compact(g.total)) : ''}</small></button>`);
  }
  return `<section class="sp-card sp-month">
   <div class="sp-head"><h3>${icon('cal')}${title}</h3><small>Harcama · TL</small></div>
   <div class="sp-grid">${weekdays.map((d) => `<strong>${d}</strong>`).join('')}${cells.join('')}</div>
   <div class="sp-foot">${icon('dot')}Tutarlar kısaltılmıştır. Ayrıntı için güne dokun.</div>
 </section>`;
}
export function spendingPopup({ date, rows, prefs, part, edit, create }) {
  const items = rows
    .filter((e) => e.date === date && (part == null || (expense(e) && slot(e) === part)))
    .sort((a, b) => a.time.localeCompare(b.time));
  const out = items.filter(expense),
    total = sum(out),
    parts = grouped(out, cats(prefs));
  const sh = sheet({
    title: short(date, true),
    full: false,
    cls: 'sp-sheet',
    left: 'Kapat',
    right: create ? 'Ekle' : '',
    onRight: () => {
      sh.close();
      create(date);
    },
    body: `<div class="sp-popup">
  <div class="sp-head"><h3>${part == null ? dayName(date) : windows[part]}</h3><small>${items.length} İşlem</small></div>
  <div class="sp-total">${money(total)}<span>Toplam Harcama</span></div>
  ${total ? track({ total, parts }, total) : ''}
  <div class="sp-items">${items.map((e) => `<button data-open-entry="${e.id}">${tile(e.category, e.title)}<span>${esc(entryTitle(e.title))}<small>${e.time} · ${esc(label(prefs, e.category))}</small></span><b class="${income(e) ? 'positive' : personal(e) ? 'credit' : ''}">${income(e) || debt(e) ? '+' : ''}${money(e.cents)}</b>${icon('chevR')}</button>`).join('') || '<p>Bu gün için gösterilecek işlem yok.</p>'}</div>
 </div>`,
  });
  $('.sp-items', sh.body).onclick = (e) => {
    const b = e.target.closest('[data-open-entry]');
    if (b) {
      sh.close();
      edit(b.dataset.openEntry);
    }
  };
}
