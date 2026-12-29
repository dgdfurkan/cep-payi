import { $, $$, sheet, esc, toast, haptic, confirmDanger, copyText } from './ui.js';
import { logos, logoUrl, keepLogos, refreshLogo, retryMissingLogos } from './logos.js';
import { chooseAsset, assetTitle, assetMark } from './assetpicker.js';
import { openTrade } from './tradeform.js';
import { icon } from './icons.js';
import {
  compareFrom,
  comparePosition,
  compareTotals,
  windows,
  localPrices,
  recordSamples,
} from './comparison.js';
import { model, marketQuotes, marketReference, save, onRecord } from './store.js';
import { choice, fieldName } from './controls.js';
import { now, UID, short, money, learningKey, label } from './domain.js';
import {
  assetKey,
  cryptoMarket,
  quoteUnit,
  exchangeFor,
  withRates,
  assetName,
  marketIcons,
  markets,
  decimal,
  tradeKey,
  positions,
  positionSorts,
  orderPositions,
  totals,
  importRows,
  unit,
} from './invest.js';
import { openInvestmentPlans } from './investplans.js';
import { allocationView, miniRing } from './allocation.js';
import { isStock } from './returns.js';
import { showHistory } from './returnsview.js';
const num = (n, places = 6) => n.toLocaleString('tr-TR', { maximumFractionDigits: places });
const pct = (n) => (n == null ? '' : (n > 0 ? '+' : n < 0 ? '−' : '') + '%' + num(Math.abs(n), 2));
const sign = (n) => (n > 0 ? '+' : '') + money(n);
const tone = (n) => (n === null || n === 0 ? '' : n < 0 ? 'iv-down' : 'iv-up');
const face = (n, t) => num(n, 8) + ' ' + quoteUnit(t.market);
const display = (n) =>
  n === undefined ? '' : n.toLocaleString('tr-TR', { maximumFractionDigits: 8, useGrouping: false });
const timestamp = (at, daily = false) => short(now(at).date, true) + (daily ? '' : ' · ' + now(at).time);
const caption = (q) => esc(q.source) + ' · ' + timestamp(q.at, q.daily || q.source.includes('Günlük'));
const trades = () => model().investments || [];
const tool = (act, glyph, name) =>
  `<button data-iv="${act}" class="iv-tool" aria-label="${name}">${icon(glyph)}</button>`;
const line = (l, r, c = '') =>
  `<div class="iv-line"><span>${l}</span><strong class="${c}">${r}</strong></div>`;
const cacheName = 'cep-payi-prices-v1';
let quotes = {},
  updated = 0,
  requested = '',
  loading = false;
