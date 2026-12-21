import { $, esc, toast, sheet, applyTheme, haptic, confirmDanger, row } from './ui.js';
import { icon } from './icons.js';
import {
  openStore,
  model,
  connection,
  startLink,
  command,
  refresh,
  resolveConflict,
  differences,
} from './store.js';
import {
  PERIODS,
  now,
  add,
  short,
  dayName,
  money,
  cats,
  label,
  select,
  sum,
  series,
  range,
  span,
  balance,
} from './domain.js';
import {
  compose,
  editPrefs,
  editLimits,
  newCategory,
  tile,
  chooseCategory,
  calendar,
  removeEntry,
  picker,
} from './forms.js';
import { voiceSupported } from './voice.js';
import { income, loan, expense, remaining, cashflow } from './domain.js';
import { plans } from './plans.js';
import { repeatText, WINDOWS } from './repeat.js';

const tabs = {
  home: ['Hareketler', 'plan'],
  budget: ['Bütçe', 'card'],
  add: ['Ekle', 'plus'],
  report: ['Özet', 'review'],
  settings: ['Ayarlar', 'settings'],
};
const colors = [
  ['yesil', 'Yeşil', '#006c49', '#10b981'],
  ['indigo', 'İndigo', '#5140c8', '#7c6cf2'],
  ['mor', 'Mor', '#6b2fd3', '#9a6bff'],
  ['mavi', 'Mavi', '#0b57d0', '#3b8bff'],
  ['gunbatimi', 'Gün batımı', '#b8430d', '#fb7a2b'],
];
const main = $('#main'),
  nav = $('nav');
let tab = 'home',
  selected = now().date,
  period = 'day',
  category = 'all',
  view = 'chart',
  oldDay = selected;
let appearance;
try {
  appearance = JSON.parse(localStorage.getItem('cep-payi-theme'));
} catch {}
appearance ??= { color: 'yesil', mode: 'light' };
const day = () => now().date;
const seg = (act, options, current) =>
  `<div class="seg" style="--n:${Object.keys(options).length};--i:${Object.keys(options).indexOf(current)}">${Object.entries(
    options,
  )
    .map(
      ([k, v]) =>
        `<button data-act="${act}" data-id="${k}" aria-pressed="${k === current}">${v}</button>`,
    )
    .join('')}</div>`;
const head = (title, info = '') =>
  `<div class="sec-h"><h3>${esc(title)}</h3><span>${esc(info)}</span></div>`;
const little = (act, ic, title, extra = '') =>
  `<button class="round" data-act="${act}" aria-label="${title}" ${extra}>${icon(ic)}</button>`;
