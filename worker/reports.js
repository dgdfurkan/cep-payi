import {
  label,
  available,
  balance,
  money,
  select,
  selectBetween,
  entryTitle,
  range,
  span,
  series,
  sum,
  cats,
  remaining,
  loan,
  debt,
  personal,
  remindersOf,
  SPECIAL,
} from '../web/js/domain.js';
import { installmentTitle, billSpan } from '../web/js/bills.js';
import { categoryCaption } from '../web/js/parse.js';
import { statement } from '../web/js/statement.js';
import { snapshot } from '../web/js/repeat.js';

export const escape = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export const buttons = (...rows) => ({
  inline_keyboard: rows.map((row) => row.map(([text, callback_data]) => ({ text, callback_data }))),
});
export const fmtDate = (d) => d.slice(8) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4);
export function summary(state, e, heading = '') {
  if (personal(e))
    return [
      heading,
      '<b>' + escape(entryTitle(e.title)) + ' · ' + money(e.cents) + '</b>',
      (debt(e) ? 'Alınan Borç · ' : 'Verilen Borç · ') + fmtDate(e.date) + ' · ' + e.time,
      state.entries.some((x) => x.id === e.id)
        ? remaining(e)
          ? (debt(e) ? 'Kalan Borç · ' : 'Kalan Alacak · ') + money(remaining(e))
          : debt(e)
            ? 'Tamamı ödendi.'
            : 'Tamamı tahsil edildi.'
        : null,
      state.entries.some((x) => x.id === e.id) && e.reminder
        ? remindersOf(e)
            .map((r) => 'Hatırlatma · ' + fmtDate(r.date) + ' · ' + r.time)
            .join('\n')
        : null,
    ]
      .filter(Boolean)
      .join('\n');
  if (e.category === 'income')
    return [
      heading,
      '<b>' + escape(entryTitle(e.title)) + ' · +' + money(e.cents) + '</b>',
      'Gelir · ' + fmtDate(e.date) + ' · ' + e.time,
      'Dönem Geliri · ' + money(sum(select(state, e.date, 'month', 'income'))),
    ]
      .filter(Boolean)
      .join('\n');
  const c = cats(state.prefs)[e.category];
  const lines = [
    heading,
    '<b>' + escape(entryTitle(e.title)) + ' · ' + money(e.cents) + '</b>',
    escape(categoryCaption(e.title, e.category, state.prefs)) + ' · ' + fmtDate(e.date) + ' · ' + e.time,
  ].filter(Boolean);
  const amounts = available(state, e.date, e.category);
  for (const scope of ['all', e.category]) {
    const rows = amounts.filter((x) => x.scope === scope);
    if (!rows.length) continue;
    lines.push('', scope === 'all' ? '<b>Genel Limitler</b>' : '<b>' + escape(c[0]) + ' Limitleri</b>');
    for (const row of rows) lines.push(row.name + ' · ' + money(row.limit) + ' · ' + balance(row.left));
  }
  return lines.join('\n');
}
export function draftView(state, e) {
  return {
    text:
      (debt(e)
        ? '<b>Borç Taslağı</b>\n\n'
        : loan(e)
          ? '<b>Alacak Taslağı</b>\n\n'
          : e.category === 'income'
            ? '<b>Gelir Taslağı</b>\n\n'
            : '<b>Harcama Taslağı</b>\n\n') +
      escape(entryTitle(e.title)) +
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
      [[SPECIAL[e.category] ? 'Harcamaya Çevir' : 'Kategori Seç', 'cat:' + e.id]],
    ),
  };
}
function compact(k) {
  return money(k).replace(/,00 TL$/, ' TL');
}
export function report(state, q) {
  const dates = q.window || range(state.prefs, q.date, q.period);
  const entries = selectBetween(state, dates, q.category);
  const title = q.category === 'all' ? 'Tüm Harcamalar' : label(state.prefs, q.category);
  const period = span(dates);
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
        const title = entryTitle(e.title);
        const name = Array.from(title);
        const col = name.length > 13 ? name.slice(0, 12).join('') + '…' : title;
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
  if (q.format !== 'table') {
    for (let offset = 0; offset < data.length; offset += 42) {
      const part = data.slice(offset, offset + 42);
      const page =
        data.length > 42 ? ' · ' + (1 + offset / 42) + ' / ' + Math.ceil(data.length / 42) : '';
      out.push({ chart: { title, period: period + page, data: part, total }, caption: header + page });
    }
  }
  return out;
}
export function scheduledReport(state, rule, stamp) {
  const { summary: lines, scoped, query, spent } = snapshot(state, rule, stamp);
  const text = '<b>' + escape(lines[0]) + '</b>\n' + lines.slice(1).map(escape).join('\n');
  if (rule.format === 'pdf') {
    const r = statement(scoped, query.window, query.period, query.category, stamp);
    // Yalnızca belgede yer alan alanları sakla. Yeniden deneme aynı anlık görüntüyü kullanır.
    const billed = new Set(r.paid.map((p) => p.entry).filter(Boolean));
    const pdf = {
      heading:
        { day: 'Günlük Rapor', week: 'Haftalık Rapor', month: 'Aylık Rapor' }[r.unit] || 'Dönem Raporu',
      scope: r.scope,
      unit: r.unit,
      category: r.category,
      categoryName: r.categoryName,
      flow: r.flow,
      limit: r.limit,
      fixed: r.fixed,
      step: r.step,
      until: r.scope.to === stamp.date ? stamp.time : null,
      groups: r.groups.map(({ key, name, glyph, color, cents, limit, rows }) => ({
        key,
        name,
        glyph,
        color,
        cents,
        limit,
        count: rows.length,
      })),
      days: r.days.map(({ date, end, cents, bills }) => ({ date, end, cents, bills })),
      paid: r.paid.map(({ paidOn, key, cents, tracked, b }) => ({
        paidOn,
        key: b.plan ? billSpan(b, key).start : key,
        cents,
        tracked,
        title: installmentTitle(b, key),
        type: b.type,
      })),
      ledger: r.ledger.map(({ id, title, category, cents, date, time }) => ({
        title,
        category,
        cents,
        date,
        time,
        billed: billed.has(id),
      })),
      returned:
        r.category === 'all'
          ? scoped.entries
              .filter(debt)
              .flatMap((e) =>
                (e.payments || [])
                  .filter((p) => p.date >= r.scope.from && p.date <= r.scope.to)
                  .map(({ date, cents }) => ({ title: e.title, date, cents, category: 'debt' })),
              )
          : [],
      repaid:
        r.category === 'all'
          ? scoped.entries
              .filter(loan)
              .flatMap((e) =>
                (e.payments || [])
                  .filter((p) => p.date >= r.scope.from && p.date <= r.scope.to)
                  .map(({ date, cents }) => ({ title: e.title, date, cents })),
              )
          : [],
    };
    const caption =
      '<b>' +
      pdf.heading +
      ' · ' +
      escape(r.categoryName) +
      '</b>\n' +
      lines.slice(1, 3).map(escape).join('\n') +
      (r.category === 'all'
        ? '\nGelir · ' + money(r.flow.received) + '\nDönem Farkı · ' + money(r.flow.net)
        : '') +
      (r.limit ? '\n' + balance(r.limit - r.flow.spent) : '');
    return [{ pdf, caption }];
  }
  if (rule.format === 'brief' || !spent) return [{ text }];
  const messages = report(scoped, query);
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
