import { range, span, money, short, add, balance, SPECIAL, PERIODS } from './domain.js';
import { itemDetail } from './parse.js';
import { statement } from './statement.js';
import { picker, fieldName } from './controls.js';
import { BILL_TYPES, periodName, installmentTitle, billSpan } from './bills.js';
import { icon, sinpasLogo } from './icons.js';
import { esc, sheet, haptic } from './ui.js';
import { scenario } from './scenario.js';

const pct = (n, total) =>
  '%' +
  (total ? (n * 100) / total : 0).toLocaleString('tr-TR', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
const symbol = (name, color) => `<i class="mr-icon" style="--ink:${color}">${icon(name)}</i>`;
const item = (glyph, color, name, hint, amount, type) =>
  `<div class="mr-item">${type === 'sinpas' ? sinpasLogo('sm') : symbol(glyph, color)}<div><b>${esc(name)}</b><small>${esc(hint)}</small></div><strong>${esc(amount)}</strong></div>`;

export function monthlyData(state, day) {
  return { ...statement(state, range(state.prefs, day, 'month'), 'month'), day };
}
const intervalTitle = (d) => (d.date === d.end ? short(d.date) : span({ from: d.date, to: d.end }));
export const monthlyLink = (period) =>
  `<div class="mr-link"><button data-act="monthly">${icon('report')}${period === 'week' ? 'Haftalık Rapor' : 'Aylık Rapor'}</button><button data-act="monthly" data-id="demo">${icon('plotcolumn')}Örnek Ay</button></div>`;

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
      ) => `<button data-daily="${i}" aria-label="${intervalTitle(d)} · ${money(d.cents)}" title="${intervalTitle(d)} · ${money(d.cents)}">
   <span><i style="height:${(100 * (d.cents - d.bills)) / max}%"></i><b style="height:${(100 * d.bills) / max}%"></b></span><small>${r.days.length <= 7 || i % (r.step > 1 ? 8 : 5) === 0 ? (r.step > 1 ? d.date.slice(8) + '.' + d.date.slice(5, 7) : +d.date.slice(-2)) : ''}</small></button>`,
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
        installmentTitle(p.b, p.key),
        short(p.paidOn) +
          ' · ' +
          periodName(p.b.plan ? billSpan(p.b, p.key).start : p.key) +
          ' dönemi' +
          (!p.tracked ? ' · Toplama Katılmadı' : ''),
        p.cents ? money(p.cents) : 'Tutar yok',
        p.b.type,
      );
    })
    .join('');
