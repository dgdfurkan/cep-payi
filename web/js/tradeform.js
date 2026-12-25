import {
  assetKey,
  assetName,
  exchangeFor,
  markets,
  quoteUnit,
  tradeCents,
  trade,
  decimal,
  unit,
  withRates,
  instrument,
} from './invest.js';
import { UID, now, money } from './domain.js';
import { save, marketQuotes, model } from './store.js';
import { assetTitle, assetMark, chooseAsset } from './assetpicker.js';
import { logos } from './logos.js';
import { icon } from './icons.js';
import { picker } from './controls.js';
import { $, $$, sheet, toast, confirmDanger, esc, haptic } from './ui.js';
const format = (n, group = false) =>
  n.toLocaleString('tr-TR', { maximumFractionDigits: 8, useGrouping: group });
const keyOf = (a) => assetKey(instrument(a.market, a.symbol));
const identity = (a) => ({ ...instrument(a.market, a.symbol), name: assetTitle(a) });
export function openTrade({ original, asset, cache, emit, commit, numberField, caption }) {
  let selected = identity(asset),
    direction = original?.side || 'buy',
    requestId = 0;
  let reference,
    manualFX = !!original,
    pending = Promise.resolve(),
    adopted = false;
  const stamp = original || now();
  const sh = sheet({
    title: original ? 'İşlemi Düzenle' : 'Yatırım Ekle',
    right: 'Kaydet',
    cls: 'trade-sheet',
    onRight: submit,
    body: `<div class="form iv-edit">
  <button class="trade-selected" data-change-asset aria-label="Varlığı Değiştir"></button>
  <div class="trade-switch" role="group" aria-label="İşlem Yönü">
   <button data-side="buy">${icon('buyAsset')}Alış</button><button data-side="sell">${icon('sellAsset')}Satış</button>
  </div>
  <div class="trade-spot"><div class="trade-reference" aria-live="polite"></div><button data-use-quote class="pill-btn" hidden>${icon('arrow')}Fiyatı Kullan</button></div>
  <div class="fields trade-prices">
    ${numberField('quantity', 'widget', 'Miktar', original?.quantity)}
    ${numberField('price', 'card', 'Birim Fiyat', original?.price)}
    ${numberField('fx', 'currency', 'Kur', original && exchangeFor(original.market) ? original.fx : undefined)}
  </div>
  <button class="trade-available" data-balance hidden></button>
  <div class="temporal"><label>${icon('cal')}${picker(stamp.date)}</label><label>${icon('clock')}${picker(stamp.time, 'time')}</label></div>
  <div class="trade-total" aria-live="polite"></div>
  <details class="trade-extra" ${original?.fee || original?.note ? 'open' : ''}>
    <summary>${icon('notes')}Komisyon ve Not${icon('chevD')}</summary>
    <div class="fields">${numberField('fee', 'receipt', 'Komisyon', original?.fee || undefined)}</div>
    <input class="single" data-note maxlength="160" aria-label="Yatırım Notu" placeholder="İşlem notu" value="${esc(original?.note)}">
    <p>Saatler İstanbul saatidir. Komisyonu işlemin kendi para biriminde gir.</p>
  </details>
  <button class="big-btn" data-commit-trade>${icon('check')}${original ? 'Değişiklikleri Kaydet' : 'Yatırımı Kaydet'}</button>
  ${original ? '<button class="delete-link">İşlemi Sil</button>' : ''}
 </div>`,
  });
  const find = (s) => $(s, sh.body),
    field = (k) => find('[data-num=' + k + ']'),
    value = (k) => field(k).value.trim();
  const when = () => ({
    date: find('[data-picker=date]').value,
    time: find('[data-picker=time]').value,
  });
  const useQuote = find('[data-use-quote]'),
    spot = find('.trade-reference'),
    balance = find('[data-balance]');
  const sameOriginal = () =>
    original &&
    keyOf(original) === assetKey(selected) &&
    original.date === when().date &&
    original.time === when().time &&
    direction === original.side;
  const quantityAvailable = () => {
    const dt = when(),
      cutoff = dt.date + dt.time;
    const series = (model().investments || []).filter(
      (t) => t.id !== original?.id && assetKey(t) === assetKey(selected) && t.date + t.time <= cutoff,
    );
    return series.reduce((n, t) => n + (t.side === 'buy' ? t.quantity : -t.quantity), 0);
  };
  function header() {
    const code = assetName(selected),
      title = assetTitle(selected);
    find('[data-change-asset]').innerHTML =
      `${assetMark(selected)}<span><b>${esc(code)}</b><small>${esc(title && title !== code ? title : markets[selected.market])}</small></span><i>${selected.market === 'bist' ? 'BIST' : selected.market === 'us' ? 'ABD' : markets[selected.market]}</i>${icon('chevD')}`;
    logos(sh.body);
    const c = quoteUnit(selected.market);
    field('quantity').nextElementSibling.textContent = unit(selected);
    for (const key of ['price', 'fee']) field(key).nextElementSibling.textContent = c;
    field('fx').parentNode.hidden = !exchangeFor(selected.market);
    field('fx').nextElementSibling.textContent = c + '/TL';
  }
  function calculate() {
    const quantity = decimal(value('quantity')),
      price = decimal(value('price')),
      fee = decimal(value('fee') || 0);
    const fx = exchangeFor(selected.market) ? decimal(value('fx')) : 1;
    const amount = tradeCents({ quantity, price, side: direction, fee, fx });
    const total = find('.trade-total');
    total.innerHTML = `<span>${icon('wallet')}${direction === 'buy' ? 'Toplam Maliyet' : 'Net Satış Tutarı'}</span><b>${amount > 0 && Number.isSafeInteger(amount) ? money(amount) : 'Tutar Bekleniyor'}</b>`;
  }
  function summary() {
    for (const b of $$('[data-side]', sh.body))
      b.setAttribute('aria-pressed', b.dataset.side === direction);
    balance.hidden = direction !== 'sell' || quantityAvailable() <= 0;
    if (!balance.hidden)
      balance.innerHTML = `Eldeki Miktar · ${format(quantityAvailable(), true)} ${unit(selected)} <b>Tümünü Gir</b>`;
    calculate();
  }
  function loadPrice() {
    const id = ++requestId;
    const a = selected,
      dt = when(),
      at = Date.parse(dt.date + 'T' + dt.time + ':00+03:00');
    const past = Date.now() - at > 90000,
      fxAsset = exchangeFor(a.market);
    reference = null;
    useQuote.hidden = true;
    if (!manualFX) field('fx').value = '';
    if (adopted) {
      field('price').value = '';
      adopted = false;
    }
    summary();
    if (at > Date.now()) {
      spot.textContent = 'İşlem tarihi gelecekte olamaz.';
      pending = Promise.resolve();
      return;
    }
    const saved = sameOriginal() && original.reference;
    const show = (ref, fx) => {
      const name = assetTitle(a) || assetName(a);
      spot.innerHTML = `<small>${esc(name)} · ${saved ? 'Kayıtlı Fiyat' : past ? 'Geçmiş Fiyat' : 'Piyasa Fiyatı'}</small>
     ${ref ? `<strong>${format(ref.price, true)} ${quoteUnit(a.market)}</strong><span>${caption(ref)}</span>` : `<span>${past ? 'Seçilen zamana ait fiyat bulunamadı.' : 'Güncel fiyat alınamadı.'} Birim fiyatı girebilirsin.</span>`}
     ${fxAsset ? (fx ? `<span>${quoteUnit(a.market)}/TL · ${format(fx.price, true)} · ${caption(fx)}</span>` : !value('fx') ? '<span>İşlem kurunu gir.</span>' : '') : ''}`;
      useQuote.hidden = !ref;
    };
    if (saved) {
      reference = saved;
      show(saved);
      pending = Promise.resolve();
      return;
    }
    spot.innerHTML = `<small>${esc(assetTitle(a) || assetName(a))}</small><i class="quote-ghost" aria-label="Fiyat aranıyor"></i>`;
    pending = marketQuotes(withRates([a]), past ? at : undefined)
      .then(
        (r) => r.prices || {},
        () => ({}),
      )
      .then((prices) => {
        // Geç gelen fiyat yalnız isteği başlatan varlığa ve işlem anına ait olabilir.
        if (sh.closed || id !== requestId || selected !== a) return;
        const q = prices[assetKey(a)],
          fx = fxAsset && prices[assetKey(fxAsset)];
        if (!past) cache(prices);
        if (!manualFX && fx?.price > 0) field('fx').value = format(fx.price);
        if (q?.price > 0) {
          if (!a.name && q.name) {
            a.name = q.name;
            header();
          }
          const buying = direction === 'buy' && q.ask > 0;
          reference = {
            price: buying ? q.ask : q.price,
            at: q.at,
            source: q.source + (q.ask ? (buying ? ' · Satış' : ' · Alış') : ''),
          };
        }
        show(reference, fx);
        calculate();
      });
  }
  function submit() {
    if (sh.busy || sh.closed) return;
    const raw = {
      ...original,
      ...selected,
      ...when(),
      id: original?.id || UID(),
      side: direction,
      quantity: value('quantity'),
      price: value('price'),
      fee: value('fee') || 0,
      fx: value('fx'),
      note: find('[data-note]').value,
    };
    if (!(decimal(raw.quantity) > 0)) {
      field('quantity').focus();
      return toast('Miktarı gir.');
    }
    if (!(decimal(raw.price) > 0)) {
      field('price').focus();
      return toast('Birim fiyatı gir veya gösterilen fiyatı kullan.');
    }
    const button = find('[data-commit-trade]');
    button.disabled = true;
    sh.body.inert = true;
    button.textContent = 'Kaydediliyor…';
    return commit(
      sh,
      async () => {
        await pending;
        if (sh.closed) throw Error('Kayıt iptal edildi.');
        const clean = trade({ ...raw, name: selected.name, fx: value('fx'), reference });
        await save('trade', { ...clean, rev: original?.rev || '' });
        emit();
      },
      original ? 'İşlem güncellendi.' : 'Yatırım kaydedildi.',
    ).finally(() => {
      sh.body.inert = false;
      button.disabled = false;
      button.textContent = 'Kaydet';
    });
  }
  find('[data-change-asset]').onclick = () =>
    chooseAsset((next) => {
      if (assetKey(next) === assetKey(selected)) return;
      selected = next;
      manualFX = false;
      for (const k of ['quantity', 'price', 'fee', 'fx']) field(k).value = '';
      header();
      loadPrice();
    }, selected.market);
  useQuote.onclick = () => {
    if (!reference) return;
    haptic();
    adopted = true;
    field('price').value = format(reference.price);
    calculate();
    if (!value('quantity')) field('quantity').focus();
  };
  balance.onclick = () => {
    field('quantity').value = format(quantityAvailable());
    calculate();
  };
  for (const b of $$('[data-side]', sh.body))
    b.onclick = () => {
      if (b.dataset.side === direction) return;
      direction = b.dataset.side;
      haptic();
      loadPrice();
    };
  sh.body.oninput = (e) => {
    if (e.target === field('price')) adopted = false;
    if (e.target === field('fx')) manualFX = true;
    if (e.target.dataset.num) calculate();
  };
  sh.body.onchange = (e) => {
    if (e.target.dataset.picker) {
      manualFX = !!sameOriginal();
      if (manualFX) field('fx').value = format(original.fx);
      loadPrice();
    }
  };
  if (original)
    find('.delete-link').onclick = async () => {
      if (await confirmDanger(assetName(original) + ' işlemini silmek istiyor musun?', 'İşlemi Sil'))
        commit(sh, () => save('trade-remove', original), 'İşlem silindi.');
    };
  find('[data-commit-trade]').onclick = submit;
  header();
  loadPrice();
}
