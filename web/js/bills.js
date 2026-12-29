// Dönemsel ödemeler: faturalar, abonelikler, kira, kart. Uygulama ve Worker aynı hesabı kullanır.
// Dönemin anahtarı, başladığı ayın ilk günüdür: 28 Aralık - 5 Ocak dönemi '2026-12-01' altında durur.
import { RecordError, add, monthAt, short, validDate, cleanText, now, cleanEntry } from './domain.js';
import {
  contractFields,
  feePart,
  feeKeys,
  feeData,
  partOf,
  planLabel,
  delayFor,
  feeBalance,
} from './contract.js';
import { localTime } from './repeat.js';

const MINUTE = 60000,
  DAY = 86400000;
export const monthKey = (d) => d.slice(0, 8) + '01';
export const monthsBetween = (a, b) =>
  (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7));
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export const BILL_GROUPS = {
  ev: 'Ev ve Hat',
  dijital: 'Dijital Abonelikler',
  odeme: 'Ödemeler ve Diğer',
};
// Görünüm: simge, renk, emoji
const LOOK = {
  power: ['bolt', '#f5a300', '💡'],
  flame: ['flame', '#ff6b35', '🔥'],
  water: ['drop', '#32ade6', '💧'],
  wifi: ['wifi', '#0a84ff', '🌐'],
  mobile: ['mobile', '#34c759', '📱'],
  home: ['home', '#a2845e', '🏠'],
  ai: ['sparkle', '#10a37f', '🤖'],
  tv: ['tv', '#ff3b30', '📺'],
  music: ['music', '#1db954', '🎵'],
  cloud: ['cloud', '#0a84ff', '☁️'],
  sub: ['sub', '#8e5cf7', '🔄'],
  game: ['game', '#5e5ce6', '🎮'],
  pay: ['card', '#5856d6', '💳'],
  shield: ['shield', '#30b0c7', '🛡️'],
  sport: ['run', '#ff9500', '🏃'],
  study: ['book', '#af52de', '📚'],
};
// Sıra önemlidir, ilk eşleşen tür seçilir: "Apple iCloud" iCloud'dur. Desenler fold() uygulanmış metne bakar.
// [grup, kısa ad, başlık, görünüm, harcama kategorisi, desen]
const T = {
  elektrik: ['ev', 'Elektrik', 'Elektrik faturası', 'power', 'fatura', /elektri[kg]/],
  dogalgaz: ['ev', 'Doğal Gaz', 'Doğal Gaz faturası', 'flame', 'fatura', /dogal ?gaz/],
  su: ['ev', 'Su', 'Su faturası', 'water', 'fatura', /\bsu\b/],
  isinma: ['ev', 'Isınma', 'Isınma bedeli', 'flame', 'fatura', /isinma|merkezi isi/],
  internet: ['ev', 'Ev interneti', 'Ev interneti faturası', 'wifi', 'fatura', /internet/],
  telefon: ['ev', 'Telefon', 'Telefon faturası', 'mobile', 'fatura', /telefon|gsm|\bhat(ti)?\b/],
  kira: ['ev', 'Kira', 'Kira', 'home', 'ev', /\bkira(?![lz])/],
  aidat: ['ev', 'Aidat', 'Aidat', 'home', 'ev', /aidat/],
  chatgpt: ['dijital', 'ChatGPT', 'ChatGPT aboneliği', 'ai', 'abonelik', /chat ?gpt|cet ?gpt|openai/],
  claude: ['dijital', 'Claude', 'Claude aboneliği', 'ai', 'abonelik', /claude|klod|clod/],
  gemini: ['dijital', 'Gemini', 'Gemini aboneliği', 'ai', 'abonelik', /gemini|cemini/],
  youtube: ['dijital', 'YouTube', 'YouTube Premium', 'tv', 'abonelik', /you ?tube|yutu[pb]/],
  netflix: ['dijital', 'Netflix', 'Netflix aboneliği', 'tv', 'abonelik', /netfli[xks]/],
  disney: ['dijital', 'Disney+', 'Disney+ aboneliği', 'tv', 'abonelik', /disney|dizni/],
  prime: ['dijital', 'Prime Video', 'Amazon Prime aboneliği', 'tv', 'abonelik', /amazon|\bprime\b/],
  max: ['dijital', 'HBO Max', 'HBO Max aboneliği', 'tv', 'abonelik', /hbo|blu ?tv|\bmax\b/],
  exxen: ['dijital', 'Exxen', 'Exxen aboneliği', 'tv', 'abonelik', /exxen|ekzen/],
  tod: ['dijital', 'TOD', 'TOD aboneliği', 'tv', 'abonelik', /\btod\b|bein/],
  spotify: ['dijital', 'Spotify', 'Spotify Premium', 'music', 'abonelik', /spotif[aiy]/],
  icloud: ['dijital', 'iCloud+', 'iCloud+ depolama', 'cloud', 'abonelik', /i ?cloud|ay ?kla[uv]d/],
  apple: ['dijital', 'Apple', 'Apple aboneliği', 'sub', 'abonelik', /apple|app ?store|\bepil/],
  google: ['dijital', 'Google One', 'Google One depolama', 'cloud', 'abonelik', /google|gugil/],
  microsoft: [
    'dijital',
    'Microsoft 365',
    'Microsoft 365 aboneliği',
    'cloud',
    'abonelik',
    /microsoft|office ?365|one ?drive/,
  ],
  adobe: ['dijital', 'Adobe', 'Adobe aboneliği', 'sub', 'abonelik', /adobe|photoshop|lightroom/],
  oyun: [
    'dijital',
    'Oyun',
    'Oyun aboneliği',
    'game',
    'abonelik',
    /playstation|ps ?plus|xbox|game ?pass|nintendo|steam|\boyun/,
  ],
  abonelik: ['dijital', 'Diğer abonelik', 'Abonelik', 'sub', 'abonelik', /abone|premium/],
  kart: ['odeme', 'Kredi kartı', 'Kredi kartı ödemesi', 'pay', null, /kredi ?kart|ekstre/],
  sigorta: ['odeme', 'Sigorta', 'Sigorta', 'shield', 'diger', /sigorta|kasko|police/],
  spor: ['odeme', 'Spor salonu', 'Spor salonu', 'sport', 'saglik', /spor ?salon|\bgym|fitness/],
  kurs: ['odeme', 'Okul, kurs', 'Kurs ödemesi', 'study', 'egitim', /\bokul|kurs|dershane/],
  sinpas: ['odeme', 'Sinpaş YTS', 'Sinpaş YTS', 'home', 'ev', /si[nm]pas|yapi tasarruf sandigi/],
  kredi: ['odeme', 'Kredi taksiti', 'Kredi taksiti', 'pay', 'diger', /kredi|taksit/],
  diger: ['odeme', 'Diğer', 'Fatura', 'pay', 'fatura', /(?!)/],
};
export const BILL_TYPES = Object.fromEntries(
  Object.entries(T).map(([key, [group, label, title, look, category, match]]) => {
    const [glyph, color, emoji] = LOOK[look];
    const heading = (value) =>
      value.replace(/(\s)(\p{Ll})/gu, (_, space, c) => space + c.toLocaleUpperCase('tr'));
    return [
      key,
      {
        group,
        label: heading(label),
        title: heading(title),
        glyph,
        color,
        emoji,
        category,
        match,
        auto: group === 'dijital',
      },
    ];
  }),
);
export const billTypeOf = (folded) =>
  Object.keys(BILL_TYPES).find((k) => BILL_TYPES[k].match.test(folded)) || 'diger';