const entryRow = (r, e) => {
  const [name, glyph, color] = SPECIAL[e.category] || r.types[e.category];
  return item(
    itemDetail(e.title, e.category)?.glyph || glyph,
    color,
    e.title,
    short(e.date) + ' · ' + name,
    money(e.cents),
  );
};
function content(r, demo, period, selectors) {
  const { title, flow: f, entries, groups, fixed, paid, limit } = r,
    top = groups[0],
    peak = r.days.reduce((a, b) => (a.cents >= b.cents ? a : b));
  return `<div class="form mr">
 ${demo ? '<div class="mr-demo">' + icon('shield') + 'Örnek veriler hesabına kaydedilmez.</div>' : ''}
 ${selectors}
 ${period === 'custom' ? '' : `<div class="mr-month">${!demo ? '<button data-shift="-1" aria-label="Önceki Dönem">' + icon('chevL') + '</button>' : ''}<strong>${title}</strong>${!demo ? '<button data-shift="1" aria-label="Sonraki Dönem">' + icon('chevR') + '</button>' : ''}</div>`}
 <section class="mr-hero"><div>Toplam Harcama</div><strong>${money(f.spent)}</strong><div class="mr-flow"><div>Toplam Gelir<b>${money(f.received)}</b></div><div>Dönem Farkı<b>${money(f.net)}</b></div></div>
 ${f.borrowed || f.returned ? `<p>Alınan Borç · ${money(f.borrowed)} · Geri Ödeme · ${money(f.returned)}</p>` : ''}
 ${f.lent || f.repaid ? `<p>Verilen Borç · ${money(f.lent)} · Tahsilat · ${money(f.repaid)}</p>` : ''}
 ${limit ? `<div class="mr-meter"><i style="width:${Math.min(100, (100 * f.spent) / limit)}%"></i></div><div class="mr-cap">${PERIODS[r.unit]} Limit · ${money(limit)}<br>${balance(limit - f.spent)}</div>` : ''}</section>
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
 ${g.limit ? `<p>${PERIODS[r.unit]} Limit · ${money(g.limit)}<br>${balance(g.limit - g.cents)}</p>` : ''}
 ${g.rows.map((e) => `<div class="mr-detail"><span>${esc(e.title)}<small>${short(e.date)}</small></span><b>${money(e.cents)}</b></div>`).join('')}</details>`,
   )
   .join('')}</section>
 <section class="mr-panel"><h3>${r.step === 1 ? 'Günlük Harcamalar' : 'Dönem İçindeki Harcamalar'}</h3>${r.step > 1 ? '<p>Her sütun en fazla ' + r.step + ' günlük harcamayı gösterir.</p>' : ''}${dailyGraph(r)}
 <div class="mr-detail-day" aria-live="polite"><p>En yüksek harcama · ${intervalTitle(peak)} · ${money(peak.cents)}</p></div></section>`
 }
 ${
   paid.length
     ? `<section class="mr-panel"><h3>Faturalar ve Abonelikler</h3><div class="mr-pair"><div>Harcamalara Eklenen<b>${money(fixed)}</b></div><div>Toplamdaki Payı<b>${pct(fixed, f.spent)}</b></div></div>
 ${billRows(r)}
 <p>Ödemeler ödeme gününe göre sıralanır. Kredi kartı ekstreleri harcama toplamına eklenmez.</p></section>`
     : ''
 }
 ${r.revenue.length ? `<section class="mr-panel"><h3>Gelir Kaynakları</h3>${r.revenue.map((e) => entryRow(r, e)).join('')}</section>` : ''}
 <div class="group"><button class="bill-speak" data-mode>${icon(demo ? 'wallet' : 'report')}${demo ? 'Kendi Raporumu Göster' : 'Örnek Ayı İncele'}${icon('chevR')}</button></div>
 </div>`;
}

export function monthlyReport(s, selected, demo = false, initialPeriod = 'month') {
  const sh = sheet({ title: 'Rapor', body: '', left: 'Kapat' });
  const periods = { week: 'Haftalık', month: 'Aylık', custom: 'Tarih Aralığı' };
  let data,
    period = initialPeriod === 'week' ? 'week' : 'month';
  let custom = range(s.prefs, selected, period);
  let sample;
  const paint = () => {
    const active = demo ? 'month' : period;
    const title = demo
      ? 'Örnek Aylık Rapor'
      : active === 'custom'
        ? 'Tarih Aralığı Raporu'
        : periods[active] + ' Rapor';
    sh.el.querySelector('h2').textContent = title;
    const selectors = demo
      ? ''
      : `<div class="seg report-period" style="--n:3;--i:${Object.keys(periods).indexOf(period)}">${Object.entries(
          periods,
        )
          .map(
            ([id, text]) =>
              `<button data-window="${id}" aria-pressed="${period === id}">${text}</button>`,
          )
          .join('')}</div>
    ${
      period === 'custom'
        ? `<div class="fields">
    <label class="field" data-from>${fieldName('cal', 'Başlangıç')}${picker(custom.from)}</label>
    <label class="field" data-to>${fieldName('cal', 'Bitiş')}${picker(custom.to)}</label></div>`
        : ''
    }`;
    const scope = period === 'custom' ? custom : range(s.prefs, selected, period);
    data = demo
      ? monthlyData((sample ??= scenario()), '2027-01-31')
      : statement(s, scope, period === 'custom' ? null : period);
    sh.body.innerHTML = content(data, demo, active, selectors);
    sh.body.scrollTop = 0;
  };
  paint();
  sh.body.onchange = (e) => {
    if (!e.target.matches('[data-picker=date]')) return;
    const key = e.target.closest('[data-from]') ? 'from' : 'to';
    custom[key] = e.target.value;
    if (custom.from > custom.to) custom = { from: e.target.value, to: e.target.value };
    paint();
  };
  sh.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    haptic();
    if (b.hasAttribute('data-mode')) {
      demo = !demo;
      return paint();
    }
    if (b.dataset.window) {
      if (b.dataset.window === 'custom' && period !== 'custom') custom = { ...data.scope };
      period = b.dataset.window;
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
        `<p>${intervalTitle(d)} · ${money(d.cents)}</p>` + d.rows.map((e) => entryRow(data, e)).join('');
    }
  };
}
