import { add, now } from './domain.js';
import { applyTrade, certificate, ordered, returnOnCost, tradeCents } from './invest.js';

export const isStock = (r) => (r.market === 'bist' && !certificate(r)) || r.market === 'us';

export function allocations(rows, mode = 'auto') {
  const held = rows.filter((r) => r.quantity > 0 && r.value > 0);
  const groups = new Map();
  const total = held.reduce((n, row) => {
    if (!groups.has(row.market)) groups.set(row.market, { key: row.market, value: 0, count: 0 });
    const bucket = groups.get(row.market);
    bucket.value += row.value;
    bucket.count++;
    return n + row.value;
  }, 0);
  const focus = groups.has(mode)
    ? mode
    : mode === 'auto' && groups.size === 1
      ? [...groups.keys()][0]
      : '';
  const assets = !!focus || mode === 'assets';
  const base = focus ? groups.get(focus).value : total;
  const items = (assets ? held.filter((r) => !focus || r.market === focus) : [...groups.values()])
    .map((row) => ({ ...row, weight: row.value / base }))
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key, 'tr'));
  return { items, assets, focus, base, total, groups: groups.size };
}

// Tüm tutarlar kuruştur. Alışlar nakit girişidir, getiri değildir.
// Açık pozisyon ile satışların sonucunu aynı maliyet defterinden türet.
export function stockTimeline(rows, series, today = now().date) {
  const stocks = rows.filter(isStock);
  if (!stocks.length) return { points: [], splits: [], skipped: 0 };
  const days = new Set(),
    books = [],
    splits = [];
  const rates = series['fx:USD']?.closes || [];
  let first = today,
    last = '',
    newest = '',
    canMark = true,
    hasOpen = false;
  for (const row of stocks) {
    const trades = [...row.rows].sort(ordered);
    const start = trades[0].date,
      stop = row.quantity ? today : trades.at(-1).date;
    const closes = new Map();
    let lastClose = '';
    for (const [d, p] of series[row.key]?.closes || []) {
      if (d > stop || d < start || !(p > 0)) continue;
      closes.set(d, p);
      days.add(d);
      if (d > lastClose) lastClose = d;
      if (row.quantity && d > newest) newest = d;
    }
    for (const d of series[row.key]?.splits || []) if (d > start && d <= today) splits.push(row.symbol);
    for (const t of trades) days.add(t.date);
    first = start < first ? start : first;
    if (row.quantity) {
      hasOpen = true;
      if (row.value == null || !row.q?.at) canMark = false;
      for (const q of [row.q, row.fx].filter(Boolean)) {
        if (!Number.isSafeInteger(q.at) || q.at <= 0 || q.at > 1e13) {
          canMark = false;
          continue;
        }
        const d = new Date(q.at).toISOString().slice(0, 10);
        // Bir başka hissenin veya kurun yeni fiyatı eski kotasyonu güncel yapmaz.
        if (q === row.q && d < lastClose) canMark = false;
        if (d > last) last = d;
        if (d < add(today, -7) || d > today) canMark = false;
      }
    }
    books.push({
      row,
      trades,
      closes,
      index: 0,
      balance: { quantity: 0, cost: 0, native: 0, realized: 0 },
    });
  }
  const dates = [...days].sort();
  const finalTrade = books
    .map((b) => b.trades.at(-1).date)
    .sort()
    .at(-1);
  const mark = hasOpen && canMark && last >= newest && last >= finalTrade ? last : '';
  if (mark && mark > dates.at(-1)) dates.push(mark);
  let rateIndex = 0,
    rate,
    invested = 0,
    skipped = 0,
    gap = false;
  const points = [];
  for (const date of dates) {
    const cutoff = add(date, -7);
    while (rateIndex < rates.length && rates[rateIndex][0] <= date) rate = rates[rateIndex++];
    let cost = 0,
      realized = 0,
      value = 0,
      buy = 0,
      sell = 0,
      missing = false,
      held = false,
      carried = false;
    for (const book of books) {
      const { row, trades, closes, balance } = book;
      while (book.index < trades.length && trades[book.index].date <= date) {
        const t = trades[book.index++];
        const amount = applyTrade(balance, t);
        if (t.side === 'buy') {
          buy++;
          invested += amount;
        } else sell++;
      }
      realized += balance.realized;
      cost += balance.cost;
      if (!balance.quantity) {
        book.last = null;
        continue;
      }
      held = true;
      if (date === mark) {
        value += row.value;
        continue;
      }
      if (closes.has(date)) book.last = [date, closes.get(date)];
      const fx = row.market === 'us' ? (rate && rate[0] >= cutoff ? rate[1] : null) : 1;
      // Farklı borsaların tatilleri çakışmayabilir. Yalnız geçmişteki son değeri taşı.
      if (!book.last || book.last[0] < cutoff || !fx || (!closes.has(date) && books.length === 1)) {
        missing = true;
        continue;
      }
      if (book.last[0] !== date || (row.market === 'us' && rate[0] !== date)) carried = true;
      const current = tradeCents({ quantity: balance.quantity, price: book.last[1], fx });
      if (!Number.isSafeInteger(current)) missing = true;
      else value += current;
    }
    if (!held && !sell) {
      gap = true;
      continue;
    }
    if (missing || !invested) {
      skipped++;
      gap = true;
      continue;
    }
    const open = value - cost,
      gain = open + realized;
    points.push({
      date,
      value,
      open,
      realized,
      gain,
      cost,
      invested,
      pct: returnOnCost(value, cost),
      buy,
      sell,
      latest: date === mark,
      carried,
      gap: gap || !!(points.length && points.at(-1).date < cutoff),
    });
    gap = !held;
  }
  return { points, first, skipped, splits: [...new Set(splits)] };
}

export function returnWindow(points, period) {
  if (!points.length || period === 'all') return points;
  const end = points.at(-1).date;
  const start = add(end, 1 - Number(period));
  return points.filter((p) => p.date >= start);
}
