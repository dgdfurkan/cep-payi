// PDF, Örnek Ay görünümündeki hesapları ve çizgi simgelerini doğrudan kullanır.
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { scenario } from '../web/js/scenario.js';
import { monthlyData, ring, dailyGraph } from '../web/js/monthly.js';
import { money, sum, short } from '../web/js/domain.js';
import { BILL_TYPES, periodName } from '../web/js/bills.js';
import { itemDetail } from '../web/js/parse.js';
import { icon } from '../web/js/icons.js';
const report = monthlyData(scenario(), '2027-01-31');
const { title, flow: f, entries, days, paid, fixed, groups, limit, types, revenue } = report;
const linked = new Set(paid.map((p) => p.entry));
const others = entries.filter((e) => !linked.has(e.id)).reverse();
const grouped = groups.filter((g) => g.rows.some((e) => linked.has(e.id)));
const card = paid.find((p) => p.b.type === 'kart');
const peak = days.reduce((a, b) => (a.cents > b.cents ? a : b));
const percent = (n, m = f.spent) =>
  '%' + ((100 * n) / m).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const tile = (g, c) => `<span class="tile" style="--ink:${c}">${icon(g)}</span>`;
const summary = (a, b, c) =>
  `<div class="hero">${[a, b, c].map(([name, n]) => `<div>${name}<strong>${money(n)}</strong></div>`).join('')}</div>`;
const chart = `<div class="cats">${groups.map((g) => `<div>${tile(g.glyph, g.color)}<strong>${g.name}</strong><span class="progress"><i style="width:${(100 * g.cents) / groups[0].cents}%;background:${g.color}"></i></span><small>${percent(g.cents)}</small><b>${money(g.cents)}</b></div>`).join('')}</div>`;
const sheet = (n, name, intro, body) => `<section>
<header><span class="brand"><i>${icon('wallet')}</i>Cep Payı</span><b>Örnek Aylık Rapor</b><span class="date">${title}</span></header>
<h1>${name}</h1><p class="lead">${intro}</p>
${body}
<footer><span>Cep Payı · Örnek verilerle hazırlanmıştır.</span><b>Ocak 2027 <i></i> 0${n} / 03</b></footer>
</section>`;
const one = sheet(
  1,
  'Ayın Özeti',
  `Gelirinin ${percent(f.spent, f.received)}’ini harcadın. Harcamalarının ${percent(groups[0].cents)}’si kira ve aidata gitti.`,
  `
${summary(['Toplam Gelir', f.received], ['Toplam Harcama', f.spent], ['Dönem Farkı', f.net])}
<div class="limits" style="--cap:${(100 * limit) / f.spent}%">${icon('card')}<span>Aylık Limit <b>${money(limit)}</b></span><div></div><b>${money(f.spent - limit)} aşıldı</b></div>
<h2>Kategori Dağılımı <span>${groups.length} kategori</span></h2>
<div class="grid"><div class="ring">${ring(report)}<h4>En Büyük Üç Kalem</h4><p>Ev, market ve yemek harcamalarının toplamı <b style="white-space:nowrap">${money(sum(groups.slice(0, 3)))}</b> oldu. Bu üç kalemin payı <b>${percent(sum(groups.slice(0, 3)))}</b>.</p></div>${chart}</div>
<div class="daily"><h2>Günlük Harcamalar<span>1-31 Ocak</span></h2>${dailyGraph(report)}
<p><b>${short(peak.date)}</b> günü kira ve aidat için <b>${money(peak.cents)}</b> ödedin. Ayın en yüksek günlük harcaması bu tarihte gerçekleşti.</p></div>`,
);
const two = sheet(
  2,
  'Faturalar ve Abonelikler',
  `Aylık harcamalarının ${percent(fixed)}’si bu sayfada yer alan ${paid.filter((p) => p.entry).length} dönemsel ödemeye gitti.`,
  `
${summary(...grouped.map((g) => [g.key === 'ev' ? 'Kira ve Aidat' : g.key === 'fatura' ? 'Ev ve İletişim Faturaları' : 'Dijital Abonelikler', g.cents]))}
<h2>Ödenen Faturalar<span>${money(fixed)}</span></h2>
<div class="matrix"><div class="record head"><span>Ödeme</span><span>Fatura Dönemi</span><span>Ödeme Günü</span><span>Tutar</span></div>
${paid
  .filter((p) => p.entry)
  .map((p) => {
    const look = BILL_TYPES[p.b.type];
    return `<div class="record"><strong>${tile(look.glyph, look.color)}${p.b.title}</strong><span>${periodName(p.key)} ${p.key.slice(0, 4)}</span><span>${short(p.paidOn)}</span><b>${money(p.cents)}</b></div>`;
  })
  .join('')}</div>
<div class="note">${tile('calendarRange', '#048066')}<div><h4>İki Aya Yayılan Elektrik Faturası</h4><p>28 Aralık’ta başlayan dönem 5 Ocak’ta sona erdi. 2 Ocak’ta ödediğin ${money(paid[0].cents)}, fatura geçmişinde Aralık dönemine, harcama raporunda Ocak ayına aittir.</p></div></div>
<div class="note blue">${tile('card', '#4868b3')}<div><h4>Kredi Kartı Ekstresi <span>${money(card.cents)}</span></h4><p>${short(card.paidOn)}’ta ödediğin ekstre ödeme geçmişine işlendi. Kartla yaptığın alışverişler zaten kayıtlı olduğu için bu tutar harcamalara yeniden eklenmedi.</p></div></div>
`,
);
const transactions = (items) =>
  `<div class="col">${items
    .map((e) => {
      const [name, glyph, c] = types[e.category];
      return `<div class="row">${tile(itemDetail(e.title, e.category)?.glyph || glyph, c)}<small>${+e.date.slice(8)} Ocak</small><strong>${e.title}</strong><b>${money(e.cents)}</b></div>`;
    })
    .join('')}</div>`;
