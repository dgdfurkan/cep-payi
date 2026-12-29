import { entryTitle, add, cats, cleanText, fold, now, parseMoney, label, remembered } from './domain.js';
import { classify, merchantName, customMatch } from './classify.js';

const markers = new Set([
  'kategori',
  'kategorim',
  'kategorisinin',
  'kategorimi',
  'kategorimizi',
  'kategorisi',
  'kategoriyi',
  'kategorisini',
  'kategorisine',
  'kategorisinde',
  'kategorisiyle',
  'kategoriden',
  'kategoride',
  'etiketi',
  'etiket',
]);
const afterName = new Set(['kategorisine', 'kategorisinde', 'kategorisiyle', 'kategorisinden']);
// Hesapta aynı adla bir kategori varsa onun kimliği önceliklidir.
const aliases = {
  market: ['gida', 'gida alisverisi', 'semt pazari', 'pazar', 'mutfak', 'market alisverisi', 'bakkal'],
  yemek: ['yeme icme', 'yemekler', 'restoran', 'disarida yemek', 'yemek siparisi', 'lokanta', 'yiyecek'],
  kahve: ['icecek', 'kafe', 'cafe', 'cay kahve', 'kahve ve cay'],
  giyim: ['kiyafet', 'kiyafetler', 'ayakkabi', 'dis giyim', 'giyim kusam', 'tekstil'],
  ulasim: [
    'ulastirma',
    'toplu tasima',
    'otopark',
    'araba',
    'arac',
    'yakit',
    'akaryakit',
    'benzin',
    'taksi',
    'ulasim giderleri',
  ],
  egitim: ['kitap', 'kitaplar', 'kirtasiye', 'okul', 'kurs'],
  fatura: ['fatura', 'telefon', 'elektrik', 'dogal gaz', 'internet'],
  abonelik: ['abonelik', 'dijital abonelik', 'dijital abonelikler', 'uyelik'],
  saglik: ['ilac', 'eczane', 'hastane', 'doktor'],
  eglence: ['oyun', 'sinema', 'etkinlik', 'sosyal aktivite'],
  ev: ['kira', 'konut', 'aidat', 'ev giderleri'],
};
export function extractCategory(words, prefs) {
  const keys = words.map(fold);
  const index = keys.findIndex((w) => markers.has(w) || afterName.has(w));
  if (index < 0) {
    if (keys.includes('kategorisiz'))
      return { words: words.filter((w) => fold(w) !== 'kategorisiz'), category: 'uncategorized' };
    return { words };
  }
  const names = Object.entries(cats(prefs)).map(([id, c]) => [id, fold(c[0]).split(' ')]);
  for (const [id, group] of Object.entries(aliases))
    for (const name of group) names.push([id, name.split(' ')]);
  names.sort((a, b) => b[1].length - a[1].length);
  let start = index,
    end = index + 1;
  while (['olarak', 'da', 'de', 'ise', 'adi', 'su'].includes(keys[end])) end++;
  const match = (pos, tokens) =>
    pos >= 0 &&
    tokens.every((w, j) => {
      const token = keys[pos + j];
      if (token === w) return true;
      return (
        j === tokens.length - 1 &&
        token?.startsWith(w) &&
        /^(?:y?[ae]|[dt][ae]|(?:si|su)?n[ae])$/.test(token.slice(w.length))
      );
    });
  for (const backwards of afterName.has(keys[index]) ? [true, false] : [false, true]) {
    for (const [key, tokens] of names) {
      if (!match(backwards ? start - tokens.length : end, tokens)) continue;
      if (backwards) start -= tokens.length;
      else end += tokens.length;
      return { category: key, words: [...words.slice(0, start), ...words.slice(end)] };
    }
  }
  // Tanınmayan kategori yeni bir kategori oluşturmaz. Söylenen ad notta korunur.
  if (
    index > 0 &&
    keys.slice(0, index).some((w) => /\d|^tl|^lira|^kurus/.test(w)) &&
    !keys.slice(index + 1).some((w) => /\d|^tl|^lira|^kurus/.test(w))
  ) {
    return { category: 'uncategorized', words: words.slice(0, index), unmatched: true };
  }
  return { category: 'uncategorized', words: words.filter((_, i) => i !== index), unmatched: true };
}
export const hasCategoryMarker = (words) =>
  words.some((w) => markers.has(fold(w)) || afterName.has(fold(w)));

