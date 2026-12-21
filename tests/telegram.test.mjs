import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Ledger } from '../worker/ledger.js';
import { privateUpdate, tg, transcribe } from '../worker/telegram.js';
import { summary, report } from '../worker/reports.js';
import { initial, operation, apply } from '../web/js/domain.js';
import { firstLink, reconcile } from '../web/js/sync.js';

function book(t) {
  const conn = new DatabaseSync(':memory:');
  t.after(() => conn.close());
  const sql = { exec: (q, ...args) => conn.prepare(q).all(...args) };
  return new Ledger(sql, (fn) => {
    conn.exec('BEGIN');
    try {
      const result = fn();
      conn.exec('COMMIT');
      return result;
    } catch (e) {
      conn.exec('ROLLBACK');
      throw e;
    }
  });
}
const data = { date: '2027-01-05', time: '18:42', cents: 24550, category: 'market', title: 'Migros' };
const update = (update_id, text) => ({
  update_id,
  message: { date: 1799160000, chat: { id: 42, type: 'private' }, from: { id: 42 }, text },
});
const press = (update_id, tag) => ({
  update_id,
  callback_query: {
    message: { message_id: 151, chat: { id: 42, type: 'private' } },
    from: { id: 42 },
    data: tag,
  },
});
const jobs = (b) => b.run('SELECT data FROM jobs ORDER BY id').map((j) => JSON.parse(j.data));

test('Yalnız hesap sahibinin özel sohbetinden gelen komut ve düğme geçerlidir', () => {
  const u = update(32, 'Market');
  assert.equal(privateUpdate(u, '42'), true);
  assert.equal(privateUpdate(u, '140'), false);
  assert.equal(privateUpdate(press(1, 'keep'), '42'), true);
  u.message.chat.type = 'group';
  assert.equal(privateUpdate(u, '42'), false);
  const c = press(2, 'ok');
  c.callback_query.from.id = 5;
  assert.equal(privateUpdate(c, '42'), false);
});

