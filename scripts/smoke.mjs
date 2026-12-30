import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import { newBill, makeSnooze, monthKey } from '../web/js/bills.js';
import { initial, operation, now, UID } from '../web/js/domain.js';

// Ağ çıkışının tamamı bu süreçte kalır. Gerçek bir hesap veya anahtar kullanılmaz.
const origin = 'https://cep-payi.test';
const dir = resolve('.wrangler/build');
const bundle = readFileSync(resolve(dir, 'index.js'), 'utf8');
function moduleFile(type, ext) {
  const name = readdirSync(dir).find(
    (name) => name.endsWith(ext) && (ext === '.js' || bundle.includes(name)),
  );
  assert.ok(name, 'Önce npm run build komutunu çalıştır.');
  return { type, path: resolve(dir, name) };
}
const sent = [];
let batchPrices = false;
const seenSymbols = new Set();
let secret,
  webHook = 'https://diger.test/webhook';
const createWorker = (configured) =>
  new Miniflare(
    convertV4MiniflareOptions({
      modulesRoot: dir,
      modules: [
        moduleFile('ESModule', '.js'),
        moduleFile('CompiledWasm', '.wasm'),
        moduleFile('Data', '.ttf'),
      ],
      compatibilityDate: '2026-11-16',
      bindings: {
        ...(configured ? { BOT_TOKEN: 'test', TELEGRAM_USER_ID: '42' } : {}),
        APP_ORIGIN: origin,
        PAGES_ORIGIN: 'https://example.github.io',
      },
      durableObjects: { ACCOUNT: { className: 'Account', useSQLite: true } },
      outboundService: async (req) => {
        const url = new URL(req.url);
        if (batchPrices && url.origin === 'https://query1.finance.yahoo.com') {
          if (url.pathname.endsWith('/spark')) return Response.json({ spark: { result: [] } });
          const symbol = url.pathname.split('/').at(-1);
          assert.ok(/^[A-Z0-9]+\.IS$/.test(symbol));
          seenSymbols.add(symbol);
          return Response.json({
            chart: {
              result: [
                {
                  meta: {
                    symbol,
                    instrumentType: 'EQUITY',
                    currency: 'TRY',
                    regularMarketTime: Math.floor(Date.now() / 1000),
                    regularMarketPrice: 115,
                    regularMarketOpen: 100,
                  },
                },
              ],
            },
          });
        }
        if (url.origin === 'https://query1.finance.yahoo.com' && url.pathname.endsWith('/THYAO.IS')) {
          assert.equal(req.headers.get('authorization'), null);
          return Response.json({
            chart: {
              result: [
                {
                  meta: {
                    symbol: 'THYAO.IS',
                    currency: 'TRY',
                    instrumentType: 'EQUITY',
                    regularMarketTime: 1748957400,
                    regularMarketPrice: 130,
                  },
                  timestamp: [
                    Date.parse('2025-06-02T06:30Z') / 1000,
                    Date.parse('2025-06-03T06:30Z') / 1000,
                  ],
                  indicators: { quote: [{ close: [123.25, 130] }] },
                },
              ],
            },
          });
        }
        assert.equal(url.origin, 'https://api.telegram.org');
        const method = url.pathname.split('/').pop();
        let body;
        if (
          ['sendPhoto', 'sendDocument'].includes(method) &&
          req.headers.get('content-type').includes('multipart')
        ) {
          const form = await req.formData();
          const photo = form.get('photo') || form.get('document');
          body = {
            chat_id: form.get('chat_id'),
            caption: form.get('caption'),
            reply_markup: JSON.parse(form.get('reply_markup') || 'null'),
            mime: photo.type,
            name: photo.name,
            png: Buffer.from(await photo.arrayBuffer()),
          };
        } else body = await req.json();
        if (method === 'setWebhook') {
          webHook = body.url;
          secret = body.secret_token;
        }
        sent.push({ method, ...body });
        const result =
          method === 'getMe'
            ? { username: 'cep_payi_test_bot' }
            : method === 'getWebhookInfo'
              ? { url: webHook }
              : {
                  message_id: sent.length,
                  ...(body.mime === 'image/jpeg' ? { photo: [{ file_id: 'telegram-photo' }] } : {}),
                };
        return Response.json({ ok: true, result });
      },
    }),
  );
