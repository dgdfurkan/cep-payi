import { allocations, isStock } from './returns.js';
import { money } from './domain.js';
import { assetName, markets, marketIcons, cryptoMarket } from './invest.js';
import { assetMark } from './assetpicker.js';
import { icon } from './icons.js';

export const hues = {
  binance: '#e08a33',
  binancetr: '#ca5487',
  bist: '#15b88b',
  us: '#648cfd',
  gold: '#ecad40',
  fx: '#b286ef',
};
const palette = ['#13b389', '#5885ee', '#f3b342', '#a578df', '#ee7586', '#2eb3ce', '#e88848', '#73ad4e'];
const percent = (x) =>
  x > 0 && x < 0.0001
    ? '%0,01’den az'
    : '%' + (x * 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
const label = (r) => (r.symbol ? assetName(r) : markets[r.key]);
const target = (r) => `data-${r.symbol ? 'asset' : 'breakdown'}="${r.key}"`;
const color = (r, i) => (r.symbol ? palette[i] || `hsl(${(i * 137.5) % 360} 56% 54%)` : hues[r.key]);

// Her dilimin tıklanabilir alanı kendi yayından ibaret.
function arc(start, end) {
  const at = (w) => [60 + 49 * Math.sin(w * 2 * Math.PI), 60 - 49 * Math.cos(w * 2 * Math.PI)].join(' ');
  return `M${at(start)} A49 49 0 ${end - start > 0.5 ? 1 : 0} 1 ${at(end)}`;
}
function donut(items, center, mini = false) {
  let pos = 0;
  const pieces = items
    .map((r, i) => {
      const gap = items.length === 1 ? 0 : Math.min(0.003, r.weight / 10);
      const shape =
        items.length === 1
          ? 'circle cx="60" cy="60" r="49"'
          : `path d="${arc(pos + gap, pos + r.weight - gap)}"`;
      pos += r.weight;
      const hit = mini ? '' : `<${shape} stroke="transparent" stroke-width="28" ${target(r)} />`;
      return hit + `<${shape} stroke="${color(r, i)}" pointer-events="none" />`;
    })
    .join('');
  return `<div class="iv-donut" aria-hidden="true"><svg viewBox="0 0 120 120" fill="none" stroke-width="15">${pieces || '<circle cx="60" cy="60" r="49" stroke="currentColor" opacity=".1"/>'}</svg><span>${center}</span></div>`;
}
export const miniRing = (rows) => donut(allocations(rows, 'markets').items, icon('invest'), true);

export function allocationView(rows, level) {
  const { items, assets, focus, base, total, groups } = allocations(rows, level);
  if (!items.length) return '<p>Dağılım için güncel değeri olan en az bir varlık gerekir.</p>';
  const isShares = assets && items.every(isStock);
  const title = focus ? markets[focus] : assets ? 'Tüm Varlıklar' : 'Piyasalar';
  const unit = !assets ? 'Piyasa' : isShares ? 'Hisse' : 'Varlık';
  const nav = assets ? `<button data-breakdown="markets">${icon('chevL')}Piyasalar</button>` : '';
  const flat =
    !assets || (focus && groups > 1)
      ? `<button data-breakdown="assets">Tüm Varlıklar${icon('chevR')}</button>`
      : '';
  const parts = items.map((r, i) => {
    const caption = assets
      ? cryptoMarket(r.market) || !focus
        ? markets[r.market]
        : ''
      : r.count + ' varlık';
    const mark = assets
      ? assetMark(r)
      : `<i class="iv-icon" style="--h:${hues[r.key]}">${icon(marketIcons[r.key])}</i>`;
    return `<button class="iv-part" ${target(r)} style="--slice:${color(r, i)}">
    ${mark}<span><b>${label(r)}</b>${caption ? `<small>${caption}</small>` : ''}</span>
    <span class="iv-weight"><b>${percent(r.weight)}</b><small>${money(r.value)}</small></span>${icon('chevR', 'chev')}</button>`;
  });
  const list =
    parts.length <= 6
      ? parts.join('')
      : parts.slice(0, 6).join('') +
        `<details class="iv-more-parts"><summary>${parts.length - 6} Varlık Daha</summary>${parts.slice(6).join('')}</details>`;
  return `<div class="iv-allocation">
 <div class="iv-break-nav">${nav}${flat}</div>
 <div class="iv-break-lead">${donut(items, `<b>${items.length}</b>${unit}`)}
 <div><span>${title}</span><strong>${money(base)}</strong>
 <small>${focus && groups > 1 ? 'Seçili varlıklardaki payı · ' + percent(base / total) : assets ? 'Güncel değere göre dağılım' : 'Ayrıntılar için bir piyasa seç.'}</small></div></div>
 <div class="iv-parts">${list}</div></div>`;
}
