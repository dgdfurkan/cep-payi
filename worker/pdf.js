import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { reportMarks } from './invest-marks.js';
import { investmentPages } from './invest-pdf.js';
import { raster } from './raster.js';
import { itemDetail } from '../web/js/parse.js';
import { icon } from '../web/js/icons.js';
import { money, short, span, balance, PERIODS, SPECIAL } from '../web/js/domain.js';
import { BILL_TYPES, periodName } from '../web/js/bills.js';

// Görsel öğeler yerel dosyalardan gelir. Grafikler ve metinler PDF'nin kendi çizim komutlarıdır.
const W = 595,
  H = 842,
  L = 36,
  R = W - L;
const ink = '#132f31',
  dim = '#506b6c',
  green = '#007257',
  pine = '#075946',
  light = '#e6f3ed',
  line = '#dbe6e1',
  amber = '#e39d40',
  white = '#ffffff';
const tint = (hex) =>
  rgb(
    ...hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255),
  );
const pct = (a, b) =>
  (b ? a / b : 0).toLocaleString('tr-TR', { style: 'percent', maximumFractionDigits: 1 });
const date = (d) => d.split('-').reverse().join('.');
const period = (p) => periodName(p.key) + ' ' + p.key.slice(0, 4);
const highlight = (s) => (s.length > 25 ? s.slice(0, 24) + '…' : s);

