import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import { initial, operation } from '../web/js/domain.js';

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
        assert.equal(url.origin, 'https://api.telegram.org');
        const method = url.pathname.split('/').pop();
        let body;
        if (method === 'sendPhoto') {
          const form = await req.formData();
          const photo = form.get('photo');
          body = {
            chat_id: form.get('chat_id'),
            caption: form.get('caption'),
            mime: photo.type,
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
              : { message_id: sent.length };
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
  await api('unlink');
  await api('sync', {}, 401);
  console.log('Bağlantısı kesilen cihazın erişimi sona erdi.');
} finally {
  await mf.dispose();
}
