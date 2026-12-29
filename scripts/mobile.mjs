import { chromium, webkit } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const engine = process.argv[2] || 'webkit';
const folder = 'test-results/' + engine;
mkdirSync(folder, { recursive: true });
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};
const base = '/cep-payi/';
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/api/market' && process.argv.includes('--invest')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { assets, catalog, history, compareAt } = JSON.parse(body),
        prices = {};
      if (catalog) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            rows: catalog === 'bist' ? [['TSTXYZ', 'Deneme Anonim Şirketi']] : [['BTC', 'Bitcoin']],
          }),
        );
        return;
      }
      const values = {
        TSTXYZ: 32.5,
        'ALTIN.S1': 65.75,
        BTC: 50000,
        USDT: 42,
        ASELS: 320,
        ARMGD: 58,
        TRALT: 48,
        DSTKF: 410,
        THYAO: 312,
        AAPL: 165,
        GRA: 5100,
        CEYREKALTIN: 8450,
        USD: 42,
        EUR: 50,
      };
      if (compareAt) {
        const days = (Date.parse('2027-01-05T18:42:00+03:00') - compareAt) / 86400000;
        assert.ok([1, 7, 31].includes(days));
        const reference = {
          THYAO: days === 1 ? 300 : 340,
          AAPL: 175,
          USD: 40,
          GRA: 5000,
          CEYREKALTIN: 8250,
        };
        for (const a of assets) {
          if (days === 31 && a.symbol === 'GRA') continue;
          prices[a.market + ':' + a.symbol] = {
            price: reference[a.symbol],
            at: compareAt - 60000,
            source: 'Örnek Dönem',
          };
        }
        await new Promise((ok) => setTimeout(ok, days === 7 ? 820 : 60));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ prices }));
        return;
      }
      if (history) {
        assert.deepEqual(Object.keys(history).sort(), ['market', 'symbol', 'year']);
        const { market, symbol, year } = history;
        const closes = [];
        for (let d = Date.UTC(year, 0, 1); d <= Date.UTC(2027, 0, 5); d += 86400000) {
          const dt = new Date(d);
          if ([0, 6].includes(dt.getUTCDay())) continue;
          const n = (d - Date.UTC(2025, 5, 10)) / 86400000;
          const k = n * 0.001 + symbol.length;
          const factor =
            0.85 +
            0.00024 * n +
            0.09 * Math.sin(n * 0.024 + k) +
            0.02 * Math.cos(n * 0.21) +
            0.041 * Math.sin(n * 1.31) * Math.sin(n * 2.8);
          closes.push([
            dt.toISOString().slice(0, 10),
            values[symbol] * (symbol === 'USD' ? 0.95 + n * 0.00008 : factor),
          ]);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ history: { key: market + ':' + symbol, closes, splits: [] } }));
        return;
      }
      if (assets[0]?.symbol === 'THYAO' && assets.length === 1)
        await new Promise((ok) => setTimeout(ok, 1250));
      for (const a of assets)
        prices[a.market + ':' + a.symbol] = {
          price: a.market === 'binancetr' && a.symbol === 'BTC' ? 2110000 : values[a.symbol],
          source: 'Örnek Piyasa',
          at: Date.parse('2027-01-05T18:10:00+03:00'),
        };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ prices }));
      return;
    }
    if (req.url === '/api/link/start') {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 'BOT_SETUP', error: 'Bot kurulumu eksik.' }));
      return;
    }
    if (!req.url.startsWith(base)) throw Error();
    const { pathname } = new URL(req.url, 'http://localhost');
    const path = pathname === base ? '/index.html' : '/' + pathname.slice(base.length);
    const type = types[extname(path)];
    if (!type || !/^\/(?:[a-z]+\/)?[\w-]+\.\w+$/.test(path)) throw Error();
    const bytes = await readFile('.wrangler/pages' + path);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(
      path === '/index.html'
        ? bytes
            .toString()
            .replace(/<meta name="cep-api" content="[^"]*"/, '<meta name="cep-api" content=""')
        : bytes,
    );
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
server.unref();
const { port } = server.address();
import assert from 'node:assert/strict';
const b = await { chromium, webkit }[engine].launch({ headless: true });
const options = {
  viewport: { width: 375, height: 667 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'tr-TR',
  timezoneId: 'Europe/Istanbul',
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
};
import { keyboardCase, linkedPhone } from './ios.mjs';
// İstekleri yalnızca yerel deneme sunucusuna yönlendiren senaryoda servis işçisini ayrı sına.
const c = await b.newContext(
  process.argv.includes('--sync') ? { ...options, serviceWorkers: 'block' } : options,
);
const p = await c.newPage();
p.setDefaultTimeout(7000);
const errors = [];
p.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.message);
});
if (process.argv.includes('--invest'))
  p.on('response', (r) => {
    if (r.request().resourceType() === 'image' && r.status() >= 400)
      console.log('Görsel Bulunamadı', r.status(), new URL(r.url()).pathname.split('/').pop());
  });
