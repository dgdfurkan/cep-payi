import { add, cats, cleanText, fold, now, parseMoney, label } from './domain.js';
import { suggestIcon } from './symbols.js';

const merchants = [
  ['market', /^(migros|m[iı]gros|mikros)$/, 'Migros'],
  ['market', /^bim$/, 'BİM'],
  ['market', /^sok$/, 'Şok'],
  ['market', /^a101$/, 'A101'],
  ['market', /^carrefour(sa)?$/, 'CarrefourSA'],
  ['market', /^file$/, 'FİLE'],
  ['market', /^getir$/, 'Getir'],
  ['kahve', /^star ?(bucks|baks)$/, 'Starbucks'],
  ['kahve', /^espresso ?lab$/, 'Espressolab'],
  ['yemek', /^yemek ?sepeti$/, 'Yemeksepeti'],
  ['abonelik', /^netfli(ks|x)$/, 'Netflix'],
  ['abonelik', /^spotify$/, 'Spotify'],
  ['abonelik', /^icloud$/, 'iCloud'],
  ['ulasim', /^uber$/, 'Uber'],
];
const keywords = {
  market: /\b(market|migros|bim|sok|a101|manav|kasap|bakkal|carrefour|getir|gida|pazar|ekmek|firin)/,
  kahve: /\b(kahve|starbucks|kafe|latte|espresso|cay\b)/,
  yemek:
    /\b(yemek|lokanta|restoran|doner|pizza|burger|kebap|kahvalti|ogle yemegi|aksam yemegi|simit|pogaca)/,
  ulasim:
    /\b(ulasim|taksi|metro|otobus|dolmus|benzin|motorin|yakit|otopark|istanbulkart|uber|arac|bilet)/,
  abonelik: /\b(abonelik|netflix|spotify|icloud|youtube|disney|chatgpt)/,
  fatura: /\b(fatura|elektrik|dogal ?gaz|internet|telefon|su\b)/,
  saglik: /\b(saglik|ilac|eczane|doktor|hastane|muayene|dis hekimi)/,
  ev: /\b(ev\b|kira|aidat|mobilya|temizlik)/,
  giyim: /\b(giyim|kiyafet|ayakkabi|pantolon|kazak|tisort|gomlek)/,
  eglence: /\b(eglence|sinema|oyun|konser|tiyatro)/,
  egitim: /\b(egitim|kitap|kurs|okul)/,
};
export function categoryOf(s, prefs) {
  const x = fold(s);
  const hint = suggestIcon(x);
  const matches = Object.entries(prefs.custom || {}).filter(([, v]) => v[1] === hint);
  return (
    merchants.find(([, r]) => r.test(x))?.[0] ||
    Object.keys(cats(prefs)).find((k) => fold(label(prefs, k)) === x) ||
    Object.keys(prefs.custom || {}).find((k) =>
      (' ' + x + ' ').includes(' ' + fold(label(prefs, k)) + ' '),
    ) ||
    (hint === 'users' && matches.length === 1 && fold(matches[0][1][0]) === 'aile' && matches[0][0]) ||
    Object.keys(keywords).find((k) => keywords[k].test(x)) ||
    'diger'
  );
}
const units = { sifir: 0, bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9 };
const tens = {
  on: 10,
  yirmi: 20,
  otuz: 30,
  kirk: 40,
  elli: 50,
  altmis: 60,
  yetmis: 70,
  seksen: 80,
  doksan: 90,
};
const isWord = (s) =>
  Object.hasOwn(units, s) || Object.hasOwn(tens, s) || ['yuz', 'bin', 'milyon', 'bucuk'].includes(s);