test('Harcama ve bildirimi birlikte kaydedilir, ağ tekrarı tutarı artırmaz', (t) => {
  const db = book(t);
  db.commit(
    operation('prefs', {
      ...initial().prefs,
      limits: { all: { day: 30000 }, market: { month: 50000 } },
    }),
  );
  const a = operation('add', data);
  db.commit(a);
  db.commit(a);
  assert.equal(db.status().pending, 1);
  assert.match(jobs(db)[0].text, /Migros · 245,50 TL/);
  assert.match(jobs(db)[0].text, /Market · 05.01.2027 · 18:42/);
  assert.match(jobs(db)[0].text, /Günlük · 300,00 TL · 54,50 TL kaldı/);
  assert.match(jobs(db)[0].text, /Aylık · 500,00 TL · 254,50 TL kaldı/);
  assert.doesNotMatch(jobs(db)[0].text, /Haftalık/);
  db.commit(operation('add', data));
  assert.equal(db.read().entries.length, 2);
  assert.match(jobs(db)[1].text, /191,00 TL aşıldı/);
});
test('Hatalı yazma tamamen geri alınır, geçerli işlem kimliği tekrar kullanılabilir', (t) => {
  const db = book(t);
  const original = operation('add', data);
  assert.throws(() => db.commit({ ...original, value: { ...original.value, cents: 0 } }));
  assert.equal(db.read().entries.length, 0);
  assert.equal(db.status().pending, 0);
  db.commit(original);
  assert.equal(db.read().entries.length, 1);
});
test('Sesli taslakta tutar ve kategori düzeltilebilir. Eski düğme kaydı kesinleştiremez', (t) => {
  const b = book(t);
  const u = update(1, '');
  u.message.voice = { duration: 6 };
  b.receive(u, 'Dün Migros’ta iki yüz kırk beş lira elli kuruş harcadım.');
  const first = b.get('draft').entry;
  assert.equal(first.date, '2027-01-04');
  assert.equal(first.cents, 24550);
  assert.equal(b.read().entries.length, 0);
  b.receive(update(2, '235,25 TL'));
  const id = b.get('draft').entry.id;
  assert.notEqual(first.id, id);
  b.receive(press(3, 'ok:' + first.id));
  assert.equal(b.read().entries.length, 0);
  b.receive(press(4, 'set:' + id + ':yemek'));
  b.receive(press(5, 'ok:' + id));
  b.receive(press(5, 'ok:' + id));
  b.receive(press(6, 'ok:' + id));
  const [item] = b.read().entries;
  assert.equal(b.read().entries.length, 1);
  assert.equal(item.category, 'yemek');
  assert.equal(item.cents, 23525);
  assert.equal(item.date, '2027-01-04');
  assert.equal(b.get('draft'), null);
  const action = ':' + item.id + ':' + item.rev;
  b.receive(press(7, 'undo' + action));
  assert.equal(b.read().entries.length, 1);
  b.receive(press(8, 'remove' + action));
  assert.equal(b.read().entries.length, 0);
});
test('Güncellenen harcama eski Telegram düğmesiyle silinemez', (t) => {
  const b = book(t);
  b.commit(operation('add', data));
  const item = b.read().entries[0];
  b.commit(operation('edit', { ...item, cents: 12550 }));
  b.receive(press(5, 'remove:' + item.id + ':' + item.rev));
  assert.equal(b.read().entries[0].cents, 12550);
});
test('Kategori tablosu sayfalara ayrılır. Başlıklar korunur, diğer kategoriler dışarıda kalır', () => {
  const e = { ...data, title: '<&Çay>' };
  const state = { ...initial(), entries: [...Array(68).fill(e), { ...data, category: 'kahve' }] };
  const q = { date: data.date, category: 'market', period: 'month', format: 'both' };
  const rows = report(state, q);
  assert.equal(rows.length, 4);
  assert.match(rows[0].text, /Sayfa 1 \/ 3/);
  assert.match(rows[0].text, /&lt;&amp;Çay&gt;/);
  assert.ok(rows.slice(0, -1).every((m) => m.text.length <= 4096));
  assert.equal(rows[3].chart.total, 68 * 24550);
  assert.equal(rows[3].chart.data.length, 1);
  assert.match(summary(state, e), /&lt;&amp;Çay&gt;/);
  assert.match(report(initial(), q)[0].text, /harcama yok/);
});
test('Telegram hız sınırında bekleme süresine uyulur ve tüm işler bir kez gönderilir', async (t) => {
  const b = book(t);
  b.enqueue({ text: 'ilk' }, 100);
  b.enqueue({ text: 'ikinci' }, 100);
  await b.drain(async () => {
    throw { code: 429, retryAfter: 37 };
  }, 100);
  assert.equal(b.next(), 37100);
  const sent = [];
  const send = async (m) => {
    sent.push(m.text);
    return { message_id: 12 };
  };
  await b.drain(send, 37099);
  assert.equal(sent.length, 0);
  await b.drain(send, 37100);
  assert.deepEqual(sent, ['ilk', 'ikinci']);
  assert.equal(b.status().pending, 0);
  assert.equal(b.status().last.mid, 12);
});
test('Teslimi belirsiz mesaj otomatik tekrarlanmaz. Kullanıcı onayıyla tekrar gönderilebilir', async (t) => {
  const b = book(t);
  b.enqueue({ text: 'mesaj' }, 0);
  await b.drain(async () => {
    throw { uncertain: true };
  }, 0);
  assert.equal(b.status().failed[0].status, 'unknown');
  assert.equal(b.next(), null);
  b.retry();
  await b.drain(async () => ({ message_id: 5 }));
  assert.equal(b.status().failed.length, 0);
});
test('Kalıcı hatalar kuyruktaki diğer mesajları durdurmaz', async (t) => {
  const b = book(t);
  b.enqueue({ text: 'engelli' }, 0);
  b.enqueue({ text: 'diğer' }, 0);
  await b.drain(async (m) => {
    if (m.text === 'engelli') throw { code: 403 };
    return { message_id: 7 };
  }, 100);
  assert.equal(b.status().failed[0].status, 'failed');
  assert.equal(b.status().last.mid, 7);
});
test('Telegram hata yanıtları, ses sınırı ve Türkçe ses isteği', async (t) => {
  const env = {
    BOT_TOKEN: 'mock',
    AI: {
      async run(name, opts) {
        assert.match(name, /whisper/);
        assert.equal(opts.audio, 'AQID');
        assert.equal(opts.language, 'tr');
        return { text: ' Migros 50 TL ' };
      },
    },
  };
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ ok: false, error_code: 429, parameters: { retry_after: 19 } }),
  );
  await assert.rejects(tg(env, 'sendMessage', {}), (e) => e.code === 429 && e.retryAfter === 19);
  assert.equal(await transcribe(env, { duration: 91 }), '');
  assert.equal(await transcribe(env, { file_size: 5500000 }), '');
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.mockImplementation(async (url) =>
    url.endsWith('/getFile')
      ? Response.json({ ok: true, result: { file_path: 'voice.ogg' } })
      : new Response(new Uint8Array([1, 2, 3])),
  );
  assert.equal(await transcribe(env, { file_id: '1', duration: 9 }), 'Migros 50 TL');
});
test('İlk eşitleme eski açıklamaları, silinmiş hareketleri veya eski bildirimleri taşımaz', (t) => {
  const b = book(t);
  let s = apply(initial(), operation('add', data));
  s = apply(s, operation('remove', s.entries[0]));
  s = apply(s, operation('add', { ...data, title: 'Yanlış' }));
  s = apply(s, operation('edit', { ...s.entries[0], title: 'Doğru' }));
  const first = firstLink(s);
  assert.equal(first.queue.length, 1);
  for (const op of first.queue) b.commit(op);
  assert.equal(b.status().pending, 0);
  assert.deepEqual(b.read(), first.state);
  assert.equal(b.read().entries[0].title, 'Doğru');
});
test('Çakışmada seçili sürüm korunur. Sunucuda silinmiş bir kayıt istenirse geri yüklenebilir', () => {
  const state = apply(initial(), operation('add', data));
  const item = state.entries[0];
  const remote = apply(state, operation('edit', { ...item, cents: 12300 }));
  const ops = [operation('edit', { ...item, cents: 5100 }), operation('add', data)];
  assert.equal(reconcile(remote, ops, false).state.entries[1].cents, 12300);
  assert.equal(reconcile(remote, ops, true).state.entries[1].cents, 5100);
  assert.equal(reconcile(initial(), ops, true).state.entries.length, 2);
  assert.equal(reconcile(initial(), ops, false).state.entries.length, 1);
});

