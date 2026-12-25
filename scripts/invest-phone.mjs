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
  await testOrdering({ p, tap, shot, choose });
  assert.equal(await p.locator('.iv-list [data-asset]').count(), 5);
  const total = () => p.locator('.iv-hero > strong').first().innerText();
  assert.equal(await total(), '55.055,00 TL');
  await tap('[data-iv=share]');
  await shot('dagilim');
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
  await tap('[data-session=us-close]');
  await shot('seans');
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
  assert.equal(await p.locator('[data-session][aria-checked=true]').count(), 2);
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
  console.log(
    'Portföy, geciken fiyat ve logo, ALTIN.S1, iki kripto piyasası, seans tercihleri ve takvim doğrulandı.',
  );
}
