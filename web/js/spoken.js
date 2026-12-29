import { cleanText, fold, label, now, entryTitle } from './domain.js';
import { parseExpense, extractCategory, hasCategoryMarker, suggestedCategory } from './parse.js';

export class SpokenError extends Error {}
const unknown = 'uncategorized';
export function spokenExpense(raw, prefs, at = now(), selectedDate = at.date) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 240)
    throw new SpokenError('Kısa bir harcama söyle. Örneğin “Taksi 120 lira”.');
  const text = cleanText(raw).replace(/\b[Aa]-\s*101/g, 'A101');
  const noteMatch = /(?:^|\s)(?:notum|notu|not olarak|not)\s*[:;,]?\s+(.+)$/iu.exec(text);
  const phrase = noteMatch ? text.slice(0, noteMatch.index).trim() : text;
  if (
    /(^|\s)(?:eksi|gelir|alacak|iade|harcamadim|iptal|odemedim|almadim|yapmadim|almayacagim|odeyecegim|harcayacagim|vazgectim|yarin|maasim|borc)(?:\s|[.,!?]|$)/.test(
      fold(phrase),
    ) ||
    /[−-]\s*₺?\s*\d/u.test(phrase)
  )
    throw new SpokenError('Yalnızca yaptığın harcamaları sesle kaydedebilirsin.');
  let time = at.time;
  const parts = phrase
    .replace(/(saat\s+\d{1,2})\.(\d{2})(?=\s|$|[’'])/giu, '$1:$2')
    .replace(/^(?:hey siri[,]?\s*)?(?:cep payı[’']?na |harcama ekle[,.]?\s*)/iu, '')
    .replace(
      /(?:^|\s)(?:saat\s+)?(\d{1,2}):(\d{2})(?:['’]?(?:da|de|ta|te))?(?=[\s,;.]|$)/giu,
      (_, h, m) => {
        if (+h >= 24 || +m >= 60)
          throw new SpokenError('Saati anlayamadım. Örneğin “saat 18.30” diyebilirsin.');
        time = h.padStart(2, '0') + ':' + m;
        return ' ';
      },
    )
    .replace(/([:;,!?]|\.)(?=\s|$)/gu, ' ')
    .replace(/[:;]+/g, ' ')
    .replace(/(\d)\s+(?:lira|TL)\s+buçuk(?=\s|$)/giu, '$1 buçuk lira')
    .replace(/(?:^|\s)₺\s*(\d)/gu, ' $1')
    .split(/\s+/)
    .filter(Boolean);
  const { words, category: specified, unmatched } = extractCategory(parts, prefs);
  if (hasCategoryMarker(words)) throw new SpokenError('Kayıt eklenmedi. Yalnızca bir kategori belirt.');
  const clean = words
    .filter((w, i) => {
      if (fold(w) === 'bir' && ['harcama', 'alisveris', 'odeme'].includes(fold(words[i + 1])))
        return false;
      return ![
        'butceme',
        'butceye',
        'kategorisiz',
        'harcamami',
        'harcamayi',
        'lutfen',
        'ekler',
        'eklerim',
        'misin',
        'kaydeder',
        'kaydet',
        'kaydi',
        'olsun',
        'yap',
        'olarak',
        'tutar',
        'tutari',
        'odeme',
        'meblag',
        'tutarli',
        'yaptigim',
        'harcamam',
        'girdim',
        'tanimla',
        'kategorisinde',
        'sec',
        'bunu',
        'bunun',
        'harcamalarima',
        'butcemi',
        'harcamasina',
        'harcamama',
        'odemem',
        'sunu',
        'yazabilir',
        'onun',
        'ekleyebilir',
      ].includes(fold(w));
    })
    .join(' ');
  const parsed = parseExpense(clean, prefs, at, selectedDate);
  if (['income', 'loan', 'debt'].includes(parsed.category))
    throw new SpokenError('Yalnızca harcama ekleyebilirsin.');
  if (
    parsed.cents === 100 &&
    /(?:^|\s)bir(?:\s|$)/u.test(fold(clean)) &&
    !/(?:^|\s)bir\s+(?:tl|lira)/u.test(fold(clean))
  )
    throw new SpokenError('Tutarı anlayamadım. Örneğin “Bir lira harcadım” diyebilirsin.');
  if (!parsed.cents)
    throw new SpokenError('Kayıt eklenmedi. Tek bir tutar söyle. Örneğin “Migros 245 lira 50 kuruş”.');
  let category = specified;
  if (prefs.siriAuto !== false && (!specified || unmatched)) {
    category = suggestedCategory(parsed.title, prefs);
    // Not, yalnızca harcama adında yeterli ipucu yoksa yardımcı olur.
    if (category === unknown && parsed.category === 'diger' && noteMatch)
      category = suggestedCategory(noteMatch[1], prefs);
  }
  category ??= unknown;
  const title = parsed.title || (category === unknown ? 'Harcama' : label(prefs, category));
  return {
    title: entryTitle(title).slice(0, 64).trim(),
    cents: parsed.cents,
    category,
    date: parsed.date,
    time,
    ...(unmatched || title.length > 64 ? { note: text } : noteMatch ? { note: noteMatch[1] } : {}),
  };
}
