import { $, esc, toast, sheet, applyTheme, haptic, actions, confirmDanger, row } from './ui.js';
import { icon } from './icons.js';
import { deliveryWarning, deliveryDetails } from './delivery.js';
import {
  portfolioCard,
  portfolio,
  importTrades,
  sessionSettings,
  learnedList,
  refreshPortfolio,
} from './portfolio.js';
import { assetName, investmentOps } from './invest.js';
import { sessions } from './sessions.js';
import { showSiri } from './siri.js';
import { choice, calendar, picker, fieldName } from './controls.js';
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
  removeEntry,
} from './forms.js';
import { categoryCaption } from './parse.js';
import { voiceSupported } from './voice.js';
import {
  entryTitle,
  income,
  personal,
  debt,
  nextReminder,
  remindersOf,
  expense,
  remaining,
  cashflow,
} from './domain.js';
import { openBillList, openBill, billCount } from './billsview.js';
import { housingCard, housing } from './housing.js';
import { linkedBill, billText, futureBills } from './bills.js';
import { monthlyReport, monthlyLink } from './monthly.js';
import { plans } from './plans.js';
import { repeatText, WINDOWS } from './repeat.js';

import { spending, spendingPopup } from './spending.js';
import { createOverview } from './overview.js';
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
  ['gunbatimi', 'Gün Batımı', '#b8430d', '#fb7a2b'],
];
const main = $('#main'),
  nav = $('nav');
let tab = 'home',
  selected = now().date,
  period = 'day',
  category = 'all',
  oldDay = selected;
