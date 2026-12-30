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
test('Yazılı taslakta tutar ve kategori düzeltilebilir. Eski düğme kaydı kesinleştiremez', (t) => {
  const b = book(t);
  b.receive(update(1, 'Dün Migros’ta iki yüz kırk beş lira elli kuruş harcadım.'));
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
    borrowed: 0,
    returned: 0,
    owed: 0,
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

import { reportWindow, latestDue } from '../web/js/repeat.js';
import { scenario } from '../web/js/scenario.js';
import { scheduledReport } from '../worker/reports.js';
import { detailedRequest } from '../worker/report-command.js';

test('Tek gönderim İstanbul saatinde yalnızca bir kere yapılır, geciken alarm tarihi kaydırmaz', (t) => {
  const db = book(t);
  const once = rule({
    mode: 'once',
    start: '2090-01-16',
    time: '00:01',
    period: 'custom',
    from: '2090-01-01',
    to: '2090-01-15',
    format: 'pdf',
  });
  const due = when(once.start, once.time);
  assert.equal(nextRun(once, due - 1), due);
  assert.equal(nextRun(once, due), null);
  assert.equal(nextRun(once, due + 1000), null);
  db.commit(operation('prefs', { ...initial().prefs, receipt: false, schedules: [once] }));
  for (const date of ['2089-12-31', '2090-01-01', '2090-01-15', '2090-01-16']) {
    db.commit(operation('add', { ...data, date, time: '23:59' }));
  }
  db.tick(due - 1);
  assert.equal(jobs(db).length, 0);
  db.tick(due + 86400000);
  db.tick(due + 86400000);
  assert.equal(db.nextEvent(), null);
  assert.equal(jobs(db).length, 1);
  assert.equal(jobs(db)[0].pdf.flow.spent, 49100);
  assert.deepEqual(jobs(db)[0].pdf.scope, { from: once.from, to: once.to });
  db.commit(operation('prefs', { ...db.read().prefs, receipt: true }));
  assert.equal(db.nextEvent(), null);
  assert.equal(jobs(db).length, 1);
});
test('Her ay ilk tarihe bağlıdır. Kısa ay, artık yıl ve ay sonu seçimi günü kalıcı değiştirmez', () => {
  const r = rule({ mode: 'monthly', start: '2027-01-30' });
  assert.equal(nextRun(r, when('2027-01-30')), when('2027-02-28'));
  assert.equal(nextRun(r, when('2027-02-28')), when('2027-03-30'));
  assert.equal(nextRun(r, when('2028-02-01')), when('2028-02-29'));
  const end = { ...r, monthEnd: true };
  assert.equal(nextRun(end, when('2027-01-28')), when('2027-01-31'));
  assert.equal(nextRun(end, when('2027-04-30')), when('2027-05-31'));
  assert.equal(nextRun(end, when('2027-12-31')), when('2028-01-31'));
  assert.equal(nextRun({ ...r, enabled: false }, when('2027-02-01')), null);
  assert.equal(latestDue(end, when('2027-01-31'), when('2028-03-30')), when('2028-02-29'));
  const sun = rule({ days: [7] });
  assert.equal(latestDue(sun, when('2027-01-03'), when('2027-01-19')), when('2027-01-17'));
});
test('Aynı anda pazar, aylık ve tek seferlik PDF birbirinden bağımsızdır, iptal kuyruğu da günceller', async (t) => {
  const b = book(t),
    start = '2090-01-01';
  const base = { start, format: 'pdf', time: '09:00' };
  const weekly = rule({ ...base, days: [7] });
  const month = rule({ ...base, mode: 'monthly', period: 'previousMonth' });
  const one = rule({ ...base, mode: 'once', period: 'last7' });
  const list = [weekly, month, one];
  b.commit(operation('prefs', { ...initial().prefs, schedules: list }));
  const at = when(start, '09:00');
  assert.equal(new Date(at).getUTCDay(), 0);
  b.tick(at);
  b.tick(at);
  assert.equal(jobs(b).length, 3);
  const m = jobs(b).find((j) => j.event === 'rule:' + month.id);
  assert.deepEqual(m.pdf.scope, { from: '2089-12-01', to: '2089-12-31' });
  assert.equal(b.nextEvent(), when('2090-01-08', '09:00'));
  b.commit(
    operation('prefs', { ...b.read().prefs, schedules: [one, month, { ...weekly, enabled: false }] }),
  );
  assert.equal(jobs(b).length, 2);
  assert.equal(b.nextEvent(), when('2090-02-01', '09:00'));
  let n = 0;
  await b.drain(async (msg) => {
    assert.ok(msg.pdf);
    n++;
    if (n === 1) throw Object.assign(Error(), { code: 429, retryAfter: 5 });
    return { message_id: 9 };
  }, at);
  assert.equal(b.next(), at + 5000);
  await b.drain(async () => {
    n++;
    return { message_id: 10 };
  }, at + 5000);
  assert.equal(n, 3);
  assert.equal(jobs(b).length, 0);
});
test('Tamamlanmış dönem, hareketli pencere, maaş ve sabit aralık ayrı hesaplanır', () => {
  const p = { ...initial().prefs, month: 'payday', start: '2020-01-01' };
  const bounds = (period, date = '2027-01-04') => reportWindow(p, { period }, date);
  assert.deepEqual(bounds('previousWeek'), { from: '2026-12-28', to: '2027-01-03', unit: 'week' });
  assert.deepEqual(bounds('previousMonth'), { from: '2026-12-01', to: '2026-12-31', unit: 'month' });
  assert.deepEqual(bounds('week'), { from: '2027-01-04', to: '2027-01-04', unit: 'week' });
  assert.deepEqual(bounds('last7'), { from: '2026-12-29', to: '2027-01-04', unit: null });
  assert.deepEqual(bounds('last30'), { from: '2026-12-06', to: '2027-01-04', unit: null });
  assert.deepEqual(bounds('payday'), { from: '2026-12-05', to: '2027-01-04', unit: 'month' });
  assert.deepEqual(bounds('month'), { from: '2027-01-01', to: '2027-01-04', unit: 'month' });
  const custom = rule({ period: 'custom', from: '2027-01-05', to: '2027-01-15', days: [7] });
  assert.equal(nextRun(custom, when('2027-01-01')), when('2027-01-17'));
  assert.deepEqual(reportWindow(p, custom, '2027-05-22'), {
    from: custom.from,
    to: custom.to,
    unit: null,
  });
});
test('Geçersiz özel aralık ve eksik ayarlar kaydı bozmaz', (t) => {
  const b = book(t);
  const base = rule({
    period: 'custom',
    mode: 'once',
    start: '2090-01-06',
    from: '2090-01-02',
    to: '2090-01-06',
  });
  for (const invalid of [
    { from: undefined },
    { to: '2090-01-01' },
    { from: '2090-02-30' },
    { start: '2090-01-05' },
    { mode: 'monthly', monthEnd: 1 },
    { mode: 'foo' },
    { format: 'file' },
  ])
    assert.throws(() =>
      b.commit(operation('prefs', { ...initial().prefs, schedules: [{ ...base, ...invalid }] })),
    );
  assert.equal(b.nextEvent(), null);
});
test('Haftalık ve özel PDF yalnızca ilgili gelir, kategori ve ödemeleri taşır', () => {
  const s = scenario(),
    at = { date: '2027-02-01', time: '08:00' };
  const request = (period, scope = 'all', extra = {}) =>
    scheduledReport(s, { format: 'pdf', period, scope, ...extra }, at)[0].pdf;
  const month = request('previousMonth');
  assert.equal(month.flow.spent, 4669184);
  assert.equal(month.fixed, 2271834);
  assert.equal(month.flow.received, 7100000);
  assert.equal(month.paid.length, 11);
  assert.equal(month.paid.filter((p) => !p.tracked).length, 1);
  assert.equal(month.ledger.filter((e) => e.billed).length, 10);
  assert.equal(month.groups.length, 11);
  assert.ok(!JSON.stringify(month).includes('photo'));
  const window = { from: '2027-01-04', to: '2027-01-10' };
  const week = request('custom', 'all', window);
  assert.equal(week.flow.spent, 2357540);
  assert.equal(week.days.length, 7);
  assert.equal(week.fixed, 1883865);
  assert.equal(week.limit, null);
  const market = request('custom', 'market', window);
  assert.equal(market.paid.length, 0);
  assert.equal(market.flow.received, 0);
  assert.equal(market.ledger.length, 3);
  assert.ok(market.ledger.every((e) => e.category === 'market'));
  const day = scheduledReport(
    s,
    { period: 'day', scope: 'all', format: 'pdf' },
    { date: '2027-01-05', time: '14:29' },
  )[0].pdf;
  assert.equal(day.flow.received, 0);
  assert.equal(day.paid.length, 0);
  assert.equal(day.fixed, 0);
  const rows = scheduledReport(s, { ...window, period: 'custom', scope: 'all', format: 'both' }, at);
  assert.equal(rows[1].chart.total, week.flow.spent);
  assert.match(rows[0].text, /4 Ocak ile 10 Ocak 2027/);
  assert.doesNotMatch(rows[0].text, /01\.01/);
});
test('Telegram’da komut, düğme ve Türkçe istekler çalışır. Geçersiz tarih harcama taslağı oluşturmaz', (t) => {
  const s = scenario(),
    stamp = { date: '2027-02-01', time: '08:00' };
  for (const q of [
    '/rapor 04.01.2027 10.01.2027',
    '/rapor 2027-01-04 2027-01-10',
    '4-10 Ocak 2027 raporu',
    '/rapor 4 Ocak 2027 ile 10 Ocak 2027',
    '/rapor 4.1.2027-10.1.2027',
  ]) {
    assert.equal(detailedRequest(s, q, stamp).pdf.flow.spent, 2357540, q);
  }
  assert.equal(detailedRequest(s, 'Aylık rapor', stamp).pdf.heading, 'Aylık Rapor');
  assert.equal(detailedRequest(s, 'Geçen ayın raporu', stamp)?.pdf?.flow?.spent, 4669184);
  assert.equal(detailedRequest(s, 'Haftalık raporu gönder', stamp).pdf.heading, 'Haftalık Rapor');
  assert.equal(detailedRequest(s, 'Market bu hafta tablo', stamp), null);
  const b = book(t);
  b.receive(update(981, '/rapor'));
  const [week] = jobs(b).at(-1).reply_markup.inline_keyboard[0];
  b.receive(press(982, week.callback_data));
  b.receive(press(982, week.callback_data));
  assert.equal(jobs(b).filter((m) => m.pdf).length, 1);
  b.receive(update(983, '/rapor 31.02.2027 01.01.2027'));
  assert.match(jobs(b).at(-1).text, /Tarih aralığını/);
  b.receive(update(984, '/rapor 01.01.2090 02.01.2090'));
  assert.match(jobs(b).at(-1).text, /Bitiş tarihi/);
  assert.equal(b.read().entries.length, 0);
  assert.equal(b.get('draft'), null);
});

test('Telegram’da sesli ürün tanıma, açık kategori ve tutar düzeltme birlikte çalışır', (t) => {
  const db = book(t);
  let n = 1100;
  for (const [phrase, expected] of [
    ['A 101’de 450 lira alışveriş yaptım', 'market'],
    ['A101’den bir mont aldım 750 lira', 'giyim'],
    ['Dün pazar alışverişine 300 lira verdim', 'market'],
    ['Pazar günü otoparka 120 lira ödedim', 'ulasim'],
    ['A101’den kitap aldım 350 TL', 'egitim'],
    ['Dışarıda bir kahve içtim 70 lira', 'kahve'],
    ['A101’den ayakkabı aldım 500 TL kategorisi market', 'market'],
  ]) {
    const u = update(n++, '');
    u.message.voice = { duration: 4 };
    db.receive(u, phrase);
    const entry = db.read().entries[0];
    assert.equal(entry.category, expected, phrase);
    db.receive(press(n++, 'tx:amount:' + entry.rev));
    db.receive(update(n++, '240 TL'));
    assert.equal(db.read().entries[0].category, expected);
    assert.equal(db.read().entries[0].cents, 24000);
  }
  assert.equal(db.read().entries.length, 7);
  assert.equal(db.get('draft'), null);
});

test('İşlem kartı aynı mesajda tutarı ve kategoriyi değiştirir. Eski düğme işleme dokunmaz', async (t) => {
  const db = book(t),
    op = operation('add', data);
  db.commit(op);
  const notice = jobs(db)[0];
  const keys = notice.reply_markup.inline_keyboard.flat();
  assert.deepEqual(
    keys.map((x) => x.text),
    ['Adı Düzenle', 'Tutarı Düzenle', 'Kategoriyi Düzenle', 'Kaydı Sil'],
  );
  await db.drain(async () => ({ message_id: 151 }));
  db.receive(press(1, keys[1].callback_data));
  db.receive(update(2, '0 TL'));
  assert.equal(db.read().entries[0].cents, data.cents);
  db.receive(update(3, '1.456,20 TL'));
  let item = db.read().entries[0];
  assert.equal(item.cents, 145620);
  assert.equal(item.id, op.id);
  db.receive(press(4, 'tx:remove:' + op.id));
  assert.equal(db.read().entries.length, 1);
  db.receive(press(5, 'tx:cats:' + item.rev));
  const menu = jobs(db).at(-1).reply_markup.inline_keyboard.flat();
  assert.ok(menu.every((x) => x.callback_data.length <= 64));
  db.receive(press(6, menu.find((x) => x.text === 'Ev').callback_data));
  assert.equal(db.read().prefs.learned[0].category, 'ev');
  item = db.read().entries[0];
  db.receive(press(7, 'tx:cats:' + item.rev));
  db.receive(update(8, 'Yemek'));
  item = db.read().entries[0];
  assert.equal(item.category, 'yemek');
  assert.equal(db.read().prefs.learned.length, 1);
  db.receive(press(9, 'tx:done:' + item.rev));
  assert.deepEqual(
    jobs(db)
      .at(-1)
      .reply_markup.inline_keyboard.flat()
      .map((x) => x.text),
    keys.map((x) => x.text),
  );
  db.commit(operation('edit', { ...item, cents: 15500 }));
  assert.ok(jobs(db).every((x) => x.edit === 151));
  db.receive(update(10, 'Migros’ta 95 TL harcadım'));
  assert.equal(db.get('draft').entry.category, 'yemek');
});
test('Taslakta yeni kategori onaylanır. Harcama kaydedilmeden öğrenme gerçekleşmez', (t) => {
  const db = book(t);
  db.receive(update(1, 'Migros 111 TL'));
  const id = db.get('draft').entry.id;
  db.receive(press(2, 'cat:' + id));
  db.receive(press(3, 'tx:new:' + id));
  db.receive(update(4, 'aile desteği'));
  assert.equal(Object.keys(db.read().prefs.custom).length, 0);
  db.receive(press(5, 'tx:create:' + id));
  const cat = db.get('draft').entry.category;
  assert.equal(db.read().prefs.custom[cat][0], 'Aile Desteği');
  assert.equal(db.read().prefs.learned.length, 0);
  db.receive(press(6, 'ok:' + id));
  assert.equal(db.read().prefs.learned[0].category, cat);
  db.receive(update(7, 'Migros 22 TL'));
  assert.equal(db.get('draft').entry.category, cat);
});
test('Vazgeçme, zaman aşımı ve yeni bir işlem önceki kaydı değiştirmez', (t) => {
  const db = book(t);
  const op = operation('add', data);
  db.commit(op);
  db.receive(press(1, 'tx:amount:' + op.id));
  db.receive(update(2, 'vazgeç'));
  assert.equal(db.get('txEdit'), null);
  db.receive(press(3, 'tx:amount:' + op.id));
  db.put('txEdit', { ...db.get('txEdit'), at: 0 });
  db.receive(update(4, '222 TL'));
  db.receive(press(5, 'tx:amount:' + op.id));
  db.receive(update(6, 'A101 300 TL'));
  assert.equal(db.read().entries[0].cents, data.cents);
  assert.equal(db.get('draft').entry.title, 'A101');
  db.receive(press(7, 'tx:del:' + op.id));
  assert.equal(db.read().entries.length, 1);
  db.receive(press(8, 'tx:remove:' + op.id));
  assert.equal(db.read().entries.length, 0);
});
test('Tahsilat düğmesi yalnızca alacağı kapatır ve aynı yanıtı iki kez işlemez', (t) => {
  const db = book(t);
  const op = operation('add', {
    ...data,
    category: 'loan',
    date: '2025-05-12',
    payments: [{ date: '2025-05-16', cents: 2000 }],
  });
  db.commit(op);
  db.receive(press(1, 'tx:paid:' + op.id));
  db.receive(press(2, 'tx:pay:' + op.id));
  db.receive(press(3, 'tx:pay:' + op.id));
  const [row] = db.read().entries;
  assert.equal(row.payments.length, 2);
  assert.equal(row.payments[1].cents, data.cents - 2000);
  assert.equal(db.read().prefs.learned.length, 0);
});
test('Seans planları tekilleştirilir ve kapatılınca bekleyen iş temizlenir. Satılan hisse bildirim üretmez', (t) => {
  const db = book(t);
  const item = {
    id: '1234567890ab',
    symbol: 'THYAO',
    market: 'bist',
    date: '2025-04-10',
    quantity: 2,
    price: 100,
  };
  const op = operation('trade-import', { rows: [item] });
  db.commit(op);
  db.commit(op);
  db.commit(operation('trade-import', { rows: [item] }));
  assert.equal(db.read().investments.length, 1);
  assert.equal(db.read().entries.length, 0);
  assert.equal(jobs(db).length, 0);
  db.commit(
    operation('prefs', { ...db.read().prefs, sessions: ['bist-open', 'bist-open', 'us-close'] }),
  );
  assert.equal(db.run("SELECT * FROM events WHERE id LIKE 'session:%'").length, 2);
  const due = db.run("SELECT due FROM events WHERE id='session:bist-open'")[0].due;
  db.tick(due);
  db.tick(due);
  assert.deepEqual(
    jobs(db).map((x) => x.session),
    ['bist-open'],
  );
  db.commit(operation('prefs', { ...db.read().prefs, sessions: [] }));
  assert.equal(jobs(db).length, 0);
  assert.equal(db.nextEvent(), null);
  db.commit(operation('trade', { ...item, id: '1234567890ac', date: '2025-04-11', side: 'sell' }));
  db.commit(operation('prefs', { ...db.read().prefs, sessions: ['bist-open'] }));
  db.tick(db.nextEvent());
  assert.equal(jobs(db).length, 0);
  db.receive(update(77, '/portfoy'));
  assert.equal(jobs(db)[0].session, 'all');
});

test('Eski seans alarmı 15 dakika ileri taşınır, plan değişince önceki kuyruk ve saat silinir', (t) => {
  const db = book(t);
  db.commit(
    operation('trade', {
      id: 'abc123456789',
      market: 'bist',
      symbol: 'THYAO',
      date: '2025-01-03',
      quantity: 5,
      price: 250,
    }),
  );
  db.commit(operation('prefs', { ...db.read().prefs, sessions: ['bist-open'] }));
  const due = db.nextEvent(),
    old = due - 900000;
  db.setEvent('session:bist-open', old);
  db.tick(old);
  assert.equal(db.nextEvent(), due);
  assert.equal(jobs(db).length, 0);
  db.tick(due);
  assert.equal(jobs(db)[0].when, due);
  db.commit(operation('prefs', { ...db.read().prefs, sessionTimes: { 'bist-open': 30 } }));
  assert.equal(jobs(db).length, 0);
  assert.equal(new Date(db.nextEvent() + 10800000).toISOString().slice(11, 16), '10:30');
  db.commit(operation('prefs', { ...db.read().prefs, sessions: [] }));
  assert.equal(db.nextEvent(), null);
});
test('Aynı dakikada ayrı piyasalar iki rapor alır, çakışan aynı piyasa bir kez gönderilir', (t) => {
  const db = book(t);
  for (const [id, market, symbol] of [
    ['abc123456789', 'bist', 'THYAO'],
    ['def123456789', 'fx', 'USD'],
  ])
    db.commit(operation('trade', { id, market, symbol, date: '2025-01-03', quantity: 3, price: 35 }));
  const selected = ['bist-open', 'bist-noon', 'fx-noon', 'gold-morning'];
  db.commit(
    operation('prefs', {
      ...db.read().prefs,
      sessions: selected,
      sessionTimes: Object.fromEntries(selected.map((k) => [k, '11:23'])),
    }),
  );
  const due = db.nextEvent();
  db.tick(due);
  db.tick(due + 1000);
  assert.equal(jobs(db).length, 2);
  assert.deepEqual(
    jobs(db).map((j) => j.session.split('-')[0]),
    ['bist', 'fx'],
  );
  assert.ok(db.nextEvent() > due);
});
test('Telegram’da ayrı piyasa PDF isteği harcama kaydetmez', (t) => {
  const db = book(t);
  const cases = [
    ['/portfoy bist', 'bist'],
    ['/portfoy ABD', 'us'],
    ['Portföyüm Döviz', 'fx'],
    ['/portfoy altın', 'gold'],
    ['/portfoy kripto', 'crypto'],
    ['/portfoy Binance TR', 'binancetr'],
  ];
  for (const [i, [q]] of cases.entries()) db.receive(update(5000 + i, q));
  assert.deepEqual(
    jobs(db).map((j) => j.session),
    cases.map(([, m]) => m),
  );
  assert.equal(db.read().entries.length, 0);
});

test('Seans saatinde tek Telegram PDF dosyası oluşturulur ve sonraki işlem gününe planlanır', async (t) => {
  const [{ sessionSummary }, { reportPdf }, { deliver }, { readFileSync }] = await Promise.all([
    import('../worker/market.js'),
    import('../worker/pdf.js'),
    import('../worker/telegram.js'),
    import('node:fs'),
  ]);
  let at = Date.parse('2026-12-22T09:00+03:00');
  const due = Date.parse('2026-12-22T10:15+03:00');
  t.mock.method(Date, 'now', () => at);
  const db = book(t),
    sent = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('https://api.telegram.org/')) {
      assert.ok(url.endsWith('/sendDocument'));
      sent.push(options.body);
      return Response.json({ ok: true, result: { message_id: 32 } });
    }
    assert.ok(url.includes('/spark?'));
    const meta = {
      symbol: 'THYAO.IS',
      currency: 'TRY',
      instrumentType: 'EQUITY',
      regularMarketTime: Math.floor(at / 1000) - 600,
      regularMarketPrice: 140,
      regularMarketOpen: 130,
    };
    return Response.json({ spark: { result: [{ symbol: 'THYAO.IS', response: [{ meta }] }] } });
  });
  db.commit(
    operation('trade', {
      id: 'saldo1234567',
      market: 'bist',
      symbol: 'THYAO',
      date: '2025-01-02',
      price: 120,
      quantity: 12,
    }),
  );
  db.commit(operation('prefs', { ...db.read().prefs, sessions: ['bist-open'] }));
  assert.equal(db.nextEvent(), due);
  db.tick(due - 1);
  assert.equal(jobs(db).length, 0);
  at = due;
  db.tick();
  db.tick();
  await db.drain(async (spec) => {
    const msg = await sessionSummary(db.read(), spec.session, db);
    return deliver({ BOT_TOKEN: 'test', TELEGRAM_USER_ID: '42' }, msg, null, (pdf) =>
      reportPdf(
        pdf,
        readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm'),
        readFileSync('web/fonts/font-700.ttf'),
      ),
    );
  });
  assert.equal(sent.length, 1);
  assert.equal(jobs(db).length, 0);
  assert.equal(sent[0].get('document').type, 'application/pdf');
  assert.match(sent[0].get('caption'), /Açılış/);
  assert.match(sent[0].get('caption'), /120,00 TL/);
  assert.match(sent[0].get('caption'), /\+%7,69/);
  assert.doesNotMatch(sent[0].get('caption'), /240,00 TL/);
  assert.equal(db.get('quote:bist:THYAO').price, 140);
  assert.equal(db.nextEvent(), due + 86400000);
});

