import { now, UID, short, monthAt, money, amountInput, parseMoney, label, fold } from './domain.js';
import {
  BILL_GROUPS,
  BILL_TYPES,
  installmentTitle,
  daySuffix,
  paidPatch,
  paidWord,
  firstCycle,
  moveDays,
  periodOf,
  openBills,
  futureBills,
  billState,
  billTable,
  billSpan,
  cycleNow,
  newBill,
  isCycle,
  freshTitle,
  periodName,
  monthKey,
  monthsBetween,
  daysBetween,
  spanText,
  billText,
  cycleDays,
  snoozeOf,
  whenText,
  nextBill,
} from './bills.js';
import { parseBill } from './billtext.js';
import { model, save, saveBatch, onRecord, connection, putPhoto, getPhoto, dropPhoto } from './store.js';
import { icon, sinpasLogo } from './icons.js';
import { $, esc, haptic, toast, sheet, confirmDanger } from './ui.js';
import { partOf } from './contract.js';
import { housing } from './housing.js';
import { viewPhoto } from './viewer.js';
import { editPhoto } from './crop.js';
import { picker, fieldName } from './controls.js';
import { localTime } from './repeat.js';
import { voiceSupported, abortDictation, listening, startDictation, stopDictation } from './voice.js';

const all = () => model().bills || [];
const find = (id) => all().find((b) => b.id === id);
const tile = (type, size = '') => {
  if (type === 'sinpas') return sinpasLogo(size);
  const { glyph, color } = BILL_TYPES[type];
  return `<span class="tile ${size}" style="--c:${color}">${icon(glyph)}</span>`;
};
const today = () => now().date;
export const billCount = () => openBills(all(), today()).length;
async function setPaid(id, key, status) {
  try {
    await save('period', { id, key, patch: paidPatch(status) });
    const p = find(id)?.periods[key];
    if (status === 'done' && !p?.cents) return askAmount(id, key);
    if (status === 'done')
      toast(p?.entry ? 'Ödeme harcamalara eklendi.' : periodName(key) + ' dönemi ödendi.', {
        label: 'Geri Al',
        run: () => setPaid(id, key, null),
      });
    else toast('Ödeme geri alındı.');
  } catch (e) {
    toast(e.message);
  }
}
function askAmount(id, key) {
  const b = find(id);
  if (!b) return;
  const sh = sheet({
    title: 'Ödeme Kaydedildi',
    right: 'Ekle',
    left: 'Atla',
    full: false,
    body: `<div class="form"><b>${esc(b.title)} · ${periodName(key)}</b>
 <p>Ne kadar ödedin? Tutarı şimdi veya daha sonra ekleyebilirsin.${b.track ? ' Tutar ödeme günündeki harcamalarına yansır.' : ' Ödeme harcama toplamını değiştirmez.'}</p><div class="fields"><label class="field amount">${fieldName('wallet', 'Tutar')}<input inputmode="decimal" aria-label="Ödenen Tutar" placeholder="0,00"><b>TL</b></label></div>
 <button class="delete-link" data-revert>Ödemeyi Geri Al</button></div>`,
    onRight: async () => {
      if (sh.busy) return;
      const cents = parseMoney($('input', sh.body).value);
      if (!cents) return toast('Tutarı kontrol et.');
      const p = find(id)?.periods[key];
      if (p?.status !== 'done' || p.cents) {
        sh.close();
        return toast('Ödeme başka bir yerde değişti.');
      }
      sh.busy = true;
      try {
        await save('period', { id, key, patch: { cents } });
        sh.close();
        toast(b.track ? 'Ödeme harcamalara eklendi.' : 'Tutar kaydedildi.');
      } catch (e) {
        toast(e.message);
      } finally {
        sh.busy = false;
      }
    },
  });
  $('[data-revert]', sh.body).onclick = () => {
    sh.close();
    setPaid(id, key, null);
  };
}
function speakBill(onSaved) {
  const sh = sheet({
    title: 'Cümleyle Ekle',
    full: false,
    right: 'İncele',
    onClose: () => abortDictation(),
    body: `<div class="form"><div class="speech"><textarea rows="3" maxlength="250" aria-label="Fatura Cümlesi" placeholder="Elektrik faturası her ayın 28’i ile sonraki ayın 5’i arası"></textarea>${voiceSupported() ? '<button class="record" aria-label="Konuş">' + icon('mic') + '</button>' : ''}</div>
 <p role="status">Faturanın adını ve ödeme günlerini yaz veya söyle. Kaydetmeden önce ayrıntıları gözden geçirebilirsin.</p></div>`,
    onRight: () => {
      const draft = parseBill(field.value, today());
      if (!draft) return toast('Fatura adını ve gününü belirt. Örneğin “Kira her ayın 5’inde”.');
      sh.close();
      openBill({ draft, onSaved });
    },
  });
  const field = $('textarea', sh.body),
    mic = $('.record', sh.body);
  if (mic)
    mic.onclick = () => {
      if (listening()) return stopDictation();
      startDictation({
        onText: (s) => {
          field.value = s;
        },
        onState: (state, msg) => {
          const active = ['listening', 'starting'].includes(state);
          sh.setRight(active);
          mic.classList.toggle('on', active);
          mic.innerHTML = icon(active ? 'stop' : 'mic');
          $('p', sh.body).textContent = active ? 'Dinliyorum…' : msg || 'Fatura bilgilerini kontrol et.';
        },
      });
    };
}