import { localTime, nextRun, snapshot } from '../web/js/repeat.js';
import { cashflow, remaining, available, UID, select, now, range } from '../web/js/domain.js';
import { parseExpense } from '../web/js/parse.js';
const when = (d, t = '18:00') => Date.parse(d + 'T' + t + ':00+03:00');
const rule = (overrides = {}) => ({
  id: UID(),
  mode: 'days',
  days: [1, 3],
  start: '2027-01-01',
  time: '18:00',
  enabled: true,
  period: 'week',
  scope: 'all',
  format: 'brief',
  ...overrides,
});
const credit = {
  ...data,
  title: 'Deniz',
  category: 'loan',
  cents: 200000,
  note: 'İki taksit',
  reminder: { date: '2027-01-12', time: '12:30' },
};

test('Ayın 31’i seçildiğinde şubat ayı ve sonraki mart doğru hesaplanır', () => {
  const p = { ...initial().prefs, month: 'payday', payday: 31 };
  assert.deepEqual(range(p, '2027-02-27', 'month'), { from: '2027-01-31', to: '2027-02-27' });
  assert.deepEqual(range(p, '2027-02-28', 'month'), { from: '2027-02-28', to: '2027-03-30' });
  assert.deepEqual(range(p, '2028-02-29', 'month'), { from: '2028-02-29', to: '2028-03-30' });
});
test('Maaş, yan gelir, harcama, borç ve tahsilat ayrı hesaplanır', () => {
  let s = initial();
  s.prefs.limits.all = { month: 100000 };
  for (const e of [
    data,
    { ...data, category: 'income', title: 'Maaş', cents: 7500000 },
    { ...data, title: 'Ek iş', category: 'income', cents: 300000 },
    {
      ...credit,
      payments: [
        { date: '2027-01-10', cents: 75000 },
        { date: '2027-02-02', cents: 20000 },
      ],
    },
  ])
    s = apply(s, operation('add', e));
  assert.equal(available(s, data.date)[0].left, 75450);
  assert.deepEqual(cashflow(s, data.date, 'month'), {
    received: 7800000,
    spent: 24550,
    lent: 200000,
    repaid: 75000,
    net: 7650450,
    outstanding: 105000,
  });
  assert.equal(cashflow(s, '2027-02-10', 'month').net, 20000);
  assert.equal(select(s, data.date, 'month', 'income').length, 2);
  assert.equal(select(s, data.date).length, 1);
});
test('Eşime verilen para, zekât, borç ve maaş ifadeleri birbirine karışmaz', () => {
  const family = UID(),
    gift = UID();
  const p = apply(
    initial(),
    operation('prefs', { ...initial().prefs, custom: { [family]: ['Aile'], [gift]: ['Zekât'] } }),
  ).prefs;
  assert.equal(p.custom[family][1], 'users');
  assert.equal(p.custom[gift][1], 'charity');
  for (const [text, category] of [
    ['Eşime 500 TL verdim', family],
    ['Zekât 300 TL', gift],
    ['Deniz’e 2.000 TL borç verdim', 'loan'],
    ['Maaşım 25000 TL yattı', 'income'],
    ['Gelir Ek iş 3.000 TL', 'income'],
    ['Bağış 100 TL', 'diger'],
  ])
    assert.equal(parseExpense(text, p).category, category, text);
});
test('Kısmi tahsilat, doğrulama ve tek seferlik alacak hatırlatması', (t) => {
  const b = book(t);
  b.commit(operation('add', credit));
  const e = b.read().entries[0];
  for (const payment of [
    { date: '2027-01-12', cents: 200001 },
    { date: '2027-01-01', cents: 1 },
  ])
    assert.throws(() => b.commit(operation('edit', { ...e, payments: [payment] })));
  b.commit(operation('edit', { ...e, payments: [{ date: '2027-01-07', cents: 75000 }] }));
  const at = when('2027-01-12', '12:30');
  assert.equal(b.nextEvent(), at);
  b.tick(at - 1);
  assert.ok(!jobs(b).some((m) => m.event));
  b.tick(at);
  b.tick(at);
  assert.equal(b.nextEvent(), null);
  assert.equal(jobs(b).filter((m) => m.event).length, 1);
  assert.match(jobs(b).at(-1).text, /1\.250,00 TL/);
  const updated = b.read().entries[0];
  assert.equal(remaining(updated), 125000);
  b.commit(
    operation('edit', {
      ...updated,
      payments: [...updated.payments, { date: '2027-01-12', cents: 125000 }],
    }),
  );
  assert.equal(b.read().entries[0].reminder, undefined);
  assert.ok(!jobs(b).some((m) => m.event));
});
test('Silinen alacak veya gerçekleşmiş tahsilat bildirim bırakmaz', (t) => {
  const b = book(t);
  b.commit(operation('add', credit));
  b.commit(operation('remove', b.read().entries[0]));
  assert.equal(b.nextEvent(), null);
  b.commit(operation('add', { ...credit, payments: [{ date: '2027-01-11', cents: 200000 }] }));
  assert.equal(b.nextEvent(), null);
  b.receive(update(28, '/alacaklar'));
  assert.match(jobs(b).at(-1).text, /Açık alacağın yok/);
});
test('Gün seçimi, İstanbul gece yarısı ve üç günde bir tekrar', () => {
  const r = rule();
  assert.equal(localTime('2027-01-04', '00:00'), Date.parse('2027-01-03T21:00:00Z'));
  assert.equal(nextRun(r, when('2026-12-15')), when('2027-01-04'));
  assert.equal(nextRun(r, when('2027-01-04')), when('2027-01-06'));
  assert.equal(nextRun({ ...r, enabled: false }, when('2027-01-01')), null);
  const step = rule({ mode: 'interval', start: '2027-01-30', step: 3, time: '00:01' });
  assert.equal(nextRun(step, when('2027-01-31')), when('2027-02-02', '00:01'));
  assert.equal(nextRun(step, when('2027-02-02', '00:01')), when('2027-02-05', '00:01'));
});
test('Rapor saati sonrasındaki işlemler ve gelirler harcamalara katılmaz', () => {
  const s = initial();
  s.prefs.month = 'payday';
  s.prefs.limits.market = { month: 50000 };
  s.entries = [
    data,
    { ...data, date: '2027-01-04' },
    { ...data, date: '2027-01-06' },
    { ...data, date: '2027-01-01', category: 'income' },
  ];
  const stamp = now(when('2027-01-05'));
  const monthly = snapshot(s, rule({ scope: 'market', period: 'month' }), stamp);
  assert.equal(monthly.spent, 24550);
  assert.equal(monthly.left, 25450);
  assert.equal(snapshot(s, rule({ period: 'payday' }), stamp).spent, 0);
  assert.equal(snapshot(s, rule({ period: 'day' }), stamp).spent, 0);
  assert.equal(snapshot(s, rule(), stamp).spent, 24550);
});
test('Bağımsız planlar aynı dakikada çalışır, yinelenen alarm tekrar bildirim üretmez', (t) => {
  const b = book(t),
    r1 = rule({ start: '2090-01-01', mode: 'interval', step: 3, period: 'month', format: 'both' }),
    r2 = rule({ start: '2090-01-01', mode: 'interval', step: 2 });
  b.commit(operation('prefs', { ...initial().prefs, receipt: false, schedules: [r1, r2] }));
  b.commit(operation('add', { ...data, date: r1.start, time: '17:51' }));
  assert.equal(jobs(b).length, 0);
  const at = b.nextEvent();
  assert.equal(at, when(r1.start));
  b.tick(at);
  b.tick(at);
  assert.equal(jobs(b).length, 3);
  assert.equal(jobs(b).filter((m) => m.chart).length, 1);
  assert.equal(b.nextEvent(), when('2090-01-03'));
  const p = b.read().prefs;
  b.commit(operation('prefs', { ...p, schedules: [r1, { ...r2, enabled: false }] }));
  assert.equal(b.nextEvent(), when('2090-01-04'));
  assert.equal(jobs(b).length, 2);
  b.commit(operation('prefs', { ...b.read().prefs, schedules: [] }));
  assert.equal(b.nextEvent(), null);
  assert.equal(jobs(b).length, 0);
});
test('Geçersiz planlar atomik olarak reddedilir', (t) => {
  const b = book(t);
  for (const patch of [
    { mode: 'interval', step: 0 },
    { time: '24:01' },
    { days: [] },
    { days: [8] },
    { scope: 'income' },
    { start: '2027-02-29' },
  ]) {
    assert.throws(() => b.commit(operation('prefs', { ...initial().prefs, schedules: [rule(patch)] })));
  }
  assert.equal(b.nextEvent(), null);
});
