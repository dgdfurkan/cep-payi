import { fold, validDate, cats } from '../web/js/domain.js';
import { buttons, scheduledReport } from './reports.js';

const periods = new Map([
  ['bugun', 'day'],
  ['gun', 'day'],
  ['gunluk', 'day'],
  ['hafta', 'week'],
  ['haftalik', 'week'],
  ['bu hafta', 'week'],
  ['ay', 'month'],
  ['aylik', 'month'],
  ['bu ay', 'month'],
  ['gecen hafta', 'previousWeek'],
  ['onceki hafta', 'previousWeek'],
  ['gecen ay', 'previousMonth'],
  ['onceki ay', 'previousMonth'],
  ['son 7 gun', 'last7'],
  ['son 30 gun', 'last30'],
  ['maas', 'payday'],
  ['maas donemi', 'payday'],
]);
const months = 'ocak subat mart nisan mayis haziran temmuz agustos eylul ekim kasim aralik'.split(' ');
const pad = (n) => String(n).padStart(2, '0');
function dates(query) {
  const input = query.replace(/\s+(?:ile|ve)\s+|\s*[-\u2013]\s*(?=\d{1,2}[./])/, ' ');
  const pair = /^(\d{1,2})[./](\d{1,2})[./](20\d\d)\s+(\d{1,2})[./](\d{1,2})[./](20\d\d)$/.exec(input);
  if (pair)
    return [
      pair[3] + '-' + pad(pair[2]) + '-' + pad(pair[1]),
      pair[6] + '-' + pad(pair[5]) + '-' + pad(pair[4]),
    ];
  const iso = /^(20\d\d-\d\d-\d\d)\s+(20\d\d-\d\d-\d\d)$/.exec(input);
  if (iso) return iso.slice(1);
  const named =
    /^(\d{1,2})(?:\s+([a-z]+))?(?:\s+(20\d\d))?(?:\s*-\s*|\s+)(\d{1,2})\s+([a-z]+)\s+(20\d\d)$/.exec(
      input,
    );
  if (named)
    return [
      (named[3] || named[6]) + '-' + pad(months.indexOf(named[2] || named[5]) + 1) + '-' + pad(named[1]),
      named[6] + '-' + pad(months.indexOf(named[5]) + 1) + '-' + pad(named[4]),
    ];
  return [];
}
const how =
  'Başlangıç ve bitiş tarihlerini birlikte yaz. Her iki gün de rapora dâhildir.\n\n<code>/rapor 01.01.2027 15.01.2027</code>';
const menu = () => ({
  text: '<b>Ayrıntılı Rapor</b>\nPDF için bir dönem seç. Özel bir aralık için iki tarih yazabilirsin.\n\n<code>/rapor 01.01.2027 15.01.2027</code>',
  reply_markup: buttons(
    [
      ['Bu Hafta', 'pdf:hafta'],
      ['Geçen Hafta', 'pdf:gecen hafta'],
    ],
    [
      ['Bu Ay', 'pdf:ay'],
      ['Geçen Ay', 'pdf:gecen ay'],
    ],
    [
      ['Son 7 Gün', 'pdf:son 7 gun'],
      ['Son 30 Gün', 'pdf:son 30 gun'],
    ],
    [
      ['Maaş Dönemi', 'pdf:maas'],
      ['Tarih Aralığı', 'pdf:aralik'],
    ],
  ),
});
export function detailedRequest(state, raw, stamp) {
  const text = fold(raw)
    .replace(/^\/rapor@\w+/, '/rapor')
    .replace(/[.?!]+$/, '')
    .replace(/\s+/g, ' ');
  const cmd = /^\/?rapor(?:u|umu)?(?:\s+(.*))?$/.exec(text);
  const natural = /^(.*?)\s+rapor(?:u|umu)?(?: gonder| getir| goster)?$/.exec(text);
  if (!cmd && !natural) return null;
  let query = (cmd ? cmd[1] || '' : natural[1])
    .replace(/\s+(?:arasi|arasinda|arasindaki|tarihleri arasi)$/, '')
    .replace(/\bay(?:in|ki)\b/g, 'ay')
    .replace(/\bhafta(?:nin|ki)\b/g, 'hafta')
    .replace(/\bson (7|30) gun(?:luk|un)$/, 'son $1 gun');
  const category =
    !periods.has(query) &&
    Object.entries(cats(state.prefs)).find(
      ([, [name]]) => query === fold(name) || query.startsWith(fold(name) + ' '),
    );
  if (category) {
    query = query.slice(fold(category[1][0]).length).trim() || 'ay';
  } else if (!query) return menu();
  if (query === 'aralik') return { text: how };
  const period = periods.get(query);
  const [from, to] = dates(query);
  if (!period) {
    if (!from && !/\d/.test(query)) return text.startsWith('/') && !category ? menu() : null;
    if (!validDate(from) || !validDate(to) || from > to)
      return { text: 'Tarih aralığını kontrol et. ' + how };
    if (to > stamp.date)
      return {
        text: 'Bitiş tarihi bugünden sonra olamaz. İleri tarihli raporu Ayarlar bölümündeki Bildirim Planları’ndan oluşturabilirsin.',
      };
  }
  return scheduledReport(
    state,
    { period: period || 'custom', scope: category?.[0] || 'all', format: 'pdf', from, to },
    stamp,
  )[0];
}