// ---------- Kayıt ----------
const validId = (id) => typeof id === 'string' && /^[a-z0-9]{24}$/.test(id);
const validTime = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const validDay = (n) => Number.isInteger(n) && n >= 1 && n <= 31;
function check(ok, message = 'Geçersiz fatura.') {
  if (!ok) throw new RecordError(message);
}
const dayList = (v) =>
  [...new Set((Array.isArray(v) ? v : []).filter((n) => Number.isInteger(n) && n >= 1 && n <= 3650))]
    .sort((a, b) => a - b)
    .slice(0, 100);
// Aralıkta her gün zaten hatırlatır. Net günde ve otomatik çekimde bir gün önceden de haber ver.
export function newBill(type = 'diger', from = 10, to = 15, auto = BILL_TYPES[type].auto) {
  return {
    type,
    from,
    to,
    before: from === to || auto ? [1] : [],
    after: auto ? [] : [3],
    auto,
    tgPhoto: true,
  };
}
function cleanPeriod(p) {
  const out = {};
  if (p.status === 'done' || p.status === 'skip') out.status = p.status;
  if (out.status === 'done' && validDate(p.paidOn)) out.paidOn = p.paidOn;
  if (Number.isSafeInteger(p.cents) && p.cents > 0 && p.cents < 1e10) out.cents = p.cents;
  if (validId(p.photo)) out.photo = p.photo;
  if (out.status === 'done') {
    if (validDate(p.dueOn)) out.dueOn = p.dueOn;
    if (validTime(p.paidTime)) out.paidTime = p.paidTime;
    if (typeof p.tracked === 'boolean') out.tracked = p.tracked;
    if (validId(p.entry)) out.entry = p.entry;
  }
  const z = p.snooze;
  if (
    !out.status &&
    z &&
    Number.isSafeInteger(z.until) &&
    z.until < 4102444800000 &&
    z.until > z.at &&
    Number.isSafeInteger(z.at) &&
    typeof z.for === 'string'
  )
    out.snooze = { until: z.until, at: z.at, for: z.for.slice(0, 20) };
  return out;
}
// Taksit anahtarı vade günü değişse de sabit kalır. Ayın 01'i ana taksiti,
// 02'si varsa ek taksiti temsil eder. Gerçek ödeme tarihi billSpan ile bulunur.
const extraKey = (key) => key.slice(0, 8) + '02';
export const extraPayment = (key) => key.endsWith('-02');
const validPlanAmount = (n) => Number.isSafeInteger(n) && n > 0 && n < 1e10;
function cleanPlan(raw) {
  const p = raw.plan;
  check(cleanText(raw.title).length <= 42, 'Plan adı en fazla 42 karakter olabilir.');
  check(
    p && validPlanAmount(p.principal) && validPlanAmount(p.monthly),
    'Finansman ve aylık taksit tutarlarını kontrol et.',
  );
  check(raw.interval === 1 && raw.from === raw.to && !raw.auto, 'Taksitler ayda bir ödenmeli.');
  check(
    Number.isInteger(p.count) &&
      p.count >= 1 &&
      p.count <= 360 &&
      validDate(monthAt(raw.first, p.count - 1)),
    'Taksit sayısı 1 ile 360 arasında olmalı.',
  );
  check(
    ['extra', 'replace'].includes(p.mode) && Array.isArray(p.early) && p.early.length <= 5,
    'İlk beş ayın ödeme biçimini kontrol et.',
  );
  const early = p.early.map((r, i) => {
    if (r == null) return null;
    check(
      i < p.count && validDay(r.day) && validPlanAmount(r.cents),
      'İlk beş ayın taksitlerini kontrol et.',
    );
    return { day: r.day, cents: r.cents };
  });
  return {
    principal: p.principal,
    monthly: p.monthly,
    count: p.count,
    mode: p.mode,
    early,
    muted: p.muted === true,
    ...contractFields(p, monthAt(raw.first, 0, raw.from)),
  };
}
function installment(b, key) {
  if (feePart(key)) return feeData(b, key);
  const i = monthsBetween(b.first, key),
    change = b.plan.early[i];
  if (extraPayment(key) || (b.plan.mode === 'replace' && change)) return change;
  return { day: b.from, cents: b.plan.monthly };
}
export function installmentTitle(b, key) {
  if (!b.plan) return b.title;
  const suffix = ' · ' + planLabel(b, key);
  return b.title.slice(0, 64 - suffix.length).trimEnd() + suffix;
}
export function planPeriods(b) {
  const list = feeKeys(b).map((k) => periodOf(b, k));
  for (let i = 0; i < b.plan.count; i++) {
    const k = monthAt(b.first, i);
    list.push(periodOf(b, k));
    if (b.plan.mode === 'extra' && b.plan.early[i]) list.push(periodOf(b, extraKey(k)));
  }
  return list.sort((a, b) => a.start.localeCompare(b.start));
}
export function cleanBill(raw, rev) {
  const title = cleanText(raw.title);
  check(validId(raw.id) && validId(rev));
  check(title && title.length <= 64, 'Fatura adı 1 ile 64 karakter arasında olmalı.');
  check(validDay(raw.from) && validDay(raw.to), 'Ödeme günlerini kontrol et.');
  check(
    Number.isInteger(raw.interval) && raw.interval >= 1 && raw.interval <= 120,
    'Sıklığı kontrol et.',
  );
  check(validDate(raw.first) && raw.first === monthKey(raw.first) && validTime(raw.time));
  const plan = raw.type === 'sinpas' ? cleanPlan(raw) : null;
  const periods = {};
  if (plan) {
    for (const move of plan.moves || [])
      check(
        isCycle({ ...raw, plan }, move.key),
        'Ertelemesi olan taksiti kaldırmadan önce ertelemeyi geri al.',
      );
    check(feeBalance({ ...raw, plan }) >= 0, 'Ödeme, ilk organizasyon taksitinin tutarını aşamaz.');
  }
  for (const [key, p] of Object.entries(raw.periods || {})) {
    check(
      validDate(key) && (plan ? isCycle({ ...raw, plan }, key) : key === monthKey(key)),
      'Bu dönemde ödeme kaydı var. Önce ilgili taksiti kontrol et.',
    );
    const clean = cleanPeriod(p);
    if (plan && clean.status) {
      check(
        clean.status === 'done' && clean.paidOn && validPlanAmount(clean.cents),
        'Taksit ödemesini kontrol et.',
      );
      check(!clean.dueOn || monthKey(clean.dueOn) >= monthKey(key), 'Vade ayını kontrol et.');
      if (feePart(key) && partOf(key) !== 'firstFee') {
        check(
          clean.cents === feeData({ ...raw, plan }, key).cents,
          'Ödenmiş organizasyon taksitinin tutarı değiştirilemez.',
        );
      }
    }
    if (Object.keys(clean).length) periods[key] = clean;
  }
  return {
    id: raw.id,
    rev,
    title,
    type: Object.hasOwn(BILL_TYPES, raw.type) ? raw.type : 'diger',
    from: raw.from,
    to: raw.to,
    interval: raw.interval,
    first: raw.first,
    time: raw.time,
    before: dayList(raw.before),
    after: dayList(raw.after),
    auto: raw.auto === true,
    ...(plan ? { plan } : {}),
    ...(!plan &&
    Number.isSafeInteger(raw.fixedCents) &&
    raw.fixedCents > 0 &&
    raw.fixedCents < 1e10 &&
    validDate(raw.fixedFrom)
      ? { fixedCents: raw.fixedCents, fixedFrom: raw.fixedFrom }
      : {}),
    track: raw.type !== 'kart' && raw.track !== false,
    tgPhoto: raw.tgPhoto !== false,
    periods,
  };
}
// Aynı türden ikinci kayıt "Telefon faturası 2" olur.
export function freshTitle(type, bills) {
  const base = BILL_TYPES[type].title,
    low = (s) => s.trim().toLocaleLowerCase('tr'),
    taken = new Set(bills.map((b) => low(b.title)));
  if (!taken.has(low(base)) && !bills.some((b) => b.type === type)) return base;
  let n = 2;
  while (taken.has(low(base + ' ' + n))) n++;
  return base + ' ' + n;
}

