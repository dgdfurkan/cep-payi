import {
  expense,
  income,
  flowBetween,
  selectBetween,
  sum,
  cats,
  span,
  monthAt,
  add,
  label,
} from './domain.js';
import { periodName, daysBetween } from './bills.js';

// Aynı tarih sınırları, harcama tanımı ve ödeme bağlantıları hem uygulama hem PDF için kullanılır.
export function statement(state, scope, unit, category = 'all', stamp) {
  const { prefs } = state;
  const general = category === 'all';
  const ledger = selectBetween(state, scope, general ? 'ledger' : category);
  const flow = flowBetween(general ? state : { entries: ledger }, scope, ledger);
  const entries = ledger.filter(expense),
    revenue = ledger.filter(income);
  const types = cats(prefs),
    byCategory = new Map(),
    byDate = new Map(),
    ids = new Set();
  for (const e of entries) {
    ids.add(e.id);
    if (!byCategory.has(e.category)) byCategory.set(e.category, []);
    byCategory.get(e.category).push(e);
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }
  const groups = Array.from(byCategory, ([key, rows]) => {
    const [name, glyph, color] = types[key];
    return {
      key,
      name,
      glyph,
      color,
      rows,
      cents: sum(rows),
      limit: unit ? prefs.limits[key]?.[unit] : null,
    };
  }).sort((a, b) => b.cents - a.cents);
  const paid = (state.bills || [])
    .flatMap((b) =>
      Object.entries(b.periods)
        .filter(
          ([, p]) =>
            p.status === 'done' &&
            p.paidOn >= scope.from &&
            p.paidOn <= scope.to &&
            (!stamp ||
              p.paidOn < stamp.date ||
              (p.paidOn === stamp.date && (p.paidTime || b.time) <= stamp.time)) &&
            (general || ids.has(p.entry)),
        )
        .map(([key, p]) => ({ ...p, key, b })),
    )
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn));
  const billed = new Set(paid.map((p) => p.entry).filter(Boolean));
  const fixed = sum(entries.filter((e) => billed.has(e.id)));
  // Uzun aralıklarda da grafikte her sütun eşit sayıda günü temsil eder.
  const length = daysBetween(scope.from, scope.to) + 1;
  const step = Math.max(1, Math.ceil(length / 35));
  const days = [];
  for (let i = 0; i < length; i += step) {
    const date = add(scope.from, i),
      end = add(scope.from, Math.min(length - 1, i + step - 1));
    const rows = [];
    for (let d = date; d <= end; d = add(d, 1)) rows.push(...(byDate.get(d) || []));
    days.push({ date, end, rows, cents: sum(rows), bills: sum(rows.filter((e) => billed.has(e.id))) });
  }
  const title =
    scope.from.endsWith('-01') && scope.to === add(monthAt(scope.from, 1), -1)
      ? periodName(scope.from) + ' ' + scope.from.slice(0, 4)
      : span(scope);
  return {
    scope,
    unit,
    category,
    categoryName: label(prefs, category),
    title,
    flow,
    entries,
    revenue,
    ledger,
    groups,
    days,
    step,
    paid,
    fixed,
    limit: unit ? prefs.limits[category]?.[unit] : null,
    types,
  };
}
