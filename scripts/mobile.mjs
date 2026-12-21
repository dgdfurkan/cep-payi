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
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};
const server = createServer(async (req, res) => {
  try {
    const path = req.url === '/' ? '/index.html' : req.url;
    const type = types[extname(path)];
    if (!type || !/^\/(?:[a-z]+\/)?[\w-]+\.\w+$/.test(path)) throw Error();
    const bytes = await readFile('web' + path);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(bytes);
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
const c = await b.newContext({
  viewport: { width: 375, height: 667 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'tr-TR',
  timezoneId: 'Europe/Istanbul',
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
});
const p = await c.newPage();
p.setDefaultTimeout(7000);
const errors = [];
p.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.message);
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
  await fill('textarea', text);
  await tap('.commit');
  await wait(370);
};
try {
  await p.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle' });
  await p.waitForSelector('.empty-hero');
  await shot('bos');
  await act('add');
  await shot('ekle');
  await fill('textarea', 'Migros’ta iki yüz kırk beş lira elli kuruş harcadım.');
  await shot('taslak');
  assert.equal(await p.locator('.title').inputValue(), 'Migros');
  assert.equal(await p.locator('.amount input').inputValue(), '245,50');
  await tap('.commit');
  await wait(420);
  await entry('Dün öğle yemeği 400 TL');
  await entry('Bugün 120 TL taksi');
  await entry('Starbucks 115 lira');
  await entry('Dün Migros 756,25 TL');
  await act('tab', 'budget');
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
  await shot('butce');
  await act('tab', 'home');
  await act('today');
  await shot('ana');
  await p.setViewportSize({ width: 390, height: 844 });
  await shot('genis');
  assert.equal(await p.locator('.money').count(), 3);
  await act('tab', 'report');
  await shot('ozet');
  await act('breakdown', 'market');
  await shot('grafik');
  assert.match(await p.locator('.total').innerText(), /1\.001,75 TL/);
  await act('mode', 'table');
  await shot('liste');
  assert.equal(await p.locator('.task').count(), 2);
  await act('tab', 'settings');
  await shot('ayarlar');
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
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(await p.locator('body').innerText());
  throw e;
} finally {
  if (server.listening) server.close();
  await b.close();
}