test('Maaş bildirimi dönem gelirini hesaplar. Düzenleme, silme ve tekrarlar tek kaydı etkiler', (t) => {
  const db = book(t);
  const salary = operation('add', { ...data, category: 'income', title: 'maaş', cents: 4500000 });
  db.commit(operation('add', { ...data, category: 'income', title: 'ek iş', cents: 125025 }));
  db.commit(operation('add', { ...data, category: 'income', title: 'Prim', date: '2027-02-02' }));
  db.commit(operation('add', data));
  db.commit(salary);
  db.commit(salary);
  assert.equal(jobs(db).length, 4);
  assert.match(jobs(db).at(-1).text, /Maaş · \+45\.000,00 TL/);
  assert.match(jobs(db).at(-1).text, /Dönem Geliri · 46\.250,25 TL/);
  const edit = operation('edit', { ...db.read().entries[0], cents: 4200000 });
  db.commit(edit);
  assert.match(jobs(db).at(-1).text, /Dönem Geliri · 43\.250,25 TL/);
  const del = operation('remove', db.read().entries[0]);
  db.commit(del);
  db.commit(del);
  assert.match(jobs(db).at(-1).text, /Dönem Geliri · 1\.250,25 TL/);
  assert.equal(
    db.read().entries.some((x) => x.id === salary.id),
    false,
  );
  assert.equal(db.read().entries.length, 3);
});

