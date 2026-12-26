import { entryTitle, add, cats, fold, label, range, select, short, sum } from './domain.js';

export const initialFilters = () => ({
  categories: [],
  excludeCategories: false,
  query: '',
  min: null,
  max: null,
  from: '',
  to: '',
});
export const sortOptions = {
  recent: 'En Yeni',
  oldest: 'En Eski',
  high: 'En Yüksek Tutar',
  low: 'En Düşük Tutar',
  name: 'İş Yeri',
};
export const chartNames = { ring: 'Halka', pie: 'Pasta', column: 'Sütun', line: 'Çizgi', bar: 'Çubuk' };
export const groupingNames = { category: 'Kategori', merchant: 'İş Yeri', time: 'Zaman' };
export const pct = (part, total) =>
  total ? (part / total).toLocaleString('tr-TR', { style: 'percent', maximumFractionDigits: 1 }) : '%0';
const colors = [
  '#008568',
  '#3974d8',
  '#df861d',
  '#8360c8',
  '#ce5177',
  '#187c95',
  '#7d9646',
  '#ac6099',
  '#966046',
  '#52678b',
];
const compare = (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);

export function describe(rows) {
  const total = sum(rows);
  const peak = rows.reduce((a, e) => (!a || e.cents > a.cents ? e : a), null);
  return { total, peak, count: rows.length, average: rows.length ? Math.round(total / rows.length) : 0 };
}
export function order(rows, key) {
  return [...rows].sort((a, b) => {
    if (key === 'oldest') return compare(a, b);
    if (key === 'name') return a.title.localeCompare(b.title, 'tr') || compare(b, a);
    if (key === 'low') return a.cents - b.cents || compare(b, a);
    if (key === 'high') return b.cents - a.cents || compare(b, a);
    return compare(b, a);
  });
}
export function analyze(state, date, period, f = initialFilters(), omit = new Set()) {
  const bounds = range(state.prefs, date, period);
  const from = f.from || bounds.from,
    to = f.to || bounds.to;
  const query = fold(f.query);
  const all = select(state, date, period);
  const matches = (e) =>
    (!f.categories.length || f.categories.includes(e.category) !== Boolean(f.excludeCategories)) &&
    (f.min == null || e.cents >= f.min) &&
    (f.max == null || e.cents <= f.max) &&
    (!query || fold([e.title, e.note, label(state.prefs, e.category)].join(' ')).includes(query));
  const candidates = all.filter((e) => e.date >= from && e.date <= to && matches(e));
  const included = candidates.filter((e) => !omit.has(e.id));
  const excluded = candidates.filter((e) => omit.has(e.id));
  return {
    ...describe(included),
    included,
    candidates,
    excluded,
    all,
    from,
    to,
    bounds,
    period,
    prefs: state.prefs,
    unfiltered: sum(all),
    distinctDays: new Set(included.map((e) => e.date)).size,
    merchants: new Set(included.map((e) => fold(e.title))).size,
  };
}

// Sıralı zaman grafiğinde işlem olmayan günler ve saatler sıfır değerini korur.
export function breakdown(report, grouping) {
  const { included, prefs, from, to } = report,
    groups = new Map();
  const hours = from === to,
    sequence = grouping === 'time';
  if (sequence) {
    if (hours) {
      for (let i = 0; i < 24; i++) {
        const key = String(i).padStart(2, '0');
        groups.set(key, { key, title: key + ':00', caption: key, rows: [] });
      }
    } else
      for (let d = from; d <= to; d = add(d, 1))
        groups.set(d, { key: d, title: short(d), caption: String(Number(d.slice(-2))), rows: [] });
  }
  for (const e of included) {
    const key = sequence
      ? hours
        ? e.time.slice(0, 2)
        : e.date
      : grouping === 'merchant'
        ? fold(e.title)
        : e.category;
    if (!groups.has(key))
      groups.set(key, {
        key,
        title: grouping === 'merchant' ? entryTitle(e.title) : label(prefs, e.category),
        rows: [],
      });
    groups.get(key).rows.push(e);
  }
  const list = Array.from(groups.values(), (g) => ({ ...g, ...describe(g.rows) }));
  if (!sequence) list.sort((a, b) => b.total - a.total || a.title.localeCompare(b.title, 'tr'));
  const palette = cats(prefs);
  let index = 0;
  return list.map((g, i) => ({
    ...g,
    index: i,
    color:
      grouping === 'category'
        ? palette[g.key]?.[2] || colors[0]
        : g.count
          ? colors[index++ % colors.length]
          : 'var(--accent)',
  }));
}
