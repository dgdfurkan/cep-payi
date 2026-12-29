// Organizasyon ücreti ve tahsisat, düzenli taksitlerden bağımsızdır.
// Dönem anahtarındaki son iki basamak ödeme kimliğidir. Vade ertelendiğinde kimlik değişmez.
import { monthAt, validDate, RecordError, parseMoney } from './domain.js';

export const partOf = (key) =>
  ({ '01': 'main', '02': 'extra', '03': 'firstFee', '04': 'fee', '05': 'balance' })[key.slice(-2)];
export const feePart = (key) => ['firstFee', 'fee', 'balance'].includes(partOf(key));
const withDay = (date, code) => date.slice(0, 8) + code;
const day = (d) => Number(d.slice(-2));
export const indexOfMonth = (from, to) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7));
const check = (ok, message) => {
  if (!ok) throw new RecordError(message);
};
const amount = (n) => Number.isSafeInteger(n) && n > 0 && n < 1e10;
const between = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const months = (f) => f.total - f.initialFee;
export function feeAmount(f, i) {
  if (!f.count) return 0;
  const cents = Math.floor(months(f) / f.count);
  return cents + (i === f.count - 1 ? months(f) % f.count : 0);
}
export function contractFields(p, start) {
  const result = {};
  if (p.signed) {
    check(validDate(p.signed) && p.signed <= start, 'Sözleşme tarihi ilk taksitten sonra olamaz.');
    result.signed = p.signed;
  }
  if (p.fee) {
    const { total, initialFee, count, first } = p.fee,
      due = p.signed;
    check(
      amount(total) && between(initialFee, 1, total),
      'Organizasyon ücretini ve ilk taksit tutarını kontrol et.',
    );
    check(validDate(due), 'İlk organizasyon taksiti için sözleşme tarihini seç.');
    check(
      total === initialFee ? count === 0 : between(count, 1, Math.min(360, total - initialFee)),
      'Ücretin kaç taksitte ödeneceğini belirt.',
    );
    check(
      !count ||
        (validDate(first) &&
          (!p.signed || first >= p.signed) &&
          (!initialFee || first >= due) &&
          validDate(monthAt(first, count - 1))),
      'İkinci organizasyon taksitinin tarihini kontrol et.',
    );
    result.fee = {
      total,
      initialFee,
      count,
      ...(initialFee ? { due } : {}),
      ...(count ? { first } : {}),
    };
  }
  if (p.allocation) {
    const { from, month, date, savings, revised } = p.allocation;
    check(
      between(month, 1, p.count) && between(from, 1, month),
      'Tahsisat için ilk ve son ayı kontrol et.',
    );
    check(amount(savings) && savings < p.principal, 'Asgari tasarruf sözleşme tutarından düşük olmalı.');
    check(
      validDate(date) && date >= start && indexOfMonth(start, date) === month - 1,
      'Öngörülen tahsisat günü tahsisat ayı içinde olmalı.',
    );
    check(!revised || (validDate(revised) && revised >= start), 'Güncel tahsisat tarihini kontrol et.');
    result.allocation = { from, month, date, savings, ...(revised ? { revised } : {}) };
  }
  if (p.moves?.length) {
    check(Array.isArray(p.moves) && p.moves.length <= 360, 'Erteleme kayıtlarını kontrol et.');
    let total = 0;
    result.moves = p.moves.map((m) => {
      const { key, scope, months } = m || {};
      check(
        validDate(key) && ['single', 'freeze'].includes(scope) && between(months, 1, 120),
        'Erteleme süresini kontrol et.',
      );
      check(
        (scope === 'freeze') === (partOf(key) === 'main') && months === 1,
        'Seçilen ve sonraki ana taksitler bir ay birlikte dondurulur.',
      );
      check(!feePart(key), 'Organizasyon ücreti, ana taksitlerden ayrı izlenir.');
      total += months;
      return { key, scope, months };
    });
    const end = [
      monthAt(start, p.count - 1),
      result.fee?.due,
      result.fee?.count ? monthAt(result.fee.first, result.fee.count - 1) : null,
    ]
      .filter(Boolean)
      .sort()
      .at(-1);
    check(validDate(monthAt(end, total)), 'Erteleme takvimin sonunu aşıyor.');
  }
  return result;
}
export function feeBalance(b) {
  const f = b.plan.fee;
  if (!f?.initialFee) return 0;
  const paid = b.periods?.[withDay(f.due, '03')];
  return paid?.status === 'done' ? f.initialFee - paid.cents : 0;
}
export function feeKeys(b) {
  const f = b.plan.fee;
  if (!f) return [];
  const keys = [];
  if (f.initialFee) {
    keys.push(withDay(f.due, '03'));
    if (feeBalance(b) > 0) keys.push(withDay(f.due, '05'));
  }
  for (let i = 0; i < f.count; i++) keys.push(withDay(monthAt(f.first, i), '04'));
  return keys;
}
export function feeData(b, key) {
  const f = b.plan.fee;
  if (!f) return;
  const type = partOf(key);
  if (type === 'firstFee' && f.initialFee && key === withDay(f.due, '03'))
    return { day: day(f.due), cents: f.initialFee };
  if (type === 'balance' && f.initialFee && key === withDay(f.due, '05') && feeBalance(b) > 0)
    return { day: day(f.due), cents: feeBalance(b) };
  if (type === 'fee' && f.count) {
    const i = indexOfMonth(f.first, key);
    if (i >= 0 && i < f.count) return { day: day(f.first), cents: feeAmount(f, i) };
  }
}
export function delayFor(plan, key) {
  const target = partOf(key) === 'balance' ? withDay(key, '03') : key;
  return (plan.moves || []).reduce(
    (n, r) =>
      n +
      ((r.scope === 'freeze' ? partOf(target) === 'main' && target >= r.key : target === r.key)
        ? r.months
        : 0),
    0,
  );
}
export function planLabel(b, key) {
  const kind = partOf(key);
  if (kind === 'balance') return 'Organizasyon Ücreti · 1. Taksit Bakiyesi';
  if (feePart(key)) {
    const f = b.plan.fee;
    const n = kind === 'firstFee' ? 1 : indexOfMonth(f.first, key) + 2;
    return 'Organizasyon Ücreti · ' + n + '/' + (1 + f.count);
  }
  return indexOfMonth(b.first, key) + 1 + '. ' + (kind === 'extra' ? 'Ek Taksit' : 'Taksit');
}
export function stage(b, key) {
  const a = b.plan.allocation;
  if (!a || partOf(key) !== 'main') return '';
  const n = indexOfMonth(b.first, key) + 1;
  return n < a.month ? 'Tasarruf Dönemi' : n === a.month ? 'Tahsisat Ayı' : 'Finansman Dönemi';
}
// Kullanıcının dosyasından yalnızca izin verilen plan alanları okunur. Ödeme onayı ayrı alınır.
export function contractDraft(data) {
  const v = typeof data === 'string' ? JSON.parse(data) : data;
  check(v?.format === 'cep-payi-konut-1' && validDate(v.first), 'Cep Payı konut planı dosyası seç.');
  const first = v.first;
  const p = {
    principal: parseMoney(v.principal),
    monthly: parseMoney(v.monthly),
    count: v.count,
    signed: v.signed,
    early: [],
    mode: 'extra',
    ...(v.fee
      ? {
          fee: {
            total: parseMoney(v.fee.total),
            initialFee: parseMoney(v.fee.initialFee),
            count: v.fee.count,
            first: v.fee.first,
          },
        }
      : {}),
    ...(v.allocation
      ? {
          allocation: {
            from: v.allocation.from,
            month: v.allocation.month,
            date: v.allocation.date,
            savings: parseMoney(v.allocation.savings),
          },
        }
      : {}),
  };
  check(
    amount(p.principal) && amount(p.monthly) && between(p.count, 1, 360),
    'Dosyadaki sözleşme tutarını ve taksitleri kontrol et.',
  );
  return { first, plan: { ...p, ...contractFields(p, first) } };
}
