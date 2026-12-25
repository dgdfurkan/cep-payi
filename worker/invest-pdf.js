import { assetName, marketIcons, markets, quoteUnit, unit, cryptoMarket } from '../web/js/invest.js';
import { money, now, short } from '../web/js/domain.js';
import { fixedNumber, reportPct, signedTL } from './invest-report.js';

const ink = '#133334',
  dim = '#526b70',
  green = '#047554',
  pine = '#075948',
  mint = '#c0f1dd',
  red = '#b53643',
  amber = '#975216',
  white = '#ffffff',
  line = '#dce8e4',
  grey = '#f4f8f7';
const hues = ['#079574', '#467bd6', '#d89539', '#9065bd', '#d35c76', '#25899d', '#778884'];
const tone = (v) => (v > 0 ? green : v < 0 ? red : dim);
const when = (quote) => {
  if (!quote) return 'Fiyat yok';
  const d = now(quote.at);
  return d.date.split('-').reverse().join('.') + (quote.daily ? '' : ' ' + d.time);
};
const price = (v, market) =>
  fixedNumber(v, cryptoMarket(market) || v < 0.1 ? 8 : 4) + ' ' + quoteUnit(market);
const label = (r) => assetName(r) + (cryptoMarket(r.market) ? ' · ' + markets[r.market] : '');
const status = (r) =>
  r.value == null
    ? r.q
      ? 'Kur Eksik'
      : 'Fiyat Eksik'
    : r.saved
      ? 'Kayıtlı Fiyat'
      : r.stale
        ? 'Önceki Fiyat'
        : r.reference
          ? 'Gösterge'
          : '';
const compact = (s) => (s.length > 35 ? s.slice(0, 34) + '…' : s);
const share = (r, t) => (t.value ? (100 * r.value) / t.value : 0);