export async function reportPdf(r, wasm, ttf, requestLogo) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(new Uint8Array(ttf), { subset: false });
  doc.setTitle('Cep Payı · ' + r.heading + ' · ' + span(r.scope));
  doc.setAuthor('Cep Payı');
  doc.setLanguage('tr-TR');
  const f = r.flow,
    general = r.category === 'all';
  let page;
  const box = (x, y, w, h, c) =>
    page.drawRectangle({ x, y: H - y - h, width: w, height: h, color: tint(c) });
  const dot = (x, y, radius, c) => page.drawCircle({ x, y: H - y, size: radius, color: tint(c) });
  function text(str, x, y, size = 11, c = ink, align = 'left', max = R - L) {
    const s = String(str);
    let width = font.widthOfTextAtSize(s, size);
    if (width > max) {
      size *= max / width;
      width = max;
    }
    const shift = align === 'right' ? width : align === 'center' ? width / 2 : 0;
    page.drawText(s, { x: x - shift, y: H - y, size, font, color: tint(c) });
  }
  const icons = new Map();
  async function glyph(name, c, x, y, size = 18) {
    const key = name + c;
    if (!icons.has(key)) {
      const svg = icon(name).replace(
        '<svg ',
        `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" fill="none" stroke="${c}" color="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" `,
      );
      icons.set(key, await doc.embedPng(await raster(svg, wasm)));
    }
    page.drawImage(icons.get(key), { x, y: H - y - size, width: size, height: size });
  }
  if (r.finance) {
    const marks = await reportMarks(doc, r.rows, wasm, requestLogo);
    await investmentPages(r, {
      mark(key, x, y, size) {
        const image = marks.get(key);
        if (!image) return false;
        box(x, y, size, size, '#ffffff');
        page.drawImage(image, {
          x: x + 0.65,
          y: H - y - size + 0.65,
          width: size - 1.3,
          height: size - 1.3,
        });
        return true;
      },
      box,
      dot,
      text,
      glyph,
      page: () => {
        page = doc.addPage([W, H]);
      },
    });
    return doc.save({ objectsPerTick: Infinity });
  }
  const head = async () => {
    page = doc.addPage([W, H]);
    await glyph('wallet', green, L, 26, 21);
    text('Cep Payı', L + 28, 42, 15, green);
    text(span(r.scope) + (r.until ? ' · ' + r.until + ' itibarıyla' : ''), R, 41, 10, dim, 'right', 395);
    box(L, 56, R - L, 0.8, line);
  };
  await head();
  text(r.heading, L, 94, 24);
  text(general ? 'Tüm Kategoriler' : r.categoryName, R, 92, 12, green, 'right', 260);
  box(L, 114, R - L, 116, pine);
  const count = r.groups.reduce((acc, g) => acc + g.count, 0);
  text('Toplam Harcama', L + 18, 141, 11, '#c1efdb');
  text(money(f.spent), L + 18, 175, 26, white, 'left', 241);
  text(count + ' İşlem · ' + r.groups.length + ' Kategori', L + 18, 208, 11, '#c1efdb');
  box(L + 278, 131, 1, 82, '#40907a');
  const stat = (key, value, y) => {
    text(key, L + 296, y, 10, '#c1efdb');
    text(value, R - 16, y, 12, white, 'right', 124);
  };
  if (general) {
    stat('Gelir', money(f.received), 143);
    stat('Dönem Farkı', money(f.net), 175);
  } else {
    stat('İşlem Sayısı', count, 143);
    stat('İşlem Ortalaması', money(count ? Math.round(f.spent / count) : 0), 175);
  }
  stat('Faturalar', money(r.fixed), 207);
  if (r.limit) {
    text(PERIODS[r.unit] + ' Limit · ' + money(r.limit), L, 255, 11);
    text(balance(r.limit - f.spent), R, 255, 11, f.spent > r.limit ? '#ab3e37' : green, 'right');
    box(L, 267, R - L, 5, light);
    box(L, 267, Math.min(1, f.spent / r.limit) * (R - L), 5, f.spent > r.limit ? '#c65442' : green);
  } else {
    text(
      f.lent || f.repaid
        ? 'Verilen Borç · ' + money(f.lent) + '     Tahsilat · ' + money(f.repaid)
        : 'Faturaların Harcamadaki Payı · ' + pct(r.fixed, f.spent),
      L,
      259,
      11,
      dim,
    );
  }
  text('Kategori Dağılımı', L, 312, 16);
  if (r.groups.length > 5) text('En Yüksek Beş Kategori', R, 310, 10, dim, 'right');
  const cx = L + 90,
    cy = 421;
  dot(cx, cy, 77, light);
  let angle = -Math.PI / 2;
  for (const g of r.groups) {
    const size = (g.cents / f.spent) * Math.PI * 2;
    const end = angle + size - Math.min(0.012, size * 0.12);
    const point = (a) => [Math.cos(a) * 77, Math.sin(a) * 77].map((n) => n.toFixed(4)).join(' ');
    page.drawSvgPath(
      'M 0 0 L ' +
        point(angle) +
        ' A 77 77 0 ' +
        (end - angle > Math.PI ? 1 : 0) +
        ' 1 ' +
        point(end) +
        ' Z',
      { x: cx, y: H - cy, color: tint(g.color) },
    );
    angle += size;
  }
  dot(cx, cy, 55, white);
  text(count, cx, cy + 2, 23, ink, 'center');
  text('İşlem', cx, cy + 21, 10, dim, 'center');
  for (const [i, g] of r.groups.slice(0, 5).entries()) {
    const y = 349 + 36 * i;
    await glyph(g.glyph, g.color, 239, y - 14, 17);
    text(g.name, 266, y, 11, ink, 'left', 116);
    text(pct(g.cents, f.spent), 420, y, 10, dim, 'right');
    text(money(g.cents), R, y, 11, ink, 'right', 130);
    box(239, y + 10, R - 239, 0.7, line);
  }
  if (!count) text('Bu dönemde harcama kaydı yok.', 239, 423, 13, dim);
  text(r.step > 1 ? 'Dönem İçindeki Harcamalar' : 'Günlük Harcamalar', L, 552, 16);
  dot(366, 548, 4, green);
  text('Faturalar', 377, 552, 9, dim);
  dot(452, 548, 4, amber);
  text('Diğer Harcamalar', 463, 552, 9, dim);
  const peak = r.days.reduce((a, b) => (a.cents >= b.cents ? a : b));
  const cell = (R - L) / r.days.length;
  const bar = Math.min(38, cell * 0.76);
  for (const i of [0, 1, 2]) box(L, 580 + 53 * i, R - L, 0.65, line);
  for (const [i, d] of r.days.entries()) {
    const center = L + (i + 0.5) * cell,
      scale = 106 / Math.max(1, peak.cents);
    if (d.cents) {
      box(center - bar / 2, 686 - scale * d.cents, bar, scale * d.cents, amber);
      if (d.bills) box(center - bar / 2, 686 - scale * d.bills, bar, scale * d.bills, green);
    }
    if (i % Math.ceil(r.days.length / 9) === 0)
      text(date(d.date).slice(0, 5), Math.max(L + 12, Math.min(R - 12, center)), 704, 8, dim, 'center');
  }
  box(L, 726, R - L, 49, '#eff7f3');
  const peakLabel = r.step === 1 ? short(peak.date, true) : span({ from: peak.date, to: peak.end });
  text(
    count ? 'En Yüksek Harcama · ' + peakLabel : 'Toplam Harcama',
    L + 12,
    755,
    11,
    pine,
    'left',
    334,
  );
  text(money(peak.cents), R - 12, 755, 13, pine, 'right', 145);
  if (r.step > 1) text('Her sütun en fazla ' + r.step + ' günlük harcamayı gösterir.', L, 790, 9, dim);

  let y = H;
  async function section(name, amount, rows, sub) {
    if (!rows.length) return;
    for (const [index, row] of rows.entries()) {
      const fresh = y + (index === 0 ? 108 : 41) > 790;
      if (fresh) {
        await head();
        y = 81;
      }
      if (index === 0 || fresh) {
        text(name + (index ? ' · Devam' : ''), L, y + 10, 16, ink, 'left', 342);
        text(amount, R, y + 10, 12, green, 'right', 170);
        y += 22;
        if (sub) {
          text(sub, L, y + 6, 9, dim);
          y += 19;
        }
        y += 9;
      }
      const { title, hint, amount: value, glyph: symbol, color: c } = row;
      dot(L + 13, y + 16, 13, '#f1f5f3');
      await glyph(symbol, c, L + 5, y + 8, 16);
      text(title, L + 36, y + 12, 11, ink, 'left', 321);
      text(hint, L + 36, y + 26, 9, dim, 'left', 327);
      text(value, R, y + 18, 11, row.muted ? dim : ink, 'right', 145);
      box(L, y + 36, R - L, 0.6, line);
      y += 41;
    }
    y += 17;
  }
  const types = Object.fromEntries(r.groups.map((g) => [g.key, g]));
  const entryRow = (e) => {
    const { glyph, color, name } = types[e.category] || {};
    const other = SPECIAL[e.category];
    return {
      title: e.title,
      amount: money(e.cents),
      hint: date(e.date) + (e.time ? ' · ' + e.time : '') + (name ? ' · ' + name : ''),
      glyph: itemDetail(e.title, e.category)?.glyph || glyph || other?.[1] || 'income',
      color: color || other?.[2] || green,
    };
  };
  if (general && (r.groups.length > 5 || r.groups.some((g) => g.limit)))
    await section(
      'Tüm Kategoriler',
      money(f.spent),
      r.groups.map((g) => ({
        ...g,
        title: g.name,
        amount: money(g.cents),
        hint:
          g.count +
          ' işlem · ' +
          pct(g.cents, f.spent) +
          (g.limit ? ' · Limit ' + money(g.limit) + ' · ' + balance(g.limit - g.cents) : ''),
      })),
    );
  await section(
    'Faturalar ve Abonelikler',
    money(r.fixed),
    r.paid.map((p) => ({
      ...BILL_TYPES[p.type],
      title: p.title,
      hint: date(p.paidOn) + ' · ' + period(p) + ' dönemi' + (!p.tracked ? ' · Toplam dışında' : ''),
      amount: p.cents ? money(p.cents) : 'Tutar yok',
      muted: !p.tracked,
    })),
    'Ödeme tarihi esas alınır. Kredi kartı ekstreleri harcamalara yeniden eklenmez.',
  );
  for (const [kind, key, name] of [
    ['income', 'received', 'Gelir Kaynakları'],
    ['loan', 'lent', 'Verilen Borçlar'],
    ['debt', 'borrowed', 'Alınan Borçlar'],
  ]) {
    await section(name, money(f[key] || 0), r.ledger.filter((e) => e.category === kind).map(entryRow));
  }
  if (r.returned?.length) await section('Geri Ödemeler', money(f.returned), r.returned.map(entryRow));
  await section('Tahsilatlar', money(f.repaid), r.repaid.map(entryRow));
  await section(
    'Diğer Harcamalar',
    money(f.spent - r.fixed),
    r.ledger.filter((e) => !SPECIAL[e.category] && !e.billed).map(entryRow),
    r.fixed ? 'Faturalar ve abonelikler yukarıda ayrı gösterildi.' : '',
  );
  const pages = doc.getPages();
  for (const [index, p] of pages.entries()) {
    page = p;
    box(L, 801, R - L, 0.75, line);
    text('Cep Payı   /   ' + r.heading + '   /   ' + highlight(r.categoryName), L, 819, 9, dim);
    text(index + 1 + ' / ' + pages.length, R, 819, 9, green, 'right');
  }
  return doc.save({ objectsPerTick: Infinity });
}