test('Sesli harcama onaysız kaydedilir. Tek karttan adı değişir, tutar ve kategori korunur', async (t) => {
  const db = book(t);
  const event = update(1, '');
  event.message.voice = { duration: 6 };
  const words = 'migros yemek çiğ köfte 300 TL yemek kategorisi';
  db.receive(event, words);
  db.receive(event, words);
  assert.equal(db.read().entries.length, 1);
  assert.equal(db.get('draft'), null);
  const [entry] = db.read().entries;
  assert.equal(entry.title, 'Migros Yemek Çiğ Köfte');
  assert.equal(entry.cents, 30000);
  assert.equal(entry.category, 'yemek');
  assert.equal(jobs(db).length, 1);
  const [card] = jobs(db);
  assert.match(card.text, /Harcama kaydedildi\./);
  assert.match(card.text, /Migros Yemek Çiğ Köfte · 300,00 TL/);
  assert.doesNotMatch(JSON.stringify(card), /Tamamlandı|Taslağı|Kaydet/);
  await db.drain(async () => ({ message_id: 151 }));
  const key = card.reply_markup.inline_keyboard.flat().find((x) => x.text === 'Adı Düzenle');
  db.receive(press(2, key.callback_data));
  db.receive(update(3, 'ı'.repeat(65)));
  assert.equal(db.read().entries[0].title, entry.title);
  db.receive(update(4, 'migros öğle yemeği'));
  db.receive(update(4, 'migros öğle yemeği'));
  const [edited] = db.read().entries;
  assert.deepEqual(edited, { ...entry, title: 'Migros Öğle Yemeği', rev: edited.rev });
  assert.notEqual(edited.rev, entry.rev);
  db.receive(press(5, key.callback_data));
  assert.equal(db.get('txEdit'), null);
  db.receive(press(6, 'tx:name:' + edited.rev));
  db.receive(update(7, 'vazgeç'));
  assert.deepEqual(db.read().entries, [edited]);
  assert.ok(jobs(db).every((x) => x.edit === 151));
  db.receive(press(8, 'tx:name:' + edited.rev));
  db.receive({ ...event, update_id: 9 }, 'taksi 140 TL');
  assert.equal(db.read().entries.length, 2);
  assert.deepEqual(db.read().entries[1], edited);
});
test('Belirsiz, olumsuz ve eksik sesli ifadeler kayıt oluşturmaz', (t) => {
  const db = book(t);
  let id = 1;
  for (const words of [
    'kahve aldım',
    'taksi 120 TL market 250 TL',
    'kahve 100 TL ödemedim',
    'taksi eksi 15 TL',
  ]) {
    const u = update(id++, '');
    u.message.voice = { duration: 3 };
    db.receive(u, words);
    assert.equal(db.read().entries.length, 0, words);
    assert.equal(db.get('draft'), null);
  }
});

