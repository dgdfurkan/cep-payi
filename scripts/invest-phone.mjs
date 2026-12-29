import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { testOrdering, testRefresh } from './portfolio-phone.mjs';
export async function testInvest({ p, act, wait, fill, shot, tap, choose }) {
  const sample = readFileSync('docs/yatirim-ornek.json', 'utf8');
  const update = async (action = 'close') => {
    await tap('.sheet-root.open:not([inert]) [data-sheet=' + action + ']');
    await wait(360);
  };
  await act('add');
  await fill('.speech textarea', 'Migros 32 TL');
  await tap('.category-field');
  await tap('[data-key=ev]');
  await wait(400);
  await tap('.commit');
  await wait(400);
  await act('add');
  await fill('.speech textarea', 'Migros 49 TL');
  assert.match(await p.locator('.category-field').innerText(), /Ev/);
  await update();
  await act('tab', 'settings');
  await act('learned');
  assert.match(await p.locator('[data-remove-rule]').innerText(), /Migros/);
  await update();
  await act('trade-import');
  await fill('.iv-import textarea', '[{"symbol":"?"}]');
  await tap('[data-iv=preview]');
  assert.match(await p.locator('.iv-preview').innerText(), /1\. satır/);
  await fill('.iv-import textarea', sample);
  await tap('[data-iv=preview]');
  assert.match(await p.locator('.iv-preview').innerText(), /5 yeni/);
  await shot('yatirim-onizleme');
  await update('right');
  await act('trade-import');
  await fill('.iv-import textarea', sample);
  await tap('[data-iv=preview]');
  assert.match(await p.locator('.iv-preview').innerText(), /0 yeni işlem · 5 yinelenen/);
  await update();
  await act('tab', 'budget');
  await shot('butce-portfoy');
  await act('portfolio');
  assert.equal(await p.locator('.sheet-root.open').count(), 0);
  await p.setViewportSize({ width: 390, height: 950 });
  await shot('finans');
  assert.ok((await p.locator('.iv-bars [data-asset] > .asset-mark').count()) >= 2);
  assert.match(await p.locator('.iv-bars [data-asset] strong small').first().innerText(), /%/);
  await testOrdering({ p, tap, shot, choose });
  assert.equal(await p.locator('.iv-list [data-asset]').count(), 5);
  const total = () => p.locator('.iv-hero > strong').first().innerText();
  await choose('comparison', 'day');
  await p.waitForSelector('.iv-compare-info');
  const change = () => p.locator('.iv-hero .iv-return').innerText();
  assert.match(await change(), /\+805,00 TL/);
  assert.match(await p.locator('.iv-list [data-asset="bist:THYAO"]').innerText(), /\+180,00 TL/);
  assert.equal(await p.locator('.iv-list [data-asset]').first().getAttribute('data-asset'), 'us:AAPL');
  await shot('portfoy-24-saat');
  await tap('.iv-list [data-asset="bist:THYAO"]');
  assert.match(await p.locator('.iv-hero').innerText(), /Son 24 Saat/);
  assert.match(await change(), /\+180,00 TL/);
  assert.match(await p.locator('.iv-quote').innerText(), /Başlangıç Fiyatı/);
  await tap('[data-fin-back]');
  await p.waitForSelector('[data-window=day]');
  await tap('[data-window=week]');
  await tap('[data-window=month]');
  await wait(920);
  assert.match(await p.locator('[data-select=comparison]').innerText(), /Son 1 Ay/);
  assert.match(await p.locator('.iv-alert').innerText(), /1 varlık/);
  assert.match(await change(), /-195,00 TL/);
  await p.setViewportSize({ width: 320, height: 665 });
  await shot('portfoy-ay-dar');
  await choose('scope', 'missing');
  assert.equal(await p.locator('.iv-list [data-asset]').count(), 1);
  await choose('scope', 'all');
  await tap('[data-window=week]');
  assert.match(await change(), /\+205,00 TL/);
  await choose('scope', 'loss');
  assert.equal(await p.locator('.iv-list [data-asset]').count(), 2);
  assert.match(await change(), /-595,00 TL/);
  await choose('scope', 'all');
  await tap('[data-window=cost]');
  await p.setViewportSize({ width: 390, height: 950 });
  assert.equal(await total(), '55.055,00 TL');
  await tap('[data-iv=share]');
  await shot('dagilim');
  await tap('.iv-part[data-breakdown=bist]');
  assert.match(await p.locator('.iv-parts').innerText(), /THYAO/);
  assert.equal(await p.locator('.iv-weight b').innerText(), '%100');
  await tap('button[data-breakdown=assets]');
  assert.equal(await p.locator('.iv-part').count(), 5);
  await tap('button[data-breakdown=markets]');
  await tap('[data-iv=history]');
  await p.waitForSelector('.iv-curve');
  await shot('portfoy-gecmis');
  assert.match(await p.locator('.iv-h-top').innerText(), /2 Hisse/);
  const curve = p.locator('.iv-curve');
  const selected = () => p.locator('.iv-h-day time').innerText();
  assert.equal(await selected(), '5 Ocak 2027');
  await curve.press('Home');
  assert.equal(await selected(), '10 Haziran 2025');
  await curve.press('End');
  assert.equal(await selected(), '5 Ocak 2027');
  await tap('[data-h-period="30"]');
  assert.ok(Number(await curve.getAttribute('aria-valuemax')) < 30);
  await tap('[data-h-unit=pct]');
  assert.match(await p.locator('.iv-h-read strong').innerText(), /%/);
  await tap('.iv-extremes button');
  await tap('[data-h-period=all]');
  await tap('[data-h-unit=gain]');
  await tap('[data-iv=share]');
  await tap('[data-iv=filter]');
  await tap('[data-key="us:AAPL"]');
  await update('right');
  assert.equal(await total(), '37.730,00 TL');
  assert.equal(await p.locator('.iv-list [data-asset]').count(), 4);
  await choose('market', 'gold');
  assert.equal(await total(), '28.850,00 TL');
  await p.setViewportSize({ width: 320, height: 568 });
  await shot('altin-secili');
  await tap('[data-iv=reset]');
  await tap('.iv-list [data-asset="us:AAPL"]');
  await p.waitForSelector('.iv-curve');
  assert.equal(
    await p.locator('.iv-h-read strong').innerText(),
    await p.locator('.iv-return').evaluate((n) => n.firstChild.textContent.trim()),
  );
  await shot('abd-hisse');
  await testRefresh({ p, tap, shot });
  await tap('[data-trade]');
  await fill('[data-num=quantity]', '3');
  await update('right');
  await tap('[data-fin-back]');
  await wait(300);
  assert.equal(await total(), '58.520,00 TL');
  await tap('[data-iv=sessions]');
  await tap('[data-session=bist-open]');
  assert.equal(await p.locator('[data-session]').count(), 18);
  assert.match(await p.locator('[data-session=bist-open]').innerText(), /10:15/);
  await tap('[data-session=bist-noon]');
  await tap('[data-time-slot=bist-noon]');
  await tap('.ir-time [data-picker=time]');
  await tap('[data-minute="45"]');
  await update('right');
  await update('right');
  assert.match(await p.locator('[data-session=bist-noon]').innerText(), /13:45/);
  await shot('seans-dar');
  await p.setViewportSize({ width: 390, height: 926 });
  await tap('[data-session=us-close]');
  await tap('[data-time-slot=us-close]');
  await tap('[data-offset="30"]');
  await shot('rapor-saati');
  await update('right');
  assert.match(await p.locator('[data-session=us-close]').innerText(), /00:30/);
  await p.locator('.ir-plans').evaluate((el) => (el.parentElement.scrollTop = 0));
  await shot('seans');
  await tap('[data-session=binance-morning]');
  await tap('[data-session=binancetr-evening]');
  await tap('[data-session=fx-noon]');
  await tap('[data-session=gold-evening]');
  await shot('piyasa-raporlari');
  await update('right');
  await tap('[data-iv=add]');
  await tap('[data-market=fx]');
  await tap('[data-pick-asset=EUR]');
  await fill('[data-num=quantity]', '10');
  await fill('[data-num=price]', '45,5');
  await p.setViewportSize({ width: 390, height: 844 });
  await shot('yatirim-ekle');
  await update('right');
  assert.equal(await total(), '59.020,00 TL');
  await tap('[data-fin-add]');
  await shot('hisse-ara');
  await fill('.asset-query input', 'Türk Hava');
  await tap('[data-star=THYAO]');
  await tap('[data-pick-asset=THYAO]');
  await tap('[data-change-asset]');
  await fill('.asset-query input', 'altın s1');
  await tap('[data-pick-asset="ALTIN.S1"]');
  await wait(1350);
  assert.match(await p.locator('.trade-selected').innerText(), /ALTIN\.S1/);
  assert.match(await p.locator('.trade-reference').innerText(), /Darphane Altın Sertifikası/);
  await tap('[data-use-quote]');
  assert.equal(await p.locator('[data-num=price]').inputValue(), '65,75');
  await fill('[data-num=quantity]', '20');
  await shot('altin-sertifikasi');
  await update('right');
  assert.equal(await total(), '60.335,00 TL');
  await tap('[data-fin-add]');
  // Yavaş görsel beklerken şirketi seçip fiyat alabilmeliyiz.
  // Kurmaca şirket için dışarıya gerçek bir istek gönderilmez.
  await p.evaluate(() => {
    const original = window.fetch;
    window.logoProbe = [];
    window.fetch = (url, ...rest) => {
      if (String(url).includes('/TSTXYZ') && !String(url).includes('M-GOK'))
        return Promise.resolve(new Response(null, { status: 404 }));
      if (String(url).endsWith('/TSTXYZ.png'))
        return new Promise((resolve) => window.logoProbe.push(resolve));
      return original(url, ...rest);
    };
    window.restoreImages = () => {
      window.fetch = original;
    };
  });
  await fill('.asset-query input', 'deneme');
  await p.waitForFunction(() => window.logoProbe.length > 0);
  await tap('[data-pick-asset=TSTXYZ]');
  await p.waitForSelector('.trade-reference strong');
  assert.match(await p.locator('.trade-reference').innerText(), /32,5 TL/);
  const mark = p.locator('.trade-selected .asset-mark');
  assert.match(await mark.getAttribute('class'), /logo-loading/);
  // Yerleşimi, sayfanın açılış animasyonundan bağımsız ölç.
  const geometry = () =>
    mark.evaluate((el) => [
      el.offsetLeft,
      el.offsetTop,
      el.offsetWidth,
      el.offsetHeight,
      el.nextElementSibling.offsetLeft,
    ]);
  const box = await geometry();
  assert.equal(await p.evaluate(() => window.logoProbe.length), 1);
  await p.evaluate(() => {
    window.logoProbe[0](new Response(null, { status: 404 }));
  });
  await p.waitForSelector('.trade-selected .asset-mark:not(.logo-loading)');
  assert.equal(await mark.innerText(), 'TS');
  assert.deepEqual(await geometry(), box);
  // İlk deneme 404 döndü. Yenileme iki dakikalık beklemeyi atlar ve aynı simgeyi günceller.
  await p.evaluate(async () => {
    const { refreshLogo } = await import('./js/logos.js');
    window.logoRetry = refreshLogo({ market: 'bist', symbol: 'TSTXYZ' });
  });
  await p.waitForFunction(() => window.logoProbe.length === 2);
  assert.equal(
    await p.evaluate(async () => {
      window.restoreImages();
      window.logoProbe[1](await fetch('./icons/180.png'));
      return window.logoRetry;
    }),
    'updated',
  );
  await p.waitForSelector('.trade-selected .asset-mark.logo-ready img');
  assert.deepEqual(await geometry(), box);
  // Harici kaynakların tümü kapalı olsa da yerel BIST arşivi kullanılabilmeli.
  assert.equal(
    await p.evaluate(async () => {
      const { refreshLogo } = await import('./js/logos.js');
      const get = window.fetch;
      window.fetch = (url, ...args) =>
        String(url).includes('/AAGYO')
          ? Promise.resolve(new Response(null, { status: 404 }))
          : get(url, ...args);
      try {
        return await refreshLogo({ market: 'bist', symbol: 'AAGYO' });
      } finally {
        window.fetch = get;
      }
    }),
    'updated',
  );
  await update();
  await tap('[data-fin-add]');
  await tap('[data-market=binance]');
  await tap('[data-pick-asset=BTC]');
  assert.equal(await p.locator('[data-num=fx]').inputValue(), '42');
  await fill('[data-num=quantity]', '0,002');
  await fill('[data-num=price]', '43000');
  await shot('bitcoin');
  await update('right');
  assert.equal(await total(), '64.535,00 TL');
  await tap('[data-fin-add]');
  await tap('[data-market=binance]');
  await tap('[data-exchange=binancetr]');
  await tap('[data-pick-asset=BTC]');
  await fill('[data-num=quantity]', '0,001');
  await fill('[data-num=price]', '2050000');
  await update('right');
  assert.equal(await total(), '66.645,00 TL');
  await tap('[data-fin-back]');
  await wait(320);
  await act('tab', 'home');
  assert.equal(await p.locator('.task').count(), 1);
  await p.reload({ waitUntil: 'networkidle' });
  await act('tab', 'budget');
  await act('portfolio');
  await wait(460);
  assert.equal(await total(), '66.645,00 TL');
  assert.equal(await p.locator('[data-select=assetSort]').getAttribute('value'), 'gain');
  assert.equal(await p.locator('[data-iv=direction]').getAttribute('data-direction'), 'asc');
  await tap('[data-iv=sessions]');
  assert.equal(await p.locator('[data-session][aria-checked=true]').count(), 7);
  assert.match(await p.locator('[data-session=bist-noon]').innerText(), /13:45/);
  assert.match(await p.locator('[data-session=us-close]').innerText(), /00:30/);
  await update();
  await act('tab', 'home');
  await act('add');
  await fill('.speech textarea', 'A101 250 TL');
  await tap('.commit');
  await wait(390);
  await act('add');
  await fill('.speech textarea', 'Dün kahve 85 TL');
  await tap('.commit');
  await wait(390);
  await shot('gun-dagilim');
  await act('period', 'week');
  await shot('hafta-dagilim');
  await tap('[data-act=spending-day][data-id="2027-01-04"]');
  assert.match(await p.locator('.sp-total').innerText(), /85,00/);
  await update();
  await act('period', 'month');
  await shot('ay-takvim');
  await tap('[data-act=spending-day][data-id="2027-01-05"]');
  assert.equal(await p.locator('.sp-items button').count(), 2);
  assert.match(await p.locator('.sp-total').innerText(), /282,00/);
  await shot('gun-karti');
  await update();
  await act('tab', 'report');
  await act('mode', 'calendar');
  await tap('[data-act=spending-day][data-id="2027-01-05"]');
  assert.match(await p.locator('.sp-total').innerText(), /282,00/);
  await update();
  await p.setViewportSize({ width: 320, height: 568 });
  await shot('dar-takvim');
  await p.setViewportSize({ width: 390, height: 1080 });
  await act('tab', 'settings');
  await act('trade-import');
  const extra = [
    ['ASELS', 20, 285],
    ['TRALT', 80, 51],
    ['DSTKF', 6, 419],
    ['ARMGD', 40, 61],
  ].map(([symbol, quantity, price]) => ({
    symbol,
    quantity,
    price,
    date: '2025-06-10',
    market: 'bist',
  }));
  await fill('.iv-import textarea', JSON.stringify(extra));
  await tap('[data-iv=preview]');
  await update('right');
  await act('tab', 'budget');
  await act('portfolio');
  await choose('market', 'bist');
  await tap('[data-iv=share]');
  await p.waitForSelector('.iv-part[data-asset="bist:TRALT"]');
  assert.equal(await p.locator('.iv-part').count(), 6);
  assert.equal(await p.locator('.iv-part').first().getAttribute('data-asset'), 'bist:ASELS');
  await wait(700);
  await shot('bist-dagilim');
  await tap('button[data-breakdown=markets]');
  assert.equal(await p.locator('.iv-weight b').innerText(), '%100');
  const touchSlice = async (selector) => {
    const point = await p.locator('.iv-donut ' + selector).evaluate((el) => {
      const p = el.getPointAtLength(el.getTotalLength() / 2).matrixTransform(el.getScreenCTM());
      return { x: p.x, y: p.y };
    });
    await p.touchscreen.tap(point.x, point.y);
  };
  await touchSlice('circle[data-breakdown=bist]');
  await p.waitForSelector('.iv-part[data-asset="bist:THYAO"]');
  await touchSlice('path[data-asset="bist:THYAO"]');
  await p.waitForSelector('.iv-curve');
  await shot('hisse-gecmis');
  const rect = await curve.boundingBox();
  await p.touchscreen.tap(rect.x + 10, rect.y + 45);
  const touched = await selected();
  assert.notEqual(touched, '5 Ocak 2027');
  await tap('[data-h-unit=pct]');
  assert.equal(await selected(), touched);
  await tap('[data-h-unit=gain]');
  await tap('[data-fin-back]');
  await wait(310);
  assert.equal(await p.locator('.iv-part').count(), 6);
  await tap('[data-iv=history]');
  await p.waitForSelector('.iv-curve');
  assert.match(await p.locator('.iv-h-top').innerText(), /5 Hisse/);
  await shot('bist-gecmis');
  await p.setViewportSize({ width: 320, height: 650 });
  await shot('dar-gecmis');
  await tap('[data-iv=gain]');
  await choose('market', 'all');
  await tap('[data-iv=share]');
  await tap('[data-breakdown=assets]');
  await tap('.iv-more-parts summary');
  assert.ok(await p.locator('.iv-more-parts button').last().isVisible());
  console.log(
    'Portföy, geciken fiyat ve logo, ALTIN.S1, iki kripto piyasası, seans tercihleri ve takvim doğrulandı.',
  );
}
