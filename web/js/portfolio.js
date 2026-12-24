import { $, $$, sheet, esc, toast, haptic, confirmDanger, copyText } from './ui.js';
import { icon } from './icons.js';
import { model, marketQuotes, save, onRecord, connection } from './store.js';
import { choice, picker, fieldName } from './controls.js';
import { now, UID, short, money, learningKey, label } from './domain.js';
import {
  assetKey,
  assetName,
  marketIcons,
  markets,
  metals,
  currencies,
  decimal,
  tradeKey,
  tradeCents,
  instrument,
  trade,
  positions,
  totals,
  importRows,
  unit,
} from './invest.js';
import { sessions, nextSession } from './sessions.js';

const hues = { bist: '#15b88b', us: '#648cfd', gold: '#ecad40', fx: '#b286ef' };
const num = (n, places = 6) => n.toLocaleString('tr-TR', { maximumFractionDigits: places });
const pct = (n) => (n == null ? '' : (n > 0 ? '+' : n < 0 ? '−' : '') + '%' + num(Math.abs(n), 2));
const sign = (n) => (n > 0 ? '+' : '') + money(n);
const tone = (n) => (n === null || n === 0 ? '' : n < 0 ? 'iv-down' : 'iv-up');
const face = (n, t) => num(n, 8) + (t.market === 'us' ? ' USD' : ' TL');
const display = (n) => (n === undefined ? '' : String(n).replace('.', ','));
const timestamp = (at, daily = false) => short(now(at).date, true) + (daily ? '' : ' · ' + now(at).time);
const caption = (q) => esc(q.source) + ' · ' + timestamp(q.at, q.daily || q.source.includes('Günlük'));
const trades = () => model().investments || [];
const badge = (t) =>
  `<i class="iv-icon" style="--h:${hues[t.market]}">${icon(marketIcons[t.market])}</i>`;
const tool = (act, glyph, name) =>
  `<button data-iv="${act}" class="iv-tool" aria-label="${name}">${icon(glyph)}</button>`;
const line = (l, r, c = '') =>
  `<div class="iv-line"><span>${l}</span><strong class="${c}">${r}</strong></div>`;
const cacheName = 'cep-payi-prices-v1';
let quotes = {},
  updated = 0,
  requested = '',
  loading = false,
  failed = false;