test('Alınan ve verilen borçlar ayrı izlenir. Kısmi ödemeler tarihine göre nakit akışına girer', (t) => {
  const db = book(t);
  for (const [phrase, kind] of [
    ['Ece’ye 700 TL borç verdim', 'loan'],
    ['Ece’den 1.000 TL borç aldım', 'debt'],
    ['Borç Ece 500 TL', 'debt'],
  ]) {
    const e = parseExpense(phrase, initial().prefs, { date: data.date, time: data.time });
    assert.equal(e.title, 'Ece');
    assert.equal(e.category, kind);
  }
  db.commit(
    operation('add', {
      ...data,
      title: 'Ece',
      category: 'debt',
      cents: 100000,
      payments: [{ date: '2027-02-10', cents: 20000 }],
    }),
  );
  db.commit(
    operation('add', {
      ...data,
      title: 'Ece',
      category: 'loan',
      cents: 70000,
      payments: [{ date: '2027-01-20', cents: 10000 }],
    }),
  );
  const s = db.read();
  assert.deepEqual(cashflow(s, data.date, 'month'), {
    received: 0,
    spent: 0,
    lent: 70000,
    repaid: 10000,
    borrowed: 100000,
    returned: 0,
    net: 40000,
    owed: 80000,
    outstanding: 60000,
  });
  assert.equal(cashflow(s, '2027-02-12', 'month').net, -20000);
  assert.equal(select(s, data.date).length, 0);
  db.receive(update(720, '/borclar'));
  assert.match(jobs(db).at(-1).text, /Borçlar · 800,00 TL/);
  db.receive(update(721, '/alacaklar'));
  assert.match(jobs(db).at(-1).text, /Alacaklar · 600,00 TL/);
  assert.throws(() => db.commit(operation('edit', { ...s.entries[1], category: 'loan' })));
});
test('İstanbul saatinde iki borç uyarısı, güncel bakiye ve tam ödeme sonrası iptal', async (t) => {
  const db = book(t);
  const first = { date: '2027-01-07', time: '00:04' },
    second = { date: '2027-01-08', time: '23:58' };
  const early = Date.parse('2027-01-06T21:04:00Z');
  t.mock.method(Date, 'now', () => early - 9000);
  const value = {
    ...data,
    title: 'Ece',
    category: 'debt',
    cents: 90000,
    reminder: second,
    moreReminders: [first],
  };
  assert.throws(() => db.commit(operation('add', { ...value, moreReminders: [second] })));
  db.commit(operation('add', value));
  const e = db.read().entries[0];
  assert.equal(db.nextEvent(), early);
  db.tick(early - 1);
  assert.equal(jobs(db).filter((j) => j.event).length, 0);
  db.tick(early);
  db.tick(early);
  assert.equal(jobs(db).filter((j) => j.event).length, 1);
  assert.equal(db.nextEvent(), Date.parse('2027-01-08T20:58:00Z'));
  db.commit(operation('edit', { ...e, payments: [{ date: '2027-01-06', cents: 60000 }] }));
  const sent = [];
  await db.drain(async (m) => {
    sent.push(m);
    return { message_id: 151 };
  }, early);
  const alert = sent.find((m) => m.event);
  assert.match(alert.text, /Kalan Borç · 300,00 TL/);
  assert.match(alert.text, /07.01.2027 · 00:04/);
  assert.equal(alert.reply_markup.inline_keyboard[0][0].text, 'Ödedim');
  db.receive(press(54, alert.reply_markup.inline_keyboard[0][0].callback_data));
  const confirm = jobs(db).at(-1).reply_markup.inline_keyboard[0][0].callback_data;
  db.receive(press(55, confirm));
  db.receive(press(56, confirm));
  assert.equal(remaining(db.read().entries[0]), 0);
  assert.equal(db.nextEvent(), null);
  assert.equal(db.read().entries[0].reminder, undefined);
  assert.equal(db.read().entries[0].moreReminders, undefined);
});
test('Alacakta saat değiştirme ve hatırlatma silme eski zamanları tekrar kurmaz', (t) => {
  const db = book(t);
  const r = { date: '2027-02-13', time: '13:23' };
  db.commit(operation('add', { ...credit, moreReminders: [r] }));
  const old = db.nextEvent();
  db.tick(old);
  db.commit(operation('edit', { ...db.read().entries[0], moreReminders: [{ ...r, time: '11:47' }] }));
  assert.equal(db.nextEvent(), when(r.date, '11:47'));
  db.commit(operation('remove', db.read().entries[0]));
  assert.equal(db.nextEvent(), null);
  assert.ok(!jobs(db).some((j) => j.event));
});