const three = sheet(
  3,
  'Diğer Harcamalar',
  `Faturalar dışında ${others.length} işlemde ${money(sum(others))} harcadın. En büyük pay market alışverişlerine ait.`,
  `
<div class="list">${transactions(others.slice(0, 20))}${transactions(others.slice(20))}</div>
<div class="paired"><div><h2>Gelir Kaynakları</h2>${revenue
    .slice()
    .reverse()
    .map(
      (e) =>
        `<div class="simple"><span>${e.title}<small>${short(e.date)}</small></span><b>${money(e.cents)}</b></div>`,
    )
    .join('')}</div>
<div><h2>Kategori Limitleri</h2>${groups
    .filter((g) => g.limit)
    .map(
      (g) =>
        `<div class="simple"><span>${g.name}<small>Limit · ${money(g.limit)}</small></span><b>${money(g.cents - g.limit)} aşıldı</b></div>`,
    )
    .join('')}</div></div>`,
);
assert.equal(sum(others) + fixed, f.spent);
const css = readFileSync('scripts/example.css', 'utf8');
const fonts = [400, 500, 600, 700, 800]
  .map(
    (w) =>
      `@font-face{font-family:Jakarta;font-weight:${w};src:url(data:font/ttf;base64,${readFileSync('web/fonts/font-' + w + '.ttf').toString('base64')})}`,
  )
  .join('');
mkdirSync('output/pdf', { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(
    `<!doctype html><html lang="tr"><meta charset="utf-8"><title>Cep Payı · Ocak 2027 Örnek Aylık Raporu</title><style>${fonts}${css}</style><body>${one}${two}${three}</body></html>`,
  );
  await page.evaluate(() => document.fonts.ready);
  const clearance = await page
    .locator('section')
    .evaluateAll((pages) =>
      pages.map(
        (p) =>
          p.lastElementChild.getBoundingClientRect().top -
          p.lastElementChild.previousElementSibling.getBoundingClientRect().bottom,
      ),
    );
  console.log('Alt boşluklar', clearance);
  await page.pdf({
    path: 'output/pdf/Cep-Payi-Ocak-2027.pdf',
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
  });
  assert.ok(clearance.every((h) => h > 8));
} finally {
  await browser.close();
}