const idsOf = (o) => `data-id="${esc(o.bill.id)}" data-origin="${esc(o.key)}"`;
const mon3 = (key) => periodName(key).slice(0, 3);
const monthYear = (key) => `${periodName(key)} ${key.slice(0, 4)}`;

// Aynı satır düzeni: solda türün renkli ikonu, ortada ad ve tarih, sağda durum ve düğme
const tag = (ic, text) => `<span class="tag">${icon(ic)}${esc(text)}</span>`;
const extras = (o) =>
  `${o.cents ? tag('card', money(o.cents)) : ''}${o.photo ? `<span class="tag" aria-label="Fotoğraflı">${icon('camera')}</span>` : ''}`;
// Bekleyen (kart) ya da yaklaşan (soft: listede satır) dönem. Yaklaşanda "Ödedim" yalnız 10 günden yakınsa çıkar.
function row(o, t, soft = false) {
  const z = snoozeOf(o.bill, o.key);
  const st = z?.until > Date.now() ? { cls: 'due', text: whenText(z.until) } : billState(o, t),
    pay = !soft || daysBetween(t, o.start) <= 10;
  const state = `<span class="bill-st ${st.cls}">${icon(st.cls === 'late' ? 'alert' : 'clock')}${esc(st.text)}</span>`;
  return `<div class="${soft ? '' : 'task '}bill-row">
    <button type="button" class="bill-open" data-b="edit" ${idsOf(o)}>${tile(o.bill.type)}
      <span class="task-main"><span class="task-title">${esc(installmentTitle(o.bill, o.key))}</span><span class="tags">${tag('cal', spanText(o.start, o.end))}${extras(o)}</span></span>${pay ? '' : state + icon('chevR', 'chev')}</button>
    ${pay ? `<span class="bill-side">${state}<button type="button" class="pay-btn ${soft ? 'quiet' : ''}" data-b="pay" ${idsOf(o)}>${paidWord(o.bill)}</button></span>` : ''}</div>`;
}