test('Tek hatırlatmalı eski kayda erken bir tarih ekleyip kaldırmak asıl hatırlatmayı iptal etmez', (t) => {
  const db = book(t);
  db.commit(operation('add', credit));
  const [e] = db.read().entries;
  const original = db.nextEvent();
  db.run('UPDATE events SET id=? WHERE due=?', 'item:' + e.id, original);
  const first = { date: '2027-01-10', time: '11:35' };
  db.commit(operation('edit', { ...e, moreReminders: [first] }));
  assert.equal(db.nextEvent(), when(first.date, first.time));
  db.commit(
    operation('edit', { ...db.read().entries[0], reminder: credit.reminder, moreReminders: [] }),
  );
  assert.equal(db.nextEvent(), original);
  db.tick(original);
  db.tick(original + 1);
  assert.equal(jobs(db).filter((j) => j.event).length, 1);
});

test('İlk bağlantı geçmiş hatırlatmaları göndermez. Borç listesinde yalnızca sıradaki saat görünür', (t) => {
  const db = book(t);
  t.mock.method(Date, 'now', () => when('2027-01-15', '08:00'));
  const r = { date: '2027-01-16', time: '08:43' };
  const s = apply(
    initial(),
    operation('add', {
      ...credit,
      category: 'debt',
      moreReminders: [r],
      payments: [{ date: '2027-01-11', cents: 70000 }],
    }),
  );
  for (const op of firstLink(s).queue) db.commit(op);
  assert.equal(db.nextEvent(), when(r.date, r.time));
  const cmd = update(831, '/borclar');
  cmd.message.date = Date.now() / 1000;
  db.receive(cmd);
  assert.match(jobs(db).at(-1).text, /16\.01\.2027 · 08:43/);
  assert.doesNotMatch(jobs(db).at(-1).text, /12\.01\.2027/);
  const pdf = scheduledReport(s, { period: 'month', scope: 'all', format: 'pdf' }, now(Date.now()))[0]
    .pdf;
  assert.equal(pdf.flow.received, 0);
  assert.equal(pdf.flow.spent, 0);
  assert.equal(pdf.flow.net, 130000);
  assert.equal(pdf.returned[0].cents, 70000);
});

