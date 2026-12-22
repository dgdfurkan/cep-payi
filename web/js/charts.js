import { esc } from './ui.js';
import { money } from './domain.js';
import { pct } from './analytics.js';

const polar = (r, angle) =>
  [100 + r * Math.sin(angle), 100 - r * Math.cos(angle)].map((n) => n.toFixed(3)).join(' ');
const hint = (g) => esc(g.title + ' · ' + money(g.total) + ' · ' + g.count + ' işlem');
const compact = (cents) =>
  (cents / 100).toLocaleString('tr-TR', {
    maximumFractionDigits: cents >= 1000000 ? 1 : 2,
    notation: cents >= 1000000 ? 'compact' : 'standard',
  });
const focus = (g) => `data-act="inspect" data-id="${g.index}" aria-label="${hint(g)}"`;
function circular(rows, total, ring) {
  const groups = rows.filter((g) => g.total),
    tau = Math.PI * 2;
  const biggest = groups.reduce((a, g) => (a.total >= g.total ? a : g));
  let offset = 0;
  const slices = groups
    .map((g, i) => {
      const a = offset,
        b = offset + (tau * g.total) / total;
      offset = b;
      const wide = Number(b - a > Math.PI),
        radius = 95;
      const shape = ring
        ? `<circle cx="100" cy="100" r="78" transform="rotate(-90 100 100)" stroke="${g.color}" fill="none" stroke-width="33" stroke-dasharray="${Math.max(0.1, 78 * (b - a) - (groups.length === 1 ? 0 : Math.min(2, 20 * (b - a))))} 500" stroke-dashoffset="${-78 * a}"/>`
        : groups.length === 1
          ? `<circle cx="100" cy="100" r="95" fill="${g.color}"/>`
          : `<path d="M100 100 L${polar(radius, a)} A95 95 0 ${wide} 1 ${polar(radius, b)} Z" stroke="var(--card)" stroke-width="1.4" stroke-linejoin="round" fill="${g.color}"/>`;
      const [x, y] = polar(groups.length === 1 ? 0 : 60, (a + b) / 2).split(' ');
      const share =
        !ring && g.total / total >= 0.105
          ? `<text x="${x}" y="${y}" dy=".35em" text-anchor="middle">${pct(g.total, total)}</text>`
          : '';
      return `<g role="button" tabindex="0" ${focus(g)} class="sector" style="--delay:${Math.min(i, 10) * 32}ms"><title>${hint(g)}</title>${shape}${share}</g>`;
    })
    .join('');
  return `<div class="radial ${ring ? 'donut' : 'pie'}"><svg viewBox="0 0 200 200" aria-label="${ring ? 'Halka' : 'Pasta'} Grafiği">${slices}</svg>
 ${ring ? `<button class="ring-label" ${focus(biggest)}><small>En Büyük Pay</small><b>${pct(biggest.total, total)}</b><strong>${esc(biggest.title)}</strong></button>` : ''}</div>`;
}
function columns(groups) {
  const peak = Math.max(...groups.map((g) => g.total), 1);
  return `<div class="col-scroll"><div class="col-canvas" style="--n:${groups.length}">
 ${groups
   .map(
     (g, i) => `<button class="one-col" ${focus(g)} ${g.total ? '' : 'disabled'} title="${hint(g)}">
 <span class="col-track"><i style="--v:${(g.total * 100) / peak}%;--paint:${g.color};--delay:${Math.min(i, 15) * 30}ms">
 ${g.total ? `<b>${compact(g.total)}</b>` : ''}</i></span>
 <span class="col-title">${esc(g.caption || g.title)}</span></button>`,
   )
   .join('')}
 </div></div>`;
}
function line(points, accumulate) {
  let running = 0;
  const values = points.map((g) => {
    running += g.total;
    return accumulate ? running : g.total;
  });
  const max = Math.max(...values, 1);
  const xy = values.map((v, i) => [
    14 + (i * 282) / Math.max(1, points.length - 1),
    147 - (v / max) * 122,
  ]);
  const length = xy.reduce(
    (n, [x, y], i) => (i ? n + Math.hypot(x - xy[i - 1][0], y - xy[i - 1][1]) : 0),
    0,
  );
  const path = xy.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
  const first = points[0].title,
    last = points.at(-1).title;
  return `<div class="trend"><div class="trend-head"><span>En Yüksek · ${money(max)}</span>
 <button data-act="accumulate" aria-pressed="${accumulate}">Birikimli</button></div>
 <svg viewBox="0 0 310 175" aria-label="${accumulate ? 'Birikimli ' : ''}Harcama Grafiği">
 <defs><linearGradient id="spend-fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--pc)" stop-opacity=".3"/><stop offset="1" stop-color="var(--pc)" stop-opacity=".015"/></linearGradient></defs>
 ${[25, 66, 106, 147].map((y) => `<path d="M14 ${y}H296" stroke="var(--sep)" stroke-dasharray="3 4"/>`).join('')}
 <path class="area" d="${path}L296 147H14Z" fill="url(#spend-fade)"/>
 <path class="slope" style="--length:${Math.ceil(length)}" d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>
 ${xy
   .map(([x, y], i) => {
     const item = points[i];
     return `${i === 0 || i === points.length - 1 || (i % Math.ceil(points.length / 5) === 0 && i < points.length - 3) ? `<text class="axis-label" x="${x}" y="166" text-anchor="middle">${item.caption}</text>` : ''}
   ${item.total ? `<g role="button" tabindex="0" ${focus(item)}><title>${esc(item.title)} · ${money(values[i])}</title><circle cx="${x}" cy="${y}" r="4" stroke="var(--card)" stroke-width="2" fill="var(--accent)"/><circle cx="${x}" cy="${y}" r="9" fill="transparent"/></g>` : ''}`;
   })
   .join('')}
 </svg><div class="trend-labels"><span>${first}</span><span>${last}</span></div></div>`;
}
export function chart(kind, groups, total, accumulate) {
  if (!total || !groups.length) return '';
  if (kind === 'ring' || kind === 'pie') return circular(groups, total, kind === 'ring');
  if (kind === 'column') return columns(groups);
  if (kind === 'line') return line(groups, accumulate);
  return '';
}
