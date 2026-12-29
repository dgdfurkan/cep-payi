import { money, now } from '../web/js/domain.js';
import {
  assetName,
  cryptoMarket,
  markets,
  positions,
  totals,
  tradeCents,
  returnOnCost,
} from '../web/js/invest.js';
import { isStock } from '../web/js/returns.js';
import { sessions, phases, isExchange, nextSession } from '../web/js/sessions.js';

const nyDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const exchangeDay = (market, at) => (market === 'us' ? nyDay.format(at) : now(at).date);
export const fixedNumber = (n, places = 2) =>
  n.toLocaleString('tr-TR', { maximumFractionDigits: places });
export const reportPct = (n) =>
  n == null ? 'Yok' : (n < 0 ? '-' : n > 0 ? '+' : '') + '%' + fixedNumber(Math.abs(n));
export const signedTL = (n) => (n > 0 ? '+' : '') + money(n);
export const inScope = (row, market) =>
  row.quantity > 0 &&
  (market === 'all' || row.market === market || (market === 'crypto' && cryptoMarket(row.market)));
// Piyasa günü ABD kapanışında İstanbul tarihinden farklı olabilir.
export function sessionWindow(market, at) {
  const date = exchangeDay(market, at);
  const start = Date.parse(date + 'T00:00:00+03:00');
  return {
    date,
    open: nextSession(market + '-open', start),
    close: nextSession(market + '-close', start),
  };
}
export function hasOpening(q, market, date) {
  return (
    Number.isFinite(q?.open) &&
    q.open > 0 &&
    exchangeDay(market, q.at) === date &&
    (!q.openDate || q.openDate === date)
  );
}
export function hasClosing(q, market, window) {
  // Son dakikadan eski bir anlık değer, kapanış kabul edilmez.
  return q?.at >= window.close - 60000 && exchangeDay(market, q.at) === window.date;
}
function sessionPosition(row, window, at, closing) {
  const { q, market, fx, rate, quantity } = row;
  const same = q && exchangeDay(market, q.at) === window.date;
  const open = same && hasOpening(q, market, window.date) ? q.open : null;
  const reason =
    at < window.open
      ? 'Seans Başlamadı'
      : !q
        ? 'Fiyat Eksik'
        : !same || q.at < window.open - 300000 || q.at > at + 60000
          ? 'Seans Dışı'
          : q.cached || q.daily || q.referenceOnly
            ? 'Fiyat Eski'
            : !open
              ? 'Açılış Eksik'
              : closing && !hasClosing(q, market, window)
                ? 'Kapanış Eksik'
                : row.value == null || fx?.cached || fx?.referenceOnly || (fx && at - fx.at > 86400000)
                  ? 'Kur Eksik'
                  : '';
  const opening = reason ? null : tradeCents({ quantity, price: open, fx: rate });
  const value = reason ? null : row.value;
  const pct = reason ? null : returnOnCost(q.price, open);
  return {
    ...row,
    reason,
    open,
    opening,
    value,
    gain: reason ? null : value - opening,
    pct,
    dayPct: pct,
  };
}
export function portfolioData(trades, prices, key, at = Date.now()) {
  const [market, phase] = key.split('-');
  const title =
    market === 'all' ? 'Portföy Özeti' : market === 'crypto' ? 'Kripto Paralar' : markets[market];
  const heading = sessions[key] || title;
  const window = isExchange(market) && sessions[key] ? sessionWindow(market, at) : null;
  const closing = !!window && phase === 'close' && at >= window.close;
  const rows = positions(trades, prices)
    .filter((r) => inScope(r, market))
    .map((r) => {
      const saved = !!(r.q?.cached || r.fx?.cached);
      const reference = !!(r.q?.referenceOnly || r.fx?.referenceOnly);
      const earlierSession =
        isExchange(r.market) && r.q && exchangeDay(r.market, r.q.at) !== exchangeDay(r.market, at);
      const stale = !!(
        earlierSession ||
        (r.q?.daily && isExchange(r.market)) ||
        (r.q && at - r.q.at > 86400000) ||
        (r.fx && at - r.fx.at > 86400000)
      );
      const change = r.q?.dayPct;
      const item = {
        ...r,
        saved,
        stale,
        reference,
        dayPct: Number.isFinite(change) && !saved && !stale ? change : null,
      };
      return window ? sessionPosition(item, window, at, closing) : item;
    })
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.key.localeCompare(b.key, 'tr'));
  const valued = rows.filter((r) => r.value != null);
  const current = valued.filter((r) => !r.saved && !r.stale && !r.reference);
  const positiveDelta = current.filter((r) => r.dayPct > 0).sort((a, b) => b.dayPct - a.dayPct);
  const winners = current.filter((r) => r.gain > 0).sort((a, b) => b.gain - a.gain);
  // Seans raporu açılış fiyatına, anlık portföy raporu kalan alış maliyetine dayanır.
  const byReturn = (a, b) => b.pct - a.pct || b.gain - a.gain;
  const bestReturns = winners.filter((r) => r.pct != null).sort(byReturn);
  const rebound = window
    ? []
    : positiveDelta.filter((r) => isStock(r) && r.gain < 0 && r.pct != null).sort(byReturn);
  const total = totals(rows);
  if (window) {
    total.opening = valued.reduce((n, r) => n + r.opening, 0);
    total.gain = total.value - total.opening;
    total.pct = returnOnCost(total.value, total.opening);
    delete total.cost;
    delete total.allCost;
    delete total.realized;
  }
  const stamp = now(at);
  const keyDate = stamp.date + '-' + stamp.time.replace(':', '');
  return {
    finance: true,
    title,
    heading,
    phase: phases[phase],
    market,
    stamp,
    scope: { from: stamp.date, to: stamp.date },
    filename: 'Cep-Payi-' + key + '-' + keyDate + '.pdf',
    rows,
    total,
    session: !!window,
    closing,
    sessionDate: window?.date,
    losers: current.filter((r) => r.pct < 0).sort((a, b) => a.pct - b.pct),
    saved: valued.filter((r) => r.saved).length,
    references: valued.filter((r) => r.reference).length,
    providers: [
      ...new Set(
        valued
          .flatMap((r) => [r.q, r.fx])
          .filter((q) => q?.referenceOnly)
          .map((q) => q.source.split(' · ')[0]),
      ),
    ].join(' ve '),
    stale: valued.filter((r) => r.stale && !r.saved).length,
    gains: valued.filter((r) => r.gain > 0).length,
    losses: valued.filter((r) => r.gain < 0).length,
    winners,
    bestReturns,
    positiveDelta,
    rebound,
  };
}

