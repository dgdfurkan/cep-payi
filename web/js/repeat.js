import {
  add,
  now,
  range,
  selectBetween,
  sum,
  short,
  span,
  label,
  money,
  balance,
  monthAt,
} from './domain.js';

export const WINDOWS = {
  day: 'Bugün',
  week: 'Hafta Başından Beri',
  previousWeek: 'Geçen Hafta',
  month: 'Ay Başından Beri',
  previousMonth: 'Geçen Ay',
  payday: 'Maaş Gününden Beri',
  last7: 'Son 7 Gün',
  last30: 'Son 30 Gün',
  custom: 'Özel Tarih Aralığı',
};
export const OUTPUTS = {
  pdf: 'Ayrıntılı Rapor (PDF)',
  brief: 'Kısa Özet',
  table: 'Özet ve Tablo',
  chart: 'Özet ve Grafik',
  both: 'Özet, Tablo ve Grafik',
};
export const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export function localTime(date, time) {
  // Sunucu ve telefonun kendi saat diliminden bağımsız İstanbul saati.
  const utc = Date.parse(date + 'T' + time + ':00Z');
  const wall = now(utc);
  return utc + (utc - Date.parse(wall.date + 'T' + wall.time + ':00Z'));
}
const monthlyDay = (r) => (r.monthEnd ? 31 : Number(r.start.slice(-2)));
export function nextRun(rule, after = Date.now()) {
  if (!rule.enabled) return null;
  let date = now(after).date;
  if (date < rule.start) date = rule.start;
  // Sabit aralık tamamlanmadan ilk raporu göndermeyiz.
  if (rule.period === 'custom' && date < rule.to) date = rule.to;
  if (localTime(date, rule.time) <= after) date = add(date, 1);
  if (rule.mode === 'once') {
    if (date !== rule.start) return null;
  } else if (rule.mode === 'monthly') {
    // Şubatta ay sonuna çekilen 29, 30 ve 31 Martta asıl gününe döner.
    const day = monthlyDay(rule);
    const candidate = monthAt(date, 0, day);
    date = candidate < date ? monthAt(date, 1, day) : candidate;
  } else if (rule.mode === 'interval') {
    const days = (Date.parse(date) - Date.parse(rule.start)) / 86400000;
    date = add(date, (rule.step - (days % rule.step)) % rule.step);
  } else {
    const wd = (new Date(date + 'T12:00Z').getUTCDay() + 6) % 7;
    const n = Math.min(...rule.days.map((d) => (d - 1 - wd + 7) % 7));
    date = add(date, n);
  }
  return localTime(date, rule.time);
}
// Kesinti birden fazla gönderimi kapsarsa yalnızca en son planlanan anı kullan.
export function latestDue(rule, due, at) {
  const second = nextRun(rule, due);
  if (second == null || second > at) return due;
  const days = rule.mode === 'monthly' ? 32 : rule.mode === 'interval' ? rule.step : 7;
  let candidate = nextRun(rule, Math.max(due, at - days * 86400000));
  let last = due;
  while (candidate != null && candidate <= at) {
    last = candidate;
    candidate = nextRun(rule, last);
  }
  return last;
}
export function repeatText(r) {
  let title;
  if (r.mode === 'once') title = 'Bir Kez · ' + short(r.start, true);
  else if (r.mode === 'monthly')
    title = monthlyDay(r) === 31 ? 'Her ayın son günü' : 'Her ayın ' + monthlyDay(r) + '. günü';
  else if (r.mode === 'days')
    title = r.days.length === 7 ? 'Her gün' : r.days.map((d) => DAYS[d - 1]).join(', ');
  else title = r.step === 1 ? 'Her gün' : r.step + ' günde bir';
  return title + ' · ' + r.time;
}
export const nextText = (r, at = Date.now()) => {
  if (!r.enabled) return 'Duraklatıldı';
  const next = nextRun(r, at);
  if (next == null) return 'Gönderim zamanı geçti.';
  const { date, time } = now(next);
  return short(date, true) + ' · ' + time;
};
export function reportWindow(prefs, rule, date) {
  switch (rule.period) {
    case 'custom':
      return { from: rule.from, to: rule.to, unit: null };
    case 'last7':
    case 'last30':
      return { from: add(date, rule.period === 'last7' ? -6 : -29), to: date, unit: null };
    case 'previousWeek':
    case 'previousMonth': {
      const unit = rule.period === 'previousWeek' ? 'week' : 'month';
      const start =
        unit === 'month'
          ? monthAt(date, 0)
          : add(date, -((new Date(date + 'T12:00Z').getUTCDay() + 6) % 7));
      return { ...range({ ...prefs, month: 'calendar' }, add(start, -1), unit), unit };
    }
    default: {
      const unit = rule.period === 'payday' ? 'month' : rule.period;
      const { from } = range(
        { ...prefs, month: rule.period === 'payday' ? 'payday' : 'calendar' },
        date,
        unit,
      );
      return { from, to: date, unit };
    }
  }
}
export function snapshot(state, rule, stamp) {
  const { date, time } = stamp,
    { prefs } = state;
  const { from, to, unit } = reportWindow(prefs, rule, date);
  const window = { from, to };
  const scoped = {
    ...state,
    entries: state.entries.filter((e) => e.date < date || (e.date === date && e.time <= time)),
  };
  const entries = selectBetween(scoped, window, rule.scope);
  const spent = sum(entries);
  const limit = unit ? prefs.limits[rule.scope]?.[unit] : null;
  const left = limit ? limit - spent : null;
  const summary = [
    label(prefs, rule.scope) + ' · ' + WINDOWS[rule.period],
    span(window) + (to === date ? ' · ' + time : ''),
    'Harcama · ' + money(spent),
    ...(limit
      ? ['Limit · ' + money(limit), balance(left)]
      : unit
        ? ['Bu dönem için limit belirlenmedi.']
        : []),
  ];
  return {
    scoped,
    query: { category: rule.scope, period: unit, date, format: rule.format, window },
    spent,
    limit,
    left,
    from,
    to,
    summary,
  };
}
