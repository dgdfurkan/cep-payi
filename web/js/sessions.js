import { now, add } from './domain.js';
export const sessions = {
  'bist-open': 'Borsa İstanbul Açılışı',
  'bist-close': 'Borsa İstanbul Kapanışı',
  'us-open': 'ABD Borsalarının Açılışı',
  'us-close': 'ABD Borsalarının Kapanışı',
};
// Pay piyasası iş günleri. Kaynaklar ve güncelleme yılları README'de.
const holidays = {
  bist: {
    2026: '0101 0320 0321 0322 0423 0501 0519 0527 0528 0529 0530 0715 0830 1029',
    2027: '0101 0309 0310 0311 0423 0501 0516 0517 0518 0519 0715 0830 1029',
  },
  us: {
    2026: '0101 0119 0216 0403 0525 0619 0703 0907 1126 1225',
    2027: '0101 0118 0215 0326 0531 0618 0705 0906 1125 1224',
    2028: '0117 0221 0414 0529 0619 0704 0904 1123 1225',
  },
};
const half = {
  bist: { 2026: '0319 0526 1028', 2027: '0308 1028' },
  us: { 2026: '1127 1224', 2027: '1126', 2028: '0703 1124' },
};
const newYork = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/New_York',
  hour: '2-digit',
  hourCycle: 'h23',
});
export function nextSession(key, after = Date.now()) {
  if (!Object.hasOwn(sessions, key)) throw Error('Seans seçimi geçersiz.');
  const [m, phase] = key.split('-'),
    open = phase === 'open';
  let d = add(now(after).date, -1);
  for (let n = 0; n < 20; n++, d = add(d, 1)) {
    const day = new Date(d + 'T12:00Z'),
      y = d.slice(0, 4),
      md = d.slice(5).replace('-', '');
    if ([0, 6].includes(day.getUTCDay()) || holidays[m][y]?.includes(md)) continue;
    const early = half[m][y]?.includes(md);
    // New York'ta yaz saati geçişleri pazar gününe denk gelir.
    const target =
      m === 'bist'
        ? Date.parse(d + 'T' + (open ? '10:00' : early ? '12:40' : '18:10') + ':00+03:00')
        : day.getTime() + ((open ? 9.5 : early ? 13 : 16) - Number(newYork.format(day))) * 3600000;
    if (target > after) return target;
  }
  throw Error('Seans saati bulunamadı.');
}