// ---------- Dönem ----------
// Bitiş başlangıçtan küçükse aralık bir sonraki ayda biter. 29, 30, 31 kısa aylarda ayın son günüdür.
export function billSpan(b, key) {
  if (b.plan) {
    const day = installment(b, key).day;
    const original = monthAt(key, 0, day);
    const due = b.periods?.[key]?.dueOn || monthAt(key, delayFor(b.plan, key), day);
    return { start: due, end: due, ...(due !== original ? { original } : {}) };
  }
  return { start: monthAt(key, 0, b.from), end: monthAt(key, b.to < b.from ? 1 : 0, b.to) };
}
export function isCycle(b, key) {
  const n = monthsBetween(b.first, key);
  if (b.plan && feePart(key)) return !!feeData(b, key);
  if (b.plan)
    return (
      n >= 0 &&
      n < b.plan.count &&
      (key === monthKey(key) || (key === extraKey(key) && b.plan.mode === 'extra' && !!b.plan.early[n]))
    );
  return key === monthKey(key) && n >= 0 && n % b.interval === 0;
}
// İlk dönem: bugün aralığın içindeyse o dönem, değilse sıradaki
export function firstCycle(b, today) {
  for (let n = -1; n <= 1; n++) {
    const key = monthAt(today, n);
    if (billSpan(b, key).end >= today) return key;
  }
  return monthAt(today, 1);
}
export function periodOf(b, key) {
  const p = b.periods[key];
  const fixed =
    b.plan && !p?.status
      ? { cents: installment(b, key).cents }
      : !p?.status && b.fixedCents && key >= b.fixedFrom
        ? { cents: b.fixedCents }
        : {};
  return { bill: b, key, ...billSpan(b, key), status: 'pending', ...fixed, ...p };
}
// Bugünü kapsayan ya da sıradaki dönem
export function cycleNow(b, today) {
  for (let i = -2; i <= 12 * b.interval + 1; i++) {
    const key = monthAt(today, i);
    if (isCycle(b, key) && billSpan(b, key).end >= today) return key;
  }
  return '';
}
// Ödeme günleri değişince ödendi, tutar ve fotoğraf bilgisi en yakın yeni döneme taşınır.
export function moveDays(old, days, today) {
  if (old.from === days.from && old.to === days.to)
    return { first: old.first, shift: 0, periods: old.periods };
  const diff = days.from - old.from,
    near = diff > 15 ? -1 : diff < -15 ? 1 : 0,
    entries = Object.entries(old.periods),
    begun = billSpan(old, old.first).start <= today,
    planned = !begun && old.first !== firstCycle(old, today); // bilerek ileri bir aydan başlatılmış
  const first =
    planned || (begun && entries.length) ? monthAt(old.first, near) : firstCycle(days, today);
  const shift = begun ? near : monthsBetween(old.first, first);
  return { first, shift, periods: Object.fromEntries(entries.map(([k, p]) => [monthAt(k, shift), p])) };
}