p.on('console', (m) => {
  if (m.type() === 'error') console.log('Console', m.text().slice(0, 200));
});
await p.clock.setFixedTime(new Date('2027-01-05T18:42:00+03:00'));
const wait = (ms) => p.waitForTimeout(ms);
const tap = async (s) => {
  await p.locator(s).first().tap();
  await wait(140);
};
const act = async (a, id) => tap('[data-act="' + a + '"]' + (id ? '[data-id="' + id + '"]' : ''));
const choose = async (key, id) => {
  await tap('[data-select=' + key + ']');
  await tap('.choice-sheet [data-option="' + id + '"]');
  await wait(375);
  assert.equal(
    await p
      .locator('[data-select=' + key + ']')
      .first()
      .getAttribute('value'),
    id,
  );
};
const shot = async (name, delay = 460) => {
  await wait(delay);
  const rect = await p.evaluate(() => [
    innerWidth,
    document.body.scrollWidth,
    document.querySelector('.view').scrollWidth,
    document.querySelector('.sheet-root.open .sheet-body')?.scrollWidth || 0,
  ]);
  console.log(name, rect);
  await p.screenshot({ path: folder + '/' + name + '.png', scale: 'css', animations: 'disabled' });
  assert.ok(rect.every((i) => i <= rect[0] + 1));
};
const fill = (s, v) => p.locator(s).last().fill(v);
const entry = async (text) => {
  await act('add');
  await fill('.speech textarea', text);
  await tap('.commit');
  await wait(370);
};
try {
  await p.goto('http://127.0.0.1:' + port + base, { waitUntil: 'networkidle' });
  await p.waitForSelector('.empty-hero');
  if (process.argv.includes('--housing')) {
    const { testHousing } = await import('./housing-phone.mjs');
    await testHousing({ p, act, tap, wait, fill, shot });
    assert.deepEqual(errors, []);
  } else if (process.argv.includes('--sync')) {
    const { testSync } = await import('./sync-phone.mjs');
    await testSync({ p, act, tap, wait, fill, shot });
    assert.deepEqual(errors, []);
  } else if (process.argv.includes('--invest')) {
    const { testInvest } = await import('./invest-phone.mjs');
    await testInvest({ p, act, wait, fill, shot, tap, choose });
    assert.deepEqual(errors, []);
  } else if (process.argv.includes('--categories')) {
    const { testCategories } = await import('./category-phone.mjs');
    await testCategories({ p, act, wait, fill, shot, tap });
    assert.deepEqual(errors, []);
  } else if (process.argv.includes('--reports')) {
    const { testReports } = await import('./report-phone.mjs');
    await testReports({ p, act, shot, tap, wait, choose, entry });
    assert.deepEqual(errors, []);
  } else if (process.argv.includes('--bills')) {
    const { testBills } = await import('./bill-phone.mjs');
    await testBills({ p, act, shot, tap, wait, fill });
    assert.deepEqual(errors, []);
  } else await testApp();
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-750));
  await p.screenshot({ path: folder + '/hata.png', scale: 'css' });
  throw e;
} finally {
  if (server.listening) server.close();
  await b.close();
}
async function testApp() {
  await shot('bos');
  await act('add');
  await shot('ekle');
  await fill('.speech textarea', 'Migros’ta iki yüz kırk beş lira elli kuruş harcadım.');
  await shot('taslak');
  await keyboardCase(p);
  assert.equal(await p.locator('.title').inputValue(), 'Migros');
  assert.equal(await p.locator('.amount input').inputValue(), '245,50');
  await tap('.commit');
  await wait(420);
  await entry('Dün öğle yemeği 400 TL');
  await entry('Bugün 120 TL taksi');
  await entry('Starbucks 115 lira');
  await entry('Dün Migros 756,25 TL');
  await act('tab', 'budget');
  const periodIs = async (id) =>
    assert.equal(await p.locator('[data-act=period][aria-pressed=true]').getAttribute('data-id'), id);
  await periodIs('day');
  await act('period', 'month');
  await act('limit', 'all');
  await fill('[data-limit=day]', '1000');
  await fill('[data-limit=week]', '5.000');
  await fill('[data-limit=month]', '25000');
  await shot('limit');
  await tap('[data-sheet=right]');
  await wait(390);
  await act('limit', 'market');
  await fill('[data-limit=month]', '3600');
  await tap('[data-sheet=right]');
  await wait(2400);
  const scrollHome = () => p.locator('.view').evaluate((el) => (el.scrollTop = 0));
  await scrollHome();
  await shot('butce');
  await act('tab', 'home');
  await periodIs('month');
  await act('today');
  await act('period', 'day');
  await shot('ana');
  await p.setViewportSize({ width: 390, height: 844 });
  await shot('genis');
  assert.equal(await p.locator('.money').count(), 3);
  await act('show-report');
  await periodIs('day');
  await act('period', 'month');
  assert.equal(await p.locator('.report-page h2').innerText(), 'Aylık Harcama');
  assert.equal(await p.locator('.report-title strong').innerText(), 'Toplam Harcama');
  await shot('ozet');
  const totalIs = async (value) =>
    assert.equal((await p.locator('.report-sum .total').innerText()).replace(/\s/g, ' '), value + ' TL');
  await totalIs('1.636,75');
  await tap('.group-lines button');
  await shot('ayrinti');
  assert.equal(await p.locator('.report-details tbody tr').count(), 2);
  await tap('[data-sheet=close]');
  await wait(400);
  await scrollHome();
  await act('shape', 'pie');
  await shot('pasta');
  await tap('.sector path');
  await p.waitForSelector('.report-details');
  await tap('[data-sheet=close]');
  await wait(390);
  await scrollHome();
  await act('shape', 'column');
  await shot('sutun');
  await choose('group', 'merchant');
  await act('shape', 'bar');
  await shot('cubuk');
  await act('shape', 'line');
  await shot('cizgi');
  await act('accumulate');
  assert.equal(await p.locator('[data-act=accumulate]').getAttribute('aria-pressed'), 'true');
  await act('shape', 'ring');
  await choose('group', 'category');
  await act('report-filter');
  await tap('[data-pick=market]');
  await tap('[data-rule-mode=exclude]');
  assert.match(await p.locator('.matches').innerText(), /635,00 TL/);
  await tap('[data-rule-mode=include]');
  await fill('[data-min]', '800');
  await fill('[data-max]', '350');
  assert.ok(await p.locator('[data-sheet=right]').isDisabled());
  await fill('[data-min]', '12,50');
  await fill('[data-max]', '1000');
  await fill('input[type=search]', 'migros');
  await tap('.report-query [data-picker=date]');
  await tap('[data-date="2027-01-05"]');
  await wait(380);
  assert.match(await p.locator('.matches').innerText(), /245,50 TL/);
  await tap('[data-reset]');
  await tap('[data-pick=market]');
  await shot('filtre');
  await tap('[data-sheet=right]');
  await wait(420);
  await totalIs('1.001,75');
  await act('mode', 'table');
  await shot('tablo');
  assert.equal(await p.locator('.tx-table tbody tr').count(), 2);
  await choose('sort', 'high');
  assert.match(await p.locator('.tx-table td:nth-child(2)').first().innerText(), /756,25 TL/);
  await choose('sort', 'recent');
  await tap('.omit');
  await totalIs('756,25');
  await shot('haric');
  await act('mode', 'chart');
  await totalIs('756,25');
  await act('mode', 'table');
  const file = p.waitForEvent('download');
  await act('report-export');
  const content = await readFile(await (await file).path(), 'utf8');
  assert.ok(content.includes('756,25') && !content.includes('245,50'));
  await act('include-all');
  await totalIs('1.001,75');
  await act('reports-reset');
  await totalIs('1.636,75');
  await act('mode', 'chart');
  await p.reload({ waitUntil: 'networkidle' });
  await periodIs('month');
  assert.equal(await p.locator('.task').count(), 5);
  await act('period', 'week');
  await act('tab', 'budget');
  await periodIs('week');
  await act('period', 'day');
  await act('tab', 'settings');
  await shot('ayarlar');
  await act('link');
  await tap('.action-sheet [data-i="0"]');
  await p.waitForSelector('[data-try-link]');
  await shot('kurulum');
  await tap('[data-open-plans]');
  await wait(420);
  await p.waitForSelector('[data-create]');
  await tap('[data-sheet=close]');
  await wait(390);
  await act('dates');
  await shot('tarihler');
  await tap('[data-sheet=close]');
  await wait(400);
  await act('theme', 'dark');
  await wait(450);
  await act('tab', 'home');
  await shot('koyu');
  await p.setViewportSize({ width: 320, height: 568 });
  await shot('dar');
  await act('tab', 'report');
  await periodIs('day');
  await shot('dar-ozet');
  await act('period', 'week');
  await act('shape', 'line');
  await shot('dar-cizgi');
  await act('period', 'day');
  await act('tab', 'home');
  await act('add');
  await shot('dar-ekle');
  await tap('[data-sheet=close]');
  await wait(400);
  await p.setViewportSize({ width: 375, height: 667 });
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForSelector('.task');
  assert.equal(await p.locator('.task').count(), 3);
  await act('edit');
  await fill('.amount input', '125');
  await tap('.commit');
  await wait(600);
  console.log('Düzenleme sonrası tutarlar', await p.locator('.money').allInnerTexts());
  await p.reload({ waitUntil: 'networkidle' });
  console.log(
    'Çevrimdışı kullanım durumu',
    await p.evaluate(async () => [!!navigator.serviceWorker.controller, await caches.keys()]),
  );
  // Tarayıcının çevrimdışı benzetimi WebKit’te servis çalışanını da durdurabildiği için sunucuyu gerçekten kapatıyoruz.
  assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller));
  await linkedPhone(b, options, 'http://127.0.0.1:' + port + base, folder);
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(fetch('http://127.0.0.1:' + port + '/'));
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.task');
  await entry('Market 30 TL');
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.task');
  assert.equal(await p.locator('.task').count(), 4);
  console.log('Çevrimdışı kayıt ve yeniden açma başarılı.');

  await act('tab', 'budget');
  await act('new-category');
  await fill('[aria-label="Kategori Adı"]', 'Zekât');
  assert.equal(await p.locator('[data-symbol=charity]').getAttribute('aria-pressed'), 'true');
  const currentColor = () =>
    p
      .locator('.cat-name .tile')
      .evaluate((el) => [getComputedStyle(el).color, el.style.getPropertyValue('--c')]);
  const originalColor = await currentColor();
  await tap('.cat-name .tile');
  assert.deepEqual(await currentColor(), originalColor);
  await shot('simge');
  await tap('[data-swatch][aria-pressed=false]');
  const changed = await currentColor();
  assert.notDeepEqual(changed, originalColor);
  await tap('.cat-name .tile');
  await tap('.cat-name input');
  assert.deepEqual(await currentColor(), changed);
  assert.equal(await p.locator('[data-swatch][aria-pressed=true]').count(), 1);
  await tap('[data-sheet=right]');
  await wait(450);
  await tap('[data-sheet=close]');
  await wait(400);
  await act('ledger', 'income');
  await tap('[data-record]');
  await wait(460);
  await fill('.speech textarea', 'Ek iş 3.000 lira');
  await shot('gelir');
  await tap('.commit');
  await wait(500);
  await act('add');
  await fill('.speech textarea', 'Deniz’e 2.000 TL borç verdim');
  assert.equal(await p.locator('[data-kind=loan]').getAttribute('aria-pressed'), 'true');
  await tap('[data-expand=note]');
  await fill('.memo', 'Ay sonunda geri ödeyecek.');
  await tap('[data-expand=reminder]');
  await tap('[data-payment]');
  await fill('[aria-label="Tahsilat Tutarı"]', '750');
  await tap('[data-sheet=right]');
  await wait(400);
  assert.match(await p.locator('.collections').innerText(), /1\.250,00 TL/);
  await shot('alacak');
  await tap('.commit');
  await wait(480);
  await act('tab', 'budget');
  await shot('hesap', 2500);
  await act('ledger', 'loan');
  await shot('alacaklar');
  assert.match(await p.locator('.register').innerText(), /1\.250,00 TL/);
  await tap('[data-sheet=close]');
  await wait(390);
  await act('plans');
  await tap('[data-create]');
  await wait(450);
  await tap('[data-weekday="3"]');
  await shot('yeni-plan');
  await tap('[data-select=period]');
  await shot('donem-sec');
  await tap('[data-option=week]');
  await wait(380);
  await tap('.schedule-editor [data-picker=time]');
  await shot('saat-sec');
  await tap('[data-minute="30"]');
  await tap('.choice-sheet [data-sheet=right]');
  await wait(380);
  assert.equal(await p.locator('.schedule-editor [data-picker=time]').getAttribute('value'), '20:30');
  await tap('.schedule-editor [data-picker=date]');
  await shot('tarih-sec');
  await tap('[data-date="2027-01-06"]');
  await wait(390);
  assert.equal(
    await p.locator('.schedule-editor [data-picker=date]').getAttribute('value'),
    '2027-01-06',
  );
  await tap('[data-sheet=right]');
  await wait(450);
  await tap('[data-create]');
  await wait(400);
  await choose('mode', 'interval');
  await choose('period', 'month');
  await choose('scope', 'market');
  await choose('format', 'chart');
  await shot('aralik');
  assert.equal(await p.locator('select,input[type=date],input[type=time]').count(), 0);
  const alignment = await p
    .locator('.schedule-editor .menu-field')
    .evaluateAll((els) =>
      els.map((el) => [
        el.querySelector('.field-label').getBoundingClientRect().left,
        el.querySelector('.menu-value').getBoundingClientRect().right,
        el.querySelector('.menu-caret').getBoundingClientRect().right,
      ]),
    );
  for (const row of alignment) assert.deepEqual(row, alignment[0]);
  await tap('[data-sheet=right]');
  await wait(400);
  await shot('planlar', 2500);
  assert.equal(await p.locator('[data-rule]').count(), 2);
  await tap('[data-toggle]');
  await wait(220);
  assert.equal(await p.locator('[data-toggle]').first().getAttribute('aria-checked'), 'false');
  await tap('[data-sheet=close]');
  await wait(420);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.task');
  assert.equal(await p.locator('.task').count(), 6);
  await act('tab', 'settings');
  await act('plans');
  assert.equal(await p.locator('[data-rule]').count(), 2);
  assert.equal(await p.locator('[data-toggle]').first().getAttribute('aria-checked'), 'false');

  assert.deepEqual(errors, []);
}