test('Teslim onayı alınmayan eski seanslar geçmişe taşınır, işlem bildirimleri korunur', async (t) => {
  const ts = Date.parse('2026-11-10T18:25:00+03:00');
  let clock = ts;
  t.mock.method(Date, 'now', () => clock);
  const db = book(t);
  for (const key of ['bist-open', 'bist-close']) {
    const when = key.endsWith('open') ? ts - 29400000 : ts;
    db.enqueue({ session: key, event: 'session:' + key, when }, when);
  }
  db.run("UPDATE jobs SET status='unknown',attempts=1");
  db.enqueue({ text: 'Ödeme' }, ts);
  db.run("UPDATE jobs SET status='failed' WHERE status='pending'");
  const status = db.status();
  assert.equal(status.reports['bist-open'].status, 'unknown');
  assert.equal(status.failed.length, 2);
  assert.equal(status.failed[0].session, 'bist-close');
  assert.equal(status.failed[0].stamp, ts);
  clock += 1800000;
  assert.equal(db.retry(status.failed[0].id), false);
  assert.deepEqual(
    db.status().failed.map((f) => f.id),
    [status.failed[1].id],
  );
  assert.equal(db.status().reports['bist-close'].status, 'unknown');
  assert.equal(db.status().pending, 0);
  db.dismiss(status.failed[1].id);
  assert.deepEqual(db.status().failed, []);
  assert.equal(db.status().last, null);
});
test('Tek bildirim için yeniden deneme ve uyarı kapatma diğer işleri etkilemez', async (t) => {
  const db = book(t);
  db.enqueue({ text: 'ilk' }, 0);
  db.enqueue({ text: 'ikinci' }, 0);
  db.enqueue({ text: 'sonra' }, Date.now() + 3600000);
  await db.drain(async () => {
    throw { uncertain: true };
  }, 0);
  const [first, second] = db.status().failed;
  db.dismiss(second.id + 1);
  assert.equal(db.status().pending, 1);
  assert.equal(db.retry(first.id), true);
  assert.equal(db.retry(first.id), false);
  const sent = [];
  await db.drain(async (m) => {
    sent.push(m.text);
    return { message_id: 42 };
  });
  assert.deepEqual(sent, ['ilk']);
  assert.deepEqual(db.status().failed, [second]);
  db.dismiss(second.id);
  assert.deepEqual(db.status().failed, []);
  assert.equal(db.status().pending, 1);
});
test('Çalışma ortamı Telegram isteğini başlatamadığında otomatik deneme yapılır, yanıt kaybında yapılmaz', async (t) => {
  const db = book(t);
  const fake = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Too many subrequests.');
  });
  const send = () => tg({ BOT_TOKEN: 'mock' }, 'sendDocument', new FormData());
  db.enqueue({ text: 'Örnek' }, 0);
  await db.drain(send, 0);
  assert.equal(db.next(), 2000);
  assert.equal(db.status().failed.length, 0);
  fake.mock.mockImplementation(async () => {
    throw new Error('timeout');
  });
  await db.drain(send, 2000);
  assert.equal(db.next(), null);
  assert.equal(db.status().failed[0].status, 'unknown');
  await db.drain(send, 3000);
  assert.equal(fake.mock.callCount(), 2);
});
test('Fiyatlar küçük gruplar halinde toplanır, hız sınırından sonra tek bir kapanış PDF’si gönderilir', async (t) => {
  const { prepareReport } = await import('../worker/market.js');
  const { deliver } = await import('../worker/telegram.js');
  const { reportPdf } = await import('../worker/pdf.js');
  const { readFileSync } = await import('node:fs');
  const db = book(t);
  const when = Date.parse('2026-11-10T18:25:00+03:00');
  let clock = when - 60000;
  t.mock.method(Date, 'now', () => clock);
  const rows = Array.from({ length: 48 }, (_, i) => ({
    id: 'share' + String(i).padStart(9, '0'),
    price: 10,
    quantity: 2,
    symbol: 'S' + (1100 + i),
    market: 'bist',
    date: '2025-01-02',
  }));
  db.commit(operation('trade-import', { rows }));
  db.commit(operation('prefs', { ...db.read().prefs, sessions: ['bist-close'] }));
  assert.equal(db.nextEvent(), when);
  clock = when;
  db.tick();
  db.tick();
  const counts = [],
    received = [];
  let requests = 0,
    docs = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (++requests > 50) throw Error('Too many subrequests.');
    if (url.startsWith('https://api.telegram.org/')) {
      if (++docs === 1)
        return Response.json({ ok: false, error_code: 429, parameters: { retry_after: 6 } });
      received.push(options.body);
      return Response.json({ ok: true, result: { message_id: 42 } });
    }
    if (url.includes('/spark?')) return Response.json({ spark: { result: [] } });
    if (url.includes('/chart/')) {
      const symbol = new URL(url).pathname.split('/').at(-1);
      if (url.includes('query1.') || symbol === 'S1147.IS') return new Response('', { status: 503 });
      return Response.json({
        chart: {
          result: [
            {
              meta: {
                symbol,
                currency: 'TRY',
                instrumentType: 'EQUITY',
                regularMarketPrice: 12,
                regularMarketTime: (when - 900000) / 1000,
              },
              timestamp: [(when - 900000) / 1000],
              indicators: { quote: [{ open: [11], close: [12] }] },
            },
          ],
        },
      });
    }
    return new Response('', { status: 404 });
  });
  const send = (msg) =>
    deliver({ BOT_TOKEN: 'mock', TELEGRAM_USER_ID: '42' }, msg, null, (pdf) =>
      reportPdf(
        pdf,
        readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm'),
        readFileSync('web/fonts/font-700.ttf'),
      ),
    );
  async function alarm() {
    requests = 0;
    await db.drain(send, clock, (spec) => prepareReport(db.read(), spec, db));
    counts.push(requests);
  }
  for (let i = 1; i <= 6; i++) {
    await alarm();
    assert.equal(Object.keys(jobs(db)[0].quotes).length, 8 * i);
    assert.equal(db.status().last, null);
    assert.equal(db.run('SELECT attempts FROM jobs')[0].attempts, 0);
    clock += 500;
  }
  await alarm();
  assert.equal(db.next(), clock + 6000);
  clock += 5999;
  await alarm();
  assert.equal(received.length, 0);
  clock++;
  await alarm();
  await alarm();
  assert.deepEqual(counts.slice(-4), [1, 0, 1, 0]);
  assert.ok(counts.every((n) => n <= 26));
  assert.ok(counts.reduce((a, b) => a + b) > 100);
  assert.equal(received.length, 1);
  assert.equal(received[0].get('document').type, 'application/pdf');
  assert.match(received[0].get('caption'), /48 Açık Pozisyon · 47 Fiyat Bulundu/);
  assert.match(received[0].get('caption'), /\+%9,09/);
  assert.equal(db.status().reports['bist-close'].status, 'sent');
  assert.equal(db.status().last.mid, 42);
  assert.equal(db.next(), null);
  assert.ok(db.nextEvent() > when);
});
test('PDF üretilemediğinde doğrulanmış özet iletilir ve teslim durumu PDF olarak işaretlenmez', async (t) => {
  const db = book(t);
  const when = Date.now();
  db.enqueue({ session: 'bist-close', when }, when);
  const sent = [];
  const send = async (msg) => {
    if (msg.pdf) throw { renderFailed: true };
    sent.push(msg.text);
    return { message_id: 1 };
  };
  const prepare = async () => ({
    pdf: {},
    caption: '<b>Özet</b>\n\n<i>Fiyatlar gecikebilir. Ayrıntılar PDF’de.</i>',
  });
  await db.drain(send, when, prepare);
  assert.equal(db.status().last, null);
  await db.drain(send, when + 1000, prepare);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /yalnızca özeti/);
  assert.doesNotMatch(sent[0], /Ayrıntılar PDF/);
  assert.equal(db.status().reports['bist-close'].status, 'summary');
  assert.equal(db.next(), null);
});
