import { UID, fold, now, validDate, cleanText } from './domain.js';
export const markets = { bist: 'Borsa İstanbul', us: 'ABD Borsaları', gold: 'Altın', fx: 'Döviz' };
export const metals = {
  GRA: 'Gram Altın',
  CEYREKALTIN: 'Çeyrek Altın',
  YARIMALTIN: 'Yarım Altın',
  TAMALTIN: 'Tam Altın',
  CUMHURIYETALTINI: 'Cumhuriyet Altını',
};
export const currencies = {
  USD: 'ABD Doları',
  EUR: 'Avro',
  GBP: 'İngiliz Sterlini',
  CHF: 'İsviçre Frangı',
  CAD: 'Kanada Doları',
  AUD: 'Avustralya Doları',
  JPY: 'Japon Yeni',
  AED: 'BAE Dirhemi',
  SAR: 'Suudi Arabistan Riyali',
  RUB: 'Rus Rublesi',
  NOK: 'Norveç Kronu',
  SEK: 'İsveç Kronu',
  DKK: 'Danimarka Kronu',
};
export const marketIcons = { bist: 'exchange', us: 'plotline', gold: 'bullion', fx: 'currency' };
export const assetKey = ({ market, symbol }) => market + ':' + symbol;
export const assetName = (t) => (t.market === 'gold' ? metals[t.symbol] : t.symbol);
export const unit = (t) =>
  t.market === 'fx' ? t.symbol : t.market === 'gold' ? (t.symbol === 'GRA' ? 'gram' : 'adet') : 'pay';