const failedPrices = new Set();
const pending = new Map();
const priceFailed = (rows) => withRates(rows).some((a) => failedPrices.has(assetKey(a)));
try {
  quotes = JSON.parse(localStorage.getItem(cacheName)) || {};
} catch {}
function cache(prices) {
  for (const key of Object.keys(prices)) {
    pending.delete(key);
    failedPrices.delete(key);
  }
  recordSamples(quotes);
  recordSamples(prices);
  Object.assign(quotes, prices);
  try {
    localStorage.setItem(cacheName, JSON.stringify(quotes));
  } catch {}
}
const holdings = () => positions(trades(), quotes);
const emit = () => window.dispatchEvent(new Event('quotes'));
async function queryPrices(assets, refresh) {
  const ticket = { refresh };
  const changes = new Map();
  const queue = assets.filter((asset) => refresh || !pending.get(assetKey(asset))?.refresh);
  for (const asset of queue) pending.set(assetKey(asset), ticket);
  while (queue.length) {
    const batch = queue.splice(0, 12);
    let data;
    try {
      data = (await marketQuotes(batch, undefined, refresh)).prices;
    } catch {}
    const next = {};
    for (const asset of batch) {
      const key = assetKey(asset);
      // Daha sonra başlatılan yenilemeyi veya elle girilen bir fiyatı ezme.
      if (pending.get(key) !== ticket) continue;
      pending.delete(key);
      const q = data?.[key],
        old = quotes[key];
      if (
        !Number.isFinite(q?.price) ||
        q.price <= 0 ||
        !Number.isSafeInteger(q.at) ||
        q.at <= 0 ||
        typeof q.source !== 'string' ||
        (old && old.source !== 'Elle girildi' && q.at < old.at)
      ) {
        failedPrices.add(key);
        changes.set(key, old ? 'kept' : 'missing');
        continue;
      }
      next[key] = q;
      changes.set(key, old?.price === q.price && old?.ask === q.ask ? 'same' : 'changed');
    }
    if (Object.keys(next).length) cache(next);
  }
  return changes;
}
export async function refreshPortfolio() {
  const rows = holdings();
  keepLogos(rows);
  const assets = withRates(rows.filter((r) => r.quantity));
  if (!assets.length || loading) return;
  const key = assets.map(assetKey).sort().join(',');
  if (key === requested && Date.now() - updated < 120000) return;
  requested = key;
  loading = true;
  queueMicrotask(emit);
  try {
    await queryPrices(assets, false);
  } finally {
    loading = false;
    updated = Date.now();
    emit();
  }
}
function refreshButton(state, label) {
  return `<button type="button" data-iv="refresh" class="iv-tool" aria-label="${label}" aria-busy="${!!state?.busy}" ${state?.busy ? 'disabled' : ''}>${icon('again')}</button>`;
}
function refreshNotice(state) {
  if (!state) return '';
  const time = state.time ? `<time aria-label="Son Kontrol · ${state.time}">${state.time}</time>` : '';
  return `<div class="iv-refresh-note ${state.warn ? 'warn' : ''}" role="status" aria-live="polite">
    ${icon(state.busy ? 'clock' : state.warn ? 'info' : 'check')}<span>${esc(state.text)}</span>${time}</div>`;
}
function priceResult(changes, row) {
  if (!row) {
    const results = [...changes.values()];
    const missed = results.filter((x) => ['kept', 'missing'].includes(x)).length;
    if (missed)
      return {
        warn: true,
        text: missed === results.length ? 'Fiyatlar alınamadı.' : 'Bazı fiyatlar alınamadı.',
      };
    return {
      warn: false,
      text: results.includes('changed') ? 'Fiyatlar güncellendi.' : 'Fiyatlar değişmedi.',
    };
  }
  const fx = exchangeFor(row.market);
  const rate = fx && changes.get(assetKey(fx));
  const price = changes.get(row.key);
  const warn = ['kept', 'missing'].includes(price) || ['kept', 'missing'].includes(rate);
  if (price === 'kept' && rate === 'kept') return { warn: true, text: 'Son fiyat ve kur kullanılıyor.' };
  if (price === 'missing' && rate === 'missing') return { warn: true, text: 'Fiyat ve kur alınamadı.' };
  const notes = {
    kept: 'Son fiyat kullanılıyor.',
    missing: 'Fiyat alınamadı.',
    changed: 'Fiyat güncellendi.',
    same: 'Fiyat değişmedi.',
  };
  const rateNote = {
    kept: 'Son kur kullanılıyor.',
    missing: 'Kur alınamadı.',
    changed: 'Kur güncellendi.',
  };
  return {
    warn,
    text: [notes[price] || 'Fiyat kontrol edildi.', rateNote[rate]].filter(Boolean).join(' '),
  };
}
function bars(rows) {
  const data = rows.filter((r) => r.gain != null && r.quantity);
  const max = Math.max(...data.map((r) => Math.abs(r.gain)), 1);
  return `<div class="iv-bars">${data.map((r) => `<button data-asset="${r.key}" class="${tone(r.gain)}">${assetMark(r)}<span>${assetName(r)}${cryptoMarket(r.market) ? `<small>${markets[r.market]}</small>` : ''}</span><i><b style="width:${(Math.abs(r.gain) / max) * 50}%"></b></i><strong>${sign(r.gain)}<small>${pct(r.pct)}</small></strong></button>`).join('')}</div>`;
}
export function portfolioCard() {
  const rows = holdings().filter((r) => r.quantity),
    t = totals(rows);
  return `<button class="iv-card" data-act="portfolio"><span><small>${icon('invest')}Finans · Portföyüm ${icon('chevR')}</small>
 <strong>${t.priced ? money(t.value) : rows.length ? money(t.allCost) : 'Yatırımlarım'}</strong>
 <span>${t.priced ? sign(t.gain) + ' · ' + pct(t.pct) + (t.missing ? ' · Kısmi' : '') : rows.length ? 'Toplam Maliyet · ' + (loading ? 'Güncelleniyor' : 'Fiyat Bekleniyor') : trades().length ? 'İşlem Geçmişini Gör' : 'Hisse, kripto para, altın veya döviz ekle'}</span>
 </span>${miniRing(rows)}</button>`;
}
function lastStamp(rows) {
  const times = rows
    .flatMap((r) => [r.q, r.fx])
    .filter(Boolean)
    .map((q) => q.at);
  if (!times.length) return '';
  return 'En Eski Fiyat · ' + timestamp(Math.min(...times));
}
const viewKey = 'cep-payi-portfolio-window';
function savedView() {
  try {
    const period = localStorage.getItem(viewKey);
    if (Object.hasOwn(windows, period)) return period;
  } catch {}
  return 'cost';
}
function windowStrip(period) {
  return `<div class="iv-switch iv-windows" role="group" aria-label="Varlıkların Getiri Dönemi">${Object.entries(
    windows,
  )
    .map(
      ([id, name]) =>
        `<button type="button" data-window="${id}" aria-label="${name}" aria-pressed="${period === id}">${id === 'cost' ? 'Maliyet' : name.replace('Son ', '')}</button>`,
    )
    .join('')}</div>`;
}
function comparisonDetails(total, from, waiting) {
  if (waiting) return '<p class="iv-period-wait" role="status">Geçmiş fiyatlar alınıyor…</p>';
  const { missing, known, daily, local, first, gain, pct: change, base, value } = total;
  return `${known ? `<span class="iv-return ${tone(gain)}">${sign(gain)} <b>${pct(change)}</b></span>` : ''}
  <div class="iv-nums"><span>Karşılaştırma Tutarı<b>${known ? money(base) : 'Veri Yok'}</b></span><span>Güncel Karşılığı<b>${known ? money(value) : 'Veri Yok'}</b></span></div>
  <p class="iv-compare-info">Başlangıç · ${timestamp(from)}${first && from - first > 600000 ? '<br>En Eski Referans · ' + timestamp(first) : ''}
  ${daily ? '<br>Günlük veriler için dönem başından önceki son kapanış kullanıldı.' : ''}
  ${local ? '<br>Bazı başlangıç fiyatları bu cihazda saklanan verilerden alındı.' : ''}</p>
  ${missing ? `<p class="iv-alert">${missing} varlık için karşılaştırma verisi eksik. ${known ? 'Değişim yalnızca ' + known + ' varlık üzerinden hesaplandı.' : 'Dönem değişimi hesaplanamadı.'}</p>` : ''}`;
}
// Dönemler hızla değiştirilse bile geç gelen yanıt yalnızca kendi önbelleğini günceller.
function referenceLoader(paint) {
  const saved = new Map();
  let active;
  return (period, all) => {
    if (period === 'cost') {
      active = null;
      return {};
    }
    const assets = withRates(all.filter((r) => r.quantity));
    const key = assets.map(assetKey).sort().join('|');
    const hit = saved.get(period);
    if (hit?.key === key && Date.now() - hit.updated < 120000) {
      active = hit;
      return hit;
    }
    const from = compareFrom(period);
    const entry = {
      key,
      updated: Date.now(),
      from,
      prices: localPrices(assets, from),
      busy: assets.length > 0,
    };
    saved.set(period, entry);
    active = entry;
    if (entry.busy) {
      const run = async () => {
        while (assets.length) {
          const batch = assets.splice(0, 12);
          try {
            const { prices } = await marketReference(batch, from);
            for (const [id, q] of Object.entries(prices)) {
              if (!entry.prices[id] || q.at > entry.prices[id].at) entry.prices[id] = q;
            }
          } catch {}
        }
      };
      Promise.all([run(), run()]).finally(() => {
        entry.busy = false;
        if (active === entry) paint();
      });
    }
    return entry;
  };
}
const sortingKey = 'cep-payi-portfolio-sort';
function savedOrder() {
  try {
    const pref = JSON.parse(localStorage.getItem(sortingKey));
    if (Object.hasOwn(positionSorts, pref?.field) && ['asc', 'desc'].includes(pref.direction))
      return pref;
  } catch {}
  return { field: 'value', direction: 'desc' };
}
function orderControls(count, order) {
  const asc = order.direction === 'asc';
  const next = asc ? 'azalan' : 'artan';
  const title = order.field === 'name' ? (asc ? 'A’dan Z’ye' : 'Z’den A’ya') : asc ? 'Artan' : 'Azalan';
  return `<div class="iv-top iv-sorting"><h3>Varlıklar · ${count}</h3><div class="iv-order">
    ${choice('assetSort', 'Sıralama Ölçütü', positionSorts, order.field, { compact: true, icons: { value: 'wallet', gain: 'plotline', pct: 'invest', name: 'tag' } })}
    <button type="button" data-iv="direction" data-direction="${order.direction}" aria-label="Sıralama Yönü · ${title}. ${order.field === 'name' ? (asc ? 'Z’den A’ya' : 'A’dan Z’ye') + ' sırala' : next + ' sıraya geç'}">${icon(asc ? 'sortAsc' : 'sortDesc')}${title}</button>
   </div></div>`;
}
export function portfolio(main, exit) {
  const previousScroll = main.scrollTop;
  let key = '',
    portfolioScroll = 0;
  const pageId = UID();
  const historyPrefs = { period: 'all', unit: 'gain' };
  let breakdown = 'auto';
  const refreshes = new Map();
  const push = () => history.pushState({ finance: pageId, key }, '');
  const back = () => history.back();
  const add = () => tradeEditor(null, key ? holdings().find((r) => r.key === key) : null);
  const pop = (event) => {
    if (event.state?.finance !== pageId) {
      dispose();
      exit(previousScroll);
      return;
    }
    key = event.state.key;
    paint();
    main.scrollTop = key ? 0 : portfolioScroll;
  };
  main.innerHTML = `<header class="appbar finance-bar"><button class="round" data-fin-back aria-label="Geri">${icon('chevL')}</button><h1>Finans</h1><button class="round" data-fin-add aria-label="Yatırım Ekle">${icon('plus')}</button></header><div class="finance-page"></div>`;
  main.scrollTop = 0;
  const sh = { body: $('.finance-page', main), closed: false };
  $('[data-fin-back]', main).onclick = back;
  $('[data-fin-add]', main).onclick = add;
  push();
  window.addEventListener('popstate', pop);
  let past = referenceLoader(paint);
  let period = savedView();
  function switchPeriod(next) {
    if (!Object.hasOwn(windows, next) || next === period) return;
    period = next;
    try {
      localStorage.setItem(viewKey, next);
    } catch {}
    haptic();
    paint();
  }
  let market = 'all',
    scope = 'all',
    order = savedOrder(),
    chart = 'gain',
    hidden = new Set(),
    stop = () => {};
  const interval = setInterval(() => {
    if (!document.hidden) refreshPortfolio();
  }, 125000);
  function dispose() {
    sh.closed = true;
    clearInterval(interval);
    stop();
    window.removeEventListener('quotes', paint);
    window.removeEventListener('popstate', pop);
  }
  async function renew() {
    const target = key;
    if (refreshes.get(target)?.busy) return;
    const records = holdings();
    const row = target ? records.find((r) => r.key === target) : null;
    const assets = withRates(row ? [row] : records.filter((r) => r.quantity));
    if (!assets.length) return toast('Yenilenecek açık pozisyon yok.');
    const hasLogo = row && !!logoUrl(row);
    const state = {
      busy: true,
      text: hasLogo
        ? 'Fiyat ve logo yenileniyor…'
        : row
          ? 'Fiyat yenileniyor…'
          : 'Fiyatlar yenileniyor…',
    };
    refreshes.set(target, state);
    haptic();
    if (!target) retryMissingLogos();
    past = referenceLoader(paint);
    if (!target) for (const [id, previous] of refreshes) if (id && !previous.busy) refreshes.delete(id);
    const logo = hasLogo ? refreshLogo(row).catch(() => 'missing') : null;
    paint();
    const changes = await queryPrices(assets, true);
    if (!row) updated = Date.now();
    const result = priceResult(changes, row);
    Object.assign(state, result);
    if (hasLogo) state.text += ' Logo kontrol ediliyor…';
    // Piyasa değerini göstermek için logonun yüklenmesini bekleme.
    emit();
    const status = await logo;
    const logoNote = {
      updated: 'Logo yenilendi.',
      kept: 'Kayıtlı logo korundu.',
      missing: 'Logo bulunamadı.',
    };
    state.text = [result.text, logoNote[status]].filter(Boolean).join(' ');
    state.warn = result.warn || status === 'kept' || status === 'missing';
    state.busy = false;
    state.time = new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' });
    if (!sh.closed && key === target) paint();
  }
  function updateOrder(field, direction) {
    order = { field, direction };
    try {
      localStorage.setItem(sortingKey, JSON.stringify(order));
    } catch {}
    paint();
  }
  function paint() {
    if (sh.closed) return;
    const all = holdings();
    const current = all.find((x) => x.key === key);
    if (key && !current) {
      back();
      return;
    }
    $('.finance-bar h1', main).textContent = current ? assetName(current) : 'Finans';
    const ref = past(period, all);
    if (current) {
      positionView(sh, current, refreshes.get(key), period, ref);
      if (isStock(current)) showHistory($('[data-history]', sh.body), [current], historyPrefs);
      logos(sh.body);
      return;
    }

    const compared = ref.from ? all.map((r) => comparePosition(r, ref.prices, ref.from)) : all;
    const rows = orderPositions(
      compared.filter(
        (r) =>
          !hidden.has(r.key) &&
          (market === 'all' || r.market === market) &&
          {
            all: true,
            closed: !r.quantity,
            open: !!r.quantity,
            profit: r.gain > 0,
            loss: r.gain < 0,
            missing: r.value === null || (!!ref.from && !ref.busy && r.quantity > 0 && r.base == null),
          }[scope],
      ),
      order.field,
      order.direction,
    );
    const t = totals(rows);
    const hasStocks = rows.some(isStock);
    const view = chart === 'history' && !hasStocks ? 'gain' : chart;
    const showPast = hasStocks && (view === 'history' || rows.every((r) => !r.quantity));
    const filtered = market !== 'all' || scope !== 'all' || hidden.size;
    const kinds = { all: 'Tümü', ...markets },
      status = {
        open: 'Açık',
        all: 'Tüm Kayıtlar',
        profit: 'Artıda',
        loss: 'Ekside',
        missing: ref.from ? 'Verisi Eksik' : 'Fiyatı Eksik',
        closed: 'Kapananlar',
      };
    const alert = t.missing
      ? `<p class="iv-alert">${t.missing} varlığın fiyatı veya kuru eksik. Bu varlıkların ${money(t.allCost - t.cost)} tutarındaki maliyeti getiri hesabına katılmadı.</p>`
      : '';
    sh.body.innerHTML = `<div class="form iv-main">
   <div class="iv-top"><h3>Portföyüm</h3>${tool('sessions', 'bell', 'Yatırım Raporları')}${tool('import', 'download', 'Yatırımları İçe Aktar')}${all.some((r) => r.quantity) ? refreshButton(refreshes.get(''), 'Fiyatları Yenile') : ''}</div>
   ${refreshNotice(refreshes.get(''))}
   ${
     all.length
       ? `<div class="iv-filters">${choice('market', 'Piyasa', kinds, market, { compact: true, icons: marketIcons })}${choice('scope', 'Durum', status, scope, { compact: true })}<button data-iv="filter" class="iv-filter" aria-label="Varlıkları Filtrele">${icon('sliders')}${hidden.size || ''}</button></div>
   <section class="iv-hero">
    <div class="iv-headline"><small>${t.missing ? 'Fiyatı Bulunan Varlıklar' : filtered ? 'Seçili Varlıkların Değeri' : 'Portföy Değeri'}</small>
    ${choice('comparison', 'Getiri Dönemi', windows, period, { compact: true, icons: { cost: 'wallet', day: 'clock', week: 'calendarRange', month: 'cal' } })}</div>
    <strong>${t.priced ? money(t.value) : t.missing ? 'Fiyat Bekleniyor' : money(0)}</strong>
    ${
      ref.from
        ? comparisonDetails(compareTotals(rows), ref.from, ref.busy)
        : `${t.priced ? `<span title="Alış Maliyetine Göre Getiri" class="iv-return ${tone(t.gain)}">${sign(t.gain)} <b>${pct(t.pct)}</b></span>` : ''}
    <div class="iv-nums"><span>${t.missing ? 'Hesaba Katılan Maliyet' : 'Açık Pozisyon Maliyeti'}<b>${money(t.cost)}</b></span><span>Satış Sonucu<b class="${tone(t.realized)}">${sign(t.realized)}</b></span></div>
    ${alert}`
    }
    ${
      t.priced
        ? `<div class="iv-tabs${hasStocks ? ' with-history' : ''}"><button data-iv="gain" aria-pressed="${view === 'gain'}">${icon('plotbar')}Getiri</button><button data-iv="share" aria-pressed="${view === 'share'}">${icon('plotring')}Dağılım</button>${hasStocks ? `<button data-iv="history" aria-pressed="${view === 'history'}">${icon('plotline')}Geçmiş</button>` : ''}</div>
    ${view === 'gain' ? bars(rows) : view === 'share' ? allocationView(rows, breakdown) : ''}`
        : hasStocks && !showPast
          ? `<button class="iv-retry" data-iv="history">${icon('plotline')}Hisse Geçmişini Göster</button>`
          : ''
    }
    ${showPast ? '<div class="iv-history" data-history></div>' : ''}
   </section>
   <p class="iv-stamp" role="status">${rows.some((x) => x.q?.referenceOnly || x.fx?.referenceOnly) ? 'Bazı kripto varlıklar diğer borsaların gösterge fiyatı veya kuruyla değerlendi. Kaynaklar varlık ayrıntılarında. ' : rows.some((x) => x.q?.indicative || x.fx?.indicative) ? 'Kripto para fiyatlarında ikincil kaynaklar kullanıldı. ' : ''}${loading ? 'Fiyatlar güncelleniyor…' : (priceFailed(rows) ? 'Bazı fiyatlar yenilenemedi. ' : '') + lastStamp(rows)}</p>
   ${orderControls(rows.length, order)}
   ${windowStrip(period)}
   <div class="iv-list">${rows.map((r) => `<button data-asset="${r.key}">${assetMark(r)}<span>${assetName(r)}<small>${r.quantity ? num(r.quantity, 8) + ' ' + unit(r) : 'Pozisyon Kapandı'}${cryptoMarket(r.market) ? ' · ' + markets[r.market] : ''}</small></span><span>${r.value == null ? 'Fiyat Bekleniyor' : money(r.value)}<small class="${tone(r.gain)}">${r.quantity ? (r.gain === null ? (ref.from ? (ref.busy ? 'Hesaplanıyor…' : r.reason) : 'Maliyet · ' + money(r.cost)) : sign(r.gain) + ' · ' + pct(r.pct)) : ref.from ? 'Dönem Dışı' : 'Satış · ' + sign(r.realized)}</small></span>${icon('chevR', 'chev')}</button>`).join('')}</div>
   ${!rows.length ? '<p>Bu seçime uyan varlık yok.</p>' : ''}
   ${filtered || !rows.length ? '<button class="pill-btn large" data-iv="reset">Tüm Varlıkları Göster</button>' : ''}
   <p>${ref.from ? 'Dönem değişimi elindeki miktara göre hesaplanır. Dönem başında elde olan paylar o saatte veya öncesinde bilinen son fiyatla, yeni alımlar ise komisyon dahil alış tutarıyla karşılaştırılır. Satılan paylar çıkarılır. Kur farkı hesaba katılır.' : 'Getiri oranı, elindeki varlıkların güncel değeri ile alış maliyeti arasındaki farkın maliyete oranıdır. Alış komisyonları ve kur farkları hesaba katılır. Satışların sonucu ayrıca gösterilir.'} Fiyatlar gecikmeli olabilir.</p>`
       : `<section class="iv-empty"><div>${miniRing([])}</div><h3>İlk Yatırımını Ekle</h3><p>Hisselerini, kripto paralarını, altınlarını ve dövizlerini maliyetleriyle takip et. Geçmiş işlemlerini tek seferde içe aktarabilirsin.</p></section>`
   }
   <button class="big-btn" data-iv="add">${icon('plus')}Yatırım Ekle</button>
   <button class="pill-btn large" data-iv="import">JSON ile İçe Aktar</button>
   <p>Yatırım işlemleri harcama limitini ve harcama raporlarını etkilemez.</p>
  </div>`;
    logos(sh.body);
    if (showPast) showHistory($('[data-history]', sh.body), rows, historyPrefs);
  }
  sh.body.onchange = (e) => {
    if (['market', 'scope'].includes(e.target.dataset.select)) breakdown = 'auto';
    if (e.target.dataset.select === 'comparison') return switchPeriod(e.target.value);
    if (e.target.dataset.select === 'market') market = e.target.value;
    if (e.target.dataset.select === 'scope') scope = e.target.value;
    if (e.target.dataset.select === 'assetSort') {
      const field = e.target.value;
      if (field === order.field) return;
      return updateOrder(
        field,
        field === 'name' ? 'asc' : order.field === 'name' ? 'desc' : order.direction,
      );
    }
    paint();
  };
  sh.body.onclick = (e) => {
    const b = e.target.closest('button,[data-breakdown],[data-asset]');
    if (!b) return;
    if (b.dataset.window) return switchPeriod(b.dataset.window);
    if (b.dataset.breakdown) {
      haptic();
      breakdown = b.dataset.breakdown;
      paint();
      return;
    }
    if (b.dataset.asset) {
      portfolioScroll = main.scrollTop;
      key = b.dataset.asset;
      push();
      paint();
      main.scrollTop = 0;
      return;
    }
    if (b.dataset.trade) return tradeEditor(trades().find((t) => t.id === b.dataset.trade));
    if (b.dataset.iv === 'manual') return manualQuote(holdings().find((r) => r.key === key));
    const a = b.dataset.iv;
    if (!a) return;
    if (a === 'direction') {
      haptic();
      updateOrder(order.field, order.direction === 'asc' ? 'desc' : 'asc');
      $('[data-iv=direction]', sh.body)?.focus({ preventScroll: true });
      return;
    }
    if (a === 'sessions') return sessionSettings();
    if (a === 'add') return add();
    if (a === 'import') return importTrades();
    if (a === 'refresh') return renew();
    if (a === 'filter')
      return filterList(holdings(), hidden, (items) => {
        breakdown = 'auto';
        hidden = items;
        paint();
      });
    if (a === 'reset') {
      breakdown = 'auto';
      hidden.clear();
      scope = 'all';
      market = 'all';
    }
    if (['gain', 'share', 'history'].includes(a)) chart = a;
    haptic();
    paint();
  };
  let previous = JSON.stringify(trades());
  stop = onRecord(() => {
    const next = JSON.stringify(trades());
    if (next !== previous) {
      previous = next;
      paint();
      refreshPortfolio();
    }
  });
  window.addEventListener('quotes', paint);
  paint();
  refreshPortfolio();
  return {
    add,
    close() {
      dispose();
      if (history.state?.finance === pageId) history.go(key ? -2 : -1);
    },
  };
}
function filterList(rows, hidden, done) {
  const sh = sheet({
    title: 'Varlıkları Filtrele',
    right: 'Uygula',
    full: false,
    onRight: () => {
      done(new Set($$('[data-key][aria-checked=false]', sh.body).map((b) => b.dataset.key)));
      sh.close();
    },
    body: `<div class="form"><p>Seçtiğin varlıklar toplamda, grafikte ve listede birlikte gösterilir.</p><div class="fields">${rows.map((r) => `<button class="field" role="switch" data-key="${r.key}" aria-checked="${!hidden.has(r.key)}">${assetMark(r)}${assetName(r)}${cryptoMarket(r.market) ? ' · ' + markets[r.market] : ''}<i class="switch"></i></button>`).join('')}</div></div>`,
  });
  logos(sh.body);
  toggles(sh);
}
function toggles(sh) {
  for (const b of $$('[role=switch]', sh.body))
    b.onclick = () => {
      haptic();
      b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true');
    };
}

