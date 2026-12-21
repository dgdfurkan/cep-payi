import { add, now, range, select, sum, short, label, money, balance } from './domain.js';

export const WINDOWS = {
  day: 'Bugün',
  week: 'Hafta başından beri',
  month: 'Ay başından beri',
  payday: 'Maaş gününden beri',
};
export const OUTPUTS = {
  brief: 'Kısa özet',
  table: 'Özet ve tablo',
  chart: 'Özet ve grafik',
  both: 'Özet, tablo ve grafik',
};
export const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export function localTime(date, time) {
  // Sunucu ve telefonun kendi saat diliminden bağımsız İstanbul saati.
  const utc = Date.parse(date + 'T' + time + ':00Z');
  const wall = now(utc);
  return utc + (utc - Date.parse(wall.date + 'T' + wall.time + ':00Z'));
}
export function nextRun(rule, after = Date.now()) {
  if (!rule.enabled) return null;
  let date = now(after).date;
  if (date < rule.start) date = rule.start;
  if (localTime(date, rule.time) <= after) date = add(date, 1);
  if (rule.mode === 'interval') {
    const days = (Date.parse(date) - Date.parse(rule.start)) / 86400000;
    date = add(date, (rule.step - (days % rule.step)) % rule.step);
  } else {
    const wd = (new Date(date + 'T12:00Z').getUTCDay() + 6) % 7;
    const n = Math.min(...rule.days.map((d) => (d - 1 - wd + 7) % 7));
    date = add(date, n);
  }
  return localTime(date, rule.time);
}
export const repeatText = (r) =>
  (r.mode === 'days'
    ? r.days.length === 7
      ? 'Her gün'
      : r.days.map((d) => DAYS[d - 1]).join(', ')
    : r.step === 1
      ? 'Her gün'
      : r.step + ' günde bir') +
  ' · ' +
  r.time;
export const nextText = (r, at = Date.now()) => {
  if (!r.enabled) return 'Duraklatıldı';
  const { date, time } = now(nextRun(r, at));
  return short(date) + ' · ' + time;
};
export function snapshot(state, rule, stamp) {
  const { date, time } = stamp;
  const month = rule.period === 'payday' ? 'payday' : 'calendar';
  const period = rule.period === 'payday' ? 'month' : rule.period;
  const prefs = { ...state.prefs, month };
  const { from } = range(prefs, date, period);
  const scoped = {
    prefs,
    entries: state.entries.filter((e) => e.date < date || (e.date === date && e.time <= time)),
  };
  const entries = select(scoped, date, period, rule.scope);
  const spent = sum(entries);
  const limit = prefs.limits[rule.scope]?.[period];
  const left = limit ? limit - spent : null;
  const summary = [
    label(prefs, rule.scope) + ' · ' + WINDOWS[rule.period],
    (from === date ? short(date, true) : short(from) + ' ile ' + short(date, true) + ' arası') +
      ' · ' +
      time,
    'Harcama · ' + money(spent),
    ...(limit ? ['Limit · ' + money(limit), balance(left)] : ['Bu dönem için limit belirlenmedi.']),
  ];
  return {
    scoped,
    query: { category: rule.scope, period, date, format: rule.format },
    spent,
    limit,
    left,
    from,
    summary,
  };
}