// Geçmiş: üstte aylar, solda faturalar. Aya dokununca o ayın ödemeleri altta açılır.
const shortTitle = (s) => s.replace(/\s+(?:faturası|aboneliği|ödemesi)(?=\s|$)/iu, '');
const MARKS = {
  done: ['check', 'Ödendi'],
  due: ['clock', 'Bekliyor'],
  late: ['alert', 'Gecikti'],
  auto: ['repeat', 'Otomatik'],
  skip: ['minus', 'Atlandı'],
  next: ['', 'Günü Gelmedi'],
};
const mark = (st) => `<i class="bt-m ${st}">${MARKS[st][0] ? icon(MARKS[st][0]) : ''}</i>`;
// "3 Aralık’ta", "2 Nisan’da", "5 Eylül’de"
const onDay = (day) => {
  const m = short(day),
    v = m.match(/[aeıioöuü]/giu).pop();
  return `${m}’${/[çfhkpsşt]$/u.test(m) ? 't' : 'd'}${/[eiöü]/u.test(v) ? 'e' : 'a'}`;
};
function historyHTML(tb, month, t) {
  if (!tb || (!tb.rows.length && !tb.older && !tb.newer))
    return `<div class="empty"><div class="em-ic">${icon('cal')}</div><b>Henüz Ödeme Yok</b>İlk ödemeni işaretleyince burada ay ay görünür.</div>`;
  const at = tb.months.indexOf(month),
    cur = monthKey(t),
    on = (i) => (i === at ? 'on' : '');
  const list = tb.rows
    .map((r) => r.cells[at])
    .filter((c) => c && c.state !== 'next')
    .sort((a, b) => a.o.start.localeCompare(b.o.start));
  const sum = list.reduce((n, c) => n + (c.state === 'done' && c.o.cents ? c.o.cents : 0), 0);
  const say = (c) =>
    c.state === 'done' && c.o.paidOn
      ? `${onDay(c.o.paidOn)} ödendi`
      : c.state === 'next'
        ? MARKS.next[1]
        : billState(c.o, t).text;
  const seen = Object.keys(MARKS).filter((st) =>
    tb.rows.some((r) => r.cells.some((c) => c?.state === st)),
  );
  const [a, b] = [tb.months[0], tb.months.at(-1)];
  return `<div class="group bt">
    <div class="bt-nav"><button type="button" data-b="older" aria-label="Önceki aylar" ${tb.older ? '' : 'disabled'}>${icon('chevL')}</button><b>${a.slice(0, 4) === b.slice(0, 4) ? periodName(a) : monthYear(a)} - ${monthYear(b)}</b><button type="button" data-b="newer" aria-label="Sonraki aylar" ${tb.newer ? '' : 'disabled'}>${icon('chevR')}</button></div>
    <div class="bt-grid" style="--n:${tb.months.length}">
      <span></span>${tb.months.map((k, i) => `<button type="button" class="bt-h ${on(i)} ${k === cur ? 'cur' : ''}" data-b="month" data-m="${k}" aria-pressed="${i === at}" aria-label="${monthYear(k)}">${mon3(k)}</button>`).join('')}
      ${tb.rows.map((r, n) => `<span class="bt-t">${tile(r.bill.type, 'sm')}<span>${esc(r.label || shortTitle(r.bill.title))}</span></span>${r.cells.map((c, i) => `<button type="button" class="bt-c ${on(i)} ${n === tb.rows.length - 1 ? 'end' : ''}" data-b="month" data-m="${tb.months[i]}" ${c ? `aria-label="${esc(`${installmentTitle(r.bill, c.o.key)}, ${spanText(c.o.start, c.o.end)}, ${say(c)}`)}"` : 'tabindex="-1" aria-hidden="true"'}>${c ? mark(c.state) : '<i class="bt-m none"></i>'}</button>`).join('')}`).join('')}
    </div>
    <div class="bt-key">${seen.map((st) => `<span>${mark(st)}${MARKS[st][1]}</span>`).join('')}</div></div>
    <div class="bt-dh"><b>${icon('cal')}${monthYear(month)}</b>${sum ? `<span>Toplam ${money(sum)}</span>` : ''}</div>
    <div class="group">${list.length ? list.map((c) => `<button type="button" class="bt-r" data-b="edit" ${idsOf(c.o)}>${tile(c.o.bill.type)}<span class="task-main"><b>${esc(installmentTitle(c.o.bill, c.o.key))}</b><small class="${c.state}">${icon(MARKS[c.state][0])}${esc(say(c))}</small></span>${c.o.cents ? `<span class="bt-a">${money(c.o.cents)}</span>` : ''}${icon('chevR', 'chev')}</button>`).join('') : '<p class="bt-e">Bu ay ödeme yok</p>'}</div>`;
}
const typesHTML = (
  items,
) => `<button class="bill-speak" data-b="speak">${icon('voiceWave')}Cümleyle Ekle${icon('chevR')}</button>${Object.entries(
  BILL_GROUPS,
)
  .map(
    ([g, label]) => `<div class="section-h">${label}</div>
  <div class="bill-types">${Object.entries(BILL_TYPES)
    .filter(([, v]) => v.group === g)
    .map(([k, v]) => {
      const n = items.filter((x) => x.type === k).length;
      return `<button type="button" class="ico" data-b="new" data-type="${k}">${tile(k)}${n ? `<em aria-label="${n} kayıt">${n}</em>` : ''}<span>${v.label}</span></button>`;
    })
    .join('')}</div>`,
  )
  .join('')}
  <p class="section-f bt-f">Aynı türden birden fazla kayıt ekleyebilirsin. Ayırt etmek için her birine farklı bir ad ver.</p>`;