// ---------- Listeler ----------
// Başlamış ve ödenmemiş dönemler, her faturadan en çok son üç. Otomatik çekim, son hatırlatması geçince düşer.
export function openBills(bills, today) {
  const out = [];
  for (const b of bills) {
    if (b.plan) {
      for (const o of planPeriods(b)) if (o.start <= today && o.status === 'pending') out.push(o);
      continue;
    }
    let found = 0;
    for (let i = 0; i < 24 * b.interval && found < 3; i++) {
      const key = monthAt(today, -i);
      if (monthsBetween(b.first, key) < 0) break;
      if (!isCycle(b, key)) continue;
      const o = periodOf(b, key);
      if (o.start > today || o.status !== 'pending') continue;
      if (b.auto && today > add(o.end, Math.max(0, ...b.after))) break;
      out.push(o);
      found++;
    }
  }
  return out.sort((a, b) => a.end.localeCompare(b.end) || a.bill.time.localeCompare(b.bill.time));
}
// Henüz başlamamış ve ödenmemiş ilk dönem
export function upcoming(b, today) {
  if (b.plan) return planPeriods(b).find((o) => o.start > today && o.status === 'pending') || null;
  const from = b.first > today ? b.first : monthKey(today);
  for (let i = 0; i <= 12 * b.interval + 1; i++) {
    const key = monthAt(from, i);
    if (!isCycle(b, key)) continue;
    const o = periodOf(b, key);
    if (o.start > today && o.status === 'pending') return o;
  }
  return null;
}
// Geçmiş tablosu: satır fatura, sütun dönemin başladığı ay. page: kaç sayfa geriye gidildi
export function futureBills(bills = [], date = now().date) {
  const due = openBills(bills, date);
  const waiting = new Set(due.map((o) => o.bill.id));
  const upcomingList = bills
    .flatMap((b) => {
      if (!b.plan) return waiting.has(b.id) ? [] : [upcoming(b, date)];
      const next = planPeriods(b).filter((o) => o.start > date && o.status === 'pending');
      return next.filter((o) => monthKey(o.start) === monthKey(next[0].start));
    })
    .filter(Boolean)
    .sort((a, b) => a.start.localeCompare(b.start));
  const totals = (items) => ({
    known: items.reduce((sum, item) => sum + (item.cents || 0), 0),
    missing: items.filter((i) => !i.cents).length,
  });
  return { due, upcoming: upcomingList, dueTotals: totals(due), nextTotals: totals(upcomingList) };
}
export function billTable(bills, today, page = 0, size = 5) {
  if (!bills.length) return null;
  const paid = bills.flatMap((b) =>
    Object.keys(b.periods)
      .filter((k) => b.periods[k].status === 'done' && isCycle(b, k))
      .map((k) => billSpan(b, k).start),
  );
  const first = bills
      .flatMap((b) => (b.plan ? [b.first, ...feeKeys(b).map(monthKey)] : [b.first]))
      .sort()[0],
    last = [monthKey(today), ...paid.map(monthKey)].sort().pop(),
    from = monthAt(last, 1 - size * (page + 1)),
    months = Array.from({ length: size }, (_, i) => monthAt(from, i));
  const state = (o) =>
    o.status !== 'pending'
      ? o.status
      : o.start > today
        ? 'next'
        : o.end >= today
          ? 'due'
          : o.bill.auto
            ? 'auto'
            : 'late';
  const rows = bills
    .flatMap((bill) => {
      const groups = [];
      const items = bill.plan
        ? planPeriods(bill)
        : months.filter((k) => isCycle(bill, k)).map((k) => periodOf(bill, k));
      for (const o of items) {
        const ix = months.indexOf(monthKey(o.start));
        if (ix < 0) continue;
        const part = partOf(o.key);
        let group = groups.find((g) => g.part === part && !g.cells[ix]);
        if (!group) {
          group = {
            bill,
            part,
            extra: part === 'extra',
            label: {
              extra: 'Ek Taksit',
              fee: 'Organizasyon',
              firstFee: 'İlk Ücret Taksiti',
              balance: 'Taksit Bakiyesi',
            }[part],
            cells: months.map(() => null),
          };
          groups.push(group);
        }
        group.cells[ix] = { o, state: state(o) };
      }
      return groups;
    })
    .filter((r) => r.cells.some((c) => c && c.state !== 'next'))
    .sort((a, b) => a.bill.from - b.bill.from || a.bill.title.localeCompare(b.bill.title, 'tr'));
  const lit = months.filter((_, i) => rows.some((r) => r.cells[i] && r.cells[i].state !== 'next')).pop();
  return { months, rows, month: lit || months.at(-1), older: from > first, newer: page > 0 };
}
export function billState(o, today) {
  if (o.status === 'done') return { text: o.bill.auto ? 'Çekildi' : 'Ödendi', cls: 'ok' };
  if (o.status === 'skip') return { text: 'Atlandı', cls: '' };
  const toStart = daysBetween(today, o.start),
    toEnd = daysBetween(today, o.end);
  if (toStart > 60) return { text: Math.round(toStart / 30) + ' ay sonra', cls: '' };
  if (toStart > 0) return { text: toStart === 1 ? 'Yarın başlıyor' : toStart + ' gün sonra', cls: '' };
  if (toEnd > 0) return { text: toEnd === 1 ? 'Son gün yarın' : `Son ${toEnd} gün`, cls: 'due' };
  if (toEnd === 0) return { text: o.start === o.end ? 'Bugün' : 'Bugün son gün', cls: 'due' };
  return { text: o.bill.auto ? 'Çekim günü geçti' : -toEnd + ' gün gecikti', cls: 'late' };
}

