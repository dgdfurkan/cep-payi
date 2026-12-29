import { add, monthAt, now } from './domain.js';
import { assetKey, exchangeFor, applyTrade, tradeCents, returnOnCost, cryptoMarket } from './invest.js';

export const windows = {
  cost: 'Maliyete Göre',
  day: 'Son 24 Saat',
  week: 'Son 1 Hafta',
  month: 'Son 1 Ay',
};
export function compareFrom(period, at = Date.now()) {
  if (period === 'cost') return null;
  const { date, time } = now(at);
  const from =
    period === 'month'
      ? monthAt(date, -1, Number(date.slice(-2)))
      : add(date, period === 'day' ? -1 : -7);
  return Date.parse(from + 'T' + time + ':00+03:00');
}

// Elinde kalan miktarın değişimi. Dönem başındaki payları o anki fiyatla
// yeniden değerle. Yeni alımları gerçek tutarıyla ekle, satışları ortalamadan düş.
export function comparePosition(row, past, from) {
  if (!from) return row;
  const unavailable = (note) => ({ ...row, base: null, gain: null, pct: null, reason: note });
  if (!row.quantity) return unavailable('Pozisyon Kapandı');
  if (row.value == null) return unavailable('Fiyat Eksik');
  const trades = [...row.rows].reverse();
  let i = 0;
  const state = { cost: 0, quantity: 0, native: 0, realized: 0 };
  while (i < trades.length && Date.parse(trades[i].date + 'T' + trades[i].time + ':00+03:00') <= from)
    applyTrade(state, trades[i++]);
  const held = state.quantity > 0;
  let missing = false,
    stamp = null,
    daily = false,
    local = false;
  if (held) {
    const fx = exchangeFor(row.market);
    const q = past[row.key],
      rate = fx ? past[assetKey(fx)] : null;
    const usable = (price, current, market) =>
      Number.isFinite(price?.price) &&
      price.price > 0 &&
      Number.isSafeInteger(price.at) &&
      price.at <= from &&
      from - price.at <= (cryptoMarket(market) ? 3600000 : 7 * 86400000) &&
      current?.at >= price.at &&
      (current.at > from || current.price === price.price);
    if (!usable(q, row.q, row.market) || (fx && !usable(rate, row.fx, fx.market))) missing = true;
    else {
      const start = tradeCents({ quantity: state.quantity, price: q.price, fx: rate?.price ?? 1 });
      if (!Number.isSafeInteger(start) || start <= 0) missing = true;
      else {
        state.cost = start;
        stamp = Math.min(q.at, rate?.at ?? Infinity);
        daily = !!(q.daily || rate?.daily);
        local = !!(q.local || rate?.local);
      }
    }
  }
  for (; i < trades.length; i++) {
    applyTrade(state, trades[i]);
    if (!state.quantity) {
      missing = false;
      stamp = null;
      daily = false;
      local = false;
    }
  }
  if (missing || state.cost <= 0) return unavailable('Geçmiş Fiyat Eksik');
  return {
    ...row,
    base: state.cost,
    gain: row.value - state.cost,
    pct: returnOnCost(row.value, state.cost),
    stamp,
    daily,
    local,
    reason: '',
  };
}
export function compareTotals(rows) {
  const held = rows.filter((r) => r.quantity);
  const known = held.filter((r) => r.base > 0 && r.gain != null);
  const value = known.reduce((n, r) => n + r.value, 0),
    base = known.reduce((n, r) => n + r.base, 0);
  const times = known.map((r) => r.stamp).filter(Boolean);
  return {
    known: known.length,
    missing: held.length - known.length,
    value,
    base,
    gain: known.length ? value - base : null,
    pct: returnOnCost(value, base),
    daily: known.some((r) => r.daily),
    local: known.some((r) => r.local),
    first: times.length ? Math.min(...times) : null,
  };
}

// Altın ve sertifikanın kendi fiyatını sakla. Farklı bir metal ya da hisse
// fiyatını kullanma. İşlemler ve kişisel tutarlar bu önbelleğe girmez.
const historyKey = 'cep-payi-metal-quotes-v1';
function loadSamples() {
  try {
    return JSON.parse(localStorage.getItem(historyKey)) || {};
  } catch {
    return {};
  }
}
export function recordSamples(quotes) {
  const samples = loadSamples();
  let changed = false;
  const earliest = Date.now() - 40 * 86400000;
  for (const [id, q] of Object.entries(quotes)) {
    if (
      !/^(gold:[A-Z]+|bist:ALTIN\.S1)$/.test(id) ||
      q.source === 'Elle girildi' ||
      !(q.price > 0) ||
      !(q.at >= earliest) ||
      q.at > Date.now() + 60000
    )
      continue;
    const active = (samples[id] || []).filter(([at]) => at >= earliest);
    if (active.at(-1)?.[0] >= q.at) continue;
    if (Math.floor(active.at(-1)?.[0] / 900000) === Math.floor(q.at / 900000)) active.pop();
    active.push([q.at, q.price]);
    samples[id] = active;
    changed = true;
  }
  if (changed)
    try {
      localStorage.setItem(historyKey, JSON.stringify(samples));
    } catch {}
}
export function localPrices(assets, from) {
  const samples = loadSamples(),
    result = {};
  for (const a of assets) {
    const id = assetKey(a),
      data = samples[id];
    if (!Array.isArray(data)) continue;
    const row = data.findLast(([at, price]) => at <= from && at > from - 86400000 && price > 0);
    if (row) result[id] = { price: row[1], at: row[0], local: true };
  }
  return result;
}