const TABS = [
  ['due', 'bill', 'Ödenecek'],
  ['past', 'cal', 'Geçmiş'],
  ['add', 'plus', 'Ekle'],
];
export function openBillList() {
  let tab = 'due',
    page = 0,
    month = '';
  const dueHTML = (items, t) => {
    const { due, upcoming: next, dueTotals, nextTotals } = futureBills(items, t);
    const heading = (text, totals) =>
      '<div class="section-h bill-sh"><span>' +
      text +
      '</span><b>' +
      (totals.known ? money(totals.known) : '') +
      '</b></div>' +
      (totals.missing
        ? '<small class="unspecified">' + totals.missing + ' dönem için tutar girilmedi.</small>'
        : '');
    return `<div class="bill-sum">${icon(due.length ? 'bill' : 'check')}<div><b>${due.length ? `${due.length} Ödeme Bekliyor` : 'Bekleyen Ödeme Yok'}</b><span>${due.length || !next.length ? 'Ödeme onaylanınca hatırlatmalar sonraki döneme kadar durur.' : `Sıradaki ödeme · ${esc(next[0].bill.title)} · ${short(next[0].start)}`}</span></div></div>
      ${due.length ? `${heading('Şimdi Ödenecek', dueTotals)}<div class="tasks">${due.map((o) => row(o, t)).join('')}</div>` : ''}
      ${next.length ? `${heading('Yaklaşan', nextTotals)}<div class="group">${next.map((o) => row(o, t, true)).join('')}</div>` : ''}`;
  };
  const body = () => {
    const t = today(),
      items = all();
    if (!items.length)
      return `<div class="form"><div class="empty"><div class="em-ic">${icon('bill')}</div><b>Faturalarını Ekle</b>Ödeme gününü veya tarih aralığını seç. Telegram’a bağlandığında hatırlatmaların başlar.</div>${typesHTML(items)}</div>`;
    const table = tab === 'past' ? billTable(items, t, page) : null;
    if (table && !table.months.includes(month)) month = table.month;
    return `<div class="form"><div class="seg bill-tabs" style="--n:3;--i:${TABS.findIndex((x) => x[0] === tab)}" role="group" aria-label="Faturalar">${TABS.map(([k, ic, label]) => `<button type="button" data-b="tab" data-view="${k}" aria-pressed="${k === tab}">${icon(ic)}${label}</button>`).join('')}</div>
      ${tab === 'due' ? dueHTML(items, t) : tab === 'past' ? historyHTML(table, month, t) : typesHTML(items)}</div>`;
  };
  const sh = sheet({
    cls: 'bill-sheet',
    title: 'Faturalar',
    left: 'Kapat',
    body: body(),
    onClose: () => off(),
  });
  const paint = (top = false) => {
    const y = top ? 0 : sh.body.scrollTop;
    sh.body.innerHTML = body();
    sh.body.scrollTop = y;
  };
  const show = (to) => {
    tab = to;
    page = 0;
    month = '';
    paint(true);
  };
  let snapshot = JSON.stringify(all());
  const off = onRecord(() => {
    const s = JSON.stringify(all());
    if (s !== snapshot) {
      snapshot = s;
      if (!all().length) {
        tab = 'due';
        page = 0;
        month = '';
      }
      paint();
    }
  });
  sh.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-b]');
    if (!b) return;
    const { id, origin, type } = b.dataset;
    if (b.dataset.b === 'tab') {
      haptic();
      return show(b.dataset.view);
    }
    if (b.dataset.b === 'month') {
      month = b.dataset.m;
      haptic();
      return paint();
    }
    if (b.dataset.b === 'older' || b.dataset.b === 'newer') {
      page += b.dataset.b === 'older' ? 1 : -1;
      month = '';
      haptic();
      return paint();
    }
    if (b.dataset.b === 'speak') return speakBill(() => show('due'));
    if (b.dataset.b === 'new') {
      haptic();
      openBill({ type, onSaved: () => show('due') });
    }
    if (b.dataset.b === 'edit') {
      haptic();
      openBill({ id, origin });
    }
    if (b.dataset.b === 'pay') {
      if (find(id)?.plan && partOf(origin) === 'firstFee') return openBill({ id, origin });
      haptic('success');
      await setPaid(id, origin, 'done');
    }
  });
  return sh;
}

const BEFORE = [1, 2, 3, 7],
  AFTER = [1, 2, 3, 5, 7];
const sameHint = (type) =>
  type === 'telefon'
    ? '“İş hattı”, “Annemin hattı”'
    : BILL_TYPES[type].group === 'dijital'
      ? '“İş hesabı”, “Annemin hesabı”'
      : BILL_TYPES[type].group === 'ev'
        ? '“Yazlık”, “Annemin evi”'
        : '“İkinci kart”, “Arabanın kaskosu”';

// id: düzenle · type: yeni · draft: ekleme panelinde söylenen fatura
const intervalOf = (raw, dir = 0) => Math.max(1, Math.min(120, (parseInt(raw, 10) || 1) + Number(dir)));
const stepInput = (input, n) => {
  input.value = String(Math.max(1, Math.min(3650, (Number(input.value) || 1) + n)));
  haptic();
};
const intervalHTML = (n) =>
  `<div class="rem-custom bill-freq"><button type="button" class="rc-b" data-int="-1" aria-label="Sıklığı azalt">${icon('minus')}</button><input type="number" data-intv aria-label="Ay Sayısı" min="1" max="120" inputmode="numeric" value="${n}"><button type="button" class="rc-b" data-int="1" aria-label="Sıklığı artır">${icon('plus')}</button><span class="rc-l">ayda bir</span></div>`;
const toggle = (id, glyph, name, info, on) =>
  `<button type="button" role="switch" aria-checked="${on}" data-switch="${id}" class="cell"><span class="cell-ic soft">${icon(glyph)}</span><span class="cell-label">${name}<small>${info}</small></span><span class="switch"></span></button>`;