const check = (c, msg) => {
  if (!c) throw Error(msg);
};
const validId = (x) => typeof x === 'string' && /^[a-z0-9]{12,32}$/.test(x);
export function instrument(m, s) {
  check(typeof m === 'string' && typeof s === 'string' && s.trim(), 'Piyasayı ve sembolü kontrol et.');
  const market =
    { abd: 'us', borsa: 'bist', altin: 'gold', doviz: 'fx', nasdaq: 'us', nyse: 'us' }[fold(m)] ||
    fold(m);
  let symbol = fold(s).toUpperCase().replace(/\s+/g, '');
  if (market === 'bist') symbol = symbol.replace(/\.IS$/, '');
  if (market === 'gold')
    symbol =
      {
        GRAM: 'GRA',
        GRAMALTIN: 'GRA',
        CEYREK: 'CEYREKALTIN',
        YARIM: 'YARIMALTIN',
        TAM: 'TAMALTIN',
        CUMHURIYET: 'CUMHURIYETALTINI',
      }[symbol] || symbol;
  if (market === 'us') symbol = symbol.replace(/\./g, '-');
  check(
    market === 'bist'
      ? /^[A-Z][A-Z0-9]{1,11}$/.test(symbol)
      : market === 'us'
        ? /^[A-Z][A-Z0-9]{0,8}(-[A-Z])?$/.test(symbol)
        : market === 'fx'
          ? Object.hasOwn(currencies, symbol)
          : market === 'gold' && Object.hasOwn(metals, symbol),
    'Piyasayı ve sembolü kontrol et.',
  );
  return { market, symbol };
}
// JSON sayılarında ve tek noktada ondalık ayracı noktadır. Türkçe metinde 1.234,56 da kabul edilir.
export function decimal(x) {
  if (typeof x === 'number') return Number.isFinite(x) ? x : NaN;
  if (typeof x !== 'string') return NaN;
  let s = x.trim();
  if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(s)) s = s.replaceAll('.', '');
  return /^\d+(?:[.,]\d{1,8})?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
}
const scaled = (x) => Math.round(x * 1e8) / 1e8;
// Ara çarpımlarda kayan nokta hatasını önle. Yalnız işlem sonucunu kuruşa yuvarla.
const fixed = (n) => BigInt(n.toFixed(8).replace('.', ''));
const rounded = (n, d) => Number((n + d / 2n) / d);
export function tradeCents({ quantity, price, side = 'buy', fee = 0, fx = 1 }) {
  if (![quantity, price, fee, fx].every((n) => Number.isFinite(n) && n >= 0 && n < 1e20)) return NaN;
  const total = fixed(quantity) * fixed(price) + (side === 'buy' ? 1n : -1n) * fixed(fee) * 100000000n;
  return total > 0 ? rounded(total * fixed(fx), 10n ** 22n) : 0;
}
export function trade(raw, rev = UID(), today = now()) {
  check(raw && typeof raw === 'object', 'Yatırım satırını kontrol et.');
  const { market, symbol } = instrument(raw.market, raw.symbol);
  const date = raw.date,
    time = raw.time ?? '00:00',
    side = raw.side ?? 'buy';
  check(
    typeof date === 'string' &&
      validDate(date) &&
      typeof time === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
    'Tarih YYYY-AA-GG, saat SS:DD biçiminde olmalı.',
  );
  check(
    date < today.date || (date === today.date && time <= today.time),
    'Gelecekteki bir işlem kaydedilemez.',
  );
  check(side === 'buy' || side === 'sell', 'İşlem yönü buy veya sell olmalı.');
  const quantity = decimal(raw.quantity),
    price = decimal(raw.price),
    fee = decimal(raw.fee ?? 0),
    fx = market === 'us' ? decimal(raw.fx) : 1;
  check(
    quantity > 0 && quantity <= 1e9 && quantity === scaled(quantity),
    'Miktar sıfırdan büyük ve en çok sekiz ondalık basamaklı olmalı.',
  );
  if (market === 'gold' && symbol !== 'GRA')
    check(Number.isInteger(quantity), 'Fizikî altın adedini tam sayı olarak gir.');
  check(price > 0 && price <= 1e10 && price === scaled(price), 'Birim fiyatı kontrol et.');
  check(fx > 0 && fx < 1e6 && fx === scaled(fx), 'İşlem günündeki USD/TL kurunu gir.');
  check(
    fee >= 0 && fee <= 1e9 && fee === scaled(fee) && (side === 'buy' || fee < price * quantity),
    'Komisyonu kontrol et.',
  );
  const gross = tradeCents({ quantity, price, side, fee, fx });
  check(Number.isSafeInteger(gross) && gross > 0 && gross < 1e15, 'İşlem toplamını kontrol et.');
  const id = raw.id ?? UID();
  check(validId(id) && validId(rev), 'İşlem kimliği geçersiz.');
  const out = { id, rev, market, symbol, date, time, side, quantity, price, fx, fee };
  if (raw.ref) out.ref = cleanText(raw.ref).slice(0, 80);
  if (raw.note) out.note = cleanText(raw.note).slice(0, 160);
  if (raw.reference) {
    const { price, at, source } = raw.reference;
    check(
      Number.isFinite(price) &&
        price > 0 &&
        Number.isSafeInteger(at) &&
        at > 0 &&
        at < 1e13 &&
        typeof source === 'string',
      'Piyasa fiyatı geçersiz.',
    );
    out.reference = { price, at, source: cleanText(source).slice(0, 70) };
  }
  return out;
}
export const tradeKey = (t) =>
  [t.market, t.symbol, t.side, t.date, t.time, t.quantity, t.price, t.fx, t.fee, t.ref || ''].join('|');
export const ordered = (a, b) =>
  (a.date + a.time).localeCompare(b.date + b.time) ||
  (a.side === b.side ? 0 : a.side === 'buy' ? -1 : 1);