try {
  quotes = JSON.parse(localStorage.getItem(cacheName)) || {};
} catch {}
function cache(prices) {
  Object.assign(quotes, prices);
  try {
    localStorage.setItem(cacheName, JSON.stringify(quotes));
  } catch {}
}
const holdings = () => positions(trades(), quotes);
const emit = () => window.dispatchEvent(new Event('quotes'));
export async function refreshPortfolio(force = false) {
  const assets = holdings()
    .filter((r) => r.quantity)
    .map(({ market, symbol }) => ({ market, symbol }));
  if (!assets.length || loading) return;
  if (assets.some((a) => a.market === 'us') && !assets.some((a) => assetKey(a) === 'fx:USD'))
    assets.unshift({ market: 'fx', symbol: 'USD' });
  const key = assets.map(assetKey).sort().join(',');
  if (!force && key === requested && Date.now() - updated < 120000) return;
  updated = Date.now();
  requested = key;
  loading = true;
  failed = false;
  queueMicrotask(emit);
  try {
    while (assets.length) {
      const batch = assets.splice(0, 12);
      const { prices } = await marketQuotes(batch);
      cache(prices);
      failed ||= batch.some((a) => !prices[assetKey(a)]);
    }
  } catch {
    failed = true;
  } finally {
    loading = false;
    updated = Date.now();
    emit();
  }
}
function ring(rows, mini = false) {
  const t = totals(rows),
    values = Object.entries(markets)
      .map(([key, name]) => ({
        key,
        name,
        value: rows.reduce((s, r) => s + (r.market === key ? r.value || 0 : 0), 0),
      }))
      .filter((r) => r.value);
  let offset = 0;
  const arcs = values
    .map(({ key, value }) => {
      const start = offset,
        portion = (value / t.value) * 100;
      offset += portion;
      return `<circle pathLength="100" cx="60" cy="60" r="51" stroke="${hues[key]}" stroke-dasharray="${Math.max(0.01, portion - (values.length === 1 ? 0 : Math.min(0.85, portion / 4)))} 100" stroke-dashoffset="-${start}"/>`;
    })
    .join('');
  const graphic = `<div class="iv-donut" aria-hidden="true"><svg viewBox="0 0 120 120" fill="none" stroke-width="13"><circle cx="60" cy="60" r="51" stroke="currentColor" opacity=".1"/>${arcs}</svg><span>${mini ? icon('invest') : `<b>${t.priced}</b>Varlık`}</span></div>`;
  if (mini) return graphic;
  return `<div class="iv-split">${graphic}<div>${values.map((r) => line(`<i class="iv-dot" style="background:${hues[r.key]}"></i>${r.name}`, '%' + num((r.value / t.value) * 100, 1))).join('')}</div></div>`;
}
function bars(rows) {
  const data = rows.filter((r) => r.gain != null && r.quantity).sort((a, b) => b.gain - a.gain);
  const max = Math.max(...data.map((r) => Math.abs(r.gain)), 1);
  return `<div class="iv-bars">${data.map((r) => `<button data-asset="${r.key}" class="${tone(r.gain)}"><span>${assetName(r)}</span><i><b style="width:${(Math.abs(r.gain) / max) * 50}%"></b></i><strong>${sign(r.gain)}</strong></button>`).join('')}</div>`;
}
export function portfolioCard() {
  const rows = holdings().filter((r) => r.quantity),
    t = totals(rows);
  return `<button class="iv-card" data-act="portfolio"><span><small>${icon('invest')}Finans · Portföyüm ${icon('chevR')}</small>
 <strong>${t.priced ? money(t.value) : rows.length ? money(t.allCost) : 'Yatırımlarım'}</strong>
 <span>${t.priced ? sign(t.gain) + ' · ' + pct(t.pct) + (t.missing ? ' · Kısmi' : '') : rows.length ? 'Toplam Maliyet · ' + (loading ? 'Güncelleniyor' : 'Fiyat bekleniyor') : trades().length ? 'İşlem geçmişini gör' : 'Hisse, altın veya döviz ekle'}</span>
 </span>${ring(rows, true)}</button>`;
}
function lastStamp(rows) {
  const times = rows
    .flatMap((r) => [r.q, r.fx])
    .filter(Boolean)
    .map((q) => q.at);
  if (!times.length) return '';
  return 'En eski fiyat · ' + timestamp(Math.min(...times));
}
export function portfolio() {
  let market = 'all',
    scope = 'all',
    sort = 'high',
    chart = 'gain',
    hidden = new Set(),
    stop = () => {};
  const interval = setInterval(() => {
    if (!document.hidden) refreshPortfolio();
  }, 125000);
  const sh = sheet({
    title: 'Finans',
    left: 'Kapat',
    right: 'Ekle',
    onRight: () => tradeEditor(),
    onClose: () => {
      clearInterval(interval);
      stop();
      window.removeEventListener('quotes', paint);
    },
  });
  function paint() {
    if (sh.closed) return;
    const all = holdings();
    const rows = all
      .filter(
        (r) =>
          !hidden.has(r.key) &&
          (market === 'all' || r.market === market) &&
          {
            all: true,
            closed: !r.quantity,
            open: !!r.quantity,
            profit: r.gain > 0,
            loss: r.gain < 0,
            missing: r.value === null,
          }[scope],
      )
      .sort((a, b) =>
        sort === 'name'
          ? assetName(a).localeCompare(assetName(b), 'tr')
          : sort === 'performance'
            ? (b.pct ?? -Infinity) - (a.pct ?? -Infinity)
            : (b.value ?? -1) - (a.value ?? -1),
      );
    const t = totals(rows);
    const filtered = market !== 'all' || scope !== 'all' || hidden.size;
    const kinds = { all: 'Tümü', ...markets },
      status = {
        open: 'Açık',
        all: 'Tüm Kayıtlar',
        profit: 'Kârda',
        loss: 'Zararda',
        missing: 'Fiyatı Eksik',
        closed: 'Kapananlar',
      };
    const alert = t.missing
      ? `<p class="iv-alert">${t.missing} varlığın fiyatı veya kuru eksik. Bu varlıkların ${money(t.allCost - t.cost)} tutarındaki maliyeti getiri hesabına katılmadı.</p>`
      : '';
    sh.body.innerHTML = `<div class="form iv-main">
   <div class="iv-top"><h3>Portföyüm</h3>${tool('sessions', 'bell', 'Seans Bildirimleri')}${tool('import', 'download', 'Yatırımları İçe Aktar')}${tool('refresh', 'again', 'Fiyatları Yenile')}</div>
   ${
     all.length
       ? `<div class="iv-filters">${choice('market', 'Piyasa', kinds, market, { compact: true, icons: marketIcons })}${choice('scope', 'Durum', status, scope, { compact: true })}<button data-iv="filter" class="iv-filter" aria-label="Varlıkları Filtrele">${icon('sliders')}${hidden.size || ''}</button></div>
   <section class="iv-hero">
    <small>${t.missing ? 'Fiyatı Bulunan Varlıklar' : filtered ? 'Seçili Varlıkların Değeri' : 'Portföy Değeri'}</small>
    <strong>${t.priced ? money(t.value) : t.missing ? 'Fiyat Bekleniyor' : money(0)}</strong>
    ${t.priced ? `<span class="iv-return ${tone(t.gain)}">${sign(t.gain)} <b>${pct(t.pct)}</b></span>` : ''}
    <div class="iv-nums"><span>${t.missing ? 'Hesaba Katılan Maliyet' : 'Açık Pozisyon Maliyeti'}<b>${money(t.cost)}</b></span><span>Gerçekleşen Kâr / Zarar<b class="${tone(t.realized)}">${sign(t.realized)}</b></span></div>
    ${alert}
    ${
      t.priced
        ? `<div class="iv-tabs"><button data-iv="gain" aria-pressed="${chart === 'gain'}">${icon('plotbar')}Kâr / Zarar</button><button data-iv="share" aria-pressed="${chart === 'share'}">${icon('plotring')}Dağılım</button></div>
    ${chart === 'gain' ? bars(rows) : ring(rows)}`
        : ''
    }
   </section>
   <p class="iv-stamp" role="status">${loading ? 'Fiyatlar güncelleniyor…' : (failed ? 'Bazı fiyatlar yenilenemedi. Son veriler gösteriliyor. ' : '') + lastStamp(rows)}</p>
   <div class="iv-top"><h3>Varlıklar · ${rows.length}</h3>${choice('sort', 'Sıralama', { high: 'Değer', performance: 'Getiri', name: 'Ad' }, sort, { compact: true })}</div>
   <div class="iv-list">${rows.map((r) => `<button data-asset="${r.key}">${badge(r)}<span>${assetName(r)}<small>${r.quantity ? num(r.quantity, 8) + ' ' + unit(r) : 'Pozisyon Kapandı'}</small></span><span>${r.value == null ? 'Fiyat Bekleniyor' : money(r.value)}<small class="${tone(r.gain)}">${r.quantity ? (r.gain === null ? 'Maliyet · ' + money(r.cost) : sign(r.gain) + ' · ' + pct(r.pct)) : 'Satış · ' + sign(r.realized)}</small></span>${icon('chevR', 'chev')}</button>`).join('')}</div>
   ${!rows.length ? '<p>Bu seçime uyan varlık yok.</p>' : ''}
   ${filtered || !rows.length ? '<button class="pill-btn large" data-iv="reset">Tüm Varlıkları Göster</button>' : ''}
   <p>Değerler TL cinsindendir. Kâr ve zarar, eldeki varlıkların komisyon dâhil ortalama maliyetine göre hesaplanır. Satış sonuçları ayrı gösterilir. Fiyatlar gecikmeli olabilir.</p>`
       : `<section class="iv-empty"><div>${ring([], true)}</div><h3>İlk Yatırımını Ekle</h3><p>Hisselerini, altınlarını ve dövizlerini maliyetleriyle takip et. Geçmiş işlemlerini tek seferde içe aktarabilirsin.</p></section>`
   }
   <button class="big-btn" data-iv="add">${icon('plus')}Yatırım Ekle</button>
   <button class="pill-btn large" data-iv="import">JSON ile İçe Aktar</button>
   <p>Yatırım işlemleri harcama limitini ve harcama raporlarını etkilemez.</p>
  </div>`;
  }
  sh.body.onchange = (e) => {
    if (e.target.dataset.select === 'market') market = e.target.value;
    if (e.target.dataset.select === 'scope') scope = e.target.value;
    if (e.target.dataset.select === 'sort') sort = e.target.value;
    paint();
  };
  sh.body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.asset) return positionView(b.dataset.asset);
    const a = b.dataset.iv;
    if (!a) return;
    if (a === 'sessions') return sessionSettings();
    if (a === 'add') return tradeEditor();
    if (a === 'import') return importTrades();
    if (a === 'refresh') return refreshPortfolio(true);
    if (a === 'filter')
      return filterList(holdings(), hidden, (items) => {
        hidden = items;
        paint();
      });
    if (a === 'reset') {
      hidden.clear();
      scope = 'all';
      market = 'all';
    }
    if (a === 'gain' || a === 'share') chart = a;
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
    body: `<div class="form"><p>Seçtiğin varlıklar toplamda, grafikte ve listede birlikte gösterilir.</p><div class="fields">${rows.map((r) => `<button class="field" role="switch" data-key="${r.key}" aria-checked="${!hidden.has(r.key)}">${badge(r)}${assetName(r)}<i class="switch"></i></button>`).join('')}</div></div>`,
  });
  toggles(sh);
}
function toggles(sh) {
  for (const b of $$('[role=switch]', sh.body))
    b.onclick = () => {
      haptic();
      b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true');
    };
}

