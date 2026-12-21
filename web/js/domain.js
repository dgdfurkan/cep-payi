// Tutarlar kuruş, günler İstanbul saatine göre YYYY-MM-DD olarak saklanır.
export const PERIODS = { day: 'Günlük', week: 'Haftalık', month: 'Aylık' };
export const CATEGORIES = {
  market: ['Market', 'cart', '#008c68', '🛒'],
  yemek: ['Yemek', 'food', '#d97812', '🍽️'],
  ulasim: ['Ulaşım', 'car', '#2477cb', '🚗'],
  kahve: ['Kahve', 'cake', '#995b3c', '☕'],
  ev: ['Ev', 'home', '#5074a4', '🏠'],
  fatura: ['Faturalar', 'bolt', '#db8c00', '💡'],
  abonelik: ['Abonelikler', 'sub', '#8059cb', '🎧'],
  saglik: ['Sağlık', 'heart', '#ce4864', '🩺'],
  giyim: ['Giyim', 'gift', '#c04788', '🛍️'],
  eglence: ['Eğlence', 'film', '#684fc1', '🎬'],
  egitim: ['Eğitim', 'book', '#3b66b6', '📚'],
  diger: ['Diğer', 'card', '#667586', '💳'],
};
export const UID = () => crypto.randomUUID().replaceAll('-', '').slice(0, 24);
export const initial = () => ({
  entries: [],
  prefs: {
    rev: '',
    start: '2027-01-01',
    payday: 5,
    month: 'calendar',
    limits: {},
    report: 'both',
    custom: {},
  },
});
export const cats = (p) => ({ ...CATEGORIES, ...p.custom });
export const label = (p, k) => (k === 'all' ? 'Genel' : cats(p)[k]?.[0] || 'Diğer');
export const fold = (s) =>
  String(s)
    .normalize('NFC')
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ı', 'i')
    .replace(/['’]/g, '')
    .trim();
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
  return iso(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, day, 12));
}
export function range(prefs, date, period) {
  let from = date,
    to = date;
  if (period === 'week') {
    from = add(date, -((new Date(ms(date)).getUTCDay() + 6) % 7));
    to = add(from, 6);
  } else if (period === 'month') {
    const day = prefs.month === 'payday' ? prefs.payday : 1;
    from = monthAt(date, Number(date.slice(-2)) < day ? -1 : 0, day);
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
  const { from, to } = range(state.prefs, date, period);
  return state.entries
    .filter((e) => e.date >= from && e.date <= to && (category === 'all' || category === e.category))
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
function check(ok, message = 'Geçersiz kayıt.') {
  if (!ok) throw Error(message);
}
export function cleanPrefs(raw, rev) {
  check(
    validDate(raw.start) && Number.isInteger(raw.payday) && raw.payday >= 1 && raw.payday <= 28,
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
  };
  const taken = new Set([
    ...Object.values(CATEGORIES).map((c) => fold(c[0])),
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
  ]);
  check(Object.keys(raw.custom || {}).length <= 24, 'En fazla 24 özel kategori ekleyebilirsin.');
  for (const [id, data] of Object.entries(raw.custom || {})) {
    const title = cleanText(data[0]);
    check(
      validId(id) && /^[\p{L}][\p{L} ]{0,19}$/u.test(title),
      'Kategori adında en fazla 20 harf ve boşluk kullan.',
    );
    check(!taken.has(fold(title)), 'Bu ad zaten kullanılıyor.');
    taken.add(fold(title));
    p.custom[id] = [title, 'card', '#007e76', '💳'];
  }
  for (const [k, obj] of Object.entries(raw.limits || {})) {
    check(k === 'all' || Object.hasOwn(cats(p), k));
    for (const [period, amount] of Object.entries(obj)) {
      check(Object.hasOwn(PERIODS, period) && validAmount(amount), 'Geçersiz limit.');
      (p.limits[k] ??= {})[period] = amount;
    }
  }
  return p;
}
export function cleanEntry(e, prefs, rev) {
  const title = cleanText(e.title);
  check(validId(e.id) && validId(rev));
  check(title && title.length <= 64, 'İş yeri veya açıklama en fazla 64 karakter olabilir.');
  check(validAmount(e.cents), 'Tutarı kontrol et.');
  check(validDate(e.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time), 'Tarih ve saati kontrol et.');
  check(Object.hasOwn(cats(prefs), e.category), 'Bir kategori seç.');
  return { id: e.id, title, date: e.date, time: e.time, cents: e.cents, category: e.category, rev };
}
// Aynı değişiklik hem çevrimdışı önizlemede hem sunucuda aynı kurallara tabidir.
export function apply(state, op) {
  check(validId(op.id));
  const conflict = 'Bu kayıt başka bir yerde değişti.';
  if (op.kind === 'prefs') {
    check(state.prefs.rev === op.base, conflict);
    const prefs = cleanPrefs(op.value, op.id);
    check(state.entries.every((e) => Object.hasOwn(cats(prefs), e.category)));
    return { ...state, prefs };
  }
  check(['add', 'edit', 'remove'].includes(op.kind));
  const prev = state.entries.find((e) => e.id === op.value.id);
  if (op.kind === 'add') check(!prev && op.id === op.value.id, conflict);
  else check(prev && prev.rev === op.base, conflict);
  const entries = state.entries.filter((e) => e.id !== op.value.id);
  if (op.kind !== 'remove') entries.unshift(cleanEntry(op.value, state.prefs, op.id));
  return { ...state, entries };
}
export function operation(kind, value, id = UID()) {
  return { kind, id, base: value.rev || '', value: kind === 'add' ? { ...value, id } : value };
}