function spelled(words) {
  let acc = 0,
    n = 0,
    last = 1e9,
    rank = 1e9;
  for (const w of words) {
    if (w === 'bin' || w === 'milyon') {
      const mul = w === 'bin' ? 1000 : 1000000;
      if (rank <= mul) return null;
      rank = mul;
      acc += (n || 1) * mul;
      n = 0;
      last = 1e9;
    } else if (w === 'yuz') {
      if ((last !== 1e9 && last !== 1) || n > 9) return null;
      n = (n || 1) * 100;
      last = 100;
    } else if (w === 'bucuk') {
      if (words.at(-1) !== w) return null;
      n += 0.5;
    } else {
      const val = units[w] ?? tens[w],
        place = val >= 10 ? 10 : 1;
      if (place >= last) return null;
      last = place;
      n += val;
    }
  }
  return acc + n;
}
const currencies = [
  'lira',
  'lirasi',
  'liraya',
  'liralik',
  'lirayi',
  'tl',
  'tlye',
  'tllik',
  'tlluk',
  'liram',
  'tlilik',
  'turk',
  'kurus',
  'kurusa',
];
function cleanName(raw, prefs) {
  let x = raw.replace(/\b(?:bir|için)\s*$/iu, '').trim();
  x = x.replace(/\s+(?:marketi?|market alışverişi)$/iu, '');
  x = x.replace(/(?:'|’)(?:den|dan|ten|tan|te|ta|de|da|a|e|ya|ye|i|ı|u|ü|ya|ye)$/iu, '');
  const base = fold(x);
  const m = merchants.find(
    ([, r]) => r.test(base) || r.test(base.replace(/(?:tan|ten|dan|den|te|ta|de|da|a|e|ya|ye)$/, '')),
  );
  if (m) return m[2];
  if (/^taksi(ye|de|den)?$/.test(base)) return 'Taksi';
  const key = Object.keys(cats(prefs)).find((k) =>
    [base, base.replace(/(?:ya|ye|ta|te|da|de|tan|ten|dan|den|a|e)$/, '')].includes(
      fold(label(prefs, k)),
    ),
  );
  if (key) return label(prefs, key);
  return x ? x[0].toLocaleUpperCase('tr') + x.slice(1) : '';
}
// Birden fazla olası tutarda kullanıcıdan açık bir değer ister.
export function parseExpense(text, prefs, at = now(), selectedDate = at.date) {
  const source = cleanText(text)
    .replace(/a\s*101/gi, 'A101')
    .replace(/[₺·]/g, ' ')
    .replace(/(\d)(tl|lira|kuruş)/giu, '$1 $2')
    .replace(/(\d)['’](?:lik|lık|luk|lük)(?=\s|$)/giu, '$1')
    .replace(/(\d)(?=bin\b|milyon\b)/giu, '$1 ')
    .replace(/[,!?;.](?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const words = source.split(' '),
    tokens = words.map(fold),
    amounts = [],
    name = [];
  let date = selectedDate;
  const isScale = (word) => ['bin', 'milyon', 'yuz', 'bucuk'].includes(word);
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    // “Bir kahve aldım, 120 lira ödedim” cümlesinde ilk sözcük tutar değildir.
    if (
      w === 'bir' &&
      tokens[i + 1] &&
      !isWord(tokens[i + 1]) &&
      !currencies.includes(tokens[i + 1]) &&
      (amounts.length || tokens.slice(i + 2).some((t) => isWord(t) || /^\d/.test(t)))
    )
      continue;
    if (['bugun', 'dun', 'evvelsi', 'onceki', 'evvelsigun', 'bugunku'].includes(w)) {
      date = add(at.date, ['bugun', 'bugunku'].includes(w) ? 0 : w === 'dun' ? -1 : -2);
      if (tokens[i + 1] === 'gun') i++;
      continue;
    }
    if (
      !w ||
      currencies.includes(w) ||
      /^(harcadim|odedim|verdim|aldim|yaptim|tuttu|yaz|ekle|kaydet|harcama|harcamasi|icin|para|bugunku|alisveris|alisverisi|alisverisine|aldik|odemesi|tutarinda|ben|ve|biraz)$/.test(
        w,
      )
    )
      continue;
    if (/^[+-]?\d[\d.,]*$/.test(w) || isWord(w)) {
      const start = i;
      let cents;
      if (/^\d{1,3}$/.test(w) && isScale(tokens[i + 1])) {
        // Dikte, "iki bin beş yüz" ifadesini "2 bin 500" olarak da yazabilir.
        let total = 0,
          rank = Infinity,
          head = Number(w);
        while (isScale(tokens[i + 1]) && tokens[i + 1] !== 'bucuk') {
          const scale = { bin: 1000, milyon: 1000000, yuz: 100 }[tokens[++i]];
          if (scale >= rank || !head) {
            total = NaN;
            break;
          }
          total += head * scale;
          rank = scale;
          head = 0;
          if (/^\d{1,3}$/.test(tokens[i + 1]) && !tokens[i + 2]?.startsWith('kurus')) {
            head = Number(tokens[++i]);
            if (head >= scale) total = NaN;
          } else if (isWord(tokens[i + 1]) && tokens[i + 1] !== 'bucuk') {
            let end = i + 1;
            while (isWord(tokens[end + 1])) end++;
            const tail = spelled(tokens.slice(i + 1, end + 1));
            if (tail === null || tail >= scale) total = NaN;
            else total += tail;
            i = end;
            break;
          }
        }
        if (tokens[i + 1] === 'bucuk') {
          head += 0.5;
          i++;
        }
        cents = parseMoney(String(total + head));
      } else if (isWord(w)) {
        let j = i;
        while (j + 1 < tokens.length && isWord(tokens[j + 1])) j++;
        const value = spelled(tokens.slice(i, j + 1));
        cents = value === null ? null : parseMoney(String(value));
        i = j;
      } else cents = parseMoney(w);
      if (tokens[i + 1] === 'bucuk') {
        cents = null;
        i++;
      }
      // “İki kişilik yemek 500 TL” veya “3 adet kahve 240 TL”.
      // Ürün miktarını başlıkta tut, para tutarı gibi toplama.
      if (
        [
          'adet',
          'tane',
          'kisilik',
          'kilo',
          'kilogram',
          'kg',
          'litre',
          'metre',
          'paket',
          'porsiyon',
          'kisiydik',
        ].includes(tokens[i + 1])
      ) {
        name.push(...words.slice(start, i + 1));
        continue;
      }
      const isCoin = tokens[i + 1]?.startsWith('kurus');
      if (isCoin) {
        if (!cents || cents % 100 || cents >= 10000) amounts.push(null);
        else if (!amounts.length) amounts.push(cents / 100);
        else if (amounts.length === 1 && amounts[0] && amounts[0] % 100 === 0) amounts[0] += cents / 100;
        else amounts.push(null);
      } else amounts.push(cents);
      continue;
    }
    name.push(words[i]);
  }
  const hint =
    /^(?:\/)?gelir(?:\s|$)/.test(fold(text)) ||
    (!tokens.some((t) => ['harcadim', 'odedim', 'verdim'].includes(t)) &&
      tokens.some((t) => ['maas', 'maasim', 'maasi', 'yatti', 'kazandim', 'geldi'].includes(t)));
  const isLoan =
    /^\/?alacak\s/.test(fold(text)) || (tokens.includes('borc') && tokens.includes('verdim'));
  const title = cleanName(
    (isLoan
      ? name.filter((n) => !['alacak', '/alacak', 'borc', 'olarak'].includes(fold(n)))
      : hint
        ? name
            .filter(
              (n) =>
                !['gelir', '/gelir', 'geldi', 'yatti', 'kazandim', 'hesabima', 'olarak'].includes(
                  fold(n),
                ),
            )
            .map((n) => (['maasim', 'maasi'].includes(fold(n)) ? 'Maaş' : n))
        : name
    ).join(' '),
    prefs,
  );
  return {
    title,
    category: isLoan ? 'loan' : hint ? 'income' : categoryOf(title, prefs),
    cents: amounts.length === 1 ? amounts[0] : null,
    date,
    time: at.time,
  };
}
export function parseReport(raw, prefs, at = now()) {
  let s = fold(raw)
    .replace(/^\/(\w+)@\w+/, '$1')
    .replace(/^\//, '')
    .replace(/[?!.]+$/, '')
    .trim();
  s = s
    .replace(/\bgrafi(?:gi|gini)\b/g, 'grafik')
    .replace(/\btablo(?:su|sunu|yu)\b/g, 'tablo')
    .replace(/\b(hafta|ay)ki\b/g, '$1');
  const format = /\bgrafik\b/.test(s) ? 'chart' : /\btablo\b/.test(s) ? 'table' : prefs.report;
  let period = 'month',
    date = at.date;
  if (/\b(bugun|dun|gunluk)\b/.test(s)) {
    period = 'day';
    if (/\bdun\b/.test(s)) date = add(date, -1);
  } else if (/\b(hafta|haftalik)\b/.test(s)) period = 'week';
  if (!s) return null;
  const direct = Object.keys(cats(prefs)).find((k) => fold(label(prefs, k)) === s);
  if (direct) return { category: direct, period, date, format };
  const key = s
    .replace(
      /\b(grafik|tablo|ozet|rapor|harcamalarimi|harcamalarim|harcamalari|harcamasi|harcamalarimin|harcamalar|goster|getir|gonder|olarak|bugun|dun|bu|gunluk|hafta|haftalik|aylik|ay|genel|hepsi|tum)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  const category = /^(gelir|gelirler|gelirlerimi|gelirlerim)$/.test(key)
    ? 'income'
    : key
      ? Object.keys(cats(prefs)).find((k) => fold(label(prefs, k)) === key)
      : 'all';
  return category ? { category, period, date, format } : null;
}