// ---------- Hatırlatma ----------
// Dönemin hatırlatma günleri: önce, aralıktaki her gün, bitişten sonra
export function cycleDays(b, key) {
  if (b.plan?.muted) return [];
  const { start, end } = billSpan(b, key),
    out = new Set(b.before.map((n) => add(start, -n)));
  for (let d = start; d <= end; d = add(d, 1)) out.add(d);
  for (const n of b.after) out.add(add(end, n));
  return [...out].sort();
}
// Erteleme kurulduğu gün ve saate bağlıdır. Faturanın günü ya da saati değişirse kendiliğinden düşer.
const stampOf = (b, key) => billSpan(b, key).start + 'T' + b.time;
export const makeSnooze = (b, key, until, at) => ({ until, at, for: stampOf(b, key) });
export const snoozeOf = (b, key) => {
  const z = b.periods[key]?.snooze;
  return z && z.for === stampOf(b, key) ? z : null;
};
// [from, to] arasındaki gönderimler. Ertelenen ana kadar (o an dahil) eski hatırlatma çalmaz.
export function billTimes(b, from, to) {
  if (b.plan?.muted) return [];
  const out = [];
  const first = add(now(from).date, -Math.max(0, ...b.after)),
    last = add(now(to).date, Math.max(0, ...b.before));
  const keys = new Set(Object.keys(b.periods));
  if (b.plan) {
    for (const r of planPeriods(b))
      if (r.status === 'pending' && r.start >= first && r.start <= last) keys.add(r.key);
  } else {
    for (let k = monthAt(first, -1); k <= monthKey(last); k = monthAt(k, 1)) keys.add(k);
  }
  for (const key of keys) {
    if (!isCycle(b, key) || b.periods[key]?.status) continue;
    const z = snoozeOf(b, key);
    for (const day of cycleDays(b, key)) {
      const due = localTime(day, b.time);
      if (due >= from && due <= to && !(z && due <= z.until)) out.push({ key, due });
    }
    if (z && z.until >= from && z.until <= to) out.push({ key, due: z.until, snoozed: true });
  }
  return out.sort((x, y) => x.due - y.due);
}
// Zamanı gelenler, her dönem için yalnız sonuncusu. since: olayın kurulduğu an, daha öncekiler zaten işlendi.
// 30 dakikadan fazla gecikmiş hatırlatma atlanır, ertelenen bir güne kadar yine gider.
export function dueBills(b, ts, since = ts - DAY) {
  const last = new Map();
  for (const j of billTimes(b, Math.max(since, ts - DAY), ts))
    if (j.snoozed || j.due >= ts - 30 * MINUTE) last.set(j.key, j);
  return [...last.values()];
}
export function nextBill(b, ts) {
  if (b.plan) {
    if (b.plan.muted) return null;
    const soon = billTimes(b, ts + 1, ts + 62 * DAY)[0];
    if (soon) return soon;
    const end = planPeriods(b).at(-1).start;
    const horizon = Math.max(
      ts + DAY,
      localTime(end, '23:59') + DAY * Math.max(1, ...b.after),
      ...Object.values(b.periods).map((p) => p.snooze?.until || 0),
    );
    return billTimes(b, ts + 1, horizon)[0] || null;
  }
  for (const days of [62, 430, 4000]) {
    const hit = billTimes(b, ts + 1, ts + days * DAY)[0];
    if (hit) return hit;
  }
  return null;
}