function positionView(key) {
  let stop = () => {};
  const sh = sheet({
    title: assetName(holdings().find((r) => r.key === key)),
    left: 'Kapat',
    right: 'Ekle',
    onRight: () =>
      tradeEditor(
        null,
        holdings().find((r) => r.key === key),
      ),
    onClose: () => {
      stop();
      window.removeEventListener('quotes', paint);
    },
  });
  function paint() {
    if (sh.closed) return;
    const r = holdings().find((a) => a.key === key);
    if (!r) return sh.close();
    const q = r.q;
    sh.body.innerHTML = `<div class="form iv-main">
    <div class="iv-top">${badge(r)}<h3>${markets[r.market]}</h3>${tool('refresh', 'again', 'Fiyatları Yenile')}</div>
    <section class="iv-hero"><small>${num(r.quantity, 8)} ${unit(r)}</small><strong>${r.value == null ? 'Fiyat Bekleniyor' : money(r.value)}</strong>
    ${r.quantity && r.value != null ? `<span class="iv-return ${tone(r.gain)}">${sign(r.gain)} <b>${pct(r.pct)}</b></span>` : ''}
    ${r.quantity ? line('Toplam Maliyet', money(r.cost)) + line('Ortalama Birim Maliyeti', face(r.avg, r)) : ''}
    ${line('Gerçekleşen Kâr / Zarar', sign(r.realized), tone(r.realized))}
    </section>
    ${
      r.quantity
        ? `<section class="iv-quote">
     ${line(q?.ask ? 'Piyasa Alışı' : 'Son Fiyat', q ? face(q.price, r) : 'Alınamadı')}
     ${q?.ask ? line('Piyasa Satışı', face(q.ask, r)) : ''}
     ${q ? `<p>${caption(q)}</p>` : ''}
     ${r.market === 'us' ? line('USD/TL', r.fx ? num(r.fx.price) : 'Alınamadı') + (r.fx ? `<p>${caption(r.fx)}</p>` : '') + (q ? line('Dolar Bazında Getiri', pct((q.price / r.avg - 1) * 100)) : '') : ''}
     <p>${failed ? 'Bazı fiyatlar yenilenemedi. ' : ''}Fiyatlar gecikmeli olabilir. ${q?.ask ? 'Değer hesabında piyasanın alış fiyatı kullanılır.' : ''}</p>
     <button class="pill-btn large" data-iv="manual">Elle Fiyat Gir</button>
    </section>`
        : ''
    }
    <div class="iv-top"><h3>İşlem Geçmişi</h3></div>
    <div class="iv-list">${r.rows.map((t) => `<button data-trade="${t.id}"><span>${t.side === 'buy' ? 'Alış' : 'Satış'} · ${num(t.quantity, 8)} ${unit(t)}<small>${short(t.date, true)} · ${t.time}</small></span><span>${face(t.price, t)}<small>Birim Fiyat</small></span>${icon('chevR', 'chev')}</button>`).join('')}</div>
    <p>Düzenlemek veya silmek için işlemin üzerine dokun.</p>
  </div>`;
    $('[data-iv=refresh]', sh.body).onclick = () => refreshPortfolio(true);
    const manual = $('[data-iv=manual]', sh.body);
    if (manual) manual.onclick = () => manualQuote(r);
    for (const b of $$('[data-trade]', sh.body))
      b.onclick = () => tradeEditor(r.rows.find((t) => t.id === b.dataset.trade));
  }
  stop = onRecord(paint);
  window.addEventListener('quotes', paint);
  paint();
}
const numberField = (key, glyph, name, value, suffix = '') =>
  `<label class="field">${fieldName(glyph, name)}<input data-num="${key}" aria-label="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${display(value)}"><b>${suffix}</b></label>`;
