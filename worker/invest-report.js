import { money, now } from '../web/js/domain.js';
import { assetName, cryptoMarket, markets, positions, totals } from '../web/js/invest.js';
import { isStock } from '../web/js/returns.js';
import { sessions, phases, isExchange } from '../web/js/sessions.js';

const nyDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const exchangeDay = (market, at) => (market === 'us' ? nyDay.format(at) : now(at).date);
export const fixedNumber = (n, places = 2) =>
  n.toLocaleString('tr-TR', { maximumFractionDigits: places });
export const reportPct = (n) =>
  n == null ? 'Yok' : (n < 0 ? '-' : n > 0 ? '+' : '') + '%' + fixedNumber(Math.abs(n));
export const signedTL = (n) => (n > 0 ? '+' : '') + money(n);
export const inScope = (row, market) =>
  row.quantity > 0 &&
  (market === 'all' || row.market === market || (market === 'crypto' && cryptoMarket(row.market)));
export function portfolioData(trades, prices, key, at = Date.now()) {
  const [market, phase] = key.split('-');
  const title =
    market === 'all' ? 'Portföy Özeti' : market === 'crypto' ? 'Kripto Paralar' : markets[market];
  const heading = sessions[key] || title;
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
      return {
        ...r,
        saved,
        stale,
        reference,
        dayPct: Number.isFinite(change) && !saved && !stale ? change : null,
      };
    })
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.key.localeCompare(b.key, 'tr'));
  const valued = rows.filter((r) => r.value != null);
  const current = valued.filter((r) => !r.saved && !r.stale && !r.reference);
  const positiveDelta = current.filter((r) => r.dayPct > 0).sort((a, b) => b.dayPct - a.dayPct);
  const winners = current.filter((r) => r.gain > 0).sort((a, b) => b.gain - a.gain);
  // Son seansın yönü yalnızca toparlanma işaretidir. Sıralama ve oranlar kalan maliyete dayanır.
  const byReturn = (a, b) => b.pct - a.pct || b.gain - a.gain;
  const bestReturns = winners.filter((r) => r.pct != null).sort(byReturn);
  const rebound = positiveDelta.filter((r) => isStock(r) && r.gain < 0 && r.pct != null).sort(byReturn);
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
    total: totals(rows),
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

export function reportCaption(pdf) {
  const t = pdf.total,
    lines = ['<b>' + pdf.heading + '</b>', positionCounts(pdf) + ' · ' + pdf.stamp.time + ' TSİ'];
  if (t.priced)
    lines.push(
      (t.missing ? 'Fiyatı Bulunanlar' : 'Piyasa Değeri') + ' · ' + money(t.value),
      'Alış Maliyeti · ' + money(t.cost),
      'Kazanç / Kayıp · ' + signedTL(t.gain),
      'Maliyete Göre Getiri · ' + (t.pct == null ? 'Hesaplanamadı' : reportPct(t.pct)),
    );
  if (pdf.winners.length)
    lines.push(
      'En Yüksek Kazanç · ' + assetName(pdf.winners[0]) + ' · ' + signedTL(pdf.winners[0].gain),
    );
  const best = pdf.bestReturns[0];
  if (best) lines.push('En Yüksek Getiri Oranı · ' + assetName(best) + ' · ' + reportPct(best.pct));
  if (t.missing) {
    lines.push(
      t.missing + ' varlık için fiyat veya kur alınamadığından bu varlıklar hesaplamaya katılmadı.',
    );
    const codes = pdf.rows
      .filter((r) => r.value == null)
      .map((r) => assetName(r) + (cryptoMarket(r.market) ? ' (' + markets[r.market] + ')' : ''));
    lines.push(
      codes.slice(0, 10).join(', ') +
        (codes.length > 10 ? ' ve ' + (codes.length - 10) + ' varlık daha' : ''),
    );
  }
  if (pdf.references)
    lines.push(
      pdf.references + ' pozisyonda ' + pdf.providers + ' gösterge fiyatı veya kuru kullanıldı.',
    );
  if (pdf.saved || pdf.stale) lines.push('Önceki fiyatla değerlenen pozisyonlar PDF’de işaretlendi.');
  lines.push('Fiyatlar gecikmeli olabilir. Ayrıntılar PDF’de.');
  return lines.join('\n');
}