let appearance, financePage;
try {
  const chosen = localStorage.getItem('cep-payi-period');
  if (Object.hasOwn(PERIODS, chosen)) period = chosen;
  appearance = JSON.parse(localStorage.getItem('cep-payi-theme'));
} catch {}
appearance ??= { color: 'yesil', mode: 'light' };
const day = () => now().date;
const detail = createOverview({
  read: () => ({ state: model(), selected, period }),
  render,
  edit: (id) => {
    const entry = model().entries.find((e) => e.id === id);
    if (entry) enter({ entry });
  },
});
main.addEventListener('change', (e) => detail.change(e.target));
main.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('svg [role=button][data-act]')) {
    e.preventDefault();
    action(e.target).catch((err) => toast(err.message));
  }
});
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
  return `<header class="appbar"><h1>${tab === 'home' ? '<img src="./icons/180.png?v=3" alt="">Cep Payı' : tabs[tab][0]}</h1>
 <div class="appbar-r">${tab !== 'settings' ? `${selected !== day() ? '<button class="pill-btn" data-act="today">Bugün</button>' : ''}${little('calendar', 'cal', 'Tarihe Git')}` : ''}
 ${tab === 'home' ? little('filter', 'cart', 'Kategori Seç') : ''}
 ${tab === 'budget' ? little('new-category', 'plus', 'Kategori Ekle') : ''}</div></header>`;
}
function strip() {
  const monday = add(selected, -((new Date(selected + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const dates = new Set(model().entries.map((e) => e.date));
  return `<div class="strip-wrap">${little('prev', 'chevL', 'Önceki Hafta')}<div class="strip">${Array.from(
    { length: 7 },
    (_, i) => {
      const d = add(monday, i);
      return `<button class="day ${d === selected ? 'sel' : ''} ${d === day() ? 'today' : ''} ${dates.has(d) ? 'has' : ''}" data-act="day" data-id="${d}" aria-label="${short(d, true)}" aria-pressed="${d === selected}"><span class="dn">${dayName(d, 'short')}</span><span class="dd">${Number(d.slice(-2))}</span><span class="dot"></span></button>`;
    },
  ).join('')}</div>${little('next', 'chevR', 'Sonraki Hafta')}</div>`;
}
function top() {
  const name = dayName(selected);
  const current = selected === day() ? 'Bugün' : selected === add(day(), -1) ? 'Dün' : '';
  const date =
    period === 'day'
      ? short(selected, selected.slice(0, 4) !== day().slice(0, 4))
      : period === 'week'
        ? 'Haftalık Harcama'
        : 'Aylık Harcama';
  return `<div class="hero"><div><span class="kicker">${period === 'day' ? [current, name].filter(Boolean).join(' · ') : 'Seçili Dönem'}</span><h2>${date}</h2></div>
 ${tab === 'report' ? detail.filterButton() : tab === 'home' && category !== 'all' ? `<button class="pill-btn filter" data-act="filter">${esc(label(model().prefs, category))}${icon('chevD')}</button>` : ''}</div>
 ${seg('period', { day: 'Gün', week: 'Hafta', month: 'Ay' }, period)}
 ${period === 'day' ? strip() : `<div class="range">${little('prev', 'chevL', 'Önceki Dönem')}<button data-act="calendar">${span(range(model().prefs, selected, period))}</button>${little('next', 'chevR', 'Sonraki Dönem')}</div>`}`;
}
function progress(k, spent, limit) {
  const left = limit - spent;
  return `<button data-act="limit" data-id="${k}" class="progress ${left < 0 ? 'over' : ''}">
 <div class="progress-h"><span>${PERIODS[period]} Limit</span><b>${balance(left)}</b></div>
 <div class="track"><i style="width:${Math.min(100, (spent * 100) / limit)}%"></i></div>
 <div class="amounts"><span>${money(spent)} harcandı</span><span>${money(limit)}</span></div></button>`;
}
function reminderLine(e, full = false) {
  const r = nextReminder(e);
  return r ? `<small class="memo-line">${icon('bell')} ${short(r.date, full)} · ${r.time}</small>` : '';
}
function list(entries) {
  return `<div class="tasks">${entries
    .map(
      (e) => `<div class="movement" data-row="${e.id}">
 <button class="task" data-act="edit" data-id="${e.id}">${tile(e.category, e.title)}
 <span class="detail"><strong>${esc(entryTitle(e.title))}</strong><small>${esc(categoryCaption(e.title, e.category, model().prefs))} · ${period === 'day' ? e.time : short(e.date)}${personal(e) ? ' · ' + (remaining(e) ? 'Kalan ' + money(remaining(e)) : debt(e) ? 'Ödendi' : 'Tahsil Edildi') : ''}</small>
 ${e.note ? `<small class="memo-line">${esc(e.note)}</small>` : ''}${reminderLine(e)}</span>
 <b class="money ${income(e) ? 'positive' : personal(e) ? 'credit' : ''}">${income(e) || debt(e) ? '+' : ''}${money(e.cents)}</b></button>
 <button class="swipe-delete" data-act="remove" data-id="${e.id}" aria-label="Kaydı Sil">${icon('trash')}Sil</button></div>`,
    )
    .join('')}</div>`;
}
function empty() {
  return `<div class="empty-hero"><i class="aura a1"></i><i class="aura a2"></i>
 <div class="sun"><span>${icon('card')}</span></div>
 <h3>${category !== 'all' ? 'Kayıt Bulunamadı' : period === 'day' && day() === selected ? 'Bugün Harcama Yok' : 'Bu Dönemde Harcama Yok'}</h3>
 <p>${category !== 'all' ? 'Başka bir kategori seçebilirsin.' : 'İş yerini ve tutarı yazabilir ya da söyleyebilirsin.'}</p>
 <button class="pill-primary" data-act="add">${icon('plus')}Harcama Ekle</button></div>`;
}
function home() {
  const s = model(),
    entries = select(s, selected, period, category === 'all' ? 'ledger' : category),
    limit = s.prefs.limits[category]?.[period];
  const spent = sum(entries.filter(expense));
  const dates = range(s.prefs, selected, period);
  const bills = billCount();
  const pending = s.entries.filter((e) => e.category === 'uncategorized').length;
  return (
    top() +
    (limit
      ? progress(category, spent, limit)
      : entries.length
        ? `<button class="progress" data-act="limit" data-id="${category}"><div class="progress-h"><span>Toplam Harcama</span><b>Limit Belirle</b></div><strong class="total">${money(spent)}</strong></button>`
        : '') +
    spending({ rows: entries, period, ...dates, selected, prefs: s.prefs }) +
    (bills
      ? `<div class="group review-link">${row({ ic: 'bill', label: 'Bekleyen Ödemeler', act: 'bills', value: bills + ' ödeme' })}</div>`
      : '') +
    (pending && category === 'all'
      ? `<div class="group review-link">${row({ ic: 'untagged', label: 'Kategorisiz Harcamalar', act: 'uncategorized', value: pending + ' işlem' })}</div>`
      : '') +
    (entries.length
      ? `<div class="sec-h transactions-head"><h3>Hareketler</h3><span>${entries.length} işlem</span>${spent ? detail.shortcut(category) : ''}</div>` +
        list(entries)
      : empty() +
        `<div class="starters"><span class="kicker">Hızlı Giriş</span><div class="chips-row">${voiceSupported() ? `<button class="starter" data-act="voice">${icon('mic')}Sesle Ekle</button>` : ''}
 ${['market', 'yemek', 'ulasim', 'kahve'].map((k) => `<button class="starter" data-act="quick" data-id="${k}">${icon(cats(s.prefs)[k][1])}${label(s.prefs, k)}</button>`).join('')}</div></div>`)
  );
}

function reviewPending() {
  const rows = model()
    .entries.filter((e) => e.category === 'uncategorized')
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  const sh = sheet({
    title: 'Kategorisiz',
    left: 'Kapat',
    full: true,
    body: `<div class="form register"><p>Tüm dönemlerdeki kategorisiz harcamalar. Kategori seçmek veya tutarı değiştirmek için işleme dokun.</p>
 ${rows.map((e) => `<button class="account-item" data-review="${e.id}"><span class="pay-line"><strong>${esc(entryTitle(e.title))}</strong><b>${money(e.cents)}</b></span><small>${short(e.date, true)} · ${e.time}</small></button>`).join('')}</div>`,
  });
  sh.body.onclick = (e) => {
    const id = e.target.closest('[data-review]')?.dataset.review;
    if (!id) return;
    const entry = model().entries.find((x) => x.id === id);
    sh.close();
    if (entry) enter({ entry });
    else toast('Bu kayıt artık mevcut değil.');
  };
}
function finance() {
  const s = model(),
    flow = cashflow(s, selected, period);
  const { nextTotals, upcoming } = futureBills(s.bills);

  return `<div class="group finance">
 <div class="pay-line"><b>Dönem Farkı</b><strong class="${flow.net < 0 ? 'bad' : 'positive'}">${money(flow.net)}</strong></div>
 <div class="cash-summary"><span>Gelir<b>${money(flow.received)}</b></span><span>Harcama<b>${money(flow.spent)}</b></span></div>
 ${flow.lent || flow.repaid ? `<div class="cash-summary"><span>Verilen Borç<b>${money(flow.lent)}</b></span><span>Tahsilat<b>${money(flow.repaid)}</b></span></div>` : ''}
 ${flow.borrowed || flow.returned ? `<div class="cash-summary"><span>Alınan Borç<b>${money(flow.borrowed)}</b></span><span>Geri Ödeme<b>${money(flow.returned)}</b></span></div>` : ''}
 ${upcoming.length ? `<button class="upcoming-pay" data-act="bills">${icon('bill')}<span>Yaklaşan Ödemeler<small>${nextTotals.missing ? nextTotals.missing + ' tutar henüz girilmedi.' : 'Ödeme onaylandığında limitin güncellenir.'}</small></span><strong>${nextTotals.known ? money(nextTotals.known) : 'Ayrıntılar'}</strong></button>` : ''}
 <div class="cash-links"><button data-act="ledger" data-id="income">${icon('income')}Gelirler</button><button data-act="ledger" data-id="loan">${icon('loan')}Alacaklar</button><button data-act="ledger" data-id="debt">${icon('debt')}Borçlar</button></div>
 ${flow.owed || flow.outstanding ? `<div class="cash-summary balances"><span>Kalan Alacak<b>${money(flow.outstanding)}</b></span><span>Kalan Borç<b>${money(flow.owed)}</b></span></div>` : ''}
 </div>
 ${housingCard(s.bills)}
 <div class="group">${row({ ic: 'bill', act: 'bills', label: 'Faturalar', value: billCount() ? billCount() + ' bekliyor' : (s.bills || []).length + ' kayıt' })}${row({ ic: 'bell', act: 'plans', label: 'Bildirim Planları', value: (s.prefs.schedules || []).filter((r) => r.enabled).length + ' etkin' })}</div>`;
}
function book(kind) {
  const s = model(),
    owing = kind === 'debt',
    isLoan = owing || kind === 'loan';
  const items = isLoan
    ? s.entries
        .filter((e) => e.category === kind)
        .sort((a, b) => Number(!!remaining(b)) - Number(!!remaining(a)) || b.date.localeCompare(a.date))
    : select(s, selected, period, 'income');
  const total = isLoan ? items.reduce((n, e) => n + remaining(e), 0) : sum(items);
  const sh = sheet({
    title: owing ? 'Borçlar' : isLoan ? 'Alacaklar' : 'Gelirler',
    left: 'Kapat',
    full: true,
    body: `<div class="form register">
 <p>${owing ? 'Tüm Dönemlerdeki Açık Borçlar' : isLoan ? 'Tüm Dönemlerdeki Açık Alacaklar' : span(range(s.prefs, selected, period))}</p><strong class="total">${money(total)}</strong>
 <button class="big-btn" data-record>${icon('plus')}${owing ? 'Borç Ekle' : isLoan ? 'Alacak Ekle' : 'Gelir Ekle'}</button>
 ${!items.length ? `<p>${owing ? 'Henüz borç kaydı yok.' : isLoan ? 'Henüz alacak kaydı yok.' : 'Bu dönemde kayıtlı gelir yok.'}</p>` : ''}
 ${items
   .map(
     (
       e,
     ) => `<button class="account-item" data-item="${e.id}"><span class="pay-line"><strong>${esc(entryTitle(e.title))}</strong><b>${money(e.cents)}</b></span>
 <small>${short(e.date, true)}${isLoan ? ' · ' + (remaining(e) ? 'Kalan ' + money(remaining(e)) : owing ? 'Ödendi' : 'Tahsil Edildi') : ''}</small>
 ${e.note ? `<small>${esc(e.note)}</small>` : ''}
 ${reminderLine(e, true)}</button>`,
   )
   .join('')}
 <p>${owing ? 'Ödeme eklemek veya hatırlatma kurmak için kayda dokun.' : isLoan ? 'Tahsilat eklemek veya hatırlatma kurmak için kayda dokun.' : 'Maaş günü yalnızca bütçe dönemini belirler. Hesabına yatan tutarı gelir olarak ekle.'}</p></div>`,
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
      : `<button class="big-btn" data-act="limit" data-id="all">${icon('plus')}Genel Limit Belirle</button>`) +
    portfolioCard() +
    finance() +
    head('Kategoriler') +
    `<div class="group">${Object.keys(cats(p))
      .filter((k) => k !== 'uncategorized' || p.limits[k] || entries.some((e) => e.category === k))
      .map((k) => {
        const total = sum(entries.filter((e) => e.category === k)),
          cap = p.limits[k]?.[period];
        return `<button class="cell budget" data-act="limit" data-id="${k}">${tile(k)}
    <span class="detail"><strong>${esc(label(p, k))}</strong><small>${
      cap
        ? 'Limit · ' + money(cap)
        : Object.keys(p.limits[k] || {})
            .map((t) => PERIODS[t])
            .join(' · ') || 'Limit Belirle'
    }</small></span>
    <span class="amount-col ${cap && total > cap ? 'bad' : ''}">${money(total)}${cap ? `<small>${balance(cap - total)}</small>` : ''}</span>${icon('chevR', 'chev')}</button>`;
      })
      .join('')}</div><button class="pill-btn large" data-act="new-category">Kategori Ekle</button>`
  );
}
function overview() {
  return top() + monthlyLink(period) + detail.body();
}
function settings() {
  const p = model().prefs,
    c = connection();
  const info =
    c.error ||
    (c.paired
      ? c.pending
        ? c.pending + ' değişiklik bekliyor.'
        : deliveryWarning(c)
          ? deliveryWarning(c)
          : c.status?.pending
            ? 'Bildirim gönderiliyor.'
            : c.status?.last
              ? 'Son Gönderim · ' +
                new Date(c.status.last.at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })
              : 'Bağlı'
      : 'Bağlantı kurduğunda harcamaların ve limitlerin sunucuyla eşitlenir. Bot yalnızca seninle yaptığı özel sohbette çalışır.');
  return `<div class="identity"><img src="./icons/180.png?v=3" alt="" width="56" height="56"><div><strong>Cep Payı</strong><small>Kişisel Harcama Takibi</small></div></div>
 <div class="section-h">Bütçe Düzeni</div>
 <div class="group">
 ${row({ ic: 'cal', act: 'dates', label: 'Başlangıç Tarihi', value: short(p.start, true) })}
 ${row({ ic: 'card', act: 'dates', label: 'Maaş Günü', value: 'Her ayın ' + p.payday + '. günü' })}
 ${row({ ic: 'repeat', act: 'dates', label: 'Aylık Limit', value: p.month === 'calendar' ? 'Takvim Ayı' : 'Maaş Dönemi' })}
 </div>
 <div class="section-h">Finans</div><div class="group">
 ${row({ ic: 'invest', act: 'portfolio', label: 'Portföyüm' })}
 ${row({ ic: 'download', act: 'trade-import', label: 'Yatırımları İçe Aktar', value: 'JSON' })}
 ${row({ ic: 'bell', act: 'sessions', label: 'Yatırım Raporları', value: (p.sessions || []).length + ' etkin' })}</div>
 <div class="section-h">Kategoriler</div><div class="group">${row({ ic: 'tag', act: 'learned', label: 'Öğrenilen Kategoriler', value: (p.learned || []).length + ' seçim' })}</div>
 <div class="section-h">Sesli Giriş</div><div class="group">${row({ ic: 'voiceWave', act: 'siri', label: 'Siri Kestirmesi', value: c.paired && c.status?.siri ? 'Kod Etkin' : 'Kurulum' })}</div>
 <div class="section-h">Telegram</div>
 <div class="group">
 ${c.paired ? row({ ic: 'tg', label: 'Telegram Bağlı', act: 'sync', value: 'Şimdi Eşitle', chev: false }) : c.link ? `<a class="big-btn tg" href="${esc(c.link)}" target="_blank" rel="noopener">${icon('tg')}Telegram’ı Aç</a>` : `<button class="big-btn tg" data-act="link">${icon('tg')}Telegram’a Bağlan</button>`}
 ${c.link ? row({ ic: 'again', act: 'sync', label: 'Bağlantıyı Kontrol Et' }) : ''}
 ${c.paired ? row({ ic: 'send', act: 'test', label: 'Deneme Mesajı Gönder' }) : ''}
 ${row({ ic: 'bell', act: 'plans', label: 'Bildirim Planları', value: (p.schedules || []).filter((r) => r.enabled).length + ' etkin' })}
 ${row({ ic: 'review', act: 'format', label: 'Rapor Görünümü', value: { both: 'Tablo ve Grafik', chart: 'Grafik', table: 'Tablo' }[p.report] })}
 ${c.paired ? row({ ic: 'clock', act: 'delivery', label: 'Gönderim Durumu', value: deliveryWarning(c) ? c.status.failed.length + ' uyarı' : c.status?.pending ? 'Gönderiliyor' : '' }) : ''}
 ${c.conflict ? row({ ic: 'again', act: 'conflict', label: 'Kayıtları Karşılaştır' }) : ''}
 ${c.paired ? row({ ic: 'x', act: 'disconnect', label: 'Bu Cihazın Bağlantısını Kes' }) : ''}
 </div>
 <div class="section-f">${esc(c.link ? 'Cihaz Kodu · ' + c.device + '. Telegram’da Başlat’a dokun. Kodlar aynıysa “Cihazı Bağla” seçeneğine dokun ve buraya dön.' : info)}</div>
 <div class="section-h">Görünüm</div>
 <div class="group"><div class="look"><span>Renk</span><div class="dots-pick">${colors.map(([k, title, a, b]) => `<button class="dot-c ${appearance.color === k ? 'on' : ''}" aria-label="${title}" data-act="color" data-id="${k}" style="--dp:${a};--dc:${b}"></button>`).join('')}</div></div>
 <div class="look"><span>Mod</span>${seg('theme', { light: 'Açık', dark: 'Koyu', system: 'Sistem' }, appearance.mode)}</div></div>
 <div class="section-h">Veriler ve Kurulum</div><div class="group">
 ${row({ ic: 'share', label: 'Kayıtları Dışa Aktar', act: 'export', value: 'JSON' })}
 ${row({ ic: 'mobile', label: 'Ana Ekrana Ekleme', act: 'install' })}
 </div><div class="section-f">Bağlantı kurmadan kaydettiğin harcamalar bu cihazda saklanır. Saat dilimi İstanbul’dur.</div><div class="version">Cep Payı · 0.15.1</div>`;
}
window.addEventListener('quotes', () => {
  if (tab === 'budget') render();
});
function render() {
  if (financePage) {
    if (!document.hidden) refreshPortfolio();
    return;
  }
  const c = connection();
  const notice = c.conflict
    ? 'Bir kaydın iki sürümü var. Karşılaştırmak için dokun.'
    : c.paired && (c.error || !navigator.onLine)
      ? 'Kayıtlar bu cihazda bekliyor.'
      : deliveryWarning(c);
  const content =
    bar() +
    `<div class="page ${tab === 'report' ? 'report-page' : ''}">${notice && tab !== 'settings' ? `<button class="notice" data-act="${c.conflict ? 'conflict' : c.error || !navigator.onLine ? 'settings' : 'delivery'}">${notice}</button>` : ''}${{ home, budget, report: overview, settings }[tab]()}</div>`;
  if (main.dataset.ready !== '1' || render.previous !== content) {
    main.innerHTML = content;
    render.previous = content;
    main.dataset.ready = '1';
  }
  if (tab === 'budget') refreshPortfolio();
  nav.innerHTML = Object.entries(tabs)
    .map(([k, [title, glyph]]) =>
      k === 'add'
        ? `<button class="tab add" aria-label="İşlem Ekle" data-act="add"><span class="plus">${icon(glyph)}</span></button>`
        : `<button class="tab" aria-selected="${k === tab}" data-act="tab" data-id="${k}">${icon(glyph)}<span>${title}</span></button>`,
    )
    .join('');
}

function configureDates() {
  const p = model().prefs;
  editPrefs(
    'Bütçe Düzeni',
    `<div class="fields">
 <label class="field">${fieldName('cal', 'Başlangıç')}${picker(p.start)}</label>
 <label class="field">${fieldName('income', 'Maaş Günü')}<input type="number" min="1" max="31" value="${p.payday}" inputmode="numeric"></label>
 ${choice('month', 'Aylık Limit', { calendar: 'Takvim Ayı', payday: 'Maaş Dönemi' }, p.month)}</div>
 <p>Maaş döneminde aylık limit maaş gününde yenilenir. Seçtiğin gün o ayda yoksa ayın son günü kullanılır. Maaşını hesabına geçtiğinde gelir olarak ekleyebilirsin.</p>`,
    (draft, el) => ({
      ...draft,
      start: $('[data-picker=date]', el).value,
      payday: Number($('[type=number]', el).value),
      month: $('[data-select=month]', el).value,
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
  const ref = options.entry && linkedBill(model().bills, options.entry.id);
  if (ref) return openBill(ref);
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
  const billOp = ['bill', 'bill-remove', 'period'].includes(op.kind);
  const investment = investmentOps.includes(op.kind);
  const describe = (item, p) => {
    if (investment) {
      if (op.kind === 'trade-import')
        return item?.rows ? item.rows.length + ' yatırım işlemi' : 'Kayıtlı portföy';
      return item?.symbol
        ? assetName(item) + ' · ' + item.quantity + ' × ' + item.price + ' · ' + short(item.date, true)
        : 'İşlem silindi.';
    }
    if (billOp)
      return item?.title
        ? item.title + ' · ' + billText(item) + ' · ' + item.time
        : 'Fatura silindi veya ilgili dönem artık yok.';
    if (op.kind === 'prefs') {
      const limits = Object.entries(p.limits).flatMap(([key, rows]) =>
        Object.entries(rows).map(
          ([period, cents]) => label(p, key) + ' · ' + PERIODS[period] + ' · ' + money(cents),
        ),
      );
      return [
        short(p.start, true),
        'Maaş Günü · ' + p.payday,
        p.month === 'calendar' ? 'Takvim Ayı' : 'Maaş Dönemi',
        { table: 'Tablo', chart: 'Grafik', both: 'Tablo ve Grafik' }[p.report],
        ...Object.values(p.custom).map((c) => c[0]),
        ...(p.schedules || []).map((r) =>
          [
            repeatText(r),
            WINDOWS[r.period],
            label(p, r.scope),
            r.enabled ? 'Etkin' : 'Duraklatıldı',
          ].join(' · '),
        ),
        ...(p.sessions || []).map((k) => sessions[k]),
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
          personal(item) ? 'Kalan ' + money(remaining(item)) : null,
          ...remindersOf(item).map((r) => short(r.date, true) + ' ' + r.time),
        ]
          .filter(Boolean)
          .join(' · ')
      : 'Kayıt silindi.';
  };
  const local = describe(
    op.kind === 'trade-remove'
      ? null
      : billOp
        ? model().bills?.find((b) => b.id === op.value.id)
        : op.kind === 'remove'
          ? null
          : op.value,
    op.kind === 'prefs' ? op.value : model().prefs,
  );
  const server = describe(
    (investment ? remote.investments || [] : billOp ? remote.bills || [] : remote.entries).find(
      (e) => e.id === op.value.id,
    ),
    remote.prefs,
  );
  const sh = sheet({
    title: 'Eşitleme',
    full: false,
    left: 'Kapat',
    body: `<div class="form"><p>Hangi değişikliği korumak istediğini seç. Önce cihazındaki kayıtların bir kopyasını alabilirsin.</p>
 <strong>Bu Cihazda</strong><p style="white-space:pre-line">${esc(local)}</p><strong>Sunucuda</strong><p style="white-space:pre-line">${esc(server)}</p>
 <button class="big-btn" data-choice="export">Cihazdaki Verileri Dışa Aktar</button>
 <button class="pill-btn large" data-choice="keep">Bu Cihazdaki Değişikliği Uygula</button>
 <button class="pill-btn large" data-choice="server">Sunucudaki Değişikliği Koru</button></div>`,
  });
  sh.body.onclick = async (e) => {
    const x = e.target.dataset.choice;
    if (!x) return;
    if (x === 'export') return exportData();
    try {
      await resolveConflict(x === 'keep', { remote, op });
      sh.close();
    } catch (err) {
      toast(err.message);
    }
  };
}
async function linkDevice(el) {
  if (el.disabled || connection().paired || connection().link) return;
  el.disabled = true;
  try {
    await startLink();
  } catch (e) {
    if (e.code !== 'BOT_SETUP') {
      toast(
        e.status ? e.message : 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.',
      );
      return;
    }
    const guide = sheet({
      title: 'Telegram Kurulumu',
      left: 'Kapat',
      full: false,
      body: `<div class="form">
   <p>Kayıtların bu cihazda saklanıyor. Telegram bildirimleri için bot kurulumunu bir kez tamamlaman gerekiyor.</p>
   <ol class="steps"><li>Telegram’da <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">BotFather</a> ile Cep Payı için ayrı bir bot oluştur.</li>
   <li>Mac’inde proje klasöründeki <strong>Telegram-Kurulumu.command</strong> dosyasını aç. Bot anahtarını yalnızca bu pencerede gir.</li>
   <li>Kurulum tamamlandığında buraya dön.</li></ol>
   <button class="big-btn" data-try-link>Tekrar Dene</button><button class="pill-btn large" data-open-plans>Bildirim Planları</button></div>`,
    });
    $('[data-try-link]', guide.body).onclick = () => {
      guide.close();
      linkDevice(el);
    };
    $('[data-open-plans]', guide.body).onclick = () => {
      guide.close();
      plans();
    };
  } finally {
    el.disabled = false;
  }
}

async function action(el) {
  const { act, id } = el.dataset,
    entry = model().entries.find((e) => e.id === id);
  haptic();
  if (tab === 'report' && detail.action(act, id)) return;
  switch (act) {
    case 'portfolio':
      financePage = portfolio(main, (savedScroll) => {
        financePage = null;
        render.previous = '';
        render();
        main.scrollTop = savedScroll;
      });
      $('[data-act=add]', nav).setAttribute('aria-label', 'Yatırım Ekle');
      return;
    case 'trade-import':
      return importTrades();
    case 'sessions':
      return sessionSettings();
    case 'learned':
      return learnedList();
    case 'tab':
      if (financePage) {
        financePage.close();
        financePage = null;
        render.previous = '';
      }
      changeTab(id);
      break;
    case 'show-report':
      detail.openChart(category);
      changeTab('report');
      render();
      return detail.showPlot();
    case 'settings':
      changeTab('settings');
      break;
    case 'period':
      main.scrollTop = 0;
      period = id;
      try {
        localStorage.setItem('cep-payi-period', period);
      } catch {}
      break;
    case 'day':
      selected = id;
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
    case 'spending-day':
    case 'spending-slot': {
      const part = act === 'spending-slot' ? Number(id) : null;
      const date = part === null ? id : selected;
      const rows = select(model(), selected, period, category === 'all' ? 'ledger' : category);
      selected = date;
      render();
      return spendingPopup({
        date,
        part,
        rows,
        prefs: model().prefs,
        create: (day) => enter({ day }),
        edit: (key) => {
          const entry = model().entries.find((e) => e.id === key);
          if (entry) enter({ entry });
        },
      });
    }
    case 'calendar':
      return calendar(selected, changeDate);
    case 'uncategorized':
      return reviewPending();
    case 'ledger':
      return book(id);
    case 'housing':
      return housing({ saved: model().bills.find((b) => b.id === id) });
    case 'bills':
      return openBillList();
    case 'monthly':
      return monthlyReport(model(), selected, id === 'demo', period);
    case 'plans':
      return plans();
    case 'add':
      if (financePage) return financePage.add();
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
      if (linkedBill(model().bills, entry.id)) return enter({ entry });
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
    case 'limit':
      return editLimits(id);
    case 'new-category':
      return newCategory(editLimits);
    case 'dates':
      return configureDates();
    case 'format':
      return editPrefs(
        'Telegram Raporları',
        `${choice('report', 'Rapor Görünümü', { both: 'Tablo ve Grafik', table: 'Yalnızca Tablo', chart: 'Yalnızca Grafik' }, model().prefs.report)}<p>Kategori adını yazdığında bu görünüm kullanılır. İstediğin zaman “Market bu hafta tablo” gibi bir sorgu da gönderebilirsin.</p>`,
        (p, el) => ({ ...p, report: $('[data-select=report]', el).value }),
      );
    case 'siri':
      return showSiri(() => {
        const button = $('[data-act=link]');
        if (button) button.click();
        else toast('Telegram’daki cihaz onayını tamamla.');
      });
    case 'link':
      if (
        await actions(
          'Cihazını onayladığında kayıtların ve limitlerin sunucuyla eşitlenir. İlk eşitlemede geçmiş harcamaların için bildirim gönderilmez.',
          [{ label: 'Bağlantıyı Hazırla', value: true }],
        )
      )
        await linkDevice(el);
      return;
    case 'disconnect':
      if (
        await confirmDanger(
          'Bu cihazdaki kayıtlar korunur. Bot ve sunucudaki kayıtlar silinmez.',
          'Bağlantıyı Kes',
        )
      )
        await command('unlink');
      return;
    case 'sync': {
      await refresh();
      const c = connection();
      if (c.conflict) return conflict();
      if (!c.error && navigator.onLine && deliveryWarning(c)) return deliveryDetails();
      if (c.paired)
        toast(
          !navigator.onLine
            ? 'İnternet bağlantısı bekleniyor.'
            : c.error || (c.pending ? 'Eşitleme sürüyor.' : 'Kayıtlar eşitlendi.'),
        );
      return;
    }
    case 'conflict':
      return conflict();
    case 'test':
      await command('test');
      toast('Deneme mesajı sıraya alındı.');
      return;
    case 'delivery':
      return deliveryDetails();
    case 'theme':
    case 'color':
      appearance[act === 'theme' ? 'mode' : 'color'] = id;
      applyTheme(appearance.color, appearance.mode, true);
      break;
    case 'export':
      return exportData();
    case 'install':
      return sheet({
        title: 'Ana Ekrana Ekle',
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
    const target = e.target.closest('.movement,.strip,.sp-month,.sp-week');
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
    if (target.matches('.sp-month,.sp-week'))
      return action({ dataset: { act: dx > 0 ? 'prev' : 'next' } });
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
openStore(render)
  .then(() => {
    if (location.hash === '#ornek-ay') monthlyReport(model(), selected, true);
  })
  .catch(() => {
    main.innerHTML =
      '<div class="page"><h2>Kayıt Alanı Açılamadı</h2><p>Kalıcı kayıt için cihazında boş alan olduğundan emin ol ve sayfayı yeniden aç.</p></div>';
  });
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => toast('Çevrimdışı kullanım hazırlanamadı.'));
