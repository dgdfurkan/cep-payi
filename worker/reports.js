import {
  label,
  available,
  balance,
  money,
  select,
  range,
  span,
  series,
  sum,
  cats,
  remaining,
  loan,
  SPECIAL,
} from '../web/js/domain.js';
import { snapshot } from '../web/js/repeat.js';

export const escape = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export const buttons = (...rows) => ({
  inline_keyboard: rows.map((row) => row.map(([text, callback_data]) => ({ text, callback_data }))),
});
export const fmtDate = (d) => d.slice(8) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4);
export function summary(state, e, heading = '') {
  if (loan(e))
    return [
      heading,
      '🤝 <b>' + escape(e.title) + ' · ' + money(e.cents) + '</b>',
      'Verilen borç · ' + fmtDate(e.date) + ' · ' + e.time,
      state.entries.some((x) => x.id === e.id)
        ? remaining(e)
          ? 'Kalan alacak · ' + money(remaining(e))
          : 'Tamamı tahsil edildi.'
        : null,
      state.entries.some((x) => x.id === e.id) && e.reminder
        ? 'Hatırlatma · ' + fmtDate(e.reminder.date) + ' · ' + e.reminder.time
        : null,
    ]
      .filter(Boolean)
      .join('\n');
  if (e.category === 'income')
    return [
      heading,
      '💰 <b>' + escape(e.title) + ' · +' + money(e.cents) + '</b>',
      'Gelir · ' + fmtDate(e.date) + ' · ' + e.time,
      'Bu dönemin geliri · ' + money(sum(select(state, e.date, 'month', 'income'))),
    ]
      .filter(Boolean)
      .join('\n');
  const c = cats(state.prefs)[e.category];
  const lines = [
    heading,
    c[3] + ' <b>' + escape(e.title) + ' · ' + money(e.cents) + '</b>',
    escape(c[0]) + ' · ' + fmtDate(e.date) + ' · ' + e.time,
  ].filter(Boolean);
  const amounts = available(state, e.date, e.category);
  for (const scope of ['all', e.category]) {
    const rows = amounts.filter((x) => x.scope === scope);
    if (!rows.length) continue;
    lines.push('', scope === 'all' ? '<b>Genel limitler</b>' : '<b>' + escape(c[0]) + ' limitleri</b>');
    for (const row of rows) lines.push(row.name + ' · ' + money(row.limit) + ' · ' + balance(row.left));
  }
  return lines.join('\n');
}
export function draftView(state, e) {
  return {
    text:
      (loan(e)
        ? '<b>Alacak taslağı</b>\n\n🤝'
        : e.category === 'income'
          ? '<b>Gelir taslağı</b>\n\n💰'
          : '<b>Harcama taslağı</b>\n\n' + cats(state.prefs)[e.category][3]) +
      ' ' +
      escape(e.title) +
      ' · <b>' +
      money(e.cents) +
      '</b>\n' +
      escape(label(state.prefs, e.category)) +
      ' · ' +
      fmtDate(e.date) +
      ' · ' +
      e.time +
      '\n\nTutarı düzeltmek için yeni tutarı yaz. Diğer bilgileri değiştirmek için cümleyi yeniden gönder.',
    reply_markup: buttons(
      [
        ['Kaydet', 'ok:' + e.id],
        ['Vazgeç', 'cancel:' + e.id],
      ],
      [[SPECIAL[e.category] ? 'Harcamaya çevir' : 'Kategori seç', 'cat:' + e.id]],
    ),
  };
}
function compact(k) {
  return money(k).replace(/,00 TL$/, ' TL');
}
export function report(state, q, through) {
  const entries = select(state, q.date, q.period, q.category);
  const title = q.category === 'all' ? 'Tüm harcamalar' : label(state.prefs, q.category);
  const dates = range(state.prefs, q.date, q.period);
  const period = span(through ? { from: dates.from, to: through } : dates);
  const total = sum(entries);
  const header =
    '<b>' + escape(title) + ' · ' + money(total) + '</b>\n' + period + ' · ' + entries.length + ' işlem';
  if (!entries.length)
    return [
      {
        text:
          '<b>' +
          escape(title) +
          '</b>\n' +
          period +
          '\nBu dönemde ' +
          (q.category === 'income' ? 'gelir' : 'harcama') +
          ' yok.',
      },
    ];
  const data = series(entries, q.category).map(([id, cents]) => ({
    name: q.category === 'all' ? label(state.prefs, id) : fmtDate(id).slice(0, 5),
    cents,
    color:
      q.category === 'income'
        ? '#008568'
        : q.category === 'all'
          ? cats(state.prefs)[id][2]
          : cats(state.prefs)[q.category][2],
  }));
  const out = [];
  if (q.format !== 'chart') {
    for (let i = 0; i < entries.length; i += 30) {
      const rows = entries.slice(i, i + 30).map((e) => {
        const name = Array.from(e.title);
        const col = name.length > 13 ? name.slice(0, 12).join('') + '…' : e.title;
        return (
          fmtDate(e.date).slice(0, 5) +
          ' ' +
          col.padEnd(13) +
          ' ' +
          compact(e.cents).replace(' TL', '').padStart(10)
        );
      });
      out.push({
        text:
          header +
          (entries.length > 30
            ? '\nSayfa ' + (1 + i / 30) + ' / ' + Math.ceil(entries.length / 30)
            : '') +
          '\n<pre>Gün   Açıklama           TL\n' +
          escape(rows.join('\n')) +
          '</pre>',
      });
    }
  }
  if (q.format !== 'table') out.push({ chart: { title, period, data, total }, caption: header });
  return out;
}
export function scheduledReport(state, rule, stamp) {
  const { summary: lines, scoped, query, spent } = snapshot(state, rule, stamp);
  const text = '<b>' + escape(lines[0]) + '</b>\n' + lines.slice(1).map(escape).join('\n');
  if (rule.format === 'brief' || !spent) return [{ text }];
  const messages = report(scoped, query, stamp.date);
  if (messages[0].chart) messages[0].caption = text;
  else messages[0].text = text + '\n' + messages[0].text.slice(messages[0].text.indexOf('<pre>'));
  return messages;
}
// Kategori raporunda her çubuk bir harcama gününü temsil eder.
export function chartSVG({ title, period, data, total }) {
  const bars = data;
  const max = Math.max(1, ...bars.map((r) => r.cents));
  const height = 310 + bars.length * 91;
  const t = (x, y, str, sz, color = '#172539', anchor = 'start') =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-weight="700" font-size="' +
    sz +
    '" fill="' +
    color +
    '" text-anchor="' +
    anchor +
    '">' +
    escape(str) +
    '</text>';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="' +
    height +
    '" font-family="Plus Jakarta Sans"><rect width="100%" height="100%" fill="#f8f9fc"/>' +
    t(56, 63, 'CEP PAYI', 25, '#006c49') +
    t(56, 138, title, 48) +
    t(56, 193, period, 29, '#506159') +
    t(984, 253, money(total), 39, '#006c49', 'end') +
    bars
      .map(({ name, cents, color }, i) => {
        const y = 315 + i * 91;
        return (
          t(56, y, name, 29) +
          t(984, y, money(cents), 29, '#172539', 'end') +
          '<rect x="56" y="' +
          (y + 18) +
          '" width="928" height="18" rx="9" fill="#e3eae8"/><rect x="56" y="' +
          (y + 18) +
          '" width="' +
          Math.max(4, (928 * cents) / max) +
          '" height="18" rx="9" fill="' +
          color +
          '"/>'
        );
      })
      .join('') +
    '</svg>'
  );
}