export const positionCounts = (pdf) =>
  pdf.rows.length + ' Açık Pozisyon · ' + pdf.total.priced + ' Fiyat Bulundu';

function sessionCaption(pdf) {
  const { total: t, heading, stamp, sessionDate, closing } = pdf;
  const parts = [
    `<b>${heading}</b>\n${sessionDate.split('-').reverse().join('.')} · Seans Günü\n${stamp.date !== sessionDate ? stamp.date.split('-').reverse().join('.') + ' · ' : ''}${stamp.time} TSİ\n${positionCounts(pdf)}`,
  ];
  if (t.priced) {
    parts.push(
      `<b>Seansın Özeti</b>\nAçılış Değeri · ${money(t.opening)}\n${closing ? 'Kapanış Değeri' : 'Güncel Değer'} · ${money(t.value)}\n<b>${t.gain < 0 ? 'Kayıp' : t.gain > 0 ? 'Kazanç' : 'Değişim'} · ${signedTL(t.gain)} (${reportPct(t.pct)})</b>`,
    );
    parts.push(
      `${pdf.gains} Yükselen · ${pdf.losses} Düşen · ${t.priced - pdf.gains - pdf.losses} Yatay`,
    );
    const list = (label, rows) => {
      if (rows.length)
        parts.push(
          '<b>' +
            label +
            '</b>\n' +
            rows
              .slice(0, 3)
              .map(
                (r, i) => `${i + 1}. <b>${assetName(r)}</b> · ${reportPct(r.pct)} · ${signedTL(r.gain)}`,
              )
              .join('\n'),
        );
    };
    list('En Çok Yükselenler', pdf.bestReturns);
    list('En Çok Düşenler', pdf.losers);
  } else parts.push('<b>Seans verileri henüz yeterli değil.</b>');
  if (t.missing) {
    const names = pdf.rows.filter((r) => r.reason).map(assetName);
    parts.push(
      `<b>Eksik Veri · ${t.missing}</b>\n${names.slice(0, 5).join(', ')}${names.length > 5 ? ' ve ' + (names.length - 5) + ' diğer varlık' : ''} hesaplamaya katılmadı.`,
    );
  }
  parts.push(
    t.priced
      ? `<i>${closing ? 'Açılıştan kapanışa' : 'Açılıştan son fiyata'} değişim, elindeki güncel miktarlar üzerinden hesaplandı. Fiyatlar gecikebilir. Ayrıntılar PDF’de.</i>`
      : '<i>Eksik fiyatların ayrıntılarını PDF’de bulabilirsin.</i>',
  );
  // Telegram sınırına yaklaşılırsa sıralamaları satır bütünlüğünü bozmadan kısalt.
  while (parts.join('\n\n').length > 1024) {
    const i = parts.findIndex((x) => x.includes('1. <b>'));
    if (i < 0) break;
    if (parts[i].includes('2. <b>')) parts[i] = parts[i].split('\n').slice(0, -1).join('\n');
    else parts.splice(i, 1);
  }
  return parts.join('\n\n');
}
export function reportCaption(pdf) {
  if (pdf.session) return sessionCaption(pdf);
  const t = pdf.total,
    lines = ['<b>' + pdf.heading + '</b>', positionCounts(pdf) + ' · ' + pdf.stamp.time + ' TSİ'];
  if (t.priced)
    lines.push(
      '',
      '<b>Portföy Özeti</b>',
      (t.missing ? 'Fiyatı Bulunanlar' : 'Piyasa Değeri') + ' · ' + money(t.value),
      'Alış Maliyeti · ' + money(t.cost),
      '<b>Kazanç / Kayıp · ' + signedTL(t.gain) + '</b>',
      'Maliyete Göre Getiri · ' + (t.pct == null ? 'Hesaplanamadı' : reportPct(t.pct)),
    );
  if (pdf.winners.length)
    lines.push(
      '',
      '<b>Öne Çıkanlar</b>',
      '1. En Yüksek Kazanç · ' + assetName(pdf.winners[0]) + ' · ' + signedTL(pdf.winners[0].gain),
    );
  const best = pdf.bestReturns[0];
  if (best) lines.push('2. En Yüksek Getiri Oranı · ' + assetName(best) + ' · ' + reportPct(best.pct));
  if (t.missing || pdf.references || pdf.saved || pdf.stale) lines.push('', '<b>Veri Durumu</b>');
  if (t.missing) {
    lines.push(
      t.missing + ' varlık için fiyat veya kur alınamadığından bu varlıklar hesaplamaya katılmadı.',
    );
    const codes = pdf.rows
      .filter((r) => r.value == null)
      .map((r) => assetName(r) + (cryptoMarket(r.market) ? ' (' + markets[r.market] + ')' : ''));
    lines.push(
      codes.slice(0, 5).join(', ') +
        (codes.length > 5 ? ' ve ' + (codes.length - 5) + ' varlık daha' : ''),
    );
  }
  if (pdf.references)
    lines.push(
      pdf.references + ' pozisyonda ' + pdf.providers + ' gösterge fiyatı veya kuru kullanıldı.',
    );
  if (pdf.saved || pdf.stale) lines.push('Önceki fiyatla değerlenen pozisyonlar PDF’de işaretlendi.');
  lines.push('', '<i>Fiyatlar gecikmeli olabilir. Ayrıntılar PDF’de.</i>');
  return lines.join('\n');
}
