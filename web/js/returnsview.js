import { money, now, short, UID } from './domain.js';
import { marketHistory } from './store.js';
import { isStock, stockTimeline, returnWindow } from './returns.js';
import { icon } from './icons.js';
import { esc } from './ui.js';

const memory = new Map(),
  pending = new Map();
const cacheName = 'cp-daily-v1';
const lifetime = 3600000;
function usable(data, key) {
  return data?.key === key && Array.isArray(data.closes) && data.closes.length > 0;
}
// Yalnızca herkese açık fiyatlar önbelleğe alınır. Maliyetler cihazda hesaplanır.
async function seriesFor(key, year, force) {
  const url = new URL('./charts/' + encodeURIComponent(key) + '/' + year, location.href).href;
  if (pending.has(url)) return pending.get(url);
  const task = (async () => {
    let cached = memory.get(url),
      store;
    try {
      store = await caches.open(cacheName);
      if (!cached) cached = await (await store.match(url))?.json();
    } catch {}
    if (!usable(cached?.data, key)) cached = null;
    if (!force && cached && Date.now() - cached.at < lifetime && now(cached.at).date === now().date) {
      memory.set(url, cached);
      return cached;
    }
    if (navigator.onLine !== false) {
      try {
        const [market, symbol] = key.split(':');
        const data = (await marketHistory(market, symbol, year)).history;
        if (usable(data, key)) {
          const item = { data, at: Date.now() };
          memory.set(url, item);
          if (memory.size > 80) memory.delete(memory.keys().next().value);
          if (store) store.put(url, Response.json(item)).catch(() => {});
          return item;
        }
      } catch {}
    }
    return { data: cached?.data, stale: !!cached };
  })();
  pending.set(url, task);
  try {
    return await task;
  } finally {
    pending.delete(url);
  }
}

async function load(stocks, el, force) {
  const years = new Map();
  for (const r of stocks) {
    const year = Number(r.rows.at(-1).date.slice(0, 4));
    years.set(r.key, year);
    if (r.market === 'us') years.set('fx:USD', Math.min(years.get('fx:USD') || year, year));
  }
  const queue = [...years],
    series = {};
  let stale = false;
  async function next() {
    while (queue.length && el.isConnected) {
      const [key, year] = queue.shift();
      const result = await seriesFor(key, year, force);
      if (result.stale) stale = true;
      if (result.data) series[key] = result.data;
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, next));
  return { series, stale, missing: years.size !== Object.keys(series).length };
}
const formatPct = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
const signed = (v, pct) =>
  (v > 0 ? '+' : '') + (pct ? (v < 0 ? '−' : '') + '%' + formatPct.format(Math.abs(v)) : money(v));
const tone = (v) => (v > 0 ? 'iv-up' : v < 0 ? 'iv-down' : '');
const day = (d) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
const toggle = (id, selected, options) =>
  Object.entries(options)
    .map(
      ([v, label]) =>
        `<button type="button" data-h-${id}="${v}" aria-pressed="${v === selected}">${label}</button>`,
    )
    .join('');