// ---------- Metinler ----------
export function daySuffix(n) {
  const last = n % 10;
  if (!last) return { 10: 'u', 20: 'si', 30: 'u' }[n];
  return ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'][last];
}
export function spanText(start, end) {
  if (start === end) return short(start);
  return start.slice(0, 7) === end.slice(0, 7)
    ? +start.slice(8) + '-' + short(end)
    : short(start) + ' - ' + short(end);
}
export function billText({ from, to, interval: n }) {
  const every = n === 1 ? 'Her ay' : n === 12 ? 'Yılda bir' : n + ' ayda bir',
    day = (d) => `${d}'${daySuffix(d)}`;
  if (to < from)
    return `${n === 1 ? 'Her ayın' : every + ', ayın'} ${from === 31 ? 'son günü' : day(from)} ile sonraki ayın ${day(to)} arası`;
  if (from !== to) return `${every} ${from}-${to} arası`;
  if (from === 31) return every + ', ayın son günü';
  return n === 1 ? 'Her ayın ' + day(from) : every + ', ayın ' + day(from);
}
export function remindText(b) {
  return [
    b.before.length ? b.before.join(', ') + ' gün önce' : '',
    b.from === b.to ? 'o gün' : 'aralıkta her gün',
    b.after.length ? 'bitince ' + b.after.join(', ') + ' gün sonra' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
export const periodName = (key) => short(monthKey(key)).slice(2);
export const paidWord = (b) => (b.auto ? 'Çekildi' : 'Ödedim');
// Bir an: "20:35", "Yarın 09:15", "30 Aralık Çarşamba 09:00"
export function whenText(ts, at = Date.now()) {
  const t = now(ts),
    today = now(at).date,
    diff = daysBetween(today, t.date);
  if (!diff) return t.time;
  if (diff === 1) return 'Yarın ' + t.time;
  const name = new Date(t.date + 'T12:00Z').toLocaleDateString('tr-TR', {
    weekday: 'long',
    timeZone: 'UTC',
  });
  return `${short(t.date)} ${name}${t.date.slice(0, 4) !== today.slice(0, 4) ? ' ' + t.date.slice(0, 4) : ''} ${t.time}`;
}
// Mesajın son satırı: "🔔 Sonraki: Yarın, 30, 31 Aralık, 1, 2, 3 Ocak · 09:00 +3"
export function nextLine(dues, at, max = 6) {
  const today = now(at).date,
    list = [...new Set(dues)].sort((a, b) => a - b).map(now),
    shown = list.slice(0, max),
    more = list.length - shown.length;
  if (!shown.length) return '';
  const name = (d) => (daysBetween(today, d) === 1 ? 'Yarın' : short(d));
  let text;
  if (shown.length > 1 && shown.every((x) => x.time === shown[0].time && x.date !== today)) {
    const days = shown.map((x, i) => {
      const next = shown[i + 1]?.date;
      const alone = !next || next.slice(0, 7) !== x.date.slice(0, 7) || name(next) === 'Yarın';
      return name(x.date) === 'Yarın' || alone ? name(x.date) : String(+x.date.slice(8));
    });
    text = days.join(', ') + ' · ' + shown[0].time;
  } else text = shown.map((x) => (x.date === today ? x.time : name(x.date) + ' ' + x.time)).join(' · ');
  return '🔔 Sonraki: ' + text + (more ? ' +' + more : '');
}

// ---------- Kayıt işlemleri ----------
// Fatura tanımı sürüm denetimlidir. Dönem bilgisi alan alan birleşir: uygulama kapalıyken Telegram'dan
// "Ödedim" demek ile uygulamada tutar yazmak çakışmaz. Alanı silmek için null gönderilir.
export function linkedBill(bills = [], id) {
  for (const b of bills)
    for (const [key, p] of Object.entries(b.periods))
      if (p.entry === id) return { id: b.id, origin: key };
}
export function paidPatch(status, stamp = now()) {
  return {
    status,
    paidOn: status === 'done' ? stamp.date : null,
    paidTime: status === 'done' ? stamp.time : null,
    snooze: null,
  };
}
export function applyBill(state, op) {
  const bills = state.bills || [],
    v = op.value,
    prev = bills.find((b) => b.id === v.id);
  const put = (b) => ({
    ...state,
    bills: prev ? bills.map((x) => (x.id === b.id ? b : x)) : [...bills, b],
  });
  if (op.kind === 'period') {
    check(prev && validDate(v.key) && isCycle(prev, v.key), 'Bu fatura artık yok.');
    const p = prev.periods[v.key] || {},
      patch = v.patch;
    check(patch && typeof patch === 'object' && !Array.isArray(patch));
    if ('status' in patch) check(['done', 'skip', null].includes(patch.status));
    if (patch.cents != null)
      check(
        Number.isSafeInteger(patch.cents) && patch.cents > 0 && patch.cents < 1e10,
        'Tutarı kontrol et.',
      );
    if (patch.photo != null) check(validId(patch.photo));
    const input = { ...p, ...patch, entry: p.entry, tracked: p.tracked };
    if (p.status === 'done' && patch.status === 'done') {
      if (prev.plan) return state;
      input.paidOn = p.paidOn;
      input.paidTime = p.paidTime;
    }
    if (input.status === 'done') {
      check(validDate(input.paidOn), 'Ödeme tarihini kontrol et.');
      input.tracked ??= prev.track;
      if (!('cents' in patch) && !input.cents && !p.status) input.cents = periodOf(prev, v.key).cents;
    }
    if (prev.plan) {
      if (input.status === 'done') {
        if (feePart(v.key)) {
          if (partOf(v.key) === 'firstFee')
            check(!!patch.cents, 'İlk organizasyon taksiti için ödediğin tutarı gir.');
          check(input.paidOn >= prev.plan.signed, 'Ödeme tarihi sözleşme tarihinden önce olamaz.');
          const scheduled = feeData(prev, v.key).cents;
          check(
            partOf(v.key) === 'firstFee' ? input.cents <= scheduled : input.cents === scheduled,
            'Organizasyon ödemesinin tutarını kontrol et.',
          );
        }
        input.dueOn = billSpan(prev, v.key).start;
        check(validPlanAmount(input.cents), 'Ödenen taksit tutarını kontrol et.');
      } else {
        if (partOf(v.key) === 'firstFee')
          check(
            !prev.periods[v.key.slice(0, 8) + '05']?.status,
            'Önce ilk organizasyon taksitinin bakiye ödemesini geri al.',
          );
        delete input.cents;
      }
    }
    const next = cleanPeriod(input);
    // Ödemeyi ve hareketi aynı işlemde yaz. Tekrarlanan onaylar tarihi değiştirmez.
    let entries = state.entries;
    const old = p.entry && entries.find((e) => e.id === p.entry);
    if (next.status === 'done' && next.cents && next.tracked) {
      if (
        !old ||
        old.cents !== next.cents ||
        old.date !== next.paidOn ||
        old.time !== (next.paidTime || prev.time)
      ) {
        const id = old?.id || op.id;
        check(old || !entries.some((e) => e.id === id));
        const entry = cleanEntry(
          {
            id,
            title: old?.title || installmentTitle(prev, v.key),
            date: next.paidOn,
            time: next.paidTime || old?.time || prev.time,
            cents: next.cents,
            category: BILL_TYPES[prev.type].category || 'diger',
          },
          state.prefs,
          op.id,
        );
        next.entry = id;
        entries = [entry, ...entries.filter((e) => e.id !== id)];
      }
    } else {
      if (old) entries = entries.filter((e) => e.id !== old.id);
      delete next.entry;
    }
    const periods = { ...prev.periods, [v.key]: next };
    if (!Object.keys(next).length) delete periods[v.key];
    if (prev.plan && partOf(v.key) === 'firstFee' && next.status !== 'done')
      delete periods[v.key.slice(0, 8) + '05'];
    return { ...put({ ...prev, periods }), entries };
  }
  check(
    prev ? prev.rev === op.base : !op.base && op.kind === 'bill',
    'Bu kayıt başka bir yerde değişti.',
  );
  if (op.kind === 'bill-remove') return { ...state, bills: bills.filter((b) => b.id !== v.id) };
  // Günler değiştiyse dönemleri sunucu da telefon da aynı güne (v.today) göre taşır.
  if (prev) check(validDate(v.today) && prev.type === v.type);
  if (!prev) {
    const used = new Set();
    for (const p of Object.values(v.periods || {}))
      if (p.entry) {
        const e = state.entries.find((x) => x.id === p.entry);
        check(
          p.status === 'done' &&
            e &&
            e.cents === p.cents &&
            e.date === p.paidOn &&
            e.category === (BILL_TYPES[v.type]?.category || 'diger') &&
            !used.has(p.entry) &&
            !linkedBill(bills, p.entry),
        );
        used.add(p.entry);
      }
  }
  if (v.type === 'sinpas') {
    const draft = cleanBill({ ...v, periods: {} }, op.id);
    if (prev?.plan.fee && Object.keys(prev.periods).some((k) => feePart(k) && prev.periods[k].status))
      check(
        JSON.stringify(draft.plan.fee) === JSON.stringify(prev.plan.fee),
        'Organizasyon ücreti değişecekse önce ilgili ödemeleri geri al.',
      );
    if (prev && prev.first !== v.first)
      check(
        !Object.entries(prev.periods).some(([k, p]) => p.status && !feePart(k)) &&
          !prev.plan.moves?.length,
        'Ödeme kaydı olan planın başlangıç ayı değiştirilemez.',
      );
    const periods = prev ? { ...prev.periods } : v.periods;
    if (prev)
      for (const [key, p] of Object.entries(periods))
        if (
          !p.status &&
          (!isCycle({ ...draft, periods }, key) || draft.plan.muted || v.first !== prev.first)
        )
          delete periods[key];
    return put(cleanBill({ ...draft, periods }, op.id));
  }
  const { first, periods } = prev
    ? moveDays(prev, v, v.today)
    : { first: v.first, periods: v.periods || {} };
  return put(cleanBill({ ...v, first, periods }, op.id));
}