function bar() {
  return `<header class="appbar"><h1>${tab === 'home' ? '<img src="./icons/180.png" alt="">Cep Payı' : tabs[tab][0]}</h1>
 <div class="appbar-r">${tab !== 'settings' ? `${selected !== day() ? '<button class="pill-btn" data-act="today">Bugün</button>' : ''}${little('calendar', 'cal', 'Tarihe git')}` : ''}
 ${tab === 'home' ? little('filter', 'cart', 'Kategori seç') : ''}
 ${tab === 'budget' ? little('new-category', 'plus', 'Kategori ekle') : ''}</div></header>`;
}
function strip() {
  const monday = add(selected, -((new Date(selected + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const dates = new Set(model().entries.map((e) => e.date));
  return `<div class="strip-wrap">${little('prev', 'chevL', 'Önceki hafta')}<div class="strip">${Array.from(
    { length: 7 },
    (_, i) => {
      const d = add(monday, i);
      return `<button class="day ${d === selected ? 'sel' : ''} ${d === day() ? 'today' : ''} ${dates.has(d) ? 'has' : ''}" data-act="day" data-id="${d}" aria-label="${short(d, true)}" aria-pressed="${d === selected}"><span class="dn">${dayName(d, 'short')}</span><span class="dd">${Number(d.slice(-2))}</span><span class="dot"></span></button>`;
    },
  ).join('')}</div>${little('next', 'chevR', 'Sonraki hafta')}</div>`;
}
function top() {
  const name = dayName(selected);
  const current = selected === day() ? 'Bugün' : selected === add(day(), -1) ? 'Dün' : '';
  const date =
    period === 'day'
      ? short(selected, selected.slice(0, 4) !== day().slice(0, 4))
      : period === 'week'
        ? 'Haftalık harcama'
        : 'Aylık harcama';
  return `<div class="hero"><div><span class="kicker">${period === 'day' ? [current, name].filter(Boolean).join(' · ') : 'Seçili dönem'}</span><h2>${date}</h2></div>
 ${tab !== 'budget' && (category !== 'all' || tab === 'report') ? `<button class="pill-btn filter" data-act="filter">${esc(category === 'all' ? 'Tümü' : label(model().prefs, category))}${icon('chevD')}</button>` : ''}</div>
 ${seg('period', { day: 'Gün', week: 'Hafta', month: 'Ay' }, period)}
 ${period === 'day' ? strip() : `<div class="range">${little('prev', 'chevL', 'Önceki dönem')}<button data-act="calendar">${span(range(model().prefs, selected, period))}</button>${little('next', 'chevR', 'Sonraki dönem')}</div>`}`;
}
function progress(k, spent, limit) {
  const left = limit - spent;
  return `<button data-act="limit" data-id="${k}" class="progress ${left < 0 ? 'over' : ''}">
 <div class="progress-h"><span>${PERIODS[period]} limit</span><b>${balance(left)}</b></div>
 <div class="track"><i style="width:${Math.min(100, (spent * 100) / limit)}%"></i></div>
 <div class="amounts"><span>${money(spent)} harcandı</span><span>${money(limit)}</span></div></button>`;
}
function list(entries) {
  return `<div class="tasks">${entries
    .map(
      (e) => `<div class="movement" data-row="${e.id}">
 <button class="task" data-act="edit" data-id="${e.id}">${tile(e.category)}
 <span class="detail"><strong>${esc(e.title)}</strong><small>${esc(label(model().prefs, e.category))} · ${period === 'day' ? e.time : short(e.date)}${loan(e) ? ' · ' + (remaining(e) ? 'Kalan ' + money(remaining(e)) : 'Tahsil edildi') : ''}</small>
 ${e.note ? `<small class="memo-line">${esc(e.note)}</small>` : ''}${e.reminder ? `<small class="memo-line">${icon('bell')} ${short(e.reminder.date)} · ${e.reminder.time}</small>` : ''}</span>
 <b class="money ${income(e) ? 'positive' : loan(e) ? 'credit' : ''}">${income(e) ? '+' : ''}${money(e.cents)}</b></button>
 <button class="swipe-delete" data-act="remove" data-id="${e.id}" aria-label="Kaydı sil">${icon('trash')}Sil</button></div>`,
    )
    .join('')}</div>`;
}
function empty() {
  return `<div class="empty-hero"><i class="aura a1"></i><i class="aura a2"></i>
 <div class="sun"><span>${icon('card')}</span></div>
 <h3>${category !== 'all' ? 'Kayıt bulunamadı' : period === 'day' && day() === selected ? 'Bugün harcama yok' : 'Bu dönemde harcama yok'}</h3>
 <p>${category !== 'all' ? 'Başka bir kategori seçebilirsin.' : 'İş yerini ve tutarı yazabilir ya da söyleyebilirsin.'}</p>
 <button class="pill-primary" data-act="add">${icon('plus')}Harcama ekle</button></div>`;
}
function home() {
  const s = model(),
    entries = select(s, selected, period, category === 'all' ? 'ledger' : category),
    limit = s.prefs.limits[category]?.[period];
  const spent = sum(entries.filter(expense));
  return (
    top() +
    (limit
      ? progress(category, spent, limit)
      : entries.length
        ? `<button class="progress" data-act="limit" data-id="${category}"><div class="progress-h"><span>Toplam harcama</span><b>Limit belirle</b></div><strong class="total">${money(spent)}</strong></button>`
        : '') +
    (entries.length
      ? head('Hareketler', entries.length + ' işlem') + list(entries)
      : empty() +
        `<div class="starters"><span class="kicker">Hızlı giriş</span><div class="chips-row">${voiceSupported() ? `<button class="starter" data-act="voice">${icon('mic')}Sesle ekle</button>` : ''}
 ${['market', 'yemek', 'ulasim', 'kahve'].map((k) => `<button class="starter" data-act="quick" data-id="${k}">${icon(cats(s.prefs)[k][1])}${label(s.prefs, k)}</button>`).join('')}</div></div>`)
  );
}

function finance() {
  const s = model(),
    flow = cashflow(s, selected, period);
  return `<div class="group finance">
 <div class="pay-line"><b>Dönem farkı</b><strong class="${flow.net < 0 ? 'bad' : 'positive'}">${money(flow.net)}</strong></div>
 <div class="cash-summary"><span>Gelir<b>${money(flow.received)}</b></span><span>Harcama<b>${money(flow.spent)}</b></span></div>
 ${flow.lent || flow.repaid ? `<div class="cash-summary"><span>Verilen borç<b>${money(flow.lent)}</b></span><span>Tahsilat<b>${money(flow.repaid)}</b></span></div>` : ''}
 <div class="cash-links"><button data-act="ledger" data-id="income">${icon('income')}Gelirler</button><button data-act="ledger" data-id="loan">${icon('loan')}Alacaklar</button></div>
 </div>
 <div class="group">${row({ ic: 'bell', act: 'plans', label: 'Bildirim planları', value: (s.prefs.schedules || []).filter((r) => r.enabled).length + ' etkin' })}</div>`;
}
function book(kind) {
  const s = model(),
    isLoan = kind === 'loan';
  const items = isLoan
    ? s.entries
        .filter(loan)
        .sort((a, b) => Number(!!remaining(b)) - Number(!!remaining(a)) || b.date.localeCompare(a.date))
    : select(s, selected, period, 'income');
  const total = isLoan ? items.reduce((n, e) => n + remaining(e), 0) : sum(items);
  const sh = sheet({
    title: isLoan ? 'Alacaklar' : 'Gelirler',
    left: 'Kapat',
    full: true,
    body: `<div class="form register">
 <p>${isLoan ? 'Tüm dönemlerdeki açık alacaklar' : span(range(s.prefs, selected, period))}</p><strong class="total">${money(total)}</strong>
 <button class="big-btn" data-record>${icon('plus')}${isLoan ? 'Alacak ekle' : 'Gelir ekle'}</button>
 ${!items.length ? `<p>${isLoan ? 'Henüz alacak kaydı yok.' : 'Bu dönemde kayıtlı gelir yok.'}</p>` : ''}
 ${items
   .map(
     (
       e,
     ) => `<button class="account-item" data-item="${e.id}"><span class="pay-line"><strong>${esc(e.title)}</strong><b>${money(e.cents)}</b></span>
 <small>${short(e.date, true)}${isLoan ? ' · ' + (remaining(e) ? 'Kalan ' + money(remaining(e)) : 'Tahsil edildi') : ''}</small>
 ${e.note ? `<small>${esc(e.note)}</small>` : ''}
 ${e.reminder ? `<small>${icon('bell')} ${short(e.reminder.date, true)} · ${e.reminder.time}</small>` : ''}</button>`,
   )
   .join('')}
 <p>${isLoan ? 'Tahsilat eklemek veya hatırlatma kurmak için kayda dokun.' : 'Maaş günü yalnızca bütçe dönemini belirler. Hesabına yatan tutarı gelir olarak ekle.'}</p></div>`,
  });
  sh.body.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const item = model().entries.find((x) => x.id === button.dataset.item);
    if (button.dataset.item && !item) return toast('Bu kayıt artık mevcut değil.');
    sh.close();
    enter({ kind, entry: item, category: null });
  };
}

function budget() {
  const s = model(),
    p = s.prefs,
    limit = p.limits.all?.[period];
  const entries = select(s, selected, period);
  return (
    top() +
    (limit
      ? progress('all', sum(entries), limit)
      : `<button class="big-btn" data-act="limit" data-id="all">${icon('plus')}Genel limit belirle</button>`) +
    finance() +
    head('Kategoriler') +
    `<div class="group">${Object.keys(cats(p))
      .map((k) => {
        const total = sum(entries.filter((e) => e.category === k)),
          cap = p.limits[k]?.[period];
        return `<button class="cell budget" data-act="limit" data-id="${k}">${tile(k)}
    <span class="detail"><strong>${esc(label(p, k))}</strong><small>${
      cap
        ? 'Limit · ' + money(cap)
        : Object.keys(p.limits[k] || {})
            .map((t) => PERIODS[t])
            .join(' · ') || 'Limit belirle'
    }</small></span>
    <span class="amount-col ${cap && total > cap ? 'bad' : ''}">${money(total)}${cap ? `<small>${balance(cap - total)}</small>` : ''}</span>${icon('chevR', 'chev')}</button>`;
      })
      .join('')}</div><button class="pill-btn large" data-act="new-category">Kategori ekle</button>`
  );
}
function overview() {
  const s = model(),
    entries = select(s, selected, period, category);
  const total = sum(entries),
    groups = series(entries, category),
    max = Math.max(1, ...groups.map(([, v]) => v));
  const line = `<div class="progress"><div class="progress-h"><span>Toplam harcama</span><b>${entries.length} işlem</b></div><strong class="total">${money(total)}</strong></div>`;
  return (
    top() +
    (!entries.length
      ? empty()
      : line +
        seg('mode', { chart: 'Grafik', table: 'Tablo' }, view) +
        (view === 'table'
          ? list(entries)
          : `<div class="group chart">${groups
              .map(([key, n]) => {
                const general = category === 'all';
                const code = general ? key : category;
                return `<button data-act="${general ? 'breakdown' : 'day'}" data-id="${key}"><span><b>${esc(general ? label(s.prefs, key) : short(key))}</b><strong>${money(n)}</strong></span><div class="track"><i style="width:${(n / max) * 100}%;background:${cats(s.prefs)[code][2]}"></i></div></button>`;
              })
              .join('')}</div>`))
  );
}
function settings() {
  const p = model().prefs,
    c = connection();
  const info =
    c.error ||
    (c.paired
      ? c.pending
        ? c.pending + ' değişiklik bekliyor.'
        : c.status?.failed?.length
          ? 'Gönderilemeyen bildirim var.'
          : c.status?.pending
            ? 'Bildirim gönderiliyor.'
            : c.status?.last
              ? 'Son gönderim · ' +
                new Date(c.status.last.at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })
              : 'Bağlı'
      : 'Bağlantı kurduğunda harcamaların ve limitlerin sunucuyla eşitlenir. Bot yalnızca seninle yaptığı özel sohbette çalışır.');
  return `<div class="identity"><img src="./icons/180.png" alt="" width="56" height="56"><div><strong>Cep Payı</strong><small>Kişisel harcama takibi</small></div></div>
 <div class="section-h">Bütçe düzeni</div>
 <div class="group">
 ${row({ ic: 'cal', act: 'dates', label: 'Başlangıç tarihi', value: short(p.start, true) })}
 ${row({ ic: 'card', act: 'dates', label: 'Maaş günü', value: 'Her ayın ' + p.payday + '. günü' })}
 ${row({ ic: 'repeat', act: 'dates', label: 'Aylık limit', value: p.month === 'calendar' ? 'Takvim ayı' : 'Maaş dönemi' })}
 </div>
 <div class="section-h">Telegram</div>
 <div class="group">
 ${c.paired ? row({ ic: 'tg', label: 'Telegram bağlı', act: 'sync', value: 'Eşitle', chev: false }) : c.link ? `<a class="big-btn tg" href="${esc(c.link)}" target="_blank" rel="noopener">${icon('tg')}Telegram’ı aç</a>` : `<button class="big-btn tg" data-act="link">${icon('tg')}Telegram’a bağlan</button>`}
 ${c.link ? row({ ic: 'again', act: 'sync', label: 'Bağlantıyı kontrol et' }) : ''}
 ${c.paired ? row({ ic: 'send', act: 'test', label: 'Deneme mesajı gönder' }) : ''}
 ${row({ ic: 'bell', act: 'plans', label: 'Bildirim planları', value: (p.schedules || []).filter((r) => r.enabled).length + ' etkin' })}
 ${row({ ic: 'review', act: 'format', label: 'Rapor görünümü', value: { both: 'Tablo ve grafik', chart: 'Grafik', table: 'Tablo' }[p.report] })}
 ${c.status?.failed?.length ? row({ ic: 'again', act: 'retry', label: 'Bildirimleri yeniden dene' }) : ''}
 ${c.conflict ? row({ ic: 'again', act: 'conflict', label: 'Kayıtları karşılaştır' }) : ''}
 ${c.paired ? row({ ic: 'x', act: 'disconnect', label: 'Bu cihazın bağlantısını kes' }) : ''}
 </div>
 <div class="section-f">${esc(c.link ? 'Cihaz kodu · ' + c.device + '. Telegram’da Başlat’a dokun. Kodlar aynıysa Cihazı bağla seçeneğine dokun ve buraya dön.' : info)}</div>
 <div class="section-h">Görünüm</div>
 <div class="group"><div class="look"><span>Renk</span><div class="dots-pick">${colors.map(([k, title, a, b]) => `<button class="dot-c ${appearance.color === k ? 'on' : ''}" aria-label="${title}" data-act="color" data-id="${k}" style="--dp:${a};--dc:${b}"></button>`).join('')}</div></div>
 <div class="look"><span>Mod</span>${seg('theme', { light: 'Açık', dark: 'Koyu', system: 'Sistem' }, appearance.mode)}</div></div>
 <div class="section-h">Veriler ve kurulum</div><div class="group">
 ${row({ ic: 'share', label: 'Kayıtları dışa aktar', act: 'export', value: 'JSON' })}
 ${row({ ic: 'mobile', label: 'Ana ekrana ekleme', act: 'install' })}
 </div><div class="section-f">Bağlantı kurmadan kaydettiğin harcamalar bu cihazda saklanır. Saat dilimi İstanbul’dur.</div><div class="version">Cep Payı · 0.2.0</div>`;
}
function render() {
  const c = connection();
  const notice = c.conflict
    ? 'Eşitleme için kayıtları kontrol et.'
    : c.paired && (c.error || !navigator.onLine)
      ? 'Kayıtlar bu cihazda bekliyor.'
      : c.status?.failed?.length
        ? 'Telegram bildirimi gönderilemedi.'
        : '';
  const content =
    bar() +
    `<div class="page">${notice && tab !== 'settings' ? `<button class="notice" data-act="settings">${notice}</button>` : ''}${{ home, budget, report: overview, settings }[tab]()}</div>`;
  if (main.dataset.ready !== '1' || render.previous !== content) {
    main.innerHTML = content;
    render.previous = content;
    main.dataset.ready = '1';
  }
  nav.innerHTML = Object.entries(tabs)
    .map(([k, [title, glyph]]) =>
      k === 'add'
        ? `<button class="tab add" aria-label="İşlem ekle" data-act="add"><span class="plus">${icon(glyph)}</span></button>`
        : `<button class="tab" aria-selected="${k === tab}" data-act="tab" data-id="${k}">${icon(glyph)}<span>${title}</span></button>`,
    )
    .join('');
}

function configureDates() {
  const p = model().prefs;
  editPrefs(
    'Bütçe düzeni',
    `<div class="fields">
 <label class="field"><span>Başlangıç</span>${picker(p.start)}</label>
 <label class="field"><span>Maaş günü</span><input type="number" min="1" max="31" value="${p.payday}" inputmode="numeric"></label>
 <label class="field"><span>Aylık limit</span><select><option value="calendar">Takvim ayı</option><option value="payday" ${p.month === 'payday' ? 'selected' : ''}>Maaş dönemi</option></select></label></div>
 <p>Maaş döneminde aylık limit maaş gününde yenilenir. Seçtiğin gün o ayda yoksa ayın son günü kullanılır. Maaşını hesabına geçtiğinde gelir olarak ekleyebilirsin.</p>`,
    (draft, el) => ({
      ...draft,
      start: $('[type=date]', el).value,
      payday: Number($('[type=number]', el).value),
      month: $('select', el).value,
    }),
  );
}
function exportData() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(model(), null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cep-payi-' + day() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function changeTab(k) {
  if (k !== tab) {
    if (k === 'report' || k === 'budget') period = 'month';
    if (k === 'home') period = 'day';
    category = 'all';
    tab = k;
  }
  main.scrollTop = 0;
}
function changeDate(date) {
  selected = date;
  render();
}
function enter(options = {}) {
  compose({
    day: selected,
    category: category === 'all' ? null : category,
    ...options,
    onSave: (item) => {
      changeTab('home');
      selected = item.date;
      if (category !== item.category) category = 'all';
      main.scrollTop = 0;
      render();
    },
  });
}
function conflict() {
  const { remote, op } = differences();
  if (!remote || !op) return;
  const describe = (item, p) => {
    if (op.kind === 'prefs') {
      const limits = Object.entries(p.limits).flatMap(([key, rows]) =>
        Object.entries(rows).map(
          ([period, cents]) => label(p, key) + ' · ' + PERIODS[period] + ' · ' + money(cents),
        ),
      );
      return [
        short(p.start, true),
        'Maaş günü · ' + p.payday,
        p.month === 'calendar' ? 'Takvim ayı' : 'Maaş dönemi',
        { table: 'Tablo', chart: 'Grafik', both: 'Tablo ve grafik' }[p.report],
        ...Object.values(p.custom).map((c) => c[0]),
        ...(p.schedules || []).map((r) =>
          [
            repeatText(r),
            WINDOWS[r.period],
            label(p, r.scope),
            r.enabled ? 'Etkin' : 'Duraklatıldı',
          ].join(' · '),
        ),
        ...limits,
      ].join('\n');
    }
    return item
      ? [
          item.title,
          money(item.cents),
          label(p, item.category),
          short(item.date, true),
          item.time,
          item.note,
          loan(item) ? 'Kalan ' + money(remaining(item)) : null,
          item.reminder ? short(item.reminder.date, true) + ' ' + item.reminder.time : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : 'Kayıt silindi.';
  };
  const local = describe(
    op.kind === 'remove' ? null : op.value,
    op.kind === 'prefs' ? op.value : model().prefs,
  );
  const server = describe(
    remote.entries.find((e) => e.id === op.value.id),
    remote.prefs,
  );
  const sh = sheet({
    title: 'Eşitleme',
    full: false,
    left: 'Kapat',
    body: `<div class="form"><p>Hangi değişikliği korumak istediğini seç. Önce cihazındaki kayıtların bir kopyasını alabilirsin.</p>
 <strong>Bu cihazda</strong><p style="white-space:pre-line">${esc(local)}</p><strong>Sunucuda</strong><p style="white-space:pre-line">${esc(server)}</p>
 <button class="big-btn" data-choice="export">Cihazdaki verileri dışa aktar</button>
 <button class="pill-btn large" data-choice="keep">Bu cihazdaki değişikliği uygula</button>
 <button class="pill-btn large" data-choice="server">Sunucudaki değişikliği koru</button></div>`,
  });
  sh.body.onclick = async (e) => {
    const x = e.target.dataset.choice;
    if (!x) return;
    if (x === 'export') return exportData();
    try {
      await resolveConflict(x === 'keep');
      sh.close();
    } catch (err) {
      toast(err.message);
    }
  };
}
async function action(el) {
  const { act, id } = el.dataset,
    entry = model().entries.find((e) => e.id === id);
  haptic();
  switch (act) {
    case 'tab':
      changeTab(id);
      break;
    case 'settings':
      changeTab('settings');
      break;
    case 'period':
      period = id;
      break;
    case 'mode':
      view = id;
      break;
    case 'day':
      selected = id;
      period = 'day';
      if (tab === 'report') view = 'table';
      break;
    case 'today':
      selected = day();
      break;
    case 'prev':
    case 'next': {
      const dir = act === 'prev' ? -1 : 1;
      if (period === 'day') selected = add(selected, 7 * dir);
      else {
        const dates = range(model().prefs, selected, period);
        selected = add(dir > 0 ? dates.to : dates.from, dir);
      }
      break;
    }
    case 'calendar':
      return calendar(selected, changeDate);
    case 'ledger':
      return book(id);
    case 'plans':
      return plans();
    case 'add':
      return enter();
    case 'voice':
      return enter({ dictate: true });
    case 'quick':
      return enter({ category: id });
    case 'edit':
      if (el.closest('.opened')) {
        el.closest('.opened').classList.remove('opened');
        return;
      }
      return enter({ entry });
    case 'remove':
      return removeEntry(entry);
    case 'filter':
      return chooseCategory(
        category,
        (k) => {
          category = k;
          render();
        },
        true,
      );
    case 'breakdown':
      category = id;
      break;
    case 'limit':
      return editLimits(id);
    case 'new-category':
      return newCategory(editLimits);
    case 'dates':
      return configureDates();
    case 'format':
      return editPrefs(
        'Telegram raporları',
        `<label class="field"><select aria-label="Rapor görünümü">${Object.entries({
          both: 'Tablo ve grafik',
          table: 'Yalnızca tablo',
          chart: 'Yalnızca grafik',
        })
          .map(
            ([k, v]) =>
              `<option value="${k}" ${model().prefs.report === k ? 'selected' : ''}>${v}</option>`,
          )
          .join(
            '',
          )}</select></label><p>Kategori adını yazdığında bu görünüm kullanılır. İstediğin zaman “Market bu hafta tablo” gibi bir sorgu da gönderebilirsin.</p>`,
        (p, el) => ({ ...p, report: $('select', el).value }),
      );
    case 'link':
      if (
        !(await confirmDanger(
          'Kayıtlı harcamaların ve limitlerin sunucuya aktarılacak. İlk bağlantıdan sonra ekleyeceğin harcamalar için Telegram’dan bildirim alacaksın.',
          'Bağlantıyı hazırla',
        ))
      )
        return;
      el.disabled = true;
      try {
        await startLink();
      } finally {
        el.disabled = false;
      }
      return;
    case 'disconnect':
      if (
        await confirmDanger(
          'Bu cihazdaki kayıtlar korunur. Bot ve sunucudaki kayıtlar silinmez.',
          'Bağlantıyı kes',
        )
      )
        await command('unlink');
      return;
    case 'sync':
      await refresh();
      return;
    case 'conflict':
      return conflict();
    case 'test':
      await command('test');
      toast('Deneme mesajı sıraya alındı.');
      return;
    case 'retry':
      if (
        await confirmDanger(
          'Yanıtı alınamayan bir mesaj daha önce ulaşmış olabilir. Harcaman tekrar kaydedilmez.',
          'Yeniden gönder',
        )
      )
        await command('retry');
      return;
    case 'theme':
    case 'color':
      appearance[act === 'theme' ? 'mode' : 'color'] = id;
      applyTheme(appearance.color, appearance.mode, true);
      break;
    case 'export':
      return exportData();
    case 'install':
      return sheet({
        title: 'Ana ekrana ekle',
        left: 'Kapat',
        full: false,
        body: '<div class="form"><ol class="steps"><li>Bu adresi iPhone’da Safari ile aç.</li><li>Paylaş düğmesine, ardından Ana Ekrana Ekle’ye dokun.</li><li>Web Uygulaması Olarak Aç seçeneğini açıp Ekle’ye dokun.</li><li>İlk kaydını ana ekrandaki Cep Payı simgesinden yap.</li></ol></div>',
      });
  }
  render();
}
$('#app').addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el) action(el).catch((err) => toast(err.message));
});
let gesture;
main.addEventListener(
  'touchstart',
  (e) => {
    const target = e.target.closest('.movement,.strip');
    if (!target?.classList.contains('opened')) $('.opened', main)?.classList.remove('opened');
    const p = e.touches[0];
    gesture = target ? { target, x: p.clientX, y: p.clientY } : null;
  },
  { passive: true },
);
main.addEventListener(
  'touchend',
  (e) => {
    if (!gesture) return;
    const { target, x, y } = gesture,
      p = e.changedTouches[0],
      dx = p.clientX - x;
    gesture = null;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(p.clientY - y) * 1.3) return;
    if (target.matches('.strip')) return changeDate(add(selected, dx < 0 ? 7 : -7));
    if (dx > 0 && !target.classList.contains('opened'))
      enter({ entry: model().entries.find((o) => o.id === target.dataset.row) });
    else target.classList.toggle('opened', dx < 0);
  },
  { passive: true },
);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !model()) return;
  if (selected === oldDay) selected = day();
  oldDay = day();
  render();
});
applyTheme(appearance.color, appearance.mode);
openStore(render).catch(() => {
  main.innerHTML =
    '<div class="page"><h2>Kayıt alanı açılamadı</h2><p>Kalıcı kayıt için cihazında boş alan olduğundan emin ol ve sayfayı yeniden aç.</p></div>';
});
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => toast('Çevrimdışı kullanım hazırlanamadı.'));