const retry = `<button class="iv-retry" data-h-retry>${icon('again')}Yeniden Dene</button>`;
const title = `<strong class="iv-h-title">${icon('plotline')}Getiri Geçmişi</strong>`;
export async function showHistory(el, rows, prefs, force = false) {
  const stocks = rows.filter(isStock);
  el.innerHTML = `${title}<div class="iv-h-wait" role="status">Kapanış fiyatları alınıyor…</div>`;
  el.onclick = null;
  const { series, stale, missing } = await load(stocks, el, force);
  if (!el.isConnected) return;
  const result = stockTimeline(stocks, series);
  const { points, first, splits, skipped } = result;
  const us = stocks.some((r) => r.market === 'us');
  const scope = rows.length === 1 ? '' : `${stocks.length} Hisse · `;
  const subset = stocks.length !== rows.length;
  const refresh = () => showHistory(el, rows, prefs, true);
  const warnings = [
    missing
      ? 'Bazı kapanış fiyatlarına veya kurlara ulaşılamadı.'
      : stale
        ? 'Kayıtlı fiyatlar kullanılıyor.'
        : '',
    skipped ? 'Değeri hesaplanamayan günler atlandı.' : '',
    splits.length
      ? `${splits.map(esc).join(', ')} için bölünme kaydı var. Düzeltilmiş kapanışların işlem adetlerinle uyumunu kontrol et.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const alert = warnings ? `<p class="iv-h-alert">${warnings} ${missing || stale ? retry : ''}</p>` : '';
  if (!points.length) {
    el.innerHTML = `${title}<p>İlk alıştan bu yana grafik için yeterli fiyat verisi yok.</p>${alert || retry}`;
    el.onclick = (e) => {
      if (e.target.closest('[data-h-retry]')) refresh();
    };
    return;
  }
  let selected;
  function draw() {
    const history = returnWindow(points, prefs.period);
    const open = history.filter((p) => p.pct !== null);
    const pct = prefs.unit === 'pct' && open.length > 0;
    const unit = pct ? 'pct' : 'gain',
      visible = pct ? open : history;
    el.innerHTML = `<div class="iv-h-top"><div>${title}<small>${scope}İlk Alış · ${short(first, true)}</small></div><div class="iv-switch" role="group" aria-label="Gösterim">${toggle('unit', unit, open.length ? { gain: 'TL', pct: '%' } : { gain: 'TL' })}</div></div>
   ${subset ? '<div class="iv-h-scope">Bu grafik yalnızca BIST ve ABD hisselerini kapsar.</div>' : ''}
   <div class="iv-h-scope">${pct ? 'Eldeki Payların Maliyete Göre Getirisi' : history.some((p) => p.realized) ? 'Açık Pozisyon ve Satışların Toplam Sonucu' : 'Eldeki Payların Getirisi'}</div>
   <div class="iv-h-read"><strong></strong><span></span></div>
   <div class="iv-h-day"><time></time><span></span></div>
   ${visible.length > 1 ? '<div class="iv-curve" role="slider" tabindex="0" aria-label="İşlem Gününe Göre Getiri"></div>' : '<p class="iv-h-single">Bu aralıkta tek bir günün değeri hesaplanabildi.</p>'}
   <div class="iv-switch iv-ranges" role="group" aria-label="Grafik Aralığı">${toggle('period', prefs.period, { 30: '30 Gün', 90: '90 Gün', 365: '1 Yıl', all: 'Tümü' })}</div>
   <div class="iv-nums"><span>Açık Pozisyon<b data-h-open></b></span><span>Satış Sonucu<b data-h-realized></b></span></div>
   <div class="iv-nums iv-h-cost"><span>Açık Pozisyon Maliyeti<b data-h-cost></b></span><span>Piyasa Değeri<b data-h-value></b></span></div>
   ${alert}
   <details class="iv-method"><summary>Nasıl Hesaplanır?</summary>
    <p>TL grafiği, eldeki payların kazanç veya kaybı ile satışların sonucunu birlikte gösterir. Yüzde grafiği yalnızca o gün elinde bulunan payları kapsar. Getiri oranı, bu payların güncel değeri ile komisyonları da içeren alış maliyeti arasındaki farkın maliyete bölünmesiyle hesaplanır. Satıştan sonra pay kalmamışsa o gün için oran gösterilmez.</p>
    <p>Günlük veriler Yahoo Finance’tan alınır. Son noktada varsa güncel fiyat kullanılır. ${us ? 'ABD hisseleri günlük dolar kuruyla TL’ye çevrilir. ' : ''}Tatil günlerinde son bilinen fiyat veya kur en fazla yedi gün taşınır. Temettüler ve pay adedindeki değişiklikler otomatik işlenmez.</p>
   </details>`;
    const find = (sel) => el.querySelector(sel);
    const set = (sel, v, text) => {
      const node = find(sel);
      node.className = tone(v);
      node.textContent = text;
    };
    function present(p) {
      set('.iv-h-read strong', p[unit], signed(p[unit], pct));
      set(
        '.iv-h-read span',
        p.open,
        pct
          ? signed(p.open)
          : p.pct == null
            ? ''
            : (p.realized ? 'Eldeki Paylar · ' : '') + signed(p.pct, true),
      );
      find('time').textContent = short(p.date, true);
      find('.iv-h-day span').textContent = [
        p.buy ? 'Alış' : '',
        p.sell ? 'Satış' : '',
        p.latest
          ? 'Son Fiyat'
          : p.carried
            ? 'Son Bilinen Değer'
            : !p.value && p.sell
              ? 'Pozisyon Kapandı'
              : 'Kapanış',
      ]
        .filter(Boolean)
        .join(' · ');
      set('[data-h-open]', p.open, signed(p.open));
      set('[data-h-realized]', p.realized, signed(p.realized));
      find('[data-h-value]').textContent = money(p.value);
      find('[data-h-cost]').textContent = money(p.cost);
      selected = p.date;
    }
    if (visible.length > 1) drawCurve(find('.iv-curve'), visible, unit, present, selected);
    else present(visible[0]);
  }
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-h-retry')) return refresh();
    const { hUnit, hPeriod } = b.dataset;
    if (!hUnit && !hPeriod) return;
    if (hPeriod) {
      prefs.period = hPeriod;
      selected = undefined;
    }
    if (hUnit) prefs.unit = hUnit;
    draw();
    el.querySelector(
      hPeriod ? '[data-h-period][aria-pressed=true]' : '[data-h-unit][aria-pressed=true]',
    ).focus({ preventScroll: true });
  };
  draw();
}

// X ekseni takvim süresini korur. Kapalı pozisyonlar ve veri boşlukları birleşmez.
function drawCurve(el, points, unit, present, selected) {
  const id = 'cp' + UID();
  const last = points.length - 1;
  const times = points.map((p) => Date.parse(p.date));
  const values = points.map((p) => p[unit]);
  const hi = Math.max(...values),
    lo = Math.min(...values),
    peak = Math.max(hi, 0),
    span = peak - Math.min(lo, 0);
  const y = (v) => (span ? 12 + (125 * (peak - v)) / span : 74);
  const x = (i) => 8 + (304 * (times[i] - times[0])) / (times[last] - times[0]);
  const zero = y(0),
    stop = zero / 150;
  const fmt = (v) => v.toFixed(2);
  const dots = [];
  let line = '',
    area = '';
  const buySell = points.filter((p) => p.buy || p.sell).length < 25;
  for (const [i, p] of points.entries()) {
    const point = fmt(x(i)) + ' ' + fmt(y(values[i]));
    const start = i === 0 || p.gap,
      end = i === last || points[i + 1].gap;
    line += (start ? 'M' : 'L') + point;
    if (start) area += 'M' + fmt(x(i)) + ' ' + fmt(zero);
    area += 'L' + point;
    if (end) area += 'L' + fmt(x(i)) + ' ' + fmt(zero) + 'Z';
    if ((start && end) || (buySell && (p.buy || p.sell)))
      dots.push(
        `<circle cx="${x(i)}" cy="${y(values[i])}" r="3.1" stroke="var(--card)" stroke-width="1.4" fill="${values[i] < 0 ? 'var(--loss)' : 'var(--profit)'}"/>`,
      );
  }
  const green = 'var(--profit)',
    red = 'var(--loss)';
  const gradient = (
    name,
    a,
    b,
  ) => `<linearGradient id="${id + name}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="150">
 <stop offset="0" stop-color="${green}" stop-opacity="${a}"/><stop offset="${stop}" stop-color="${green}" stop-opacity="${b}"/>
 <stop offset="${stop}" stop-color="${red}" stop-opacity="${b}"/><stop offset="1" stop-color="${red}" stop-opacity="${a}"/></linearGradient>`;
  const labels = span ? [peak, Math.min(0, lo)] : [0];
  el.innerHTML = `<svg viewBox="0 0 320 150" preserveAspectRatio="none" aria-hidden="true">
  <defs>${gradient('fill', 0.23, 0.025)}${gradient('stroke', 1, 1)}</defs>
  ${[...new Set([...labels, 0])].map((n) => `<path d="M5 ${y(n)}H315" stroke="${n ? 'var(--sep)' : 'var(--label-2)'}" opacity="${n ? 1 : 0.5}" stroke-dasharray="3 4"/>`).join('')}
  <path fill="url(#${id}fill)" d="${area}"/>
  <path fill="none" d="${line}" stroke="${span ? 'url(#' + id + 'stroke)' : 'var(--label-2)'}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.15" vector-effect="non-scaling-stroke"/>
  ${dots.join('')}
  <g data-cross><path stroke="var(--label-2)" opacity=".55" stroke-dasharray="3 3" d="M0 4V146"/><circle r="7.5" fill="currentColor" opacity=".18"/><circle r="4" fill="currentColor" stroke="var(--card)" stroke-width="1.6"/></g>
 </svg><div class="iv-h-axis"><span>${day(points[0].date)}</span><span>${day(points[last].date)}</span></div>`;
  const cross = el.querySelector('[data-cross]'),
    circles = cross.querySelectorAll('circle');
  let index = -1;
  function select(i) {
    i = Math.min(last, Math.max(0, i));
    if (i === index) return;
    index = i;
    cross.setAttribute('transform', `translate(${x(i)},0)`);
    cross.setAttribute('color', values[i] < 0 ? red : green);
    for (const dot of circles) dot.setAttribute('cy', y(values[i]));
    el.setAttribute('aria-valuenow', i);
    el.setAttribute(
      'aria-valuetext',
      short(points[i].date, true) + ' · ' + signed(values[i], unit === 'pct'),
    );
    present(points[i]);
  }
  el.setAttribute('aria-valuemin', 0);
  el.setAttribute('aria-valuemax', last);
  function inspect(e) {
    const rect = el.getBoundingClientRect(),
      cx = ((e.clientX - rect.left) / rect.width) * 320;
    let a = 0,
      b = last;
    while (a < b) {
      const mid = Math.floor((a + b) / 2);
      if (x(mid) < cx) a = mid + 1;
      else b = mid;
    }
    select(a > 0 && cx - x(a - 1) < x(a) - cx ? a - 1 : a);
  }
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    inspect(e);
  };
  el.onpointermove = (e) => {
    if (el.hasPointerCapture(e.pointerId)) inspect(e);
  };
  el.onkeydown = (e) => {
    const next = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      ArrowDown: index - 1,
      Home: 0,
      End: last,
    }[e.key];
    if (next != null) {
      e.preventDefault();
      select(next);
    }
  };
  const previous = selected ? points.findIndex((p) => p.date === selected) : -1;
  select(previous < 0 ? last : previous);
  const extremes = document.createElement('div');
  extremes.className = 'iv-extremes';
  for (const [name, v] of [
    ['En Düşük', lo],
    ['En Yüksek', hi],
  ]) {
    const b = document.createElement('button');
    b.innerHTML = `${name}<b class="${tone(v)}">${signed(v, unit === 'pct')}</b>`;
    b.onclick = () => select(values.indexOf(v));
    extremes.append(b);
  }
  el.after(extremes);
}