function positionView(sh, r, state, period, ref) {
  const q = r.q;
  const result = r.quantity && ref.from ? comparePosition(r, ref.prices, ref.from) : null;
  const base = result?.stamp && ref.prices[r.key];
  sh.body.innerHTML = `<div class="form iv-main">
    <div class="iv-top">${assetMark(r)}<h3>${esc(assetTitle(r) || assetName(r))}<small>${markets[r.market]} · ${quoteUnit(r.market)}</small></h3>${refreshButton(state, logoUrl(r) ? 'Fiyatı ve Logoyu Yenile' : 'Fiyatı Yenile')}</div>
    ${refreshNotice(state)}
    <section class="iv-hero"><small>${num(r.quantity, 8)} ${unit(r)}</small><strong>${r.value == null ? 'Fiyat Bekleniyor' : money(r.value)}</strong>
    ${
      result
        ? `<small>${windows[period]}</small>${comparisonDetails(compareTotals([result]), ref.from, ref.busy)}
      ${r.value != null ? line('Maliyete Göre Getiri', sign(r.gain) + ' · ' + pct(r.pct), tone(r.gain)) : ''}`
        : r.quantity && r.value != null
          ? `<span title="Alış Maliyetine Göre Getiri" class="iv-return ${tone(r.gain)}">${sign(r.gain)} <b>${pct(r.pct)}</b></span>`
          : ''
    }
    ${r.quantity ? line('Toplam Maliyet', money(r.cost)) + line('Ortalama Birim Maliyeti', face(r.avg, r)) + (exchangeFor(r.market) ? line('TL Bazında Ortalama', num(r.avgTL, 8) + ' TL') : '') : ''}
    ${line('Satış Sonucu', sign(r.realized), tone(r.realized))}
    </section>
    ${isStock(r) ? '<section class="iv-history" data-history></section>' : ''}
    ${
      r.quantity
        ? `<section class="iv-quote">
     ${line(q?.ask ? 'Piyasa Alışı' : 'Son Fiyat', q ? face(q.price, r) : 'Alınamadı')}
     ${base ? line('Başlangıç Fiyatı', face(base, r)) + '<p>' + (base.local ? 'Cihaz Kaydı · ' + timestamp(base.at) : caption(base)) + '</p>' : ''}
     ${q?.ask ? line('Piyasa Satışı', face(q.ask, r)) : ''}
     ${q ? `<p>${caption(q)}</p>` : ''}
     ${exchangeFor(r.market) ? line(quoteUnit(r.market) + '/TL', r.fx ? num(r.fx.price) : 'Alınamadı') + (r.fx ? `<p>${caption(r.fx)}</p>` : '') + (q ? line(quoteUnit(r.market) + ' Bazında Getiri', pct((q.price / r.avg - 1) * 100)) : '') : ''}
     <p>${priceFailed([r]) ? 'Son sorguda tüm veriler alınamadı. ' : ''}Fiyatlar gecikmeli olabilir. ${q?.ask ? 'Değer hesabında piyasanın alış fiyatı kullanılır.' : ''}</p>
     <button class="pill-btn large" data-iv="manual">Elle Fiyat Gir</button>
    </section>`
        : ''
    }
    <div class="iv-top"><h3>İşlem Geçmişi</h3></div>
    <div class="iv-list">${r.rows.map((t) => `<button data-trade="${t.id}"><span>${t.side === 'buy' ? 'Alış' : 'Satış'} · ${num(t.quantity, 8)} ${unit(t)}<small>${short(t.date, true)} · ${t.time}</small></span><span>${face(t.price, t)}<small>Birim Fiyat</small></span>${icon('chevR', 'chev')}</button>`).join('')}</div>
    <p>Düzenlemek veya silmek için işlemin üzerine dokun.</p>
  </div>`;
}
const numberField = (key, glyph, name, value, suffix = '') =>
  `<label class="field">${fieldName(glyph, name)}<input data-num="${key}" aria-label="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${display(value)}"><b>${suffix}</b></label>`;
