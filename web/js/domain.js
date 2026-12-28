import { investmentOps, applyInvestment } from './invest.js';
import { sessions, validSessionTime } from './sessions.js';
import { applyBill, linkedBill } from './bills.js';
import { SYMBOLS, COLORS, suggestIcon } from './symbols.js';
// Tutarlar kuruş, günler İstanbul saatine göre YYYY-MM-DD olarak saklanır.
export const PERIODS = { day: 'Günlük', week: 'Haftalık', month: 'Aylık' };
export const CATEGORIES = {
  market: ['Market', 'cart', '#008c68', '🛒'],
  yemek: ['Yemek', 'food', '#d97812', '🍽️'],
  ulasim: ['Ulaşım', 'car', '#2477cb', '🚗'],
  kahve: ['Kahve', 'coffee', '#995b3c', '☕'],
  ev: ['Ev', 'home', '#5074a4', '🏠'],
  fatura: ['Faturalar', 'bolt', '#db8c00', '💡'],
  abonelik: ['Abonelikler', 'sub', '#8059cb', '🎧'],
  saglik: ['Sağlık', 'heart', '#ce4864', '🩺'],
  giyim: ['Giyim', 'shirt', '#c04788', '🛍️'],
  eglence: ['Eğlence', 'film', '#684fc1', '🎬'],
  egitim: ['Eğitim', 'book', '#3b66b6', '📚'],
  uncategorized: ['Kategorisiz', 'untagged', '#637488', ''],
  diger: ['Diğer', 'card', '#667586', '💳'],
};
export const UID = () => crypto.randomUUID().replaceAll('-', '').slice(0, 24);
export const initial = () => ({
  entries: [],
  investments: [],
  bills: [],
  prefs: {
    rev: '',
    start: '2027-01-01',
    payday: 5,
    month: 'calendar',
    limits: {},
    report: 'both',
    custom: {},
    schedules: [],
    receipt: true,
    siriAuto: true,
    learned: [],
    sessions: [],
    sessionTimes: {},
  },
});
export const cats = (p) => ({ ...CATEGORIES, ...p.custom });
export const income = (entry) => entry.category === 'income';
export const SPECIAL = {
  income: ['Gelir', 'income', '#118257', '💰'],
  debt: ['Borç', 'debt', '#c46b2c', ''],
  loan: ['Alacak', 'loan', '#6852c2', '🤝'],
};
export const loan = (e) => e.category === 'loan';
export const debt = (e) => e.category === 'debt';
export const personal = (e) => loan(e) || debt(e);
export const expense = (e) => !personal(e) && !income(e);
export const remindersOf = (e) => (e?.reminder ? [e.reminder, ...(e.moreReminders || [])] : []);
export const nextReminder = (e, at = now()) =>
  remindersOf(e).find((r) => r.date > at.date || (r.date === at.date && r.time >= at.time));
export const remaining = (e) => e.cents - sum(e.payments || []);
export const label = (p, k) => (k === 'all' ? 'Genel' : SPECIAL[k]?.[0] || cats(p)[k]?.[0] || 'Diğer');
export const fold = (s) =>
  String(s)
    .normalize('NFC')
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ı', 'i')
    .replace(/['’]/g, '')
    .trim();
export const learningKey = (title) =>
  fold(title)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
export function remembered(title, prefs) {
  const key = learningKey(title);
  const match = key && prefs.learned?.find((rule) => learningKey(rule.title) === key);
  return match && Object.hasOwn(cats(prefs), match.category) ? match.category : null;
}
const formatter = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (k) => formatter.format(k / 100) + ' TL';
export const amountInput = (k) =>
  k ? String(Math.floor(k / 100)) + (k % 100 ? ',' + String(k % 100).padStart(2, '0') : '') : '';
const validAmount = (k) => Number.isSafeInteger(k) && k > 0 && k <= 99999999999;
export function parseMoney(raw) {
  let s = String(raw)
    .trim()
    .replace(/^₺\s*|\s*(?:tl|₺|lira)$/gi, '')
    .trim();
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s)) s = s.replaceAll('.', '');
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const k = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return validAmount(k) ? k : null;
}
const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export function now(ms = Date.now()) {
  const [date, time] = clock.format(ms).split(' ');
  return { date, time };
}
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const ms = (d) => Date.parse(d + 'T12:00:00Z');
export const validDate = (d) =>
  /^20\d\d-\d\d-\d\d$/.test(d) && Number.isFinite(ms(d)) && iso(ms(d)) === d;