export function positions(trades, prices = {}) {
  const map = new Map();
  for (const t of [...trades].sort(ordered)) {
    const key = assetKey(t);
    if (!map.has(key))
      map.set(key, {
        key,
        market: t.market,
        symbol: t.symbol,
        quantity: 0,
        cost: 0,
        native: 0,
        realized: 0,
        rows: [],
      });
    const a = map.get(key),
      buy = t.side === 'buy',
      amount = t.quantity * t.price + (buy ? t.fee : -t.fee),
      total = tradeCents(t);
    if (buy) {
      a.cost += total;
      a.native += amount;
      a.quantity = scaled(a.quantity + t.quantity);
    } else {
      check(
        t.quantity <= a.quantity,
        assetName(t) + ' için ' + t.date + ' tarihindeki satış miktarı eldeki miktarı aşıyor.',
      );
      const ratio = t.quantity / a.quantity,
        removed = rounded(BigInt(a.cost) * fixed(t.quantity), fixed(a.quantity));
      a.native *= 1 - ratio;
      a.cost -= removed;
      a.realized += total - removed;
      a.quantity = scaled(a.quantity - t.quantity);
    }
    check(
      Number.isSafeInteger(a.cost) && Number.isSafeInteger(a.realized),
      'Portföy tutarı sınırı aşıldı.',
    );
    a.rows.unshift(t);
  }
  return [...map.values()].map((a) => {
    const q = prices[a.key],
      fx = a.market === 'us' ? prices['fx:USD'] : null;
    const rate = a.market === 'us' ? fx?.price : 1;
    const current =
      q?.price > 0 && rate > 0 ? tradeCents({ quantity: a.quantity, price: q.price, fx: rate }) : null;
    const value = !a.quantity ? 0 : Number.isSafeInteger(current) ? current : null;
    const gain = value == null ? null : value - a.cost;
    return {
      ...a,
      q,
      fx,
      rate,
      value,
      gain,
      pct: gain == null || !a.cost ? null : (gain / a.cost) * 100,
      avg: a.quantity ? a.native / a.quantity : null,
    };
  });
}
export function totals(rows) {
  const priced = rows.filter((r) => r.value != null);
  const sum = (a, k) => a.reduce((n, r) => n + r[k], 0);
  const cost = sum(priced, 'cost'),
    value = sum(priced, 'value'),
    gain = value - cost;
  return {
    value,
    gain,
    cost,
    allCost: sum(rows, 'cost'),
    realized: sum(rows, 'realized'),
    missing: rows.length - priced.length,
    priced: priced.filter((r) => r.quantity).length,
    pct: cost ? (gain / cost) * 100 : null,
  };
}
export function importRows(data, current = [], stamp = now()) {
  const raw = typeof data === 'string' ? JSON.parse(data) : data;
  const source = Array.isArray(raw) ? raw : raw?.investments;
  check(
    Array.isArray(source) && source.length > 0 && source.length <= 250,
    'Bir seferde 1 ile 250 işlem içeren bir JSON listesi yapıştır.',
  );
  const seen = new Set(current.map(tradeKey)),
    refs = new Set(current.map((t) => t.ref).filter(Boolean));
  const rows = [];
  for (const [i, r] of source.entries()) {
    try {
      const t = trade({ ...r, id: UID() }, UID(), stamp);
      if (seen.has(tradeKey(t)) || (t.ref && refs.has(t.ref))) continue;
      seen.add(tradeKey(t));
      if (t.ref) refs.add(t.ref);
      rows.push(t);
    } catch (e) {
      throw Error(i + 1 + '. satır · ' + e.message);
    }
  }
  positions([...current, ...rows]);
  return { rows, duplicates: source.length - rows.length };
}
export const investmentOps = ['trade', 'trade-remove', 'trade-import'];
export function applyInvestment(state, op) {
  const old = state.investments || [],
    v = op.value;
  let next;
  if (op.kind === 'trade-import') {
    check(Array.isArray(v.rows) && v.rows.length <= 250, 'En fazla 250 işlem içe aktarılabilir.');
    const seen = new Set(old.map(tradeKey)),
      refs = new Set(old.map((x) => x.ref).filter(Boolean));
    next = [...old];
    for (const row of v.rows) {
      check(validId(row?.id), 'İşlem kimliği eksik.');
      const t = trade(row, op.id);
      if (v.history && old.some((x) => x.id === t.id && tradeKey(x) === tradeKey(t))) continue;
      if (!v.history && (seen.has(tradeKey(t)) || (t.ref && refs.has(t.ref)))) continue;
      check(!next.some((x) => x.id === t.id), 'Bu kayıt zaten var.');
      next.push(t);
      seen.add(tradeKey(t));
      if (t.ref) refs.add(t.ref);
    }
  } else {
    check(validId(v?.id), 'İşlem kimliği eksik.');
    const prev = old.find((t) => t.id === v.id);
    check((prev?.rev || '') === op.base, 'Bu yatırım başka bir yerde değişti.');
    next = old.filter((t) => t.id !== v.id);
    if (op.kind === 'trade') next.push(trade(v, op.id));
    else check(prev, 'Yatırım bulunamadı.');
  }
  positions(next);
  return { ...state, investments: next };
}