function manualQuote(r) {
  const sh = sheet({
    title: 'Elle Fiyat Gir',
    right: 'Uygula',
    full: false,
    body: `<div class="form">
 <div class="fields">${numberField('price', 'invest', 'Birim Fiyat', r.q?.price, quoteUnit(r.market))}
 ${exchangeFor(r.market) ? numberField('fx', 'currency', quoteUnit(r.market) + '/TL', r.fx?.price) : ''}</div>
 <p>Bu cihazda bir sonraki piyasa güncellemesine kadar geçerlidir. Alış maliyetin değişmez. Girdiğin kur aynı para birimindeki diğer varlıklara da uygulanır.</p></div>`,
    onRight: () => {
      const prices = {};
      for (const field of $$('[data-num]', sh.body)) {
        const price = decimal(field.value);
        if (!(price > 0 && price < 1e10)) return toast('Fiyatı kontrol et.');
        prices[field.dataset.num === 'fx' ? assetKey(exchangeFor(r.market)) : r.key] = {
          price,
          at: Date.now(),
          source: 'Elle girildi',
        };
      }
      cache(prices);
      updated = Date.now();
      sh.close();
      emit();
    },
  });
}
async function commit(sh, fn, success) {
  if (sh.busy) return;
  sh.busy = true;
  sh.setRight(true);
  try {
    await fn();
    haptic('success');
    sh.close();
    toast(success);
  } catch (err) {
    toast(err.message || 'Kayıt tamamlanamadı.');
    sh.setRight(false);
  } finally {
    sh.busy = false;
  }
}
function tradeEditor(original, position) {
  const open = (a) => openTrade({ original, asset: a, cache, emit, commit, numberField, caption });
  if (original || position) open(original || position);
  else chooseAsset(open);
}
const example = [
  {
    market: 'bist',
    symbol: 'THYAO',
    side: 'buy',
    date: '2025-06-10',
    time: '11:24',
    quantity: 15,
    price: 278.5,
    fee: 4.1,
  },
  {
    market: 'us',
    symbol: 'AAPL',
    date: '2025-07-01',
    time: '17:15',
    quantity: 2.5,
    price: 199,
    fx: 39.85,
    fee: 1,
  },
  { market: 'gold', symbol: 'GRA', date: '2025-07-16', quantity: 4, price: 4285 },
  { market: 'gold', symbol: 'CEYREKALTIN', date: '2025-08-05', quantity: 1, price: 7200 },
  { market: 'fx', symbol: 'USD', date: '2025-08-11', quantity: 100, price: 40.7 },
  {
    market: 'binance',
    symbol: 'BTC',
    date: '2025-08-12',
    time: '11:30',
    quantity: 0.004,
    price: 110000,
    fx: 40.7,
  },
  {
    market: 'binancetr',
    symbol: 'ETH',
    date: '2025-08-15',
    time: '16:45',
    quantity: 0.08,
    price: 175000,
  },
];
export function importTrades() {
  let preview = null;
  const sh = sheet({
    title: 'Yatırımları İçe Aktar',
    right: 'Ekle',
    rightDisabled: true,
    body: `<div class="form iv-import">
 <p>JSON listesini yapıştır. Önce işlemleri kontrol et. “Ekle”ye dokunduğunda yalnızca yeni kayıtlar portföyüne eklenir.</p>
 <textarea class="single" aria-label="Yatırım Verileri" rows="7" autocapitalize="off" spellcheck="false" placeholder='[{"market":"bist", "symbol":"THYAO", …}]'></textarea>
 <button class="big-btn" data-iv="preview">${icon('review')}Önizle</button>
 <div class="iv-preview" aria-live="polite"></div>
 <details><summary>Dosya Biçimi ve Örnek</summary>
 <p>Piyasa (market), sembol (symbol), tarih (date), miktar (quantity) ve birim fiyat (price) zorunludur. ABD hisselerinde fiyat ve komisyon dolar cinsindendir. İşlem gününün USD/TL kurunu fx alanına yaz.</p><p>Binance işlemlerinde market alanına binance, birim fiyat ve komisyon için USDT tutarını, fx alanına USDT/TL kurunu yaz. Binance TR için binancetr kullan ve fiyatı TL olarak gir. Sembol alanına BTC gibi bir kod yaz.</p>
 <p>İşlem yönü (side) buy veya sell olabilir. Yön yazmazsan alış, saat yazmazsan 00:00 kabul edilir. Aynı dakika içinde birebir aynı işlemleri ayırmak için farklı ref değerleri kullan.</p>
 <p>Örnekteki tutarlar kurgusaldır.</p>
 <pre>${esc(JSON.stringify(example, null, 2))}</pre><button class="pill-btn large" data-iv="copy">Örneği Kopyala</button></details>
 </div>`,
    onRight: () => {
      if (preview?.rows.length)
        commit(
          sh,
          async () => {
            const result = importRows(field.value, trades());
            if (JSON.stringify(result.rows.map(tradeKey)) !== JSON.stringify(preview.rows.map(tradeKey)))
              throw Error('Portföy değişti. Yeniden önizle.');
            await save('trade-import', { rows: preview.rows });
          },
          preview.rows.length + ' işlem eklendi.',
        );
    },
  });
  const field = $('textarea', sh.body),
    out = $('.iv-preview', sh.body);
  field.oninput = () => {
    preview = null;
    out.textContent = '';
    sh.setRight(true);
  };
  $('[data-iv=copy]', sh.body).onclick = async () =>
    toast(
      (await copyText(JSON.stringify(example, null, 2)))
        ? 'Örnek kopyalandı.'
        : 'Kopyalanamadı. Metni seçerek kopyalayabilirsin.',
    );
  $('[data-iv=preview]', sh.body).onclick = () => {
    field.oninput();
    try {
      preview = importRows(field.value, trades());
      const { rows, duplicates } = preview;
      sh.setRight(!rows.length);
      out.innerHTML = `<strong>${rows.length} yeni işlem · ${duplicates} yinelenen kayıt</strong>${rows.map((t) => line(esc(assetName(t)) + ' · ' + markets[t.market] + ' · ' + (t.side === 'buy' ? 'Alış' : 'Satış') + `<small>${short(t.date, true)} · ${t.time}</small>`, num(t.quantity, 8) + ' × ' + face(t.price, t) + `<small>${exchangeFor(t.market) ? quoteUnit(t.market) + '/TL · ' + num(t.fx) + ' · ' : ''}Komisyon · ${face(t.fee, t)}</small>`)).join('')}`;
    } catch (e) {
      out.textContent =
        e instanceof SyntaxError
          ? 'JSON okunamadı. Köşeli ayraçları, tırnakları ve virgülleri kontrol et.'
          : e.message;
    }
  };
}
export function sessionSettings() {
  openInvestmentPlans(commit);
}
export function learnedList() {
  const sh = sheet({ title: 'Öğrenilen Kategoriler', left: 'Kapat', full: false });
  function paint() {
    const p = model().prefs,
      rules = p.learned || [];
    sh.body.innerHTML = `<div class="form">
   <p>Bir harcamanın kategorisini değiştirdiğinde aynı adı taşıyan yeni harcamalar için bu seçimi hatırlarım. Buradan kaldırdığın tercihler geçmiş kayıtlarını değiştirmez.</p>
   ${rules.length ? `<div class="iv-list">${rules.map((r, i) => `<button data-remove-rule="${i}"><span>${esc(r.title)}<small>${esc(label(p, r.category))}</small></span><span>Unut</span></button>`).join('')}</div>` : '<p>Henüz kayıtlı bir tercihin yok.</p>'}
  </div>`;
    sh.body.onclick = async (e) => {
      const b = e.target.closest('[data-remove-rule]');
      if (!b) return;
      const r = rules[b.dataset.removeRule];
      if (await confirmDanger(r.title + ' için kaydedilen kategori unutulsun mu?', 'Tercihi Unut')) {
        try {
          await save('prefs', { ...p, forgetKey: learningKey(r.title) });
          paint();
        } catch (err) {
          toast(err.message);
        }
      }
    };
  }
  paint();
}