export const add = (date, n) => iso(ms(date) + n * 86400000);
export const dayName = (date, format = 'long') =>
  new Date(ms(date)).toLocaleDateString('tr-TR', { weekday: format, timeZone: 'UTC' });
export const short = (date, year = false) =>
  new Date(ms(date)).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
export function monthAt(d, n, day = 1) {
  const x = new Date(ms(d));
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n + 1, 0)).getUTCDate();
  return iso(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, Math.min(day, last), 12));
}
export function range(prefs, date, period) {
  let from = date,
    to = date;
  if (period === 'week') {
    from = add(date, -((new Date(ms(date)).getUTCDay() + 6) % 7));
    to = add(from, 6);
  } else if (period === 'month') {
    const day = prefs.month === 'payday' ? prefs.payday : 1;
    from = monthAt(date, date < monthAt(date, 0, day) ? -1 : 0, day);
    to = add(monthAt(from, 1, day), -1);
  }
  // Başlangıçtan önceki deneme kayıtlarını ilk bütçeye taşımayız.
  if (from < prefs.start && to >= prefs.start) {
    if (date >= prefs.start) from = prefs.start;
    else to = add(prefs.start, -1);
  }
  return { from, to };
}
export const span = ({ from, to }) =>
  from === to
    ? short(from, true)
    : short(from, from.slice(0, 4) !== to.slice(0, 4)) + ' ile ' + short(to, true) + ' arası';
