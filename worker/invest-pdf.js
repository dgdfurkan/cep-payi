import {
  assetName,
  marketIcons,
  markets,
  quoteUnit,
  unit,
  cryptoMarket,
  returnOnCost,
} from '../web/js/invest.js';
import { money, now, short } from '../web/js/domain.js';
import { fixedNumber, positionCounts, reportPct, signedTL } from './invest-report.js';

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
  if (!quote) return 'Fiyat Yok';
  const d = now(quote.at);
  return d.date.split('-').reverse().join('.') + (quote.daily || quote.settled ? '' : ' ' + d.time);
};
const price = (v, market) =>
  fixedNumber(v, cryptoMarket(market) || v < 0.1 ? 8 : 4) + ' ' + quoteUnit(market);
const label = (r) => assetName(r) + (cryptoMarket(r.market) ? ' · ' + markets[r.market] : '');
const status = (r) =>
  r.reason ||
  (r.value == null
    ? r.q
      ? 'Kur Eksik'
      : 'Fiyat Eksik'
    : r.saved
      ? 'Kayıtlı Fiyat'
      : r.stale
        ? 'Önceki Fiyat'
        : r.reference
          ? 'Gösterge'
          : '');
const compact = (s) => (s.length > 35 ? s.slice(0, 34) + '…' : s);
const share = (r, t) => (t.value ? (100 * r.value) / t.value : 0);

