import { now, add } from './domain.js';
export const sessionGroups = {
  bist: 'Borsa İstanbul',
  us: 'ABD Borsaları',
  binance: 'Binance',
  binancetr: 'Binance TR',
  gold: 'Altın',
  fx: 'Döviz',
};
export const phases = {
  open: 'Açılış',
  morning: 'Sabah',
  noon: 'Öğle',
  close: 'Kapanış',
  evening: 'Akşam',
};
export const isExchange = (m) => m === 'bist' || m === 'us';
export const sessions = Object.fromEntries(
  Object.entries(sessionGroups).flatMap(([m, label]) =>
    (isExchange(m) ? ['open', 'noon', 'close'] : ['morning', 'noon', 'evening']).map((phase) => [
      m + '-' + phase,
      label + ' · ' + phases[phase],
    ]),
  ),
);
export const offsets = [0, 5, 10, 15, 20, 30, 45, 60];
export function validSessionTime(key, value) {
  return (
    Object.hasOwn(sessions, key) &&
    ((typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)) ||
      (/-(open|close)$/.test(key) && offsets.includes(value)))
  );
}
export const defaultTime = (key) =>
  ({
    morning: '09:00',
    evening: '18:00',
    noon: key === 'us-noon' ? undefined : '13:00',
    open: 15,
    close: 15,
  })[key.split('-')[1]];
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
const istanbul = (d, time) => Date.parse(d + 'T' + time + ':00+03:00');
function next(key, after, setting) {
  if (!Object.hasOwn(sessions, key) || (setting !== undefined && !validSessionTime(key, setting)))
    throw Error('Seans seçimi geçersiz.');
  const [m, phase] = key.split('-'),
    calendar = m === 'us' ? 'us' : 'bist';
  let d = add(now(after).date, -1);
  for (let n = 0; n < 25; n++, d = add(d, 1)) {
    const day = new Date(d + 'T12:00Z'),
      y = d.slice(0, 4),
      md = d.slice(5).replace('-', '');
    if ([0, 6].includes(day.getUTCDay()) || holidays[calendar][y]?.includes(md)) continue;
    const early = half[calendar][y]?.includes(md);
    // ABD'de seans günü New York tarihidir. Cuma kapanışı İstanbul'da cumartesiye taşınabilir.
    const ny = (h) => day.getTime() + (h - Number(newYork.format(day))) * 3600000;
    const open = m === 'us' ? ny(9.5) : istanbul(d, '10:00');
    const close = m === 'us' ? ny(early ? 13 : 16) : istanbul(d, early ? '12:40' : '18:10');
    const fixed = typeof setting === 'string';
    let target;
    if (fixed) {
      const nextDay = m === 'us' && phase === 'close' && setting < '06:00';
      target = istanbul(nextDay ? add(d, 1) : d, setting);
    } else if (phase === 'noon') target = m === 'us' ? ny(13) : istanbul(d, '13:00');
    else target = (phase === 'open' ? open : close) + setting * 60000;
    if (phase === 'noon' && isExchange(m) && early && target >= close) continue;
    if (target > after) return target;
  }
  throw Error('Seans saati bulunamadı.');
}
// Piyasanın takvim saati ve kullanıcının rapor saati birbirinden ayrı tutulur.
export function nextSession(key, after = Date.now()) {
  return next(key, after, /-(open|close)$/.test(key) ? 0 : defaultTime(key));
}
export function nextReport(key, after = Date.now(), times = {}) {
  return next(key, after, times?.[key] ?? defaultTime(key));
}