function manualQuote(r) {
  const sh = sheet({
    title: 'Elle Fiyat Gir',
    right: 'Uygula',
    full: false,
    body: `<div class="form">
 <div class="fields">${numberField('price', 'invest', 'Birim Fiyat', r.q?.price, r.market === 'us' ? 'USD' : 'TL')}
 ${r.market === 'us' ? numberField('fx', 'currency', 'USD/TL', r.fx?.price) : ''}</div>
 <p>Bu cihazda bir sonraki piyasa güncellemesine kadar geçerlidir. Alış maliyetin değişmez. Dolar kuru tüm dolar varlıklarını etkiler.</p></div>`,
    onRight: () => {
      const prices = {};
      for (const field of $$('[data-num]', sh.body)) {
        const price = decimal(field.value);
        if (!(price > 0 && price < 1e10)) return toast('Fiyatı kontrol et.');
        prices[field.dataset.num === 'fx' ? 'fx:USD' : r.key] = {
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
  const source = original || position,
    stamp = original || now();
  let market = source?.market || 'bist',
    ref = original?.reference,
    fxEdited = !!original,
    lookup = Promise.resolve(),
    delay,
    sequence = 0;
  const sh = sheet({
    title: original ? 'İşlemi Düzenle' : 'Yatırım Ekle',
    right: 'Kaydet',
    onClose: () => clearTimeout(delay),
    body: `<div class="form iv-edit">
  <div class="fields">${choice('market', 'Piyasa', markets, market, { icons: marketIcons })}<div class="iv-symbol"></div>
  ${choice('direction', 'İşlem', { buy: 'Alış', sell: 'Satış' }, original?.side || 'buy')}</div>
  <div class="temporal"><label>${icon('cal')}${picker(stamp.date)}</label><label>${icon('clock')}${picker(stamp.time, 'time')}</label></div>
  <div class="iv-quote" role="status"></div>
  <div class="fields">
   ${numberField('quantity', 'widget', 'Miktar', original?.quantity)}
   ${numberField('price', 'card', 'Birim Fiyat', original?.price)}
   ${numberField('fx', 'currency', 'USD/TL', original?.fx && market === 'us' ? original.fx : undefined)}
   ${numberField('fee', 'notes', 'Komisyon', original?.fee || undefined)}
  </div>
  <p class="iv-total"></p>
  <input class="single" data-note maxlength="160" aria-label="Yatırım Notu" placeholder="Not (isteğe bağlı)" value="${esc(original?.note)}">
  <p>İşlem saatini İstanbul saatine göre gir. Komisyon işlem para birimindedir. Ödediğin veya aldığın birim fiyatı kendin yaz.</p>
  ${original ? '<button class="delete-link">İşlemi Sil</button>' : ''}
 </div>`,
    onRight: () =>
      commit(
        sh,
        async () => {
          // Kaydet'e hızlı dokunulursa o anki fiyat isteğinin bitmesini bekle.
          if (delay) {
            clearTimeout(delay);
            delay = null;
            lookup = loadQuote?.();
          }
          const id = sequence;
          await lookup;
          if (sh.closed || id !== sequence) throw Error('İşlem değişti. Bilgileri kontrol et.');
          const raw = {
            ...original,
            id: original?.id || UID(),
            ...asset(),
            ...dateTime(),
            side: side(),
            quantity: value('quantity'),
            price: value('price'),
            fx: value('fx'),
            fee: value('fee') || 0,
            note: find('[data-note]').value,
            reference: ref,
          };
          const clean = trade(raw);
          await save('trade', { ...clean, rev: original?.rev || '' });
          emit();
        },
        original ? 'İşlem güncellendi.' : 'Yatırım kaydedildi.',
      ),
  });
  const find = (s) => $(s, sh.body),
    field = (k) => find('[data-num=' + k + ']'),
    value = (k) => field(k).value.trim(),
    side = () => find('[data-select=direction]').value;
  const spot = find('.iv-quote'),
    dateTime = () => ({
      date: find('[data-picker=date]').value,
      time: find('[data-picker=time]').value,
    });
  const asset = () => instrument(market, find('.iv-symbol input, .iv-symbol button').value);
  function symbol(selected) {
    const gold = market === 'gold',
      fx = market === 'fx',
      us = market === 'us';
    find('.iv-symbol').innerHTML = gold
      ? choice('metal', 'Tür', metals, selected || 'GRA')
      : fx
        ? choice('currency', 'Para Birimi', currencies, selected || 'USD')
        : `<label class="field">${fieldName('tag', 'Sembol')}<input autocomplete="off" autocapitalize="characters" maxlength="14" placeholder="${us ? 'AAPL' : 'THYAO'}" value="${esc(selected)}" aria-label="Sembol"></label>`;
    field('fx').parentNode.hidden = !us;
    for (const key of ['price', 'fee']) field(key).nextElementSibling.textContent = us ? 'USD' : 'TL';
  }
  function calculate() {
    const price = decimal(value('price')),
      qty = decimal(value('quantity')),
      fx = market === 'us' ? decimal(value('fx')) : 1,
      fee = decimal(value('fee') || 0);
    const amount = tradeCents({ quantity: qty, price, side: side(), fee, fx });
    find('.iv-total').textContent =
      amount > 0 && Number.isFinite(amount)
        ? (side() === 'buy' ? 'Toplam Maliyet' : 'Net Satış Tutarı') + ' · ' + money(amount)
        : '';
  }
  let loadQuote;
  function quote() {
    const id = ++sequence;
    clearTimeout(delay);
    delay = null;
    loadQuote = null;
    lookup = Promise.resolve();
    ref = undefined;
    const { date, time } = dateTime(),
      when = Date.parse(date + 'T' + time + ':00+03:00');
    if (!fxEdited) field('fx').value = '';
    let a;
    try {
      a = asset();
    } catch {
      spot.textContent = 'Fiyatı görmek için işlem sembolünü yaz.';
      return;
    }
    field('quantity').nextElementSibling.textContent = unit(a);
    const originalMatch =
      original &&
      assetKey(a) === assetKey(original) &&
      original.date === date &&
      original.time === time &&
      original.side === side();
    if (originalMatch && original.reference) {
      ref = original.reference;
      spot.innerHTML = line('Kayıtlı Piyasa Fiyatı', face(ref.price, a)) + `<p>${caption(ref)}</p>`;
      return;
    }
    if (when > Date.now()) {
      spot.textContent = 'İşlem tarihi gelecekte olamaz.';
      return;
    }
    const historical = Date.now() - when > 90000;
    spot.textContent = 'Piyasa fiyatı aranıyor…';
    loadQuote = async () => {
      const wanted = [a];
      if (market === 'us') wanted.push({ market: 'fx', symbol: 'USD' });
      const { prices } = await marketQuotes(wanted, historical ? when : undefined).catch(() => ({
        prices: {},
      }));
      if (sh.closed || id !== sequence) return;
      if (!historical) cache(prices);
      const q = prices[assetKey(a)],
        fx = prices['fx:USD'];
      if (!fxEdited && fx && market === 'us') field('fx').value = display(fx.price);
      if (q) {
        const buying = side() === 'buy' && q.ask > 0;
        ref = {
          price: buying ? q.ask : q.price,
          at: q.at,
          source: q.source + (q.ask ? (buying ? ' · Satış' : ' · Alış') : ''),
        };
        spot.innerHTML =
          line(historical ? 'Geçmiş Piyasa Fiyatı' : 'Son Piyasa Fiyatı', face(ref.price, a)) +
          `<p>${caption(ref)}</p>`;
      } else
        spot.textContent =
          (historical ? 'Bu tarih için fiyat bulunamadı.' : 'Piyasa fiyatı alınamadı.') +
          ' Birim fiyatı kendin girebilirsin.';
      if (market === 'us')
        spot.innerHTML += fx
          ? `<p>USD/TL · ${num(fx.price)} · ${caption(fx)}. İşlem kurunu düzeltebilirsin.</p>`
          : '<p>İşlem günündeki kuru gir.</p>';
      calculate();
    };
    delay = setTimeout(() => {
      delay = null;
      lookup = loadQuote();
    }, 380);
  }
  sh.body.oninput = (e) => {
    if (e.target === field('fx')) fxEdited = true;
    if (e.target === find('.iv-symbol input')) quote();
    calculate();
  };
  sh.body.onchange = (e) => {
    if (e.target.dataset.select === 'market') {
      market = e.target.value;
      fxEdited = false;
      symbol();
      for (const k of ['quantity', 'price', 'fee']) field(k).value = '';
    }
    if (e.target.dataset.picker) fxEdited = false;
    if (e.target.dataset.select || e.target.dataset.picker) {
      quote();
      calculate();
    }
  };
  if (original)
    find('.delete-link').onclick = async () => {
      if (await confirmDanger(assetName(original) + ' işlemini silmek istiyor musun?', 'İşlemi Sil'))
        commit(sh, () => save('trade-remove', original), 'İşlem silindi.');
    };
  symbol(source?.symbol);
  quote();
  calculate();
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
 <p>Piyasa (market), sembol (symbol), tarih (date), miktar (quantity) ve birim fiyat (price) zorunludur. ABD hisselerinde fiyat ve komisyon dolar cinsindendir. İşlem gününün USD/TL kurunu fx alanına yaz.</p>
 <p>İşlem yönü (side) buy veya sell olabilir. Yön yazmazsan alış, saat yazmazsan 00:00 kabul edilir. Aynı dakika içinde birebir aynı işlemleri ayırmak için farklı ref değerleri kullan.</p>
 <p>Örnek tutarlar temsilîdir.</p>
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
      out.innerHTML = `<strong>${rows.length} yeni işlem · ${duplicates} yinelenen kayıt</strong>${rows.map((t) => line(esc(assetName(t)) + ' · ' + (t.side === 'buy' ? 'Alış' : 'Satış') + `<small>${short(t.date, true)} · ${t.time}</small>`, num(t.quantity, 8) + ' × ' + face(t.price, t) + `<small>${t.market === 'us' ? 'USD/TL · ' + num(t.fx) + ' · ' : ''}Komisyon · ${face(t.fee, t)}</small>`)).join('')}`;
    } catch (e) {
      out.textContent =
        e instanceof SyntaxError
          ? 'JSON okunamadı. Köşeli ayraçları, tırnakları ve virgülleri kontrol et.'
          : e.message;
    }
  };
}
export function sessionSettings() {
  const p = model().prefs;
  const sh = sheet({
    title: 'Seans Bildirimleri',
    right: 'Kaydet',
    body: `<div class="form">
 <p>İlgili piyasada açık pozisyonun varsa seçtiğin seanslarda Telegram’a portföy özeti gelir. Sıradaki gönderimler İstanbul saatiyle gösterilir.</p>
 ${['bist', 'us']
   .map(
     (m) => `<div class="iv-top">${badge({ market: m })}<h3>${markets[m]}</h3></div>
 <div class="fields">${Object.entries(sessions)
   .filter(([k]) => k.startsWith(m))
   .map(
     ([key, name]) =>
       `<button role="switch" aria-label="${name}" class="field" data-session="${key}" aria-checked="${!!p.sessions?.includes(key)}"><span>${key.endsWith('open') ? 'Açılış' : 'Kapanış'}<small class="iv-when">${timestamp(nextSession(key))}</small></span><i class="switch"></i></button>`,
   )
   .join('')}</div>`,
   )
   .join('')}
 <p>Borsa İstanbul için sürekli işlemlerin başlangıcı ve seans sonu, ABD için normal seans saatleri esas alınır. Fiyatlar gecikmeli olabilir. Resmî tatil ve yarım gün bilgileri Borsa İstanbul için 2027, ABD için 2028 sonuna kadar kayıtlıdır. Sonraki yıllarda hafta içi olağan saatler kullanılır.</p>
 ${connection().paired ? '' : '<p>Bildirimlerin gelmesi için Ayarlar’dan Telegram’a bağlan.</p>'}
 </div>`,
    onRight: () =>
      commit(
        sh,
        () =>
          save('prefs', {
            ...p,
            sessions: $$('[data-session][aria-checked=true]', sh.body).map((b) => b.dataset.session),
          }),
        'Seans bildirimleri kaydedildi.',
      ),
  });
  toggles(sh);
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
