// Yazıyla ya da sesle: fatura cümlesi ve erteleme zamanı. Anlaşılmazsa null döner, tahmin yürütmez.
import { add, monthAt, fold, now, validDate } from './domain.js';
import { parseExpense } from './parse.js';
import { localTime } from './repeat.js';
import { BILL_TYPES, billTypeOf, newBill, firstCycle, monthsBetween, daysBetween } from './bills.js';

// Uzunluğu değişmeyen sadeleştirme: eşleşen yer özgün yazıdan da silinebilsin. Kesme işareti ' olarak kalır.
const plain = (text) => [...text].map((c) => (/['’‘`´]/.test(c) ? "'" : fold(c) || c)).join('');
const ONES = ['bir', 'iki', 'uc', 'dort', 'bes', 'alti', 'yedi', 'sekiz', 'dokuz'],
  TENS = ['on', 'yirmi', 'otuz', 'kirk', 'elli', 'altmis', 'yetmis', 'seksen', 'doksan'];
const one = ONES.join('|') + '|dord';
const NUM = `(?:\\d{1,4}|(?:${TENS.join('|')})(?:\\s?(?:${one}))?|${one})`;
function number(word) {
  if (/^\d/.test(word)) return parseFloat(word.replace(',', '.'));
  if (word === 'yarim') return 0.5;
  if (word === 'ceyrek') return 0.25;
  let w = word.replace(/\s/g, '').replace('dord', 'dort'),
    n = 0;
  const ten = TENS.findLastIndex((t) => w.startsWith(t));
  if (ten >= 0) {
    n = (ten + 1) * 10;
    w = w.slice(TENS[ten].length);
  }
  return w ? n + ONES.indexOf(w) + 1 : n;
}
const MONTHS = [
  'ocak',
  'subat',
  'mart',
  'nisan',
  'mayis',
  'haziran',
  'temmuz',
  'agustos',
  'eylul',
  'ekim',
  'kasim',
  'aralik',
];
const MON = `(${MONTHS.join('|')}|ocag|aralig)`;
const month = (w) => MONTHS.indexOf(w.replace('ocag', 'ocak').replace('aralig', 'aralik'));
const START = '(?<![a-z0-9])',
  END = '(?![a-z0-9])';

// ---------- Fatura cümlesi ----------
const WORD = new RegExp(
  START +
    '(?:fatura|kira(?![lz])|aidat|abone|taksit|ekstre|isinma|dogal ?gaz|kredi kart|netflix|spotif|i ?cloud|you ?tube|disney|hbo|blu ?tv|exxen|amazon|prime|apple|google one|gemini|microsoft|office ?365|adobe|playstation|ps ?plus|xbox|game ?pass|sigorta|kasko|chat ?gpt|cet ?gpt|claude|klod|clod|premium)',
);
const D = `(${NUM})`;
const S = "('?(?:s?[iu](?:n(?:de|da|den|dan|e|a|i|u)?)?|n?c[iu]|de|da|te|ta|den|dan|ten|tan))?";
const NEXT = '(?:bir )?(?:sonraki|gelecek|obur|oteki|diger|ertesi|onumuzdeki|takip eden) ay(?:in)?';
const AY = '(?:(?:her|bu|bir) ay(?:in)?|ayin)';
const ONCE = '(?<!(?:bu|sonraki|gelecek|obur|oteki|diger|ertesi|onumuzdeki) )';
const TAIL = '(?: ?(?:aras|aralig|kadar)[a-z]*)';
const CASE = "(?:'?(?:[dt][ae]n?|[iu]n|[iuea]))?";
const DM = `(?:${D} ?${S} ${MON}${CASE}|${MON}${CASE} ${D} ?${S})`;
export function parseBill(text, today) {
  const raw = String(text).normalize('NFC').replace(/\s+/g, ' ').trim();
  let s = plain(raw);
  if (!WORD.test(s) && !(/\bher ay/.test(s) && /\bode/.test(s))) return null;
  const type = billTypeOf(s),
    cut = [...raw];
  let days = null,
    named = null;
  const take = (pattern, fn) => {
    const re = new RegExp(START + '(?:' + pattern + ')' + END, 'g');
    let m;
    // Tutmayan eşleşmede bir harf sonrasından yeniden dene: "2 ayda bir 10'u ile 20'si"
    while ((m = re.exec(s)) && fn(m) === false) re.lastIndex = m.index + 1;
    if (!m) return;
    s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length);
    cut.fill(' ', m.index, m.index + m[0].length);
  };
  // Tutarı saat ve günlerden önce ayır. Para birimi yoksa günleri tutar sanma.
  const value = `(?:\\d[\\d.,]*|${ONES.join('|')}|${TENS.join('|')}|yuz|bin|milyon|bucuk)`;
  const counted = `${value}(?: +${value}){0,12}`;
  const cash = `(?:₺ *${counted}|${counted} *(?:(?:tl|lira)(?: +${counted} +kurus)?|kurus|₺))`;
  let cents;
  take(cash, (m) => {
    cents = parseExpense(m[0], { custom: {} }, { date: today, time: '00:00' }).cents;
  });
  if (cents === null || cents >= 1e10 || new RegExp(START + cash + END).test(s)) return null;
  // "15'inden sonraki ayın 15'ine" tam bir aydır. Dönemler üst üste binmesin diye bir gün önce biter.
  const range = (a, b, next) => {
    if (days || ![a, b].every((n) => n >= 1 && n <= 31)) return false;
    days = next && b >= a ? [a, a === 1 ? 31 : a - 1] : [a, b];
  };
  take(`${DM} ?(?:-|\\u2013|ile|ila|ve|y?l[ae](?= ))? ?${DM}${TAIL}?`, (m) => {
    const from = month(m[3] || m[4]),
      gap = (month(m[9] || m[10]) - from + 12) % 12,
      a = number(m[1] || m[5]),
      b = number(m[7] || m[11]);
    if (gap > 1 || (!gap && b < a) || !/-|\u2013|ile|ila|l[ae] |aras|aralig|kadar/.test(m[0]))
      return false;
    if (range(a, b, gap === 1) === false) return false;
    named = from;
  });
  take(
    `(?:${AY} )?${D} ?${S} ?basl[a-z]*[ ,]*(?:ve )?(?:(${NEXT}) |ayin )?${D} ?${S} ?(?:bit[a-z]*|sona er[a-z]*)`,
    (m) => range(number(m[1]), number(m[4]), m[3]),
  );
  take(`(?:${AY}|ay) son(?:u|gunu| gunu)[a-z]* ?(?:(?:-|ile|ila) )?${NEXT} ${D} ?${S}${TAIL}?`, (m) =>
    range(31, number(m[1]), true),
  );
  take(
    `(?:(${AY}) )?${D} ?${S} ?(-|\\u2013|ile|ila|ve|y?l[ae](?= ))? ?(?:(${NEXT}) |ayin )?${D} ?${S}(${TAIL})?`,
    (m) => {
      const [all, ay, a, s1 = '', sep, next, b, s2 = '', tail] = m,
        at = m.index,
        ordinal = (x) => /^'?s?[iu]/.test(x);
      if (/(saat|sabah|aksam|oglen?|gece|[:.]\d*) *$/.test(s.slice(0, at))) return false;
      if (!tail && /^ *(?:[:.]\d|dakika|dk|saat|kere|kez|gun )/.test(s.slice(at + all.length)))
        return false;
      if (sep === 've' && !tail) return false;
      if (!sep && !(tail && (next || (/[dt][ae]n$/.test(s1) && /kadar/.test(tail))))) return false;
      if (!ay && !tail && !next && !(ordinal(s1) && ordinal(s2))) return false;
      return range(number(a), number(b), next);
    },
  );
  take(`${ONCE}(?:her ay(?:in)?|ayin) son(?:u|unda| gunu(?:nde)?)`, () => range(31, 31));
  take(`${ONCE}(her ay(?:in)?|ayin) ${D} ?${S}`, (m) =>
    !m[3] && !m[1].endsWith('in') ? false : range(number(m[2]), number(m[2])),
  );
  // Açıkça yıllık denmedikçe bir takvim tarihi tekrarlanan ödeme sayılmaz.
  if (!days && /\b(yilda bir|her yil)\b/.test(s)) {
    take(DM, (m) => {
      const day = number(m[1] || m[5]);
      if (range(day, day, false) === false) return false;
      named = month(m[3] || m[4]);
    });
  }
  if (!days) return null;

  let auto = BILL_TYPES[type].auto,
    after = null,
    before = null,
    interval = 1,
    time = '09:00';
  take(`${D} gun sonra(?:sinda|si|dan)?`, (m) => void (after = [number(m[1])]));
  take(`${D} gun once(?:den|si)?`, (m) => void (before = [number(m[1])]));
  take(`${D} ayda bir`, (m) => void (interval = number(m[1])));
  take('yilda bir|her yil', () => void (interval = 12));
  take('(?:kendiliginden|otomatik)(?: olarak| odeme[a-z]*)?', () => void (auto = true));
  take('(?:para )?(?:cekiliyor|cekiyor|cekilir|cekilecek|aliniyor)', () => void (auto = true));
  take(CLOCK, (m) => void (time = clock(m) || time));
  const bill = { ...newBill(type, days[0], days[1], auto), interval, time };
  if (after) bill.after = after;
  if (before) bill.before = before;
  // Ay adı söylendiyse o aydan başlar. Ay yeni geçtiyse sıradaki dönemden.
  bill.first = firstCycle(bill, today);
  if (named !== null) {
    const ahead = (named - (bill.first.slice(5, 7) - 1) + 12) % 12;
    if (ahead <= 6 || interval >= 12) bill.first = monthAt(bill.first, ahead);
  }
  if (cents) bill.periods = { [bill.first]: { cents } };
  const drop =
    /^(?:her|ay|ayin|odemez[a-z]*|odemedi[a-z]*|odenmez[a-z]*|bitince|tekrar|hatirlat[a-z]*|bana|lutfen|ekle|kaydet|ve|ile|arasi[a-z]*|tarih[a-z]*|gunleri|odeniyor|oduyorum|geliyor|oluyor|var|para|gidiyor|cikiyor|kesiliyor|yatiyor|saat)$/;
  const words = cut
    .join('')
    .replace(/[,.;]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !drop.test(fold(w)));
  const title = words.join(' '),
    base = BILL_TYPES[type].title;
  // Yalnız türün adı söylendiyse tam adını yaz: "Elektrik" yerine "Elektrik faturası". "Kasko" adını korur.
  const short =
    words.length <= 1 &&
    (!title || (type !== 'diger' && fold(base).startsWith(fold(title).slice(0, 4))));
  bill.title = short ? base : title[0].toLocaleUpperCase('tr') + title.slice(1);
  return bill;
}

// ---------- Erteleme ----------
const UNITS = {
  sn: 1 / 60,
  saniye: 1 / 60,
  dk: 1,
  dak: 1,
  dakika: 1,
  dakka: 1,
  d: 1,
  sa: 60,
  saat: 60,
  s: 60,
};
Object.assign(UNITS, { gun: 1440, g: 1440, hafta: 10080, hf: 10080 });
const AMOUNT = `(\\d+(?:[.,]\\d+)?|yarim|ceyrek|${NUM})( bucuk)?`;
// Uzun birim ek alabilir ("20 dakikaya"), tek harf alamaz ("9 da" süre değildir).
const UNIT =
  "(?:(saniye|dakika|dakka|saat|hafta|sene|gun|yil|dak|dk|sn|sa|hf|ay)(?:'?(?:y?[ae]|ligi?ne))?|([gsd]))";
const PART = `${AMOUNT} ?${UNIT}?`;
// Süre: "42 dk", "1 gün 5 saat", "bir buçuk saat", "1G". Birimsiz sayı yalnız `bare` iken dakikadır.
function duration(s, at, bare) {
  const parts = [];
  const rest = s.replace(new RegExp(START + PART + END, 'g'), (_, n, half, unit, letter) => {
    parts.push([number(n) + (half ? 0.5 : 0), unit || letter || '']);
    return '';
  });
  if (!parts.length || rest.trim() || (!parts[0][1] && (!bare || parts.length > 1))) return null;
  let months = 0,
    minutes = 0;
  for (const [n, unit] of parts) {
    if (unit === 'ay' || unit === 'yil' || unit === 'sene') months += n * (unit === 'ay' ? 1 : 12);
    else minutes += n * (UNITS[unit] ?? 1);
  }
  if (!Number.isInteger(months) || months > 120 || minutes > 5256000 || !(months || minutes))
    return null;
  const today = now(at).date,
    day = +today.slice(8);
  return (
    at +
    (months ? daysBetween(today, monthAt(today, months, day)) * 86400000 : 0) +
    Math.round(minutes * 60000)
  );
}
const PERIOD = {
  sabah: 9,
  'ogleden sonra': 15,
  oglen: 12,
  ogle: 12,
  ikindi: 16,
  'aksam ustu': 17,
  aksamustu: 17,
  aksam: 19,
  gece: 22,
};
const PER = Object.keys(PERIOD).join('|');
const CLOCK = `(?:(${PER})[a-z]* )?(?:(saat) )?(?:([01]?\\d|2[0-3]) ?[:.] ?([0-5]\\d)|(${NUM})( bucuk)?)(?: ?'?(?:d[ae]|t[ae]|y?[ae]))?`;
// "5'te" öğleden sonradır, "9'da" sabahtır. "akşam 8" 20:00, "gece 1" 01:00 olur.
function clock([, per, word, hh, mm, n, half]) {
  const h = hh ? +hh : number(n);
  if (h > 23) return '';
  let hour = h;
  if (h <= 12) {
    const kind = per?.replace(/^aksam.*|^ogleden sonra$|^ikindi$/, 'pm');
    if (kind === 'sabah' || kind === 'gece') hour = h === 12 ? 0 : kind === 'gece' && h > 6 ? h + 12 : h;
    else if (kind === 'pm') hour = h === 12 ? 12 : h + 12;
    else if (!hh && h <= 6) hour = h + 12;
  }
  return String(hour).padStart(2, '0') + ':' + (mm || (half ? '30' : '00'));
}
const WEEK = ['pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi', 'pazar'];
const TO = "(?:'?(?:n?[dt][ae]n?|y?[aeiu]|n[ae]))?(?: gunu(?:ne|nde)?)?";
// Yazılan an: süre, saat ya da gün. Hepsi mesajın gönderildiği andan (at) sayılır.
export function parseWhen(text, at = Date.now(), bare = false) {
  let s = plain(String(text).normalize('NFC'))
    .replace(/[!?…]|[.,;](?!\d)/g, ' ')
    .replace(
      /(?<![a-z])(?:ertele|otele|hatirlat)[a-z]*|(?<![a-z])(?:bana|beni|bunu|lutfen|tekrar|daha|kadar)(?![a-z])/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  const today = now(at).date;
  if (!s) return null;
  const digits =
    bare && (/^([01]\d|2[0-3])([0-5]\d)$/.exec(s) || /^([01]?\d|2[0-3]) ([0-5]\d)$/.exec(s));
  if (digits) s = digits[1] + ':' + digits[2];
  const exact = /^(?:saat )?([01]?\d|2[0-3]) ?[:.] ?[0-5]\d$/.test(s);
  const span =
    !exact &&
    duration(
      s
        .replace(/(?<![a-z])(?:sonra[a-z]*|ve)(?![a-z])/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
      at,
      bare,
    );
  if (span) return span;

  let date = null,
    weekly = false;
  const wd = (new Date(today + 'T12:00Z').getUTCDay() + 6) % 7;
  const eat = (pattern, fn) => {
    const m = date === null && new RegExp(START + '(?:' + pattern + ')' + END).exec(s);
    if (!m || fn(m) === false) return;
    s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  };
  const named = (y, m, d) => {
    // Yıl söylenmemiş geçmiş gün: yanlışlıkla bir yıl sonraya ertelemesin
    const make = (year) => `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const list = y ? [make(y)] : [make(+today.slice(0, 4)), make(+today.slice(0, 4) + 1)];
    const hit = list.find((x) => validDate(x) && x >= today);
    if (!hit || (!y && daysBetween(today, hit) > 330)) return false;
    date = hit;
  };
  eat(`(\\d{1,2})[./](\\d{1,2})[./](20\\d\\d)`, (m) => named(+m[3], +m[2], +m[1]));
  eat(`(\\d{1,2}) ${MON}${TO}(?: (20\\d\\d))?`, (m) => named(+m[3] || 0, month(m[2]) + 1, +m[1]));
  eat(`(?:haftaya|gelecek hafta|onumuzdeki hafta)(?: (${WEEK.join('|')})${TO}| bugun)?`, (m) => {
    date = add(today, m[1] ? 7 - wd + WEEK.indexOf(m[1]) : 7);
  });
  eat(`(?:(?:bu|gelecek|onumuzdeki) )?(${WEEK.join('|')})${TO}`, (m) => {
    date = add(today, (WEEK.indexOf(m[1]) - wd + 7) % 7);
    weekly = true;
  });
  eat('(?:obur|ertesi) gun[a-z]*', () => void (date = add(today, 2)));
  eat(`yarin${TO}|bir sonraki gun[a-z]*`, () => void (date = add(today, 1)));
  eat(`bugun${TO}`, () => void (date = today));
  eat(
    `(${NUM}) (gun|hafta) sonra(?:ya)?`,
    (m) => void (date = add(today, number(m[1]) * (m[2] === 'gun' ? 1 : 7))),
  );
  eat(`(?:ayin )?(\\d{1,2})'?s?[iu]n?(?:d[ae]|[ae])?`, (m) => {
    if (+m[1] < 1 || +m[1] > 31) return false;
    date = [0, 1].map((n) => monthAt(today, n, +m[1])).find((x) => x >= today);
  });

  let time = '';
  if (s) {
    const m = new RegExp('^' + CLOCK + '$').exec(s),
      per = new RegExp(`^(${PER})[a-z]*$`).exec(s);
    // "15" tek başına ne saattir ne gün. Saat için "saat 15", "15'te" ya da 15:00 gerekir.
    if (
      m &&
      !(
        date === null &&
        !m[1] &&
        !m[2] &&
        !m[3] &&
        /^[\da-z ]+$/.test(s) &&
        !/ ?[dt][ae]$| bucuk$/.test(s)
      )
    )
      time = clock(m);
    else if (per) time = String(PERIOD[per[1]]).padStart(2, '0') + ':00';
    if (!time) return null;
    if (date && m?.[1] === 'gece' && time === '00:00') date = add(date, 1);
  }
  if (date === null) {
    if (!time) return null;
    const due = localTime(today, time);
    return due > at ? due : localTime(add(today, 1), time);
  }
  let due = time ? localTime(date, time) : at + daysBetween(today, date) * 86400000;
  if (due <= at && weekly) due += 7 * 86400000;
  return due > at ? due : null;
}