// Metin, grafikler ve satırlar aynı fiyat anından oluşturulur.
export async function investmentPages(pdf, { box, dot, text, glyph, page }) {
  const { rows, total: t, stamp } = pdf,
    perPage = 10,
    shortReport = rows.length <= 3,
    pages = shortReport ? 1 : 1 + Math.ceil(rows.length / perPage);
  const day = short(stamp.date, true) + ' · ' + stamp.time + ' TSİ';
  async function start(n) {
    page();
    await glyph('wallet', green, 36, 24, 21);
    text('Cep Payı', 63, 41, 15, green);
    text(pdf.example ? 'Örnek Rapor · Temsilî Veriler' : 'Yatırım Raporu', 145, 40, 10, dim);
    text(day, 559, 40, 10, dim, 'right', 240);
    box(36, 55, 523, 0.8, line);
    box(36, 800, 523, 0.75, line);
    text(pdf.heading, 36, 819, 9, dim, 'left', 280);
    text('Fiyatlar gecikmeli olabilir.', 466, 819, 9, dim, 'right', 159);
    text(n + ' / ' + pages, 559, 819, 10, green, 'right');
  }
  await start(1);
  const headline = pdf.phase || pdf.market === 'all' ? pdf.title : pdf.title + ' Raporu';
  text(headline, 36, 94, 23, ink, 'left', 354);
  text(pdf.phase ? pdf.phase + ' Raporu' : 'Anlık Görünüm', 559, 93, 12, green, 'right', 145);
  box(36, 113, 523, 119, pine);
  text(t.missing ? 'Fiyatı Bulunan Varlıklar' : 'Piyasa Değeri', 53, 139, 11, mint);
  text(t.priced ? money(t.value) : 'Fiyat Bekleniyor', 53, 174, 25, white, 'left', 243);
  text(
    rows.length + ' açık pozisyon   ·   ' + t.priced + ' fiyat bulundu',
    53,
    208,
    10,
    mint,
    'left',
    246,
  );
  box(309, 130, 1, 85, '#458f79');
  for (const [i, [name, v]] of [
    ['Maliyet', t.priced ? money(t.cost) : 'Hesaplanamadı'],
    ['Kâr / Zarar', t.priced ? signedTL(t.gain) : 'Hesaplanamadı'],
    ['Getiri', t.priced ? reportPct(t.pct) : 'Hesaplanamadı'],
  ].entries()) {
    text(name, 325, 140 + i * 34, 10, mint);
    text(v, 542, 141 + i * 34, 12, white, 'right', 143);
  }
  const stats = [
    ['Kârda', pdf.gains, green],
    ['Zararda', pdf.losses, red],
    ['Başabaş', t.priced - pdf.gains - pdf.losses, dim],
    ['Eksik Fiyat / Kur', t.missing, amber],
  ];
  stats.forEach(([name, count, c], i) => {
    const x = 36 + 133 * i;
    box(x, 244, 124, 37, grey);
    dot(x + 13, 262, 3, c);
    text(name, x + 22, 266, 9.5, dim, 'left', 75);
    text(count, x + 113, 267, 13, c, 'right', 22);
  });
  async function detailRows(items, y0) {
    box(36, y0, 523, 28, pine);
    text('Varlık / Miktar', 45, y0 + 18, 9.6, white);
    for (const [v, right] of [
      ['Birim Fiyat', 254],
      ['Değişim', 325],
      ['Değer / Maliyet', 442],
      ['Kâr / Zarar', 550],
    ])
      text(v, right, y0 + 18, 9.4, white, 'right');
    for (const [idx, r] of items.entries()) {
      const y = y0 + 29 + idx * 60;
      if (idx % 2 === 0) box(36, y, 523, 60, grey);
      await glyph(r.symbol === 'ALTIN.S1' ? 'bullion' : marketIcons[r.market], green, 44, y + 7, 14);
      text(assetName(r), 63, y + 19, 11, ink, 'left', 89);
      text(fixedNumber(r.quantity, 8) + ' ' + unit(r), 45, y + 34, 9.2, dim, 'left', 107);
      text(
        r.q ? price(r.q.price, r.market) : 'Fiyat Eksik',
        254,
        y + 19,
        10.2,
        r.q ? ink : amber,
        'right',
        98,
      );
      text('Ort. ' + price(r.avg, r.market), 254, y + 34, 8.6, dim, 'right', 98);
      text(reportPct(r.dayPct), 325, y + 19, 10, tone(r.dayPct), 'right', 62);
      text(
        cryptoMarket(r.market) && (!r.q?.referenceOnly || r.q?.rolling24h) ? '24 Saat' : 'Günlük',
        325,
        y + 34,
        8.6,
        dim,
        'right',
      );
      text(
        r.value == null ? 'Hesaplanamadı' : money(r.value),
        442,
        y + 19,
        10,
        r.value == null ? amber : ink,
        'right',
        110,
      );
      text(money(r.cost), 442, y + 34, 9.3, dim, 'right', 109);
      text(r.gain == null ? 'Yok' : signedTL(r.gain), 550, y + 19, 10.5, tone(r.gain), 'right', 102);
      text(reportPct(r.pct), 550, y + 34, 9.4, tone(r.gain), 'right', 102);
      const detail = r.q ? compact(r.q.source) + ' · ' + when(r.q) : 'Fiyat alınamadı';
      const currency = r.fx
        ? ' · ' +
          (r.fx.referenceOnly ? r.fx.source.split(' · ')[0] + ' ' : '') +
          'Kur ' +
          fixedNumber(r.fx.price, 6) +
          ' TL · ' +
          when(r.fx)
        : '';
      const prefix = cryptoMarket(r.market)
        ? markets[r.market]
        : compact(r.name || r.q?.name || markets[r.market]);
      text(prefix + '   /   ' + detail + currency, 45, y + 50, 8.1, dim, 'left', status(r) ? 401 : 500);
      text(status(r), 550, y + 50, 8.7, amber, 'right', 90);
      box(36, y + 59.5, 523, 0.55, line);
    }
  }
  let y;
  if (shortReport) {
    text('Pozisyon Ayrıntıları', 36, 310, 15);
    await detailRows(rows, 321);
    y = rows.length === 3 ? 554 : rows.length === 2 ? 495 : 446;
  } else {
    text('Değer Dağılımı', 36, 315, 15);
    text('Piyasa Değeri', 448, 315, 9, dim, 'right');
    text('Kâr / Zarar', 559, 315, 9, dim, 'right');
    const valued = rows.filter((r) => r.value !== null);
    const top = valued.slice(0, valued.length > 7 ? 6 : 7);
    const others = valued.slice(top.length);
    if (others.length)
      top.push({
        other: true,
        value: others.reduce((sum, r) => sum + r.value, 0),
        gain: others.reduce((sum, r) => sum + r.gain, 0),
      });
    let x = 36;
    top.forEach((r, i) => {
      const w = (523 * share(r, t)) / 100;
      if (w > 0) box(x, 329, Math.max(0.2, w - 1.4), 10, hues[i]);
      x += w;
      const y = 362 + i * 21.5;
      dot(41, y - 3, 3.7, hues[i]);
      text(r.other ? 'Diğer Varlıklar (' + others.length + ')' : label(r), 53, y, 10, ink, 'left', 166);
      text('%' + fixedNumber(share(r, t)), 290, y, 10, dim, 'right', 58);
      text(money(r.value), 448, y, 10, ink, 'right', 141);
      text(signedTL(r.gain), 559, y, 10, tone(r.gain), 'right', 105);
    });
    if (!top.length)
      text(
        'Güncel değer hesaplanamadı. Tüm pozisyonlar ve maliyetleri sonraki sayfalarda.',
        36,
        365,
        11,
        dim,
      );
    y = top.length ? Math.max(448, Math.round(374 + top.length * 21.5)) : 411;
  }
  text('Öne Çıkanlar', 36, y, 15);
  const topProfit = pdf.winners[0],
    rising = pdf.positiveDelta[0];
  for (const [index, [name, r, amount, ic]] of [
    ['En Yüksek Kâr', topProfit, topProfit ? signedTL(topProfit.gain) : '', 'invest'],
    ['En Yüksek Artış', rising, rising ? reportPct(rising.dayPct) : '', 'plotline'],
  ].entries()) {
    const left = 36 + index * 267;
    box(left, y + 13, 256, 61, '#eaf6f0');
    await glyph(ic, green, left + 12, y + 23, 16);
    text(name, left + 35, y + 36, 10, green);
    text(r ? label(r) : 'Uygun veri yok', left + 13, y + 60, 11, ink, 'left', 122);
    text(amount, left + 242, y + 60, 12, green, 'right', 104);
  }
  const watch = pdf.rebound.slice(0, 3);
  const hasStocks = rows.some(
    (r) => r.market === 'us' || (r.market === 'bist' && r.symbol !== 'ALTIN.S1'),
  );
  text(
    hasStocks ? 'Maliyetinin Altında Toparlanan Hisseler' : 'Maliyetine Göre Kârda Olanlar',
    36,
    y + (shortReport ? 95 : 102),
    12,
  );
  const signals = hasStocks ? watch : pdf.winners.slice(0, 3);
  text(
    signals.length
      ? signals.map((r) => label(r) + '  ' + reportPct(hasStocks ? r.dayPct : r.pct)).join('      ')
      : 'Bu ölçütü karşılayan güncel pozisyon yok.',
    36,
    y + (shortReport ? 113 : 124),
    10,
    green,
    'left',
    523,
  );
  text(
    hasStocks
      ? 'Son seansta yükselip TL bazında hâlâ zararda olan ilk üç hisse gösterilir.'
      : 'TL bazında en yüksek kârı sağlayan ilk üç pozisyonun getiri oranı gösterilir.',
    36,
    y + (shortReport ? 130 : 144),
    9.5,
    dim,
    'left',
    523,
  );
  const warn = t.missing + pdf.saved + pdf.stale + pdf.references;
  box(36, 696, 523, 89, warn ? '#fff5e8' : grey);
  text(warn ? 'Veri Durumu' : 'Hesaplama Notu', 49, 716, 10.5, warn ? amber : green);
  text(
    warn
      ? `Eksik fiyat veya kur · ${t.missing}     Kayıtlı fiyat · ${pdf.saved}     Önceki fiyat · ${pdf.stale}     Gösterge · ${pdf.references}`
      : 'Kâr ve zarar, açık pozisyonların komisyon dâhil ortalama maliyetine göre hesaplanır.',
    49,
    736,
    9.5,
    ink,
    'left',
    499,
  );
  text(
    pdf.references
      ? 'Gösterge fiyatı veya kuru (' +
          pdf.providers +
          ') kullanılan pozisyonlar toplamda yer alır ancak öne çıkarılmaz.'
      : warn
        ? 'Fiyatı veya kuru eksik pozisyonlar toplama katılmaz. Kayıtlı ve eski fiyatlar ayrıntılarda belirtilir.'
        : 'Günlük değişim hisselerde önceki kapanışa, kripto paralarda son 24 saate göre hesaplanır.',
    49,
    754,
    9.2,
    dim,
    'left',
    499,
  );
  text(
    'Öne çıkanlar son 24 saatteki verilerden seçilir. Geçmiş performans gelecekteki getiriyi göstermez.',
    49,
    772,
    9.2,
    dim,
    'left',
    499,
  );
  if (shortReport) return;
  for (let startAt = 0; startAt < rows.length; startAt += perPage) {
    await start(2 + startAt / perPage);
    const items = rows.slice(startAt, startAt + perPage);
    text('Pozisyon Ayrıntıları', 36, 88, 19);
    text(
      startAt + 1 + ' ile ' + (startAt + items.length) + ' arası · Toplam ' + rows.length,
      559,
      87,
      10,
      green,
      'right',
    );
    await detailRows(items, 102);
    const bottom = items.length * 60 + 151;
    if (items.length <= 7) {
      const bars = items.filter((r) => r.gain != null).sort((a, b) => b.gain - a.gain);
      if (bars.length > 1) {
        const max = Math.max(1, ...bars.map((r) => Math.abs(r.gain)));
        const labelY = bottom + 75;
        text(
          rows.length === items.length ? 'Kâr ve Zarar Karşılaştırması' : 'Bu Sayfadaki Pozisyonlar',
          36,
          labelY,
          14,
        );
        text('Zarar', 293, labelY, 9, red, 'right');
        text('Kâr', 310, labelY, 9, green);
        const step = Math.min(29, (781 - labelY - 24) / (bars.length - 1));
        bars.forEach((r, i) => {
          const cy = labelY + 24 + i * step;
          const w = (Math.abs(r.gain) * 136) / max;
          text(label(r), 36, cy + 3, 9.7, ink, 'left', 119);
          box(166, cy - 3, 272, 6, grey);
          if (w) box(r.gain >= 0 ? 302 : 302 - w, cy - 3, w, 6, r.gain > 0 ? '#0b9973' : '#dc6468');
          box(301.6, cy - 6, 0.8, 12, dim);
          text(signedTL(r.gain), 559, cy + 3, 10, tone(r.gain), 'right', 113);
        });
      }
    }
    text(
      'Tutarlar TL cinsindendir. Birim fiyat ve ortalama maliyet işlem para biriminde gösterilir.',
      36,
      bottom,
      9,
      dim,
      'left',
      523,
    );
    text(
      'Değişim yerel fiyata aittir. Kâr ve zarar hesabına kur farkı ve alış komisyonları dâhildir.',
      36,
      bottom + 17,
      9,
      dim,
      'left',
      523,
    );
    text(
      'Saatler İstanbul saatidir. Önceki güne ait hisse fiyatları ve 24 saatten eski veriler işaretlenir.',
      36,
      bottom + 34,
      9,
      dim,
      'left',
      523,
    );
  }
}