export function categoryOf(s, prefs) {
  const saved = remembered(s, prefs);
  if (saved) return saved;
  const x = fold(s);
  const direct = Object.entries(cats(prefs)).find(([, v]) => fold(v[0]) === x);
  if (direct) return direct[0];
  const custom = Object.entries(prefs.custom || {})
    .map(([id, v]) => [id, fold(v[0])])
    .sort((a, b) => b[1].length - a[1].length);
  const guess = classify(x);
  const match = customMatch(x, custom, guess);
  if (match) return match;
  return guess?.category || 'diger';
}
// "Diğer" altında tanınan bir ayrıntı ile hiç ipucu bulunamayan işlemi ayır.
export function suggestedCategory(title, prefs) {
  const category = categoryOf(title, prefs);
  return category === 'diger' && !remembered(title, prefs) && !itemDetail(title, category)
    ? 'uncategorized'
    : category;
}
// İşlem ayrıntısını başlıktan türetir. Elle seçilen kategori ve özel simgeler korunur.
export function itemDetail(title, category) {
  if (!title || !category || category === 'uncategorized') return null;
  const item = classify(fold(title));
  return item?.category === category ? item : null;
}

export function categoryCaption(title, category, prefs) {
  const name = label(prefs, category);
  const detail = category === 'diger' && itemDetail(title, category)?.detail;
  return detail ? name + ' · ' + detail : name;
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
  'liralikti',
  'liraydi',
  'liradir',
  'tlmi',
  'tlm',
  'tlilik',
  'kurus',
  'kurusa',
];
// Yalnızca tamamını tanıdığımız kısa ifadeleri düzelt. Ayrıntılı açıklamayı koru.
const shortTitles = [
  [/^semt pazari(?:n(?:a|da|dan))?$/, 'Semt Pazarı'],
  [/^pazar(?:dan|da|a)?$/, 'Pazar Alışverişi'],
  [/^(?:otopark(?:a|ta|tan)?|oto park)(?: ucreti(?:ne)?)?$/, 'Otopark'],
  [/^ispark (?:otopark )?(?:ucreti|bedeli)$/, 'İSPARK'],
  [/^taksi(?:ye|de|den)?$/, 'Taksi'],
  [/^kitab(?:a|i)$/, 'Kitap'],
  [/^mont(?:a|u)$/, 'Mont'],
  [/^kislik mont(?:a|u)?$/, 'Kışlık Mont'],
  [/^ayakkabi(?:ya|yi)?$/, 'Ayakkabı'],
  [/^spor ayakkabi(?:ya|yi|si|sina)?$/, 'Spor Ayakkabı'],
  [/^disari?da (?:bir )?kahve(?:ye| icti[mk])?$/, 'Dışarıda Kahve'],
  [/^kahve icti[mk]$/, 'Kahve'],
  [/^turk kahvesi(?:ne| icti[mk])?$/, 'Türk Kahvesi'],
  [/^filtre kahve(?:ye| icti[mk])?$/, 'Filtre Kahve'],
  [/^cay icti[mk]$/, 'Çay'],
];
function cleanName(raw, prefs) {
  let x = raw.replace(/\b(?:bir|için)\s*$/iu, '').trim();
  const place = merchantName(fold(x));
  if (place) return place;
  const simple = x.replace(/\s+(?:marketi?|market alışverişi|[dt][ae]n?)$/iu, '');
  if (simple !== x && merchantName(fold(simple))) x = simple;
  x = x.replace(/(?:'|’)(?:den|dan|ten|tan|te|ta|de|da|a|e|ya|ye|i|ı|u|ü|ya|ye)$/iu, '');
  const base = fold(x);
  const merchant = merchantName(base);
  if (merchant) return merchant;
  const concise = shortTitles.find(([re]) => re.test(base));
  if (concise) return concise[1];
  const park =
    /^(?:otopark(?:a|ta)? )?(\d+|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on) saat(?:lik)?(?: otopark(?:a|ta)?)?$/.exec(
      base,
    );
  if (park && base.includes('otopark')) {
    const count = x.split(' ')[base.startsWith('otopark') ? 1 : 0];
    return (
      count[0].toLocaleUpperCase('tr') + count.slice(1).toLocaleLowerCase('tr') + ' Saatlik Otopark'
    );
  }
  const key = Object.keys(cats(prefs)).find((k) =>
    [base, base.replace(/(?:ya|ye|ta|te|da|de|tan|ten|dan|den|a|e)$/, '')].includes(
      fold(label(prefs, k)),
    ),
  );
  if (key) return label(prefs, key);
  return x;
}
// Birden fazla olası tutarda kullanıcıdan açık bir değer ister.
export function parseExpense(text, prefs, at = now(), selectedDate = at.date) {
  const source = cleanText(text)
    .replace(
      /(?:^|\s)a[ -]*(?:1\s+0\s+1|bir\s+s[ıi]f[ıi]r\s+bir|y[uü]zbir)(?=$|\s|['’.,;!?]|[dt][ae]n?\b)/giu,
      ' A101',
    )
    .replace(/(^|\s)[Şş]u(?=\s|$)/gu, ' ')
    .replace(/(?:^|\s)a[\s-]*(?:101|y[uü]z\s+bir)(?=$|\s|['’.,;!?]|[dt][ae]n?\b)/giu, ' A101')
    .replace(/(?:^|\s)b\s*[.]\s*[İiIı]\s*[.]\s*m[.]?(?=\s|['’]|$)/giu, ' BİM')
    .replace(/[:;](?=\s|$)/g, ' ')
    .replace(/[₺·]/g, ' ')
    .replace(/(\d)(tl|lira|kuruş)/giu, '$1 $2')
    .replace(/(\d)['’](?:lik|lık|luk|lük)(?=\s|$)/giu, '$1')
    .replace(/(\d)(?=bin\b|milyon\b)/giu, '$1 ')
    .replace(/[,!?;.](?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const { words, category: specified, unmatched } = extractCategory(source.split(' '), prefs);
  const tokens = words.map(fold),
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
      !['saat', 'saatlik'].includes(tokens[i + 1]) &&
      !isWord(tokens[i + 1]) &&
      !currencies.includes(tokens[i + 1])
    )
      continue;
    if (w === 've' && currencies.includes(tokens[i - 1])) continue;
    if (['bugun', 'dun', 'evvelsi', 'onceki', 'evvelsigun', 'bugunku'].includes(w)) {
      date = add(at.date, ['bugun', 'bugunku'].includes(w) ? 0 : w === 'dun' ? -1 : -2);
      if (tokens[i + 1] === 'gun') i++;
      continue;
    }
    if (
      !w ||
      currencies.includes(w) ||
      (w === 'turk' && tokens[i + 1]?.startsWith('lira')) ||
      /^(harcadim|odedim|verdim|aldim|yaptim|tuttu|yaz|ekle|kaydet|harcama|harcamasi|icin|para|bugunku|alisveris|alisverisi|alisverisine|aldik|odemesi|tutarinda|ben|biraz|satin|olsun|sectim|sec|yaptik|odedik|harcadik|alisverisimi|alisverisim|alisverisinde|alisverisinden|alisverisini|verildi|harciyorum|harcamisiz|vermisim|aldigim|odeme|odemeyi|harcamayi|harcamami|tutarinda|odememe|lutfen|gittim|harcamalarima|gidip|butceme|satin)$/.test(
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
          'saat',
          'saatlik',
          'cift',
          'bardak',
          'fincan',
          'litrelik',
          'gunluk',
          'gram',
          'gr',
          'numara',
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
          'sise',
          'kutu',
          'kase',
          'kavanoz',
          'dilim',
          'poset',
          'takim',
          'metrelik',
          'aylik',
        ].includes(tokens[i + 1]) ||
        (/^(?:kitap|kahve|cay|mont|bilet|kisi|ekmek|tisort|corap)$/.test(tokens[i + 1]) &&
          (tokens.slice(i + 2).some((t) => isWord(t) || /^\d/.test(t)) ||
            tokens
              .slice(i + 2)
              .some((t) => ['aldim', 'aldik', 'ictim', 'ictik', 'kaldim', 'kaldik'].includes(t))))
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
  const isDebt =
    (/^\/?borc(?:um)?\s/.test(fold(text)) &&
      !tokens.some((t) => ['verdim', 'odedim', 'kapattim'].includes(t))) ||
    (tokens.includes('borc') && (tokens.includes('aldim') || tokens.includes('aldik')));
  const isLoan =
    /^\/?alacak\s/.test(fold(text)) || (tokens.includes('borc') && tokens.includes('verdim'));
  const title = cleanName(
    (isLoan || isDebt
      ? name.filter(
          (n) => !['alacak', '/alacak', 'borc', '/borc', 'borcum', 'olarak', 'odunc'].includes(fold(n)),
        )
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
  const category = unmatched ? suggestedCategory(title, prefs) : (specified ?? categoryOf(title, prefs));
  return {
    title: entryTitle(title || (specified && !hint && !isLoan ? label(prefs, category) : '')),
    category: isDebt ? 'debt' : isLoan ? 'loan' : hint ? 'income' : category,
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
