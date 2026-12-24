import {
  expense,
  income,
  cashflow,
  select,
  sum,
  cats,
  range,
  span,
  money,
  short,
  monthAt,
  add,
  balance,
  SPECIAL,
} from './domain.js';
import { BILL_TYPES, periodName } from './bills.js';
import { icon } from './icons.js';
import { esc, sheet, haptic } from './ui.js';
import { scenario } from './scenario.js';

const pct = (n, total) =>
  '%' +
  (total ? (n * 100) / total : 0).toLocaleString('tr-TR', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
const symbol = (name, color) => `<i class="mr-icon" style="--ink:${color}">${icon(name)}</i>`;
const item = (glyph, color, name, hint, amount) =>
  `<div class="mr-item">${symbol(glyph, color)}<div><b>${esc(name)}</b><small>${esc(hint)}</small></div><strong>${esc(amount)}</strong></div>`;

export function monthlyData(state, day) {
  const prefs = state.prefs,
    ledger = select(state, day, 'month', 'ledger'),
    scope = range(prefs, day, 'month'),
    flow = cashflow(state, day, 'month'),
    entries = ledger.filter(expense),
    revenue = ledger.filter(income);
  const groups = Object.entries(cats(prefs))
    .map(([key, [name, glyph, color]]) => {
      const rows = entries.filter((e) => e.category === key);
      return { key, name, glyph, color, rows, cents: sum(rows), limit: prefs.limits[key]?.month };
    })
    .filter((g) => g.rows.length)
    .sort((a, b) => b.cents - a.cents);
  const paid = (state.bills || [])
    .flatMap((b) =>
      Object.entries(b.periods)
        .filter(([, p]) => p.status === 'done' && p.paidOn >= scope.from && p.paidOn <= scope.to)
        .map(([key, p]) => ({ ...p, key, b })),
    )
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn));
  const billed = new Set(paid.map((p) => p.entry).filter(Boolean));
  const fixed = sum(entries.filter((e) => billed.has(e.id)));
  const days = [];
  for (let d = scope.from; d <= scope.to; d = add(d, 1)) {
    const rows = entries.filter((e) => e.date === d);
    days.push({ date: d, rows, cents: sum(rows), bills: sum(rows.filter((e) => billed.has(e.id))) });
  }
  const title =
    scope.from.endsWith('-01') && scope.to === add(monthAt(scope.from, 1), -1)
      ? periodName(scope.from) + ' ' + scope.from.slice(0, 4)
      : span(scope);
  return {
    scope,
    day,
    title,
    flow,
    entries,
    revenue,
    ledger,
    groups,
    days,
    paid,
    fixed,
    limit: prefs.limits.all?.month,
    types: cats(prefs),
  };
}
export const monthlyLink = () =>
  `<div class="mr-link"><button data-act="monthly">${icon('report')}Aylık Rapor</button><button data-act="monthly" data-id="demo">${icon('plotcolumn')}Örnek Ay</button></div>`;

export function ring(r) {
  let offset = 0;
  const circles = r.groups
    .map((g) => {
      const share = (g.cents / r.flow.spent) * 100,
        gap = Math.min(share * 0.1, 0.5);
      const circle = `<circle cx="60" cy="60" r="48" pathLength="100" stroke="${g.color}" stroke-dasharray="${share - gap} ${100 - share + gap}" stroke-dashoffset="${-offset}"><title>${esc(g.name)} · ${pct(g.cents, r.flow.spent)}</title></circle>`;
      offset += share;
      return circle;
    })
    .join('');
  return `<div class="mr-ring"><svg viewBox="0 0 120 120" aria-label="Kategorilerin harcamadaki payı" role="img"><g transform="rotate(-90 60 60)" fill="none" stroke-width="17">${circles}</g></svg><span><b>${r.entries.length}</b>İşlem</span></div>`;
}

export function dailyGraph(r) {
  const max = Math.max(1, ...r.days.map((x) => x.cents));
  return `<div class="mr-bars">${r.days
    .map(
      (
        d,
        i,
      ) => `<button data-daily="${i}" aria-label="${short(d.date)} · ${money(d.cents)}" title="${short(d.date)} · ${money(d.cents)}">
   <span><i style="height:${(100 * (d.cents - d.bills)) / max}%"></i><b style="height:${(100 * d.bills) / max}%"></b></span><small>${i % 5 === 0 ? +d.date.slice(-2) : ''}</small></button>`,
    )
    .join('')}</div>
 <div class="mr-key"><span>Fatura Ödemeleri</span><span>Diğer Harcamalar</span></div>`;
}
export const billRows = (r) =>
  r.paid
    .map((p) => {
      const type = BILL_TYPES[p.b.type];
      return item(
        type.glyph,
        type.color,
        p.b.title,
        short(p.paidOn) +
          ' · ' +
          periodName(p.key) +
          ' dönemi' +
          (!p.tracked ? ' · Toplama dâhil değil' : ''),
        p.cents ? money(p.cents) : 'Tutar yok',
      );
    })
    .join('');