const unconfigured = createWorker(false);
try {
  const response = await unconfigured.dispatchFetch(origin + '/api/link/start', {
    method: 'POST',
    headers: { origin: 'https://example.github.io', 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'BOT_SETUP');
  assert.equal(sent.length, 0);
} finally {
  await unconfigured.dispose();
}
const mf = createWorker(true);
async function expectMessage(find) {
  for (let i = 0; i < 80; i++) {
    const item = sent.find(find);
    if (item) return item;
    await pause(80);
  }
  assert.fail('Beklenen istek gelmedi. Gelenler ' + sent.map((x) => x.method).join(', '));
}
async function post(path, body = {}, auth = '', status = 200) {
  const headers = { origin: 'https://example.github.io', 'content-type': 'application/json' };
  if (auth) headers.authorization = 'Bearer ' + auth;
  if (path.startsWith('/telegram')) headers['X-Telegram-Bot-Api-Secret-Token'] = auth;
  const response = await mf.dispatchFetch(origin + path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers,
  });
  if (path.startsWith('/api/'))
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://example.github.io');
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data).slice(0, 180));
  return data;
}
const chat = { id: 42, type: 'private' };
const message = (text, id, from = 42) => ({
  update_id: id,
  message: { chat, from: { id: from }, text, date: 1799160000 },
});
const callback = (data, id) => ({
  update_id: id,
  callback_query: { id: String(id), data, from: { id: 42 }, message: { message_id: 99, chat } },
});
const hook = '/telegram/webhook';
try {
  const preflight = await mf.dispatchFetch(origin + '/api/sync', {
    method: 'OPTIONS',
    headers: { origin: 'https://example.github.io' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://example.github.io');
  const forbidden = await mf.dispatchFetch(origin + '/api/sync', {
    method: 'POST',
    headers: { origin: 'https://other.test', 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(forbidden.status, 403);
  await post('/api/link/start', {}, '', 503);
  assert.equal(
    sent.some((x) => x.method === 'setWebhook'),
    false,
  );
  webHook = '';
  const link = await post('/api/link/start');
  assert.equal(webHook, origin + hook);
  assert.equal(link.url, 'https://t.me/cep_payi_test_bot?start=' + link.code);
  const start = '/start ' + link.code;
  await post(hook, message(start, 1), 'wrong', 403);
  await post(hook, message(start, 2, 43), secret);
  const api = (path, body = {}, status = 200) => post('/api/' + path, body, link.token, status);
  assert.deepEqual(await api('link/check'), { linked: false, active: true });
  await api('sync', {}, 401);
  await post(hook, message(start, 3), secret);
  const pair = await expectMessage((m) => m.text?.includes('Cihaz Kodu'));
  assert.ok(pair.text.includes(link.device));
  await api('sync', {}, 401);
  await post(hook, callback(pair.reply_markup.inline_keyboard[0][0].callback_data, 30), secret);
  assert.deepEqual(await api('link/check'), { linked: true, active: false });
  console.log('Başka bir botun bağlantısı korundu. Özel sohbet, cihaz onayı ve erişim denetimi geçti.');
  const prefs = initial().prefs;
  prefs.limits = { all: { day: 100000, week: 500000 }, market: { month: 360000 } };
  await api('sync', { op: operation('prefs', prefs) });
  const op = operation('add', {
    date: '2027-01-05',
    time: '18:42',
    title: 'Migros',
    category: 'market',
    cents: 24550,
  });
  await api('sync', { op });
  const state = (await api('sync', { op })).state;
  assert.equal(state.entries.length, 1);
  const notice = await expectMessage((m) => m.text?.includes('<b>Migros · 245,50 TL</b>'));
  assert.match(notice.text, /Günlük · 1\.000,00 TL · 754,50 TL kaldı/);
  assert.match(notice.text, /Aylık · 3\.600,00 TL · 3\.354,50 TL kaldı/);
  assert.equal(notice.chat_id, '42');
  const salary = operation('add', { ...op.value, category: 'income', title: 'maaş', cents: 3700000 });
  const income = (await api('sync', { op: salary })).state.entries[0];
  assert.equal(income.title, 'Maaş');
  assert.equal((await api('sync', { op: salary })).state.entries.length, 2);
  await expectMessage((m) => m.text?.includes('Dönem Geliri · 37.000,00 TL'));
  const adjusted = (await api('sync', { op: operation('edit', { ...income, cents: 3750000 }) })).state
    .entries[0];
  const stale = await api('sync', { op: operation('remove', income) }, 409);
  assert.equal(stale.code, 'CHANGE_REJECTED');
  assert.equal(stale.state.entries[0].rev, adjusted.rev);
  assert.equal((await api('sync', { op: operation('remove', adjusted) })).state.entries.length, 1);
  await expectMessage((m) => m.text?.includes('Dönem Geliri · 0,00 TL'));
  console.log(
    'Maaş bildirimi, yinelenen ekleme, düzenleme, gerçek sürüm çakışması ve silme doğrulandı.',
  );
  const event = message('Dün Migros 756,25 TL', 4);
  await post(hook, event, secret);
  await post(hook, event, secret);
  const draft = await expectMessage((m) => m.text?.includes('Harcama Taslağı'));
  const confirm = callback(draft.reply_markup.inline_keyboard[0][0].callback_data, 5);
  await post(hook, confirm, secret);
  await post(hook, confirm, secret);
  await expectMessage((m) => m.method === 'editMessageText' && m.text?.includes('756,25 TL'));
  assert.equal((await api('sync')).state.entries.length, 2);
  assert.equal(sent.filter((x) => x.text?.includes('Harcama Taslağı')).length, 1);
  console.log('PWA kaydı, limit bildirimi, Telegram taslağı ve yinelenen istekler geçti.');
  await post(hook, message('Market', 6), secret);
  const photo = await expectMessage((m) => m.method === 'sendPhoto');
  assert.equal(photo.chat_id, '42');
  assert.equal(photo.mime, 'image/png');
  assert.match(photo.caption, /1\.001,75 TL/);
  assert.equal(photo.png.subarray(1, 4).toString(), 'PNG');
  assert.ok(photo.png.length > 8000);
  assert.ok(sent.some((m) => m.text?.includes('<pre>') && m.text.includes('1.001,75 TL')));
  console.log(
    'Kategori tablosu ile PNG fotoğrafı hazırlandı. Görsel boyutu ' + photo.png.length + ' bayt.',
  );
  const pdfRequest = message('/rapor 04.01.2027 05.01.2027', 890);
  pdfRequest.message.date = Date.parse('2027-01-06T00:00:00Z') / 1000;
  await post(hook, pdfRequest, secret);
  await post(hook, pdfRequest, secret);
  const pdf = await expectMessage((m) => m.method === 'sendDocument');
  assert.equal(pdf.chat_id, '42');
  assert.equal(pdf.mime, 'application/pdf');
  assert.equal(pdf.name, 'Cep-Payi-2027-01-04_2027-01-05.pdf');
  assert.match(pdf.caption, /1\.001,75 TL/);
  assert.equal(pdf.png.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.png.length > 12000);
  assert.equal(sent.filter((m) => m.method === 'sendDocument').length, 1);
  assert.ok(sent.some((m) => m.commands?.some((x) => x.command === 'rapor')));
  assert.equal((await api('sync')).state.entries.length, 2);
  console.log('Ayrıntılı rapor tek PDF olarak iletildi. Dosya boyutu ' + pdf.png.length + ' bayt.');
  const loan = operation('add', {
    title: 'Deniz',
    category: 'loan',
    date: '2020-01-05',
    time: '09:00',
    cents: 200000,
    payments: [{ cents: 75000, date: '2020-01-05' }],
    reminder: { date: '2020-01-05', time: '17:00' },
  });
  await api('sync', { op: loan });
  const due = await expectMessage((m) => m.text?.includes('Alacak Hatırlatması'));
  assert.match(due.text, /1\.250,00 TL/);
  const latest = (await api('sync')).state.prefs;
  latest.schedules = [
    {
      id: 'weekly0000001',
      period: 'week',
      scope: 'all',
      format: 'brief',
      time: '17:05',
      start: '2027-01-01',
      days: [3, 5],
      mode: 'days',
      enabled: true,
    },
  ];
  const planned = await api('sync', { op: operation('prefs', latest) });
  assert.ok(planned.status.nextEvent > Date.now());
  console.log('Pages erişimi, alacak hatırlatması ve sıradaki bildirim doğrulandı.');
  const siriCall = async (code, text, status = 200) => {
    const response = await mf.dispatchFetch(origin + '/api/quick', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', authorization: 'Bearer ' + code },
      body: JSON.stringify({ text }),
    });
    const value = await response.text();
    assert.equal(response.status, status, value);
    assert.match(response.headers.get('content-type'), /^text\/plain/);
    return value;
  };
  const countBefore = (await api('sync')).state.entries.length;
  await siriCall(link.token, 'Kahve 5 TL', 401);
  const { code } = await api('siri/issue');
  assert.ok((await api('sync')).status.siri);
  await post('/api/sync', {}, code, 401);
  await post('/api/siri/issue', {}, code, 401);
  await post('/api/unlink', {}, code, 401);
  await post('/api/siri/revoke', {}, code, 401);
  assert.match(await siriCall(code, 'Taksi 40 TL market 210 TL'), /eklenmedi/);
  assert.equal((await api('sync')).state.entries.length, countBefore);
  const spent = "Dün Migros'ta iki yüz elli beş lira altmış kuruş harcadım.";
  const replies = await Promise.all([siriCall(code, spent), siriCall(code, spent)]);
  assert.ok(replies.some((s) => s.includes('Market')));
  assert.ok(replies.some((s) => s.includes('İkinci kez eklenmedi')));
  const item = (await api('sync')).state.entries[0];
  assert.equal(item.category, 'market');
  assert.equal(item.title, 'Migros');
  assert.equal(item.cents, 25560);
  const alert = await expectMessage((m) => m.text?.includes('Migros · 255,60 TL'));
  assert.match(alert.text, /Günlük/);
  assert.equal(sent.filter((m) => m.text?.includes('Migros · 255,60 TL')).length, 1);
  const changed = await api('sync', {
    op: operation('edit', { ...item, category: 'yemek', title: 'Migros Jet' }),
  });
  assert.equal(changed.state.entries[0].category, 'yemek');
  assert.equal(changed.state.entries.length, countBefore + 1);
  const renewed = (await api('siri/issue')).code;
  await siriCall(code, spent, 401);
  assert.match(
    await siriCall(renewed, 'migros yemek çiğ köfte 300 TL yemek kategorisi'),
    /Migros Yemek Çiğ Köfte/,
  );
  const voiceReceipt = await expectMessage((m) =>
    m.text?.includes('Migros Yemek Çiğ Köfte · 300,00 TL'),
  );
  const row = (await api('sync')).state.entries[0];
  assert.equal(row.category, 'yemek');
  assert.equal(row.cents, 30000);
  const controls = voiceReceipt.reply_markup.inline_keyboard.flat();
  assert.ok(!controls.some((x) => x.text === 'Tamamlandı'));
  const rename = callback(controls.find((x) => x.text === 'Adı Düzenle').callback_data, 793);
  await post(hook, rename, secret);
  await expectMessage((m) => m.text?.includes('Yeni işlem adını yaz.'));
  const name = message('migros öğle yemeği', 794);
  await post(hook, name, secret);
  await post(hook, name, secret);
  await expectMessage(
    (m) => m.method === 'editMessageText' && m.text?.includes('Migros Öğle Yemeği · 300,00 TL'),
  );
  const renamed = (await api('sync')).state.entries[0];
  assert.equal(renamed.id, row.id);
  assert.equal(renamed.title, 'Migros Öğle Yemeği');
  await api('siri/revoke');
  assert.equal((await api('sync')).status.siri, false);
  await siriCall(renewed, spent, 401);
  const finalCode = (await api('siri/issue')).code;
  assert.equal((await api('sync')).state.entries.length, countBefore + 2);
  console.log('Siri kaydı, yinelenen istek, tek bildirim, düzenleme ve erişim sınırları doğrulandı.');

  assert.ok(sent.some((m) => m.commands?.some((x) => x.command === 'odenecek')));
  const key = monthKey(now().date),
    pic = UID(),
    id = UID();
  const plan = {
    ...newBill('elektrik', 1, 31),
    title: 'Ev Elektriği',
    time: '09:00',
    first: key,
    id,
    interval: 1,
    periods: { [key]: { photo: pic, cents: 34415 } },
  };
  const created = await api('sync', { op: operation('bill', plan) });
  assert.deepEqual(created.needPhotos, [pic]);
  const data = Buffer.concat([
    Buffer.from([255, 216, 255]),
    Buffer.alloc(320000),
    Buffer.from([255, 217]),
  ]).toString('base64');
  await api('photo', { id: UID(), data }, 400);
  await api('photo', { id: pic, data });
  assert.deepEqual((await api('sync')).needPhotos, []);
  const snooze = makeSnooze(plan, key, Date.now() + 1400, Date.now());
  await api('sync', { op: operation('period', { id, key, patch: { snooze } }) });
  const firstCard = await expectMessage((m) => m.mime === 'image/jpeg');
  const mid = sent.indexOf(firstCard) + 1;
  assert.match(firstCard.caption, /344,15 TL/);
  const hit = async (tag, n) => {
    const u = callback(tag, n);
    u.callback_query.message.message_id = mid;
    await post(hook, u, secret);
    return expectMessage((x) => x.callback_query_id === String(n));
  };
  const [done, defer] = firstCard.reply_markup.inline_keyboard[0];
  assert.match((await hit(defer.callback_data, 980)).text, /Süreye/);
  const menu = await expectMessage(
    (m) => m.method === 'editMessageCaption' && m.caption?.includes('sohbete'),
  );
  await hit(menu.reply_markup.inline_keyboard[2][0].callback_data, 981);
  await post(
    hook,
    { update_id: 982, message: { chat, from: { id: 42 }, text: '45 dk', message_id: 991 } },
    secret,
  );
  await expectMessage((m) => m.method === 'editMessageCaption' && m.caption?.includes('Ertelendi'));
  assert.match((await hit(done.callback_data, 983)).text, /Ödendi/);
  await hit(done.callback_data, 984);
  const result = await api('sync');
  assert.equal(result.state.entries.filter((e) => e.title === plan.title).length, 1);
  assert.equal(result.state.bills[0].periods[key].status, 'done');
  assert.deepEqual(result.needPhotos, []);
  await api('photo', { id: pic, data }, 400);
  await expectMessage((m) => m.method === 'deleteMessage' && m.message_id === mid);
  assert.equal(sent.filter((m) => m.mime === 'image/jpeg').length, 1);
  console.log('Fotoğraflı fatura, zamanlama, erteleme, tek harcama ve sohbet temizliği doğrulandı.');

  if (process.argv.includes('--alarm')) {
    // Yerel Durable Object alarmını gerçekten bekle. Tarayıcı veya Telegram isteği tetiklemesin.
    const due = Math.ceil((Date.now() + 5000) / 60000) * 60000;
    const { date, time } = now(due);
    const day = new Date(date + 'T12:00Z').getUTCDay() || 7;
    const base = { start: date, time, format: 'pdf', scope: 'all', enabled: true };
    const schedules = [
      { ...base, id: UID(), mode: 'days', days: [day], period: 'week' },
      { ...base, id: UID(), mode: 'monthly', period: 'previousMonth' },
      { ...base, id: UID(), mode: 'once', period: 'custom', from: date, to: date },
    ];
    const mark = sent.length;
    const planned = await api('sync', { op: operation('prefs', { ...result.state.prefs, schedules }) });
    assert.equal(planned.status.nextEvent, due);
    console.log('Yerel alarm bekleniyor. Planlanan saat ' + time);
    await pause(Math.max(0, due - Date.now() - 500));
    const docs = () => sent.slice(mark).filter((m) => m.method === 'sendDocument');
    assert.equal(docs().length, 0);
    for (let i = 0; i < 100 && docs().length < 3; i++) await pause(100);
    assert.equal(docs().length, 3);
    for (const title of ['Haftalık', 'Aylık', 'Dönem'])
      assert.equal(docs().filter((m) => m.caption.includes(title + ' Rapor')).length, 1);
    assert.ok(docs().every((m) => m.chat_id === '42' && m.png.subarray(0, 5).toString() === '%PDF-'));
    await pause(700);
    const status = (await api('sync')).status;
    assert.ok(status.nextEvent > due);
    assert.equal(status.pending, 0);
    assert.deepEqual(status.failed, []);
    assert.equal(docs().length, 3);
    console.log('Yerel alarm üç bağımsız planı aynı dakikada, birer kez ve uygulama açılmadan iletti.');
  }
  const sample = { market: 'bist', symbol: 'THYAO' };
  await post('/api/market', { assets: [{ market: 'us', symbol: 'invalid!' }] }, '', 400);
  const quotes = await post('/api/market', { assets: [sample] });
  assert.equal(quotes.prices['bist:THYAO'].price, 130);
  await post('/api/market', { history: { ...sample, year: 1999 } }, '', 400);
  const daily = await post('/api/market', { history: { ...sample, year: 2025 } });
  assert.deepEqual(daily.history, {
    key: 'bist:THYAO',
    closes: [
      ['2025-06-02', 123.25],
      ['2025-06-03', 130],
    ],
    splits: [],
  });
  console.log('Geçmiş sorgusunda piyasa kodu, yıl sınırı ve günlük fiyatlar doğrulandı.');
  const inv = operation('trade', { ...sample, id: UID(), date: '2025-01-03', quantity: 2, price: 100 });
  const before = (await api('sync')).state.entries.length;
  await api('sync', { op: inv });
  const repeated = (await api('sync', { op: inv })).state;
  assert.equal(repeated.investments.length, 1);
  assert.equal(repeated.entries.length, before);
  await post(hook, message('/portfoy', 1500), secret);
  const port = await expectMessage(
    (m) => m.method === 'sendDocument' && m.caption?.includes('Portföy Özeti'),
  );
  assert.match(port.caption, /260,00 TL/);
  assert.match(port.caption, /1 Açık Pozisyon · 1 Fiyat Bulundu/);
  assert.match(port.caption, /Maliyete Göre Getiri · \+%30/);
  assert.ok(port.png.includes('/DCTDecode'), 'Telegram PDF’sinde BIST logosu yok.');
  assert.equal(port.png.subarray(0, 5).toString(), '%PDF-');
  assert.equal(port.mime, 'application/pdf');
  await post('/api/investment-report', { market: 'bist' }, '', 401);
  await api('investment-report', { market: 'unknown' }, 400);
  await api('investment-report', { market: 'bist' });
  const one = await expectMessage(
    (m) => m.method === 'sendDocument' && m.caption?.includes('Borsa İstanbul'),
  );
  assert.match(one.name, /Cep-Payi-bist-/);
  assert.ok(one.png.includes('/DCTDecode'));
  await api('investment-report', { market: 'bist' }, 429);
  console.log('Telegram ve PWA isteklerinde PDF, yetki kontrolü ve yinelenen istek sınaması geçti.');
  const change = operation('add', { ...op.value, title: 'Sabah Kahvesi', category: 'yemek' });
  await api('sync', { op: change });
  const receipt = await expectMessage((m) => m.text?.includes('Sabah Kahvesi'));
  const editTag = receipt.reply_markup.inline_keyboard[0][1].callback_data;
  await post(hook, callback(editTag, 1501), secret);
  await expectMessage((m) => m.text?.includes('Yeni tutarı yaz.'));
  await post(hook, message('75,50 TL', 1502), secret);
  const newReceipt = await expectMessage((m) => m.text?.includes('Sabah Kahvesi · 75,50 TL'));
  assert.equal(newReceipt.method, 'editMessageText');
  assert.equal(newReceipt.message_id, 99);
  await post(hook, callback(newReceipt.reply_markup.inline_keyboard[1][0].callback_data, 1503), secret);
  await post(hook, message('kahve', 1504), secret);
  assert.equal(
    (await api('sync')).state.prefs.learned.find((x) => x.title === 'Sabah Kahvesi').category,
    'kahve',
  );
  console.log('Portföy, piyasa sorgusu, Telegram kartında tutar ve kategori düzeltmesi doğrulandı.');
  const debt = operation('add', {
    title: 'Ece',
    category: 'debt',
    date: '2020-01-05',
    time: '12:00',
    cents: 100000,
    reminder: { date: '2020-01-06', time: '17:09' },
    moreReminders: [{ date: '2090-01-05', time: '11:55' }],
    payments: [{ date: '2020-01-05', cents: 32000 }],
  });
  await api('sync', { op: debt });
  const alarm = await expectMessage((m) => m.text?.includes('Borç Hatırlatması'));
  assert.match(alarm.text, /Kalan Borç · 680,00 TL/);
  assert.match(alarm.text, /06\.01\.2020 · 17:09 · İstanbul/);
  await post(hook, message('/borclar', 1505), secret);
  await expectMessage((m) => m.text?.includes('Borçlar · 680,00 TL'));
  console.log('Kısmi ödeme, borç bakiyesi ve İstanbul saatine göre Telegram uyarısı doğrulandı.');
  await post('/api/dismiss', { id: 5 }, '', 401);
  await api('dismiss', {}, 400);
  await api('retry', { id: -1 }, 400);
  assert.equal((await api('retry', { id: 999999 })).queued, false);
  batchPrices = true;
  const tickers = Object.keys(JSON.parse(readFileSync('web/icons/bist.json', 'utf8')))
    .filter((s) => /^[A-Z]{4,5}$/.test(s) && s !== 'THYAO')
    .slice(0, 47);
  await api('sync', {
    op: operation('trade-import', {
      rows: tickers.map((symbol) => ({
        market: 'bist',
        symbol,
        id: UID(),
        date: '2025-01-03',
        quantity: 1,
        price: 100,
      })),
    }),
  });
  const mark = sent.length;
  await post(hook, message('/portfoy bist', 1800), secret);
  const large = await expectMessage(
    (m) => m.method === 'sendDocument' && m.caption?.includes('48 Açık Pozisyon'),
  );
  assert.equal(seenSymbols.size, 48);
  assert.match(large.caption, /48 Fiyat Bulundu/);
  assert.equal(large.png.subarray(0, 5).toString(), '%PDF-');
  await pause(670);
  assert.equal(sent.slice(mark).filter((m) => m.method === 'sendDocument').length, 1);
  const progress = (await api('sync')).status;
  assert.deepEqual(progress.failed, []);
  assert.equal(progress.pending, 0);
  console.log('48 hisselik portföy ardışık alarmlarla toplandı ve tek PDF olarak gönderildi.');
  await api('unlink');
  await siriCall(finalCode, spent, 401);
  await api('sync', {}, 401);
  console.log('Bağlantısı kesilen cihazın erişimi sona erdi.');
} finally {
  await mf.dispose();
}