export const sum = (entries) => entries.reduce((total, e) => total + e.cents, 0);
export function select(state, date, period = 'month', category = 'all') {
  return selectBetween(state, range(state.prefs, date, period), category);
}
export function selectBetween(state, { from, to }, category = 'all') {
  return state.entries
    .filter(
      (e) =>
        e.date >= from &&
        e.date <= to &&
        (category === 'all' ? expense(e) : category === 'ledger' || category === e.category),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
}
export function available(state, date, category = 'all') {
  const rows = [];
  for (const scope of new Set(['all', category])) {
    for (const [period, name] of Object.entries(PERIODS)) {
      const limit = state.prefs.limits[scope]?.[period];
      if (!limit) continue;
      const spent = sum(select(state, date, period, scope));
      rows.push({ scope, period, name, spent, limit, left: limit - spent });
    }
  }
  return rows;
}
export const balance = (left) =>
  left < 0 ? money(-left) + ' aşıldı' : left === 0 ? 'Limit doldu' : money(left) + ' kaldı';
export function cashflow(state, date, period) {
  return flowBetween(state, range(state.prefs, date, period));
}
export function flowBetween(state, { from, to }, all = selectBetween(state, { from, to }, 'ledger')) {
  const received = sum(all.filter(income)),
    spent = sum(all.filter(expense)),
    lent = sum(all.filter(loan));
  const loans = state.entries.filter(loan),
    debts = state.entries.filter(debt);
  const payments = (items) =>
    sum(items.flatMap((e) => e.payments || []).filter((e) => e.date >= from && e.date <= to));
  const repaid = payments(loans),
    returned = payments(debts),
    borrowed = sum(all.filter(debt));
  return {
    received,
    spent,
    lent,
    repaid,
    borrowed,
    returned,
    owed: debts.reduce((n, e) => n + remaining(e), 0),
    net: received - spent - lent + repaid + borrowed - returned,
    outstanding: loans.reduce((n, e) => n + remaining(e), 0),
  };
}
export function series(entries, scope) {
  const grouped = new Map();
  for (const e of entries) {
    const key = scope === 'all' ? e.category : e.date;
    grouped.set(key, (grouped.get(key) || 0) + e.cents);
  }
  return [...grouped].sort(([a, x], [b, y]) => (scope === 'all' ? y - x : a.localeCompare(b)));
}
const validId = (id) => typeof id === 'string' && /^[a-z0-9]{12,32}$/.test(id);
export const cleanText = (str) =>
  String(str ?? '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// Dikte ve elle girilen işlem başlıklarında özel yazımları ve kesme işaretinden
// sonraki ekleri koru. Notlar ile arama ve öğrenme anahtarlarına dokunma.
const spellings = new Map(
  [
    'A101',
    'BİM',
    'İSPARK',
    'İBB',
    'CarrefourSA',
    'FİLE',
    'IKEA',
    'FLO',
    'HGS',
    'İSKİ',
    'YTS',
    'iPhone',
    'iPad',
    'iCloud',
    'YouTube',
    'ChatGPT',
    'BiTaksi',
    'DeFacto',
    'GetirYemek',
    'McDonald',
    'TL',
  ].map((word) => [fold(word), word]),
);
const connectors = new Set(['ve', 'ile', 'veya', 'ya', 'da', 'de', 'için', 'bir', 'ki', 'ama', 'fakat']);
export function entryTitle(value) {
  return cleanText(value).replace(/(^|[^\p{L}\p{N}’'])([\p{L}\p{N}]+)/gu, (_, space, word, i) => {
    const lower = word.toLocaleLowerCase('tr');
    if (i && connectors.has(lower)) return space + lower;
    const known = spellings.get(fold(word));
    if (known) return space + known;
    if (/\p{Ll}\p{Lu}/u.test(word)) return space + word;
    return space + word.replace(/^./u, (c) => c.toLocaleUpperCase('tr'));
  });
}

// Sadece doğrulama hatalarında kullanıcıdan iki kaydı karşılaştırmasını iste.
export class RecordError extends Error {}
function check(ok, message = 'Geçersiz kayıt.') {
  if (!ok) throw new RecordError(message);
}
export function cleanPrefs(raw, rev) {
  check(
    validDate(raw.start) && Number.isInteger(raw.payday) && raw.payday >= 1 && raw.payday <= 31,
    'Başlangıç tarihini ve maaş gününü kontrol et.',
  );
  check(['payday', 'calendar'].includes(raw.month) && ['table', 'chart', 'both'].includes(raw.report));
  const p = {
    rev,
    start: raw.start,
    payday: raw.payday,
    month: raw.month,
    report: raw.report,
    limits: {},
    custom: {},
    schedules: [],
    receipt: raw.receipt !== false,
    siriAuto: raw.siriAuto !== false,
  };
  const taken = new Set([
    // Eski sürümde 'Kategorisiz' adıyla oluşturulan özel kayıtlar düzenlenebilsin.
    ...Object.entries(CATEGORIES)
      .filter(([key]) => key !== 'uncategorized')
      .map(([, c]) => fold(c[0])),
    'genel',
    'tum',
    'hepsi',
    'ozet',
    'grafik',
    'tablo',
    'bugun',
    'dun',
    'hafta',
    'ay',
    'gelir',
    'gelirler',
    'maas',
    'limit',
    'alacak',
    'alacaklar',
  ]);
  check(Object.keys(raw.custom || {}).length <= 24, 'En fazla 24 özel kategori ekleyebilirsin.');
  for (const [id, data] of Object.entries(raw.custom || {})) {
    const title = cleanText(data[0]);
    check(
      validId(id) && /^[\p{L}\d][\p{L}\d &+.'’/-]{0,19}$/u.test(title),
      'Kategori adı harf veya rakamla başlamalı ve en fazla 20 karakter olmalı.',
    );
    check(!taken.has(fold(title)), 'Bu ad zaten kullanılıyor.');
    taken.add(fold(title));
    const glyph = Object.hasOwn(SYMBOLS, data[1]) ? data[1] : suggestIcon(fold(title));
    const color = COLORS.includes(data[2]) ? data[2] : COLORS[SYMBOLS[glyph][3]];
    p.custom[id] = [title, glyph, color, SYMBOLS[glyph][1]];
  }
  for (const [k, obj] of Object.entries(raw.limits || {})) {
    check(k === 'all' || Object.hasOwn(cats(p), k));
    for (const [period, amount] of Object.entries(obj)) {
      check(Object.hasOwn(PERIODS, period) && validAmount(amount), 'Geçersiz limit.');
      (p.limits[k] ??= {})[period] = amount;
    }
  }
  p.sessions = Object.keys(sessions).filter(
    (key) => Array.isArray(raw.sessions) && raw.sessions.includes(key),
  );
  p.sessionTimes = {};
  for (const [key, value] of Object.entries(raw.sessionTimes || {})) {
    check(validSessionTime(key, value), 'Yatırım raporunun saatini kontrol et.');
    p.sessionTimes[key] = value;
  }
  p.learned = [];
  const names = new Set();
  for (const rule of Array.isArray(raw.learned) ? raw.learned : []) {
    const title = cleanText(rule?.title),
      key = learningKey(title);
    if (
      !key ||
      title.length > 64 ||
      names.has(key) ||
      typeof rule.category !== 'string' ||
      !Object.hasOwn(cats(p), rule.category)
    )
      continue;
    names.add(key);
    p.learned.push({ title, category: rule.category });
    if (p.learned.length >= 500) break;
  }
  const rules = raw.schedules ?? [];
  check(Array.isArray(rules) && rules.length <= 64, 'En fazla 64 bildirim planı oluşturabilirsin.');
  for (const rule of rules) {
    const { id, enabled, mode, start, time, period, scope, format } = rule;
    check(validId(id) && !p.schedules.some((r) => r.id === id) && typeof enabled === 'boolean');
    check(['days', 'interval', 'once', 'monthly'].includes(mode));
    check(
      validDate(start) && typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
      'Başlangıç tarihini ve saati kontrol et.',
    );
    check(
      [
        'day',
        'week',
        'previousWeek',
        'month',
        'previousMonth',
        'payday',
        'last7',
        'last30',
        'custom',
      ].includes(period),
    );
    check(['brief', 'table', 'chart', 'both', 'pdf'].includes(format));
    const extra = {};
    if (period === 'custom') {
      const { from, to } = rule;
      check(
        validDate(from) && validDate(to) && from <= to,
        'Başlangıç tarihi bitiş tarihinden sonra olamaz.',
      );
      check(mode !== 'once' || start >= to, 'Gönderim tarihi, raporun bitiş tarihinden önce olamaz.');
      Object.assign(extra, { from, to });
    }
    if (mode === 'monthly') {
      check(rule.monthEnd == null || typeof rule.monthEnd === 'boolean');
      extra.monthEnd = !!rule.monthEnd;
    }
    check(scope === 'all' || Object.hasOwn(cats(p), scope), 'Bir kategori seç.');
    const days = mode === 'days' && Array.isArray(rule.days) ? [...new Set(rule.days)].sort() : [];
    const step = mode === 'interval' ? rule.step : 1;
    if (mode === 'days')
      check(
        days.length > 0 && days.every((n) => Number.isInteger(n) && n >= 1 && n <= 7),
        'En az bir gün seç.',
      );
    else
      check(
        Number.isInteger(step) && step >= 1 && step <= 365,
        'Tekrar aralığı 1 ile 365 gün arasında olmalı.',
      );
    p.schedules.push({ id, enabled, mode, start, time, period, scope, format, days, step, ...extra });
  }
  return p;
}
export function cleanEntry(e, prefs, rev) {
  const title = entryTitle(e.title);
  check(validId(e.id) && validId(rev));
  check(title && title.length <= 64, 'İş yeri veya açıklama en fazla 64 karakter olabilir.');
  check(validAmount(e.cents), 'Tutarı kontrol et.');
  check(validDate(e.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time), 'Tarih ve saati kontrol et.');
  check(
    typeof e.category === 'string' &&
      (personal(e) || income(e) || Object.hasOwn(cats(prefs), e.category)),
    'Bir kategori seç.',
  );
  const item = {
    id: e.id,
    title,
    date: e.date,
    time: e.time,
    cents: e.cents,
    category: e.category,
    rev,
  };
  const note = cleanText(e.note);
  check(note.length <= 240, 'Notunu 240 karakterle sınırla.');
  if (note) item.note = note;
  if (personal(e)) {
    const payments = e.payments || [];
    check(Array.isArray(payments) && payments.length <= 500);
    item.payments = payments.map(({ date, cents }) => {
      check(validDate(date) && date >= e.date, 'Ödeme tarihi borcun başlangıcından önce olamaz.');
      check(validAmount(cents), 'Ödeme tutarını kontrol et.');
      return { date, cents };
    });
    check(remaining(item) >= 0, 'Ödemelerin toplamı borç tutarını aşamaz.');
  }
  if (e.reminder && (!personal(e) || remaining(item) > 0)) {
    check(e.moreReminders == null || Array.isArray(e.moreReminders));
    const alarms = remindersOf(e);
    check(alarms.length <= 24, 'Bir kayıt için en fazla 24 hatırlatma ekleyebilirsin.');
    const times = new Map();
    for (const a of alarms) {
      check(
        validDate(a?.date) &&
          a.date >= e.date &&
          typeof a.time === 'string' &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time),
        'Hatırlatma tarihini ve saatini kontrol et.',
      );
      times.set(a.date + 'T' + a.time, { date: a.date, time: a.time });
    }
    check(times.size === alarms.length, 'Aynı tarih ve saat için tek hatırlatma yeterli.');
    const ordered = [...times.keys()].sort().map((key) => times.get(key));
    item.reminder = ordered[0];
    if (ordered.length > 1) item.moreReminders = ordered.slice(1);
  }
  return item;
}
// Aynı değişiklik hem çevrimdışı önizlemede hem sunucuda aynı kurallara tabidir.
export function apply(state, op) {
  check(validId(op.id));
  if (investmentOps.includes(op.kind)) return applyInvestment(state, op);
  const conflict = 'Bu kayıt başka bir yerde değişti.';
  if (op.kind === 'prefs') {
    check(state.prefs.rev === op.base, conflict);
    // Eski bir ayar formu diğer cihazda öğrenilen düzeltmeleri ezmemeli.
    const learned =
      op.value.seed && !state.prefs.rev
        ? [...(state.prefs.learned || []), ...(op.value.learned || [])]
        : state.prefs.learned || [];
    const prefs = cleanPrefs(
      {
        ...state.prefs,
        ...op.value,
        learned: learned.filter((r) => learningKey(r.title) !== op.value.forgetKey),
      },
      op.id,
    );
    check(state.entries.every((e) => !expense(e) || Object.hasOwn(cats(prefs), e.category)));
    return { ...state, prefs };
  }
  if (['bill', 'bill-remove', 'period'].includes(op.kind)) return applyBill(state, op);
  check(['add', 'edit', 'remove'].includes(op.kind));
  const prev = state.entries.find((e) => e.id === op.value.id);
  if (op.kind === 'add') check(!prev && op.id === op.value.id, conflict);
  else check(prev && prev.rev === op.base, conflict);
  if (prev) check(!linkedBill(state.bills, prev.id), 'Bu ödemeyi Faturalar bölümünden düzenle.');
  if (op.kind === 'edit' && prev.payments?.length)
    check(
      prev.category === op.value.category,
      'Ödemesi olan bir borcun veya alacağın işlem türünü değiştiremezsin.',
    );
  const entries = state.entries.filter((e) => e.id !== op.value.id);
  if (op.kind !== 'remove') entries.unshift(cleanEntry(op.value, state.prefs, op.id));
  const e = entries[0];
  if (
    op.kind !== 'remove' &&
    expense(e) &&
    (op.value.learn === true || (prev && expense(prev) && prev.category !== e.category))
  ) {
    const key = learningKey(e.title);
    if (key && !['harcama', 'islem'].includes(key)) {
      const learned = (state.prefs.learned || []).filter((r) => learningKey(r.title) !== key);
      if (e.category !== 'uncategorized') learned.unshift({ title: e.title, category: e.category });
      return { ...state, entries, prefs: { ...state.prefs, learned: learned.slice(0, 500) } };
    }
  }
  return { ...state, entries };
}
export function operation(kind, value, id = UID()) {
  return { kind, id, base: value.rev || '', value: kind === 'add' ? { ...value, id } : value };
}
