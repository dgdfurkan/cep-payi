import { $, $$, esc, sheet, toast, haptic } from './ui.js';
import { icon } from './icons.js';
import { tile } from './forms.js';
import { choice, picker, updatePicker } from './controls.js';
import {
  entryTitle,
  cats,
  label,
  money,
  amountInput,
  parseMoney,
  short,
  range,
  validDate,
} from './domain.js';
import {
  analyze,
  describe,
  initialFilters,
  breakdown,
  sortOptions,
  chartNames,
  groupingNames,
  pct,
  order,
} from './analytics.js';
import { spending, spendingPopup } from './spending.js';
import { chart } from './charts.js';

const get = (key, values, def) => {
  try {
    const value = localStorage.getItem('cep-payi-' + key);
    return Object.hasOwn(values, value) ? value : def;
  } catch {
    return def;
  }
};
function remember(key, value) {
  try {
    localStorage.setItem('cep-payi-' + key, value);
  } catch {}
}
function chips(action, items, current) {
  return `<div class="seg" style="--n:${Object.keys(items).length};--i:${Object.keys(items).indexOf(current)}">${Object.entries(
    items,
  )
    .map(
      ([id, name]) =>
        `<button data-act="${action}" data-id="${id}" aria-pressed="${current === id}">${name}</button>`,
    )
    .join('')}</div>`;
}
const modes = { chart: 'Grafik', calendar: 'Takvim', table: 'Tablo' };
const keys = [
  'mode',
  'spending-day',
  'spending-slot',
  'shape',
  'inspect',
  'omit',
  'reports-reset',
  'accumulate',
  'report-filter',
  'include-all',
  'review-skips',
  'report-edit',
  'report-export',
];
export function createOverview({ read, render, edit }) {
  let filters = initialFilters(),
    excluded = new Set(),
    windowKey = '';
  let mode = get('report-mode', modes, 'chart'),
    kind = get('chart', chartNames, 'ring'),
    group = get('group', groupingNames, 'category'),
    sort = get('sort', sortOptions, 'recent'),
    cumulative = false;
  try {
    excluded = new Set(JSON.parse(localStorage.getItem('cep-payi-skipped') || '[]'));
  } catch {}
  function data() {
    const { state, selected, period } = read();
    const bound = range(state.prefs, selected, period);
    const k = period + bound.from + bound.to;
    if (windowKey !== k) {
      filters.from = filters.to = '';
      windowKey = k;
    }
    return analyze(state, selected, period, filters, excluded);
  }
  function count() {
    return [
      filters.categories.length,
      filters.query,
      filters.min != null || filters.max != null,
      filters.from || filters.to,
    ].filter(Boolean).length;
  }
  function filterButton() {
    const n = count();
    return `<button data-act="report-filter" class="pill-btn report-filter">${icon('sliders')}Filtrele${n ? ' · ' + n : ''}</button>`;
  }
  function filterPanel() {
    const { state, selected, period } = read(),
      { bounds, prefs } = data();
    const active = new Set(filters.categories);
    let excludeCategories = filters.excludeCategories;
    const sh = sheet({
      title: 'Harcama Filtreleri',
      full: true,
      right: 'Uygula',
      body: `<div class="form report-query">
    <label class="search-line">${icon('search')}<input type="search" aria-label="Ara" maxlength="100" value="${esc(filters.query)}" placeholder="İş yeri, kategori veya not ara"></label>
    <div class="pay-line"><strong>Kategoriler</strong><button class="pill-btn" data-all>Tümü</button></div>
    <div class="cat-rule"><button data-rule-mode="include">Ekle</button><button data-rule-mode="exclude">Hariç Tut</button></div>
    <div class="filter-cats">${Object.entries(cats(prefs))
      .map(
        ([id, [name]]) =>
          `<button type="button" data-pick="${id}" aria-pressed="${active.has(id)}">${tile(id)}${esc(name)}</button>`,
      )
      .join('')}</div>
    <strong>Tutar Aralığı</strong>
    <div class="pair-fields"><label class="field"><input aria-label="En Az" inputmode="decimal" data-min placeholder="En az" value="${amountInput(filters.min)}"><b>TL</b></label>
    <label class="field"><input aria-label="En Çok" inputmode="decimal" data-max placeholder="En çok" value="${amountInput(filters.max)}"><b>TL</b></label></div>
    ${
      bounds.from !== bounds.to
        ? `<strong>Dönem İçindeki Tarihler</strong>
    <div class="fields"><label class="field"><span>Başlangıç</span>${picker(filters.from || bounds.from)}</label>
    <label class="field"><span>Bitiş</span>${picker(filters.to || bounds.to)}</label></div>`
        : ''
    }
    <button class="pill-btn large" data-reset>Filtreleri Temizle</button>
    <div class="matches"></div></div>`,
      onRight: () => {
        try {
          filters = values();
          sh.close();
          render();
        } catch (e) {
          toast(e.message);
        }
      },
    });
    const find = (q) => $(q, sh.body);
    const dates = $$('[data-picker=date]', sh.body);
    for (const el of dates) {
      el.min = bounds.from;
      el.max = bounds.to;
    }
    function values() {
      const [min, max] = ['min', 'max'].map((k) => {
        const raw = find('[data-' + k + ']').value.trim();
        if (!raw) return null;
        const n = parseMoney(raw);
        if (k === 'min' && /^0+([.,]0{1,2})?$/.test(raw)) return null;
        if (!n) throw Error('Tutarı kontrol et.');
        return n;
      });
      if (min && max && min > max) throw Error('Alt sınır üst sınırdan büyük olamaz.');
      const from = dates[0]?.value ?? bounds.from,
        to = dates[1]?.value ?? bounds.to;
      if (!validDate(from) || !validDate(to) || from > to || from < bounds.from || to > bounds.to)
        throw Error('Seçili dönemin içinde geçerli bir tarih aralığı seç.');
      return {
        query: find('input[type=search]').value.trim(),
        categories: [...active],
        excludeCategories,
        min,
        max,
        from: from === bounds.from ? '' : from,
        to: to === bounds.to ? '' : to,
      };
    }
    function paint() {
      for (const b of $$('[data-pick]', sh.body))
        b.setAttribute('aria-pressed', active.has(b.dataset.pick));
      for (const b of $$('[data-rule-mode]', sh.body))
        b.setAttribute('aria-pressed', (b.dataset.ruleMode === 'exclude') === excludeCategories);
      find('.filter-cats').classList.toggle('excluding', excludeCategories);
      find('[data-all]').setAttribute('aria-pressed', active.size === 0);
      try {
        const result = analyze(state, selected, period, values(), excluded);
        find('.matches').textContent = result.count + ' İşlem · ' + money(result.total);
        sh.setRight(false);
      } catch (e) {
        find('.matches').textContent = e.message;
        sh.setRight(true);
      }
    }
    sh.body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const key = b.dataset.pick;
      if (b.hasAttribute('data-reset')) {
        active.clear();
        excludeCategories = false;
        for (const el of $$('input', sh.body)) el.value = '';
        dates.forEach((el, i) => {
          el.value = i ? bounds.to : bounds.from;
          updatePicker(el);
        });
      } else if (b.dataset.ruleMode) excludeCategories = b.dataset.ruleMode === 'exclude';
      else if (key) {
        if (active.has(key)) active.delete(key);
        else active.add(key);
      } else active.clear();
      haptic();
      paint();
    };
    sh.body.oninput = sh.body.onchange = paint;
    paint();
  }
  function tags(report) {
    const parts = [
      filters.categories.length
        ? filters.categories.map((k) => label(report.prefs, k)).join(', ') +
          (filters.excludeCategories ? ' hariç' : '')
        : null,
      filters.query ? '“' + filters.query + '”' : null,
      filters.min ? 'En az ' + money(filters.min) : null,
      filters.max ? 'En çok ' + money(filters.max) : null,
      filters.from || filters.to ? short(report.from) + ' ile ' + short(report.to) + ' arası' : null,
    ].filter(Boolean);
    return (
      (parts.length
        ? `<div class="applied"><button data-act="report-filter">${parts.map(esc).join(' · ')}</button><button data-act="reports-reset" aria-label="Filtreleri Temizle">${icon('x')}</button></div>`
        : '') +
      (report.excluded.length
        ? `<div class="applied"><button data-act="review-skips">${icon('eyeOff')}${report.excluded.length} işlem hariç tutuldu</button><button data-act="include-all">Geri Al</button></div>`
        : '')
    );
  }
  function row(e) {
    const { state } = read(),
      hidden = excluded.has(e.id);
    return `<tr class="${hidden ? 'ignored' : ''}"><td><button class="tx-name" data-act="report-edit" data-id="${e.id}">${tile(e.category, e.title)}
   <span><strong>${esc(entryTitle(e.title))}</strong><small>${esc(label(state.prefs, e.category))} · ${short(e.date)} · ${e.time}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}</span></button></td>
   <td><b>${money(e.cents)}</b></td>
   <td><button class="omit" data-act="omit" aria-pressed="${hidden}" data-id="${e.id}" aria-label="${esc(entryTitle(e.title))} · ${hidden ? 'Özete Ekle' : 'Özet Dışında Bırak'}">${icon(hidden ? 'eyeOff' : 'eye')}</button></td></tr>`;
  }
  function table(rows) {
    return `<div class="tx-wrap"><table class="tx-table"><thead><tr><th>İşlem</th><th>Tutar</th><th aria-label="Görünüm"></th></tr></thead><tbody>${order(
      rows,
      sort,
    )
      .map((e) => row(e))
      .join('')}</tbody></table></div>`;
  }
  function groupKey() {
    return kind === 'line' ? 'time' : group;
  }
  function plot(r) {
    const key = groupKey(),
      values = breakdown(r, key),
      live = values.filter((g) => g.count);
    const max = Math.max(...live.map((g) => g.total), 1);
    const single = r.from === r.to;
    const labelTime = single ? 'Saat' : 'Gün';
    const head = {
      time: single ? 'Saatlik Dağılım' : 'Günlük Dağılım',
      category: 'Kategori Dağılımı',
      merchant: 'İş Yeri Dağılımı',
    }[key];
    return `<div class="visual-card">
    <div class="shape-list">${Object.entries(chartNames)
      .map(
        ([k, v]) =>
          `<button data-act="shape" data-id="${k}" aria-pressed="${kind === k}">${icon('plot' + k)}<span>${v}</span></button>`,
      )
      .join('')}</div>
    <div class="viz-heading"><strong>${head}</strong>
    ${kind === 'line' ? `<span>${labelTime}</span>` : choice('group', 'Gruplama', { ...groupingNames, time: labelTime }, group, { compact: true })}</div>
    ${chart(kind, values, r.total, cumulative)}
    <div class="group-lines">${live
      .map(
        (g) => `<button data-act="inspect" data-id="${g.index}" style="--paint:${g.color}">
    <span class="line-icon">${key === 'category' ? tile(g.key) : `<i></i>`}</span>
    <span class="line-text"><strong>${esc(g.title)}</strong><small>${g.count} işlem · ${pct(g.total, r.total)}</small></span>
    <b>${money(g.total)}</b>${icon('chevR', 'chev')}
    ${kind === 'bar' ? `<span class="track"><i style="width:${(100 * g.total) / max}%;background:${g.color}"></i></span>` : ''}
    </button>`,
      )
      .join('')}</div></div>`;
  }
  function body() {
    const r = data();
    return (
      tags(r) +
      `<div class="report-sum">
    <div class="report-title"><strong>Toplam Harcama</strong><span>${r.count} işlem</span></div>
    <b class="total">${money(r.total)}</b>
    ${
      r.count
        ? `<div class="report-numbers"><span>İşlem Ortalaması<b>${money(r.average)}</b></span>
    <button data-act="report-edit" data-id="${r.peak.id}">En Yüksek Harcama<b>${money(r.peak.cents)}</b></button></div>`
        : ''
    }
   </div>` +
      chips(
        'mode',
        {
          ...modes,
          calendar: r.period === 'month' ? 'Takvim' : r.period === 'week' ? 'Günler' : 'Saatler',
        },
        mode,
      ) +
      (mode === 'calendar' && (r.period !== 'day' || r.count)
        ? spending({ ...r, rows: r.included, selected: read().selected })
        : mode === 'table' && r.candidates.length
          ? `<div class="table-options">${choice('sort', 'Sıralama', sortOptions, sort, { compact: true })}
   <button data-act="report-export" class="pill-btn" ${!r.count ? 'disabled' : ''}>${icon('share')}CSV</button></div>
   <p class="report-help">Göz simgesine dokunarak bir işlemi bu cihazdaki özetten çıkarabilirsin. Kayıt ve bütçe limitleri değişmez.</p>` +
            table(r.candidates)
          : r.count
            ? plot(r)
            : `<div class="summary-empty">${icon('review')}<strong>${!r.all.length ? 'Bu Dönemde Harcama Yok' : 'Özette Gösterilecek İşlem Yok'}</strong>
     ${!r.all.length ? '<button class="pill-btn" data-act="add">Harcama Ekle</button>' : count() ? '<button class="pill-btn" data-act="reports-reset">Filtreleri Temizle</button>' : '<button class="pill-btn" data-act="include-all">İşlemleri Göster</button>'}</div>`) +
      (r.count
        ? `<div class="report-foot"><span>Harcama Yapılan Gün<b>${r.distinctDays}</b></span><span>Farklı İş Yeri<b>${r.merchants}</b></span></div>`
        : '')
    );
  }
  function saveExclusions() {
    remember('skipped', JSON.stringify([...excluded]));
  }
  function toggle(id) {
    if (excluded.has(id)) excluded.delete(id);
    else excluded.add(id);
    saveExclusions();
  }
  function details(index, review = false) {
    const r = data(),
      item = review ? null : breakdown(r, groupKey())[index];
    const ids = new Set((review ? r.excluded : item?.rows || []).map((e) => e.id));
    if (!ids.size) return;
    const sh = sheet({
      title: review ? 'Hariç Tutulanlar' : item.title,
      left: 'Kapat',
      full: false,
      body: '',
    });
    function paint() {
      const rows = read().state.entries.filter((e) => ids.has(e.id)),
        active = rows.filter((e) => !excluded.has(e.id));
      const { total, average } = describe(active);
      sh.body.innerHTML = `<div class="form report-details">
      ${
        review
          ? ''
          : `<div class="report-title"><strong>${active.length} işlem · ${pct(total, data().total)}</strong><b>${money(total)}</b></div>
      <p>İşlem Ortalaması · ${money(average)}</p>`
      }
      ${table(rows)}
      <p>Kaydı düzenlemek için adına dokun. Göz simgesi yalnızca bu cihazdaki özeti değiştirir.</p></div>`;
    }
    sh.body.onclick = (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'omit') {
        haptic();
        toggle(b.dataset.id);
        render();
        paint();
      }
      if (b.dataset.act === 'report-edit') {
        sh.close();
        edit(b.dataset.id);
      }
    };
    paint();
  }
  function download() {
    const r = data();
    const clean = (v) => {
      const s = String(v);
      return '"' + (/^[\s]*[=+\-@]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
    };
    const rows = [
      ['Tarih', 'Saat', 'İş Yeri', 'Kategori', 'Tutar (TL)', 'Not'],
      ...order(r.included, sort).map((e) => [
        e.date,
        e.time,
        e.title,
        label(r.prefs, e.category),
        (e.cents / 100).toFixed(2).replace('.', ','),
        e.note || '',
      ]),
    ];
    const file = new Blob(['\uFEFF', rows.map((row) => row.map(clean).join(';')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(file),
      a = document.createElement('a');
    a.href = url;
    a.download = 'cep-payi-' + r.from + '-' + r.to + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function action(act, id) {
    if (!keys.includes(act)) return false;
    if (act === 'spending-day' || act === 'spending-slot') {
      const r = data(),
        slot = act === 'spending-slot';
      spendingPopup({
        rows: r.included,
        date: slot ? r.from : id,
        prefs: r.prefs,
        part: slot ? Number(id) : null,
        edit,
      });
      return true;
    }
    if (act === 'mode') {
      mode = id;
      remember('report-mode', mode);
    }
    if (act === 'shape') {
      kind = id;
      remember('chart', kind);
    }
    if (act === 'report-filter') {
      filterPanel();
      return true;
    }
    if (act === 'reports-reset') filters = initialFilters();
    if (act === 'inspect') {
      details(Number(id));
      return true;
    }
    if (act === 'review-skips') {
      details(null, true);
      return true;
    }
    if (act === 'include-all') {
      for (const e of data().excluded) excluded.delete(e.id);
      saveExclusions();
    }
    if (act === 'report-edit') {
      edit(id);
      return true;
    }
    if (act === 'omit') toggle(id);
    if (act === 'accumulate') cumulative = !cumulative;
    if (act === 'report-export') {
      download();
      return true;
    }
    render();
    if (act === 'shape' || (act === 'mode' && mode === 'chart')) showPlot();
    return true;
  }
  function showPlot() {
    // Kısa ekranda grafik sekmesi görünür olsa da veriler ekranın altında kalabilir.
    const plot = $(
      '.visual-card .radial,.visual-card .trend,.visual-card .col-scroll,.visual-card .group-lines button',
    );
    if (!plot) return;
    const view = plot.closest('.view');
    const delta = plot.getBoundingClientRect().bottom - view.getBoundingClientRect().bottom + 18;
    if (delta <= 24) return;
    const header = $('.appbar').getBoundingClientRect().bottom + 12;
    const positions = [$('.report-sum'), $('.visual-card').previousElementSibling, $('.shape-list')].map(
      (el) => el.getBoundingClientRect().top - header,
    );
    const top = positions.find((pos) => pos >= delta) ?? positions.at(-1);
    if (top > 0)
      view.scrollBy({
        top,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
  }
  function change(input) {
    if (input.matches('[data-select=group]')) {
      group = input.value;
      remember('group', group);
      render();
    }
    if (input.matches('[data-select=sort]')) {
      sort = input.value;
      remember('sort', sort);
      render();
    }
  }
  // Hareketler ekranındaki küçük halka, Özet ile aynı kayıtları kullanır.
  function shortcut(category) {
    const { state, selected, period } = read();
    const report =
      category === 'all'
        ? data()
        : analyze(state, selected, period, { ...initialFilters(), categories: [category] }, excluded);
    const groups = breakdown(report, 'category');
    let edge = 0;
    const stops = groups.map((g) => {
      const from = edge;
      edge += (100 * g.total) / report.total;
      return g.color + ' ' + from + '% ' + edge + '%';
    });
    return `<button class="mini-report" data-act="show-report" aria-label="Harcama Grafiğini Aç">
     ${stops.length ? `<i aria-hidden="true" style="background:conic-gradient(${stops.join(',')})"></i>` : icon('plotring')}Grafik${icon('chevR')}
   </button>`;
  }
  function openChart(category) {
    if (category !== 'all') filters = { ...initialFilters(), categories: [category] };
    mode = 'chart';
    remember('report-mode', mode);
  }
  return { action, body, filterButton, change, shortcut, openChart, showPlot };
}