const entryRow = (r, e) => {
  const [name, glyph, color] = SPECIAL[e.category] || r.types[e.category];
  return item(glyph, color, e.title, short(e.date) + ' · ' + name, money(e.cents));
};
function content(r, demo) {
  const { title, flow: f, entries, groups, fixed, paid, limit } = r,
    top = groups[0],
    peak = r.days.reduce((a, b) => (a.cents >= b.cents ? a : b));
  return `<div class="form mr">
 ${demo ? '<div class="mr-demo">' + icon('shield') + 'Örnek veriler hesabına kaydedilmez.</div>' : ''}
 <div class="mr-month">${!demo ? '<button data-shift="-1" aria-label="Önceki Ay">' + icon('chevL') + '</button>' : ''}<strong>${title}</strong>${!demo ? '<button data-shift="1" aria-label="Sonraki Ay">' + icon('chevR') + '</button>' : ''}</div>
 <section class="mr-hero"><div>Toplam Harcama</div><strong>${money(f.spent)}</strong><div class="mr-flow"><div>Toplam Gelir<b>${money(f.received)}</b></div><div>Dönem Farkı<b>${money(f.net)}</b></div></div>
 ${f.lent || f.repaid ? `<p>Verilen borç ${money(f.lent)} · Tahsilat ${money(f.repaid)}</p>` : ''}
 ${limit ? `<div class="mr-meter"><i style="width:${Math.min(100, (100 * f.spent) / limit)}%"></i></div><div class="mr-cap">Aylık Limit · ${money(limit)}<br>${balance(limit - f.spent)}</div>` : ''}</section>
 ${
   !top
     ? '<section class="mr-panel"><h3>Henüz Harcama Yok</h3><p>Bu dönem için harcama kaydı bulunmuyor.</p></section>'
     : `
 <section class="mr-panel"><h3>Kategori Dağılımı</h3>
 <div class="mr-donut">${ring(r)}<div><small>En Büyük Pay</small><strong>${esc(top.name)}</strong><b>${pct(top.cents, f.spent)}</b></div></div>
 ${groups
   .map(
     (
       g,
       i,
     ) => `<details class="mr-details"><summary>${symbol(g.glyph, g.color)}<div><b>${esc(g.name)}</b><small>${g.rows.length} işlem · ${pct(g.cents, f.spent)}</small></div><strong>${money(g.cents)}</strong>${icon('chevD')}</summary>
 ${g.limit ? `<p>Aylık Limit · ${money(g.limit)}<br>${balance(g.limit - g.cents)}</p>` : ''}
 ${g.rows.map((e) => `<div class="mr-detail"><span>${esc(e.title)}<small>${short(e.date)}</small></span><b>${money(e.cents)}</b></div>`).join('')}</details>`,
   )
   .join('')}</section>
 <section class="mr-panel"><h3>Günlük Harcamalar</h3>${dailyGraph(r)}
 <div class="mr-detail-day" aria-live="polite"><p>En yüksek harcama ${short(peak.date)} günü gerçekleşti. O gün toplam ${money(peak.cents)} harcadın.</p></div></section>`
 }
 ${
   paid.length
     ? `<section class="mr-panel"><h3>Faturalar ve Abonelikler</h3><div class="mr-pair"><div>Harcamalara Dâhil<b>${money(fixed)}</b></div><div>Toplamdaki Payı<b>${pct(fixed, f.spent)}</b></div></div>
 ${billRows(r)}
 <p>Ödemeler ödeme gününe göre sıralanır. Kredi kartı ekstreleri harcama toplamına eklenmez.</p></section>`
     : ''
 }
 ${r.revenue.length ? `<section class="mr-panel"><h3>Gelir Kaynakları</h3>${r.revenue.map((e) => entryRow(r, e)).join('')}</section>` : ''}
 <div class="group"><button class="bill-speak" data-mode>${icon(demo ? 'wallet' : 'report')}${demo ? 'Kendi Raporumu Göster' : 'Örnek Ayı İncele'}${icon('chevR')}</button></div>
 </div>`;
}
export function monthlyReport(s, selected, demo = false) {
  const sh = sheet({ title: demo ? 'Örnek Aylık Rapor' : 'Aylık Rapor', body: '', left: 'Kapat' });
  let data;
  const paint = () => {
    data = demo ? monthlyData(scenario(), '2027-01-31') : monthlyData(s, selected);
    sh.body.innerHTML = content(data, demo);
    sh.body.scrollTop = 0;
  };
  paint();
  sh.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    haptic();
    if (b.hasAttribute('data-mode')) {
      demo = !demo;
      sh.el.querySelector('h2').textContent = demo ? 'Örnek Aylık Rapor' : 'Aylık Rapor';
      return paint();
    }
    if (b.dataset.shift) {
      const next = add(+b.dataset.shift > 0 ? data.scope.to : data.scope.from, Number(b.dataset.shift));
      if (next.slice(0, 2) === '20') selected = next;
      return paint();
    }
    if (b.dataset.daily != null) {
      const d = data.days[+b.dataset.daily];
      sh.body.querySelectorAll('[data-daily]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      sh.body.querySelector('.mr-detail-day').innerHTML =
        `<p>${short(d.date)} · ${money(d.cents)}</p>` + d.rows.map((e) => entryRow(data, e)).join('');
    }
  };
}