// Metin, grafikler ve satırlar aynı fiyat anından oluşturulur.
export async function investmentPages(pdf, { box, dot, text, glyph, page, mark }) {
  // Aynı sembol, raporun bütün bölümlerinde aynı görsel kimlikle yer alır.
  async function emblem(r, x, cy, size) {
    if (mark(r.key, x, cy - size / 2, size)) return;
    const metal = r.market === 'gold' || r.symbol === 'ALTIN.S1';
    const tint = metal ? '#9c6614' : green;
    dot(x + size / 2, cy, size / 2, metal ? '#fff1c9' : '#dcefe9');
    if (metal || r.market === 'fx') {
      const side = size * 0.72;
      await glyph(
        metal ? 'bullion' : marketIcons[r.market],
        tint,
        x + (size - side) / 2,
        cy - side / 2,
        side,
      );
    } else {
      text(
        r.symbol.slice(0, 2),
        x + size / 2,
        cy + size * 0.135,
        size * 0.39,
        tint,
        'center',
        size * 0.84,
      );
    }
  }
  const { rows, total: t, stamp } = pdf,
    perPage = 10,
    shortReport = rows.length <= 3,
    pages = shortReport ? 1 : 1 + Math.ceil(rows.length / perPage);
  const session = pdf.session;
  const closing = pdf.closing;
  const last = closing ? 'Kapanış' : 'Son Fiyat';
  const methodText = closing ? 'Açılıştan kapanışa' : 'Açılıştan son fiyata';
  const day = short(stamp.date, true) + ' · ' + stamp.time + ' TSİ';
  async function start(n) {
    page();
    await glyph('wallet', green, 36, 24, 21);
    text('Cep Payı', 63, 41, 15, green);
    text(pdf.example ? 'Örnek Rapor · Kurgusal Veriler' : 'Yatırım Raporu', 145, 40, 10, dim);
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
  text(
    session
      ? closing
        ? 'Kapanış Değeri'
        : 'Güncel Değer'
      : t.missing
        ? 'Fiyatı Bulunan Varlıklar'
        : 'Piyasa Değeri',
    53,
    139,
    11,
    mint,
  );
  text(t.priced ? money(t.value) : 'Fiyat Bekleniyor', 53, 174, 25, white, 'left', 243);
  text(positionCounts(pdf), 53, 208, 10, mint, 'left', 246);
  box(309, 130, 1, 85, '#458f79');
  for (const [i, [name, v]] of [
    [
      session ? 'Açılış Değeri' : 'Alış Maliyeti',
      t.priced ? money(session ? t.opening : t.cost) : 'Hesaplanamadı',
    ],
    ['Kazanç / Kayıp', t.priced ? signedTL(t.gain) : 'Hesaplanamadı'],
    [
      session ? 'Seans Getirisi' : 'Maliyete Göre Getiri',
      t.pct != null ? reportPct(t.pct) : 'Hesaplanamadı',
    ],
  ].entries()) {
    text(name, 325, 140 + i * 34, 10, mint, 'left', 101);
    text(v, 542, 141 + i * 34, 12, white, 'right', 111);
  }
  const stats = [
    ['Artıda', pdf.gains, green],
    ['Ekside', pdf.losses, red],
    ['Başabaş', t.priced - pdf.gains - pdf.losses, dim],
    ['Eksik Veri', t.missing, amber],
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
    for (const [v, right] of session
      ? [
          ['Açılış', 222],
          [last, 299],
          [closing ? 'Kapanış Değeri' : 'Güncel Değer', 399],
          ['Fark', 488],
          ['Değişim', 550],
        ]
      : [
          ['Birim Fiyat', 258],
          ['Değer / Maliyet', 378],
          ['Kazanç / Kayıp', 478],
          ['Getiri', 550],
        ])
      text(v, right, y0 + 18, 9.4, white, 'right');
    for (const [idx, r] of items.entries()) {
      const y = y0 + 29 + idx * 60;
      if (idx % 2 === 0) box(36, y, 523, 60, grey);
      await emblem(r, 44, y + 21, 29);
      text(assetName(r), 80, y + 18, 11, ink, 'left', 78);
      text(fixedNumber(r.quantity, 8) + ' ' + unit(r), 80, y + 33, 9.1, dim, 'left', 78);
      if (session) {
        const inkValue = r.reason ? amber : ink;
        text(r.open ? price(r.open, r.market) : 'Yok', 222, y + 22, 9.4, inkValue, 'right', 65);
        text(
          r.value == null ? 'Yok' : price(r.q.price, r.market),
          299,
          y + 22,
          9.4,
          inkValue,
          'right',
          70,
        );
        text(r.value == null ? 'Yok' : money(r.value), 399, y + 22, 10, inkValue, 'right', 93);
        text(r.gain == null ? 'Yok' : signedTL(r.gain), 488, y + 22, 10, tone(r.gain), 'right', 81);
        text(reportPct(r.pct), 550, y + 22, 10.4, tone(r.pct), 'right', 57);
      } else {
        text(
          r.q ? price(r.q.price, r.market) : 'Fiyat Eksik',
          258,
          y + 18,
          10,
          r.q ? ink : amber,
          'right',
          92,
        );
        text('Ort. ' + price(r.avg, r.market), 258, y + 33, 8.6, dim, 'right', 93);
        text(
          r.value == null ? 'Hesaplanamadı' : money(r.value),
          378,
          y + 18,
          10.2,
          r.value == null ? amber : ink,
          'right',
          112,
        );
        text(money(r.cost), 378, y + 33, 9.3, dim, 'right', 112);
        text(r.gain == null ? 'Yok' : signedTL(r.gain), 478, y + 22, 10.5, tone(r.gain), 'right', 94);
        text(reportPct(r.pct), 550, y + 22, 11, tone(r.pct), 'right', 65);
      }
      const detail = r.q ? compact(r.q.source || 'Piyasa') + ' · ' + when(r.q) : 'Fiyat Alınamadı';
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
    text('Varlık Dağılımı', 36, 315, 14);
    text('Portföydeki Payı', 244, 315, 9.3, dim, 'right', 85);
    text('Piyasa Değeri', 357, 315, 9.3, dim, 'right', 103);
    text('Kazanç / Kayıp', 465, 315, 9.3, dim, 'right', 100);
    text('Getiri', 559, 315, 9.3, dim, 'right', 82);
    const valued = rows.filter((r) => r.value !== null);
    const top = valued.slice(0, valued.length > 7 ? 6 : 7);
    const others = valued.slice(top.length);
    if (others.length)
      top.push({
        other: true,
        value: others.reduce((sum, r) => sum + r.value, 0),
        gain: others.reduce((sum, r) => sum + r.gain, 0),
        opening: others.reduce((sum, r) => sum + (r.opening || 0), 0),
        cost: others.reduce((sum, r) => sum + r.cost, 0),
      });
    let x = 36;
    for (const [i, r] of top.entries()) {
      const w = (523 * share(r, t)) / 100;
      if (w > 0) box(x, 329, Math.max(0.2, w - 1.4), 10, hues[i]);
      x += w;
      const y = 360 + i * 25;
      dot(40, y - 3, 3.5, hues[i]);
      if (!r.other) await emblem(r, 50, y - 3, 20);
      text(
        r.other ? 'Diğer Varlıklar (' + others.length + ')' : label(r),
        r.other ? 50 : 76,
        y,
        10,
        ink,
        'left',
        r.other ? 115 : 98,
      );
      text('%' + fixedNumber(share(r, t)), 244, y, 10, dim, 'right', 62);
      text(money(r.value), 357, y, 10.3, ink, 'right', 106);
      text(signedTL(r.gain), 465, y, 10, tone(r.gain), 'right', 101);
      text(
        reportPct(
          session ? (r.other ? returnOnCost(r.value, r.opening) : r.pct) : returnOnCost(r.value, r.cost),
        ),
        559,
        y,
        10.6,
        tone(r.gain),
        'right',
        82,
      );
    }
    if (!top.length)
      text(
        session
          ? 'Seans verileri yetersiz. Her pozisyon için veri durumu sonraki sayfalarda.'
          : 'Güncel değer hesaplanamadı. Tüm pozisyonlar ve maliyetleri sonraki sayfalarda.',
        36,
        365,
        11,
        dim,
      );
    y = top.length ? Math.max(448, Math.round(369 + top.length * 25)) : 411;
  }
  text('Öne Çıkanlar', 36, y, 15);
  const topProfit = pdf.winners[0],
    best = pdf.bestReturns[0];
  for (const [i, [name, r, amount, ic]] of [
    ['En Yüksek Kazanç', topProfit, topProfit ? signedTL(topProfit.gain) : '', 'invest'],
    ['En Yüksek Getiri Oranı', best, best ? reportPct(best.pct) : '', 'plotline'],
  ].entries()) {
    const left = 36 + i * 267;
    box(left, y + 12, 256, 60, '#eaf6f0');
    await glyph(ic, green, left + 12, y + 21, 15);
    text(name, left + 34, y + 33, 10, green);
    if (r) await emblem(r, left + 11, y + 53, 21);
    text(
      r ? label(r) : 'Bu ölçüte uyan varlık yok.',
      left + (r ? 39 : 13),
      y + 57,
      10.5,
      ink,
      'left',
      r ? 98 : 222,
    );
    text(amount, left + 242, y + 57, 11.8, green, 'right', 100);
  }
  const stocks = rows.some((r) => r.market === 'us' || (r.market === 'bist' && r.symbol !== 'ALTIN.S1'));
  const signals = session
    ? pdf.losers.slice(0, 3)
    : (stocks ? pdf.rebound : pdf.bestReturns).slice(0, 3);
  const sy = y + (shortReport ? 92 : 98);
  text(
    session
      ? 'En Çok Düşenler'
      : stocks
        ? 'Yükselen Ancak Maliyetini Karşılamayan Hisseler'
        : 'Getiri Oranına Göre İlk Üç Varlık',
    36,
    sy,
    11.5,
  );
  for (const [i, r] of signals.entries()) {
    const left = 36 + i * 176;
    await emblem(r, left, sy + 17, 18);
    text(label(r), left + 23, sy + 20, 9.5, ink, 'left', 85);
    text(reportPct(r.pct), left + 160, sy + 20, 10, tone(r.pct), 'right', 50);
  }
  if (!signals.length)
    text(
      session
        ? 'Düşüş kaydedilen pozisyon yok.'
        : stocks
          ? 'Bu ölçütleri karşılayan hisse bulunmuyor.'
          : 'Güncel verilerle kazanç sağlayan bir pozisyon bulunmuyor.',
      36,
      sy + 20,
      10,
      dim,
    );
  text(
    session
      ? methodText + ' değişimler, aynı işlem gününün fiyatlarıyla hesaplanır.'
      : stocks
        ? 'Fiyatı önceki kapanışın üzerine çıkan hisseler arasından alış maliyetine en çok yaklaşanlar gösterilir.'
        : 'Varlıklar, TL cinsinden alış maliyetine göre hesaplanan getiri oranına göre sıralanır.',
    36,
    sy + 39,
    9.1,
    dim,
    'left',
    523,
  );
  const warn = t.missing + pdf.saved + pdf.stale + pdf.references;
  box(36, 696, 523, 89, warn ? '#fff5e8' : grey);
  text(warn ? 'Veri Durumu' : 'Hesaplama Notu', 49, 716, 10.5, warn ? amber : green);
  const method = session
    ? 'Seans getirisi, fiyat farkının açılış fiyatına oranıdır. Toplamda her pozisyon açılış değeriyle ağırlıklandırılır.'
    : 'Getiri, elindeki varlığın güncel değeri ile alış maliyeti arasındaki farkın bu maliyete oranıdır.';
  const note = session
    ? 'Güncel miktarlar esas alınır. Eksik seans verileri toplamdan çıkarılır. İki değer için de aynı kur kullanılır.'
    : pdf.references
      ? 'Gösterge fiyatı veya kuru (' +
        pdf.providers +
        ') kullanılan varlıklar toplama katılır ancak öne çıkarılmaz.'
      : warn
        ? 'Fiyatı veya kuru eksik varlıklar hesaplama dışında tutulur. Eski fiyatlar tabloda belirtilir.'
        : 'Alış komisyonları ve kur farkları hesaba katılır. Satılan paylar bu oranı etkilemez.';
  const legend = session
    ? 'İşlem günü · ' +
      pdf.sessionDate.split('-').reverse().join('.') +
      '     Birim fiyatlar işlem para biriminde, tutarlar TL cinsindendir.'
    : shortReport
      ? 'Güncel değer ve maliyet TL cinsindendir. Birim fiyat, işlem yapılan para birimiyle gösterilir.'
      : 'Portföydeki pay, her varlığın raporda yer alan toplam piyasa değeri içindeki ağırlığını gösterir.';
  const statusLine = `Eksik Veri · ${t.missing}      Kayıtlı Fiyat · ${pdf.saved}      Önceki Fiyat · ${pdf.stale}      Gösterge · ${pdf.references}`;
  text(warn ? statusLine : method, 49, 736, 9.3, ink, 'left', 499);
  text(note, 49, 754, 9.2, dim, 'left', 499);
  text(warn ? method : legend, 49, 772, 9.2, dim, 'left', 499);
  if (shortReport) return;
  for (let startAt = 0; startAt < rows.length; startAt += perPage) {
    await start(2 + startAt / perPage);
    const items = rows.slice(startAt, startAt + perPage);
    text('Pozisyon Ayrıntıları', 36, 88, 19);
    text(
      rows.length === items.length
        ? rows.length + ' Açık Pozisyon'
        : 'Bu Sayfada ' + items.length + ' Pozisyon · Toplam ' + rows.length,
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
          rows.length === items.length ? 'Kazanç ve Kayıp Karşılaştırması' : 'Bu Sayfadaki Pozisyonlar',
          36,
          labelY,
          14,
        );
        text('Kayıp', 293, labelY, 9, red, 'right');
        text('Kazanç', 310, labelY, 9, green);
        const step = Math.min(29, (781 - labelY - 24) / (bars.length - 1));
        for (const [i, r] of bars.entries()) {
          const cy = labelY + 24 + i * step;
          const w = (Math.abs(r.gain) * 136) / max;
          await emblem(r, 36, cy, Math.min(19, step - 1.5));
          text(label(r), 60, cy + 3, 9.7, ink, 'left', 97);
          box(166, cy - 3, 272, 6, grey);
          if (w) box(r.gain >= 0 ? 302 : 302 - w, cy - 3, w, 6, r.gain > 0 ? '#0b9973' : '#dc6468');
          box(301.6, cy - 6, 0.8, 12, dim);
          text(signedTL(r.gain), 559, cy + 3, 10, tone(r.gain), 'right', 113);
        }
      }
    }
    text(
      session
        ? legend
        : 'Birim fiyat ve ortalama birim maliyeti, işlemin yapıldığı para birimiyle gösterilir. Diğer tutarlar TL cinsindendir.',
      36,
      bottom,
      9,
      dim,
      'left',
      523,
    );
    text(
      session
        ? method
        : 'Getiri, eldeki miktarın alış maliyetine göre hesaplanır. Bu hesapta alış komisyonları ve kur farkları dikkate alınır.',
      36,
      bottom + 17,
      9,
      dim,
      'left',
      523,
    );
    text(
      session
        ? note
        : 'Tüm saatler İstanbul saatidir. Önceki seansa ait fiyatlar ve 24 saatten eski veriler ayrıca işaretlenir.',
      36,
      bottom + 34,
      9,
      dim,
      'left',
      523,
    );
  }
}