export function openBill({ id = '', origin = '', type = 'diger', draft = null, onSaved } = {}) {
  const saved = id ? find(id) : null;
  if (id && !saved) return toast('Bu fatura artık yok.');
  type = saved?.type || draft?.type || type;
  if (type === 'sinpas') return housing({ saved, origin, onSaved });
  const t = today(),
    base = BILL_TYPES[type];
  const title =
    draft?.title && fold(draft.title) !== fold(base.title) ? draft.title : freshTitle(type, all());
  const d = structuredClone(
    saved || {
      ...newBill(type, 10, base.auto ? 10 : 15),
      interval: 1,
      time: '09:00',
      ...draft,
      id: UID(),
      title,
      track: type !== 'kart',
    },
  );
  let range = d.from !== d.to,
    anchor = null,
    ownDays = !!(saved || draft);
  const same = saved ? 0 : all().filter((b) => b.type === type).length;
  const live = (old = saved) => {
    const moved = old
      ? moveDays(old, d, t)
      : {
          shift: 0,
          periods: {},
          first: draft && draft.from === d.from && draft.to === d.to ? draft.first : firstCycle(d, t),
        };
    const item = { ...d, first: moved.first, periods: moved.periods };
    const wanted = origin ? monthAt(origin, moved.shift) : null;
    const key = wanted && isCycle(item, wanted) ? wanted : cycleNow(item, t) || item.first;
    return { item, key };
  };
  const period = saved && origin && isCycle(saved, origin) ? periodOf(saved, origin) : null;
  const cycleOf = () => live().key,
    key0 = cycleOf(),
    ex0 = saved?.periods[key0] || {};
  const prevAmount = Object.entries(saved?.periods || {})
    .filter(([k, p]) => k < key0 && p.status === 'done' && p.cents)
    .sort(([a], [b]) => b.localeCompare(a))[0]?.[1].cents;
  let fixed = !!saved?.fixedCents;
  const originalCents = saved ? periodOf(saved, key0).cents : draft?.periods?.[key0]?.cents;
  const per = {
    amount: amountInput(originalCents),
    photo: ex0.photo || '',
    first: ex0.photo || '',
    added: [],
    src: null,
  };
  // Kırpılan fotoğraf yeni kimlik alır (sunucu ve Telegram eskisini yeniden kullanmasın)
  async function keepPhoto(res, source) {
    const pid = UID();
    await putPhoto(pid, res.blob);
    per.added.push(pid);
    per.photo = pid;
    per.src = { id: pid, blob: source, state: res.state };
  }
  let thumb = { id: '', url: '' },
    stored = false;
  function perHTML() {
    const key = cycleOf();
    if (!key) return '';
    const { start, end } = billSpan(d, key),
      tgOn = d.tgPhoto !== false;
    return `<div class="section-h">${esc(periodName(key))} Faturası · ${esc(spanText(start, end))}</div>
    <div class="group pad bill-per">
      <label class="amount-in"><span class="cell-ic soft">${icon('card')}</span><input data-f="amount" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="${prevAmount ? 'Önceki · ' + amountInput(prevAmount) : 'Tutar'}" aria-label="Tutar" value="${esc(per.amount)}"><b>TL</b></label>
      ${
        per.photo
          ? `<div class="ph-row"><button type="button" class="ph-thumb" data-x="ph-view" aria-label="Fotoğrafı büyüt"><img alt="" data-thumb></button><div class="ph-acts"><button type="button" class="chip" data-x="ph-crop">${icon('crop')}Kırp</button><button type="button" class="chip" data-x="ph-pick">${icon('camera')}Değiştir</button><button type="button" class="chip" data-x="ph-del">${icon('trash')}Kaldır</button></div></div>`
          : `<button type="button" class="ph-add" data-x="ph-pick">${icon('camera')}<span><b>Fotoğraf Ekle</b><small>Faturayı çek ya da galeriden seç, sonra kenarlarını kırp</small></span></button>`
      }
      <p class="pk-note">Tutar ve fotoğraf yalnızca bu döneme aittir. İkisi de isteğe bağlıdır.${per.photo && tgOn ? (connection().paired ? ' Fotoğraf Telegram hatırlatmasında görünür.' : ' Telegram’a bağlanınca fotoğraf hatırlatmayla gelir.') : ''}</p>
      <input type="file" accept="image/*" data-file hidden>
    </div>`;
  }
  async function paintThumb() {
    const img = $('[data-thumb]', sh.body);
    if (!img || !per.photo) return;
    if (thumb.id !== per.photo) {
      if (thumb.url) URL.revokeObjectURL(thumb.url);
      const thumbId = per.photo,
        blob = await getPhoto(thumbId);
      if (sh.closed || thumbId !== per.photo || !img.isConnected) return;
      thumb = { id: per.photo, url: blob ? URL.createObjectURL(blob) : '' };
    }
    if (thumb.url) img.src = thumb.url;
    else img.closest('.ph-thumb')?.classList.add('missing');
  }
  function nextReminders() {
    const { item } = live(),
      at = Date.now(),
      next = nextBill(item, at);
    if (!next) return '<span>Planlanmış hatırlatma yok.</span>';
    const key = next.key,
      { start, end } = billSpan(item, key),
      z = snoozeOf(item, key);
    const days = cycleDays(item, key).filter((x) => localTime(x, d.time) > Math.max(at, z?.until || 0));
    const inside = days.filter((x) => x >= start && x <= end);
    const parts = [
      ...days.filter((x) => x < start).map((x) => short(x)),
      ...(inside.length > 1
        ? [spanText(inside[0], inside.at(-1)) + ' her gün']
        : inside.map((x) => short(x))),
      ...days.filter((x) => x > end).map((x) => short(x)),
    ];
    return `<b>${periodName(key)} Dönemi · ${spanText(start, end)}</b><span>${z?.until > at ? 'Ertelendi · ' + whenText(z.until) + '<br>' : ''}${parts.length ? parts.join(' · ') + ' · saat ' + d.time : ''}</span>`;
  }
  // Aralık bir sonraki ayda bitebilir (28 → 5): ikinci bölüm o ayın günleridir.
  function dayGrid() {
    const { from, to } = d,
      wrap = to < from;
    const grid = (count, cls, next) =>
      `<div class="bd-grid">${Array.from(
        { length: count },
        (_, i) =>
          `<button type="button" class="bd ${cls(i + 1)
            .filter(Boolean)
            .join(
              ' ',
            )}" data-day="${i + 1}"${next ? ` data-next aria-label="Sonraki ayın ${i + 1}'${daySuffix(i + 1)}"${i + 1 >= from ? ' disabled' : ''}` : ''}>${i + 1}</button>`,
      ).join('')}</div>`;
    const first = grid(31, (n) => [
      n >= from && (wrap || n <= to) && 'in-range',
      n === from && 'edge start',
      n === to && !wrap && 'edge end',
      n === anchor && 'anchor',
    ]);
    if (!range)
      return `${first}<p class="pk-note">Faturanın günü. 31 seçersen kısa aylarda ayın son günü olur.</p>`;
    const second = grid(
      wrap ? Math.max(14, Math.ceil(to / 7) * 7) : 14,
      (n) => [wrap && n <= to && 'in-range', wrap && n === to && 'edge end'],
      true,
    );
    return `<div class="bd-h">Ayın Günleri</div>${first}<div class="bd-h">Bir Sonraki Ayın Günleri</div>${second}
      <p class="pk-note">${anchor ? `Başlangıç ayın ${anchor}'${daySuffix(anchor)}. Şimdi bitiş gününe dokun. Sonraki aya geçiyorsa alttakilerden seç.` : `<b>${esc(billText(d))}.</b> Değiştirmek için önce ilk güne, sonra son güne dokun.`}</p>`;
  }
  function dayChips(key, presets) {
    const list = d[key],
      all = [...new Set([...presets, ...list])].sort((a, b) => a - b);
    return `<div class="picker-row">${all.map((n) => `<button type="button" class="chip ${list.includes(n) ? 'on' : ''}" data-list="${key}" data-n="${n}">${n} gün</button>`).join('')}<button type="button" class="chip ${list.length ? '' : 'on'}" data-list="${key}" data-n="0">Yok</button></div>
      <div class="rem-custom"><span class="rc-l">Özel</span><button type="button" class="rc-b" data-step="-1" aria-label="Azalt">${icon('minus')}</button><input type="number" inputmode="numeric" min="1" max="3650" value="10" data-dn aria-label="Gün"><button type="button" class="rc-b" data-step="1" aria-label="Artır">${icon('plus')}</button><span class="rc-l">gün</span><button type="button" class="rc-add" data-add="${key}">Ekle</button></div>`;
  }
  const liveSpan = () => {
    const { start, end } = billSpan(d, cycleOf());
    return spanText(start, end);
  };
  const body = () => `<div class="form">
    <div class="ed-head">${tile(type, 'lg')}<input class="title-input" maxlength="64" value="${esc(d.title)}" data-f="title" aria-label="Fatura Adı" enterkeyhint="done"></div>
    ${same ? `<p class="section-f same-f">Zaten ${same} ${esc(BILL_TYPES[d.type].label)} kaydın var. Ayırt etmek için ${sameHint(d.type)} gibi bir ad seçebilirsin.</p>` : ''}
    ${perHTML()}
    ${period ? `<button type="button" class="big-btn ${period.status !== 'pending' ? 'soft' : ''}" data-x="paid">${icon(period.status !== 'pending' ? 'undo' : 'check')}${esc(liveSpan())} · ${period.status !== 'pending' ? 'Geri Al' : paidWord(period.bill)}</button>` : ''}
    <div class="section-h">Ödeme Günleri</div>
    <div class="group pad">
      <div class="seg bill-kind" style="--i:${range ? 0 : 1};--n:2"><button type="button" data-x="range" aria-pressed="${range}">Tarih Aralığı</button><button type="button" data-x="single" aria-pressed="${!range}">Net Gün</button></div>
      ${dayGrid()}
      ${intervalHTML(d.interval, 'ayda')}
    </div>
 <div class="group">
 ${toggle('fixed', 'repeat', 'Sabit Tutar', fixed ? 'Bu tutar yeni dönemlerde de görünür. Ödeme için onayın gerekir.' : 'Yeni dönemde tutar boş açılır. Son ödeme yalnızca ipucu olarak görünür.', fixed)}
 ${toggle('auto', 'sub', 'Otomatik Çekim', 'Çekim günü geçtiğinde gecikmiş sayılmaz.', d.auto)}
 ${type === 'kart' ? '<div class="cell"><span class="cell-ic soft">' + icon('card') + '</span><span class="cell-label">Kredi Kartı Ekstresi<small>Alışverişlerin iki kez sayılmaması için ödeme yalnızca fatura geçmişinde görünür.</small></span></div>' : toggle('track', 'card', 'Harcamalara Ekle', d.track ? 'Tutarı girip ödemeyi onayladığında ' + esc(label(model().prefs, base.category || 'diger')) + ' kategorisine eklenir.' : 'Yeni ödemeler yalnızca fatura geçmişinde görünür.', d.track)}
 ${toggle('tgPhoto', 'camera', 'Fotoğrafı Telegram’da Gönder', 'Eklediğin fotoğraf o dönemin hatırlatmasında görünür.', d.tgPhoto)}
 <div class="field">${fieldName('clock', 'Hatırlatma Saati')}${picker(d.time, 'time')}</div></div>
    <div class="section-h">Ödeme Döneminden Önce</div>
    <div class="group pad">${dayChips('before', BEFORE)}</div>
    <div class="section-h">${d.auto ? 'Çekim Onaylanmazsa' : 'Son Ödeme Gününden Sonra'}</div>
    <div class="group pad">${dayChips('after', AFTER)}</div>
    <div class="bill-next">${icon('bell')}<div>${nextReminders()}</div></div>
    ${
      saved
        ? `<div class="group">
      ${period?.status === 'pending' ? `<button type="button" class="cell" data-x="skip"><span class="cell-ic gray">${icon('skip')}</span><span class="cell-label">Bu Dönem Fatura Yok</span></button>` : ''}
      <button type="button" class="cell danger" data-x="delete">Faturayı Sil</button></div>`
        : ''
    }
  </div>`;

  const sh = sheet({
    cls: 'bill-sheet',
    title: saved ? 'Fatura' : 'Yeni Fatura',
    right: saved ? 'Bitti' : 'Ekle',
    body: body(),
    onRight: () => commit(),
    onClose: () => {
      if (!stored) for (const pid of per.added) dropPhoto(pid);
      setTimeout(() => {
        if (thumb.url) URL.revokeObjectURL(thumb.url);
      }, 400);
    },
  });
  const read = () => {
    d.title = $('[data-f=title]', sh.body).value;
    const a = $('[data-f=amount]', sh.body);
    if (a) per.amount = a.value;
  };
  paintThumb();
  const rerender = () => {
    read();
    const y = sh.body.scrollTop;
    sh.body.innerHTML = body();
    sh.body.scrollTop = y;
    paintThumb();
  };
  function setDays(from, to) {
    d.from = from;
    d.to = to;
    if (!ownDays) {
      const days = newBill(type, from, to, d.auto);
      d.before = days.before;
      d.after = days.after;
    }
  }
  sh.body.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || sh.busy) return;
    if (b.dataset.switch) {
      const k = b.dataset.switch;
      if (k === 'fixed') {
        fixed = !fixed;
        haptic();
        return rerender();
      }
      d[k] = !d[k];
      if (k === 'auto') setDays(d.from, d.to);
      haptic();
      return rerender();
    }
    if (b.dataset.day) {
      const n = +b.dataset.day;
      if (!range) setDays(n, n);
      else if ('next' in b.dataset) {
        setDays(anchor ?? d.from, n);
        anchor = null;
      } else if (anchor === null) {
        anchor = n;
        setDays(n, n);
      } else {
        setDays(anchor, n);
        range = anchor !== n;
        anchor = null;
      }
      haptic();
      return rerender();
    }
    if (b.dataset.list) {
      const key = b.dataset.list,
        n = +b.dataset.n,
        cur = d[key];
      d[key] = !n
        ? []
        : cur.includes(n)
          ? cur.filter((x) => x !== n)
          : [...cur, n].sort((x, y) => x - y);
      ownDays = true;
      haptic();
      return rerender();
    }
    if (b.dataset.step) {
      stepInput($('[data-dn]', b.closest('.rem-custom')), +b.dataset.step);
      return;
    }
    if (b.dataset.add) {
      const n = parseInt($('[data-dn]', b.closest('.rem-custom')).value, 10);
      if (!(n >= 1 && n <= 3650)) {
        toast('Geçerli bir gün sayısı yaz.');
        return;
      }
      d[b.dataset.add] = [...new Set([...d[b.dataset.add], n])].sort((x, y) => x - y);
      ownDays = true;
      haptic('success');
      return rerender();
    }
    if (b.dataset.int) {
      d.interval = intervalOf($('[data-intv]', sh.body).value, b.dataset.int);
      haptic();
      return rerender();
    }
    const x = b.dataset.x;
    if (x === 'ph-pick') {
      $('[data-file]', sh.body)?.click();
      return;
    }
    if (x === 'ph-view') {
      if (thumb.url) viewPhoto(thumb.url);
      return;
    }
    if (x === 'ph-del') {
      per.photo = '';
      haptic();
      return rerender();
    }
    if (x === 'ph-crop') {
      const fresh = per.src?.id === per.photo;
      const source = fresh ? per.src.blob : await getPhoto(per.photo);
      if (!source) {
        toast('Bu fotoğraf bu telefonda yok.');
        return;
      }
      try {
        const res = await editPhoto(source, fresh ? per.src.state : null);
        if (res) {
          await keepPhoto(res, source);
          rerender();
        }
      } catch (err) {
        toast(err.message || 'Fotoğraf kırpılamadı.');
      }
      return;
    }
    if (x === 'range') {
      if (range) return;
      range = true;
      anchor = d.from;
      haptic();
      return rerender();
    }
    if (x === 'single') {
      range = false;
      anchor = null;
      setDays(d.from, d.from);
      haptic();
      return rerender();
    }
    if (x === 'paid') return commit(period.status === 'pending' ? 'done' : null);
    if (x === 'skip') return commit('skip');
    if (x === 'delete') {
      if (
        !(await confirmDanger(
          '“' + saved.title + '” bütün dönemleriyle silinsin mi? Önceki harcamalar korunacak.',
          'Faturayı Sil',
        ))
      )
        return;
      const before = find(id);
      if (!before) return;
      try {
        await save('bill-remove', { id, rev: saved.rev });
        sh.close();
        toast('Fatura silindi.', {
          label: 'Geri Al',
          run: async () => {
            try {
              await save('bill', { ...before, rev: '' });
            } catch (e) {
              toast(e.message);
            }
          },
        });
      } catch (e) {
        toast(e.message);
      }
    }
  });
  sh.body.addEventListener('change', async (e) => {
    if (e.target.dataset.picker === 'time') {
      d.time = e.target.value;
      return rerender();
    }
    if (e.target.dataset.intv !== undefined) {
      d.interval = intervalOf(e.target.value);
      e.target.value = String(d.interval);
      $('.bill-next div', sh.body).innerHTML = nextReminders();
    }
    if (e.target.dataset.file !== undefined) {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const res = await editPhoto(file);
        if (!res) return;
        await keepPhoto(res, file);
        rerender();
      } catch (err) {
        toast(err.message || 'Fotoğraf eklenemedi.');
      }
    }
  });
  async function commit(status = undefined) {
    if (sh.busy) return;
    read();
    if (!d.title.trim()) return toast('Fatura adı boş olamaz.');
    if (range && anchor !== null) return toast('Aralığın son gününe de dokun.');
    const cents = parseMoney(per.amount);
    if (per.amount.trim() && (!cents || cents >= 1e10))
      return toast('Tutarı kontrol et. Örneğin 452,30 yazabilirsin.');
    sh.busy = true;
    sh.setRight(true);
    try {
      const current = id && find(id);
      if (id && (!current || current.rev !== saved.rev))
        throw Error('Fatura başka bir yerde değişti. Kapatıp yeniden aç.');
      const { item, key } = live(current);
      const patch = {};
      if (fixed && !cents) throw Error('Sabit tutar için ödeme tutarını gir.');
      if (fixed) {
        item.fixedCents = cents;
        item.fixedFrom =
          saved?.fixedCents === cents
            ? monthAt(saved.fixedFrom, monthsBetween(saved.first, item.first))
            : key;
      } else {
        delete item.fixedCents;
        delete item.fixedFrom;
      }
      if (cents !== (ex0.cents || null) && (cents !== (originalCents || null) || !fixed))
        patch.cents = cents;
      if (per.photo !== per.first) patch.photo = per.photo || null;
      if (status !== undefined) Object.assign(patch, paidPatch(status));
      const ops = [];
      if (!saved) {
        item.periods = Object.keys(patch).length ? { [key]: patch } : {};
        ops.push(['bill', item]);
      } else {
        if (!isCycle(item, monthAt(origin || key0, monthsBetween(saved.first, item.first))))
          throw Error('Bu sıklık seçtiğin dönemi kapsamıyor. İlk dönemden düzenle.');
        if (
          [
            'title',
            'time',
            'from',
            'to',
            'interval',
            'before',
            'after',
            'fixedCents',
            'fixedFrom',
            'auto',
            'track',
            'tgPhoto',
          ].some((k) => JSON.stringify(item[k]) !== JSON.stringify(saved[k]))
        ) {
          const { periods, ...config } = item;
          ops.push(['bill', { ...config, today: t }]);
        }
        if (Object.keys(patch).length) ops.push(['period', { id, key, patch }]);
      }
      if (ops.length) await saveBatch(ops);
      stored = true;
      for (const pid of [per.first, ...per.added]) if (pid && pid !== per.photo) dropPhoto(pid);
      haptic('success');
      sh.close();
      onSaved?.(item);
      const p = find(item.id)?.periods[key];
      if (!saved) toast('Eklendi · ' + billText(item));
      else if (status === 'done' && !p?.cents) return askAmount(id, key);
      else if (status === 'done' || status === 'skip')
        toast(
          status === 'skip'
            ? 'Bu dönem atlandı.'
            : p?.entry
              ? 'Ödeme harcamalara eklendi.'
              : 'Ödeme kaydedildi.',
          { label: 'Geri Al', run: () => setPaid(id, key, null) },
        );
      else if (status === null) toast('Geri alındı.');
      else if (ops.length) toast('Fatura güncellendi.');
    } catch (e) {
      toast(e.message);
      sh.setRight(false);
    } finally {
      sh.busy = false;
    }
  }
  return sh;
}
