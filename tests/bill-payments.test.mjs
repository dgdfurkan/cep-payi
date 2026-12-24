import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Ledger } from '../worker/ledger.js';
import { deliver } from '../worker/telegram.js';
import { initial, operation, UID, apply, sum, select, now, available, add } from '../web/js/domain.js';
import { firstLink, reconcile } from '../web/js/sync.js';
import { localTime } from '../web/js/repeat.js';
import {
  BILL_TYPES,
  newBill,
  futureBills,
  periodOf,
  paidPatch,
  makeSnooze,
  billSpan,
} from '../web/js/bills.js';
import { monthlyData } from '../web/js/monthly.js';
import { scenario } from '../web/js/scenario.js';
import { icon } from '../web/js/icons.js';
function book(t) {
  const conn = new DatabaseSync(':memory:');
  t.after(() => conn.close());
  const sql = {
    exec: (q, ...args) =>
      conn.prepare(q).all(...args.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x))),
  };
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

const key = '2026-12-01',
  at = localTime('2026-12-28', '09:00'),
  day = 86400000;
const make = (type = 'elektrik', more = {}) => ({
  ...newBill(type, 28, 5),
  time: '09:00',
  interval: 1,
  id: UID(),
  first: key,
  title: BILL_TYPES[type].title,
  ...more,
});
const pay = (b, patch, k = key) => operation('period', { id: b.id, key: k, patch });
const done = paidPatch('done', { date: '2027-01-02', time: '15:03' });
const start = (t, b = make()) => {
  t.mock.method(Date, 'now', () => at - 5000);
  const db = book(t);
  db.commit(operation('bill', b));
  return db;
};
async function ring(db, ts, mid = 123) {
  const sent = [];
  db.tick(ts);
  db.tick(ts);
  await db.drain(async (msg) => {
    sent.push(msg);
    return { message_id: mid };
  }, ts);
  return sent;
}
test('32 fatura türünün her birinde geçerli bir çizgi simgesi var', () => {
  assert.equal(Object.keys(BILL_TYPES).length, 32);
  for (const v of Object.values(BILL_TYPES)) assert.match(icon(v.glyph), /<(path|circle|rect)/, v.glyph);
});
test('Fatura döneminin ve harcamanın tarihleri ayrıdır. Sonradan girilen tutar aynı harekete bağlanır', (t) => {
  const b = make(),
    db = start(t, b);
  db.commit(pay(b, done));
  assert.equal(db.read().entries.length, 0);
  db.commit(pay(b, { cents: 13480 }));
  const first = db.read().entries[0];
  assert.equal(first.date, done.paidOn);
  assert.equal(first.time, done.paidTime);
  const next = pay(b, { cents: 41340 });
  db.commit(next);
  db.commit(next);
  db.commit(pay(b, { ...done, paidOn: '2027-01-03' }));
  const s = db.read();
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].id, first.id);
  assert.equal(s.entries[0].date, done.paidOn);
  assert.equal(s.entries[0].cents, 41340);
  assert.equal(sum(select(s, '2026-12-29')), 0);
  assert.equal(sum(select(s, '2027-01-02')), 41340);
  assert.throws(() => db.commit(operation('remove', s.entries[0])), /Faturalar/);
  db.commit(pay(b, paidPatch(null)));
  assert.equal(db.read().entries.length, 0);
  assert.ok(db.nextEvent());
});
test('Sabit kira sonraki ayda görünür. Yaklaşanlar limiti değiştirmez ve kart ikinci gider oluşturmaz', () => {
  const a = make('kira', { fixedCents: 200000, fixedFrom: key }),
    card = make('kart', { track: true }),
    v = make();
  let s = initial();
  s.prefs.limits = { all: { month: 1000000 } };
  for (const b of [a, card, v]) s = apply(s, operation('bill', b));
  assert.equal(futureBills(s.bills, '2026-12-24').nextTotals.known, 200000);
  assert.equal(available(s, '2027-01-02', 'ev')[0].left, 1000000);
  s = apply(s, pay(a, done));
  s = apply(s, pay(card, { ...done, cents: 820000 }));
  assert.equal(available(s, '2027-01-02', 'ev')[0].left, 800000);
  s = apply(s, pay(v, { ...done, cents: 38000 }));
  assert.equal(periodOf(s.bills[0], '2027-01-01').cents, 200000);
  assert.equal(periodOf(s.bills[2], '2027-01-01').cents, undefined);
  assert.equal(s.entries.length, 2);
});
test('İlk cihaz bağlantısında fatura, fotoğraf kimliği ve bağlı harcama korunur', (t) => {
  const b = make(),
    photo = UID();
  const s = apply(apply(initial(), operation('bill', b)), pay(b, { ...done, cents: 81911, photo }));
  const linked = firstLink(s);
  const db = book(t);
  for (const op of linked.queue) db.commit(op);
  const remote = db.read(),
    p = remote.bills[0].periods[key];
  assert.equal(p.photo, photo);
  assert.equal(p.entry, remote.entries[0].id);
  assert.equal(remote.entries.length, 1);
  assert.equal(db.next(), null);
  db.commit(pay(b, paidPatch(null)));
  assert.equal(db.read().entries.length, 0);
});
test('Silinen faturada dönem atlanır, saklanan tanım yeni kimlikle eşitlenir', () => {
  const b = make(),
    s = apply(initial(), operation('bill', b)),
    old = s.bills[0];
  const op = operation('bill', { ...old, title: 'Yazlık', today: '2026-12-28' });
  const pending = pay(b, { cents: 80000 });
  assert.equal(reconcile(initial(), [pending], true).queue.length, 0);
  const r = reconcile(initial(), [op, pending], true);
  assert.notEqual(r.state.bills[0].id, b.id);
  assert.equal(r.state.bills[0].periods[key].cents, 80000);
  const newer = apply(s, operation('bill', { ...old, title: 'Konut', today: '2026-12-28' }));
  assert.equal(reconcile(newer, [op], false).state.bills[0].title, 'Konut');
  assert.equal(reconcile(newer, [op], true).state.bills[0].title, 'Yazlık');
});
test('Her gün tek hatırlatma, erteleme ve uygulamadaki onay sonrası durma', async (t) => {
  const b = make(),
    db = start(t, b);
  assert.equal(db.nextEvent(), at);
  assert.equal((await ring(db, at - 1)).length, 0);
  const [msg] = await ring(db, at);
  assert.match(msg.text, /28 Aralık - 5 Ocak/);
  assert.equal((await ring(db, at + 1)).length, 0);
  const [again] = await ring(db, at + day, 126);
  assert.equal(again.text.includes('Elektrik'), true);
  assert.ok(db.run('SELECT * FROM jobs').some((x) => JSON.parse(x.data).erase === 123));
  const z = at + day + 12000;
  t.mock.method(Date, 'now', () => z);
  db.receive({ update_id: 210, message: { text: '1 gün 5 saat', message_id: 22 } });
  assert.equal(db.get('draft'), null);
  const until = db.read().bills[0].periods[key].snooze.until;
  assert.equal(until, z + 29 * 3600000);
  assert.equal(db.nextEvent(), until);
  const edits = await ring(db, z);
  assert.ok(edits.some((m) => m.erase === 22));
  assert.ok(edits.some((m) => m.edit === 126 && m.text.includes('Ertelendi')));
  assert.equal((await ring(db, at + day * 2)).length, 0);
  assert.equal((await ring(db, until, 130)).filter((m) => m.text).length, 1);
  t.mock.method(Date, 'now', () => until + 500);
  db.commit(pay(b, { ...done, cents: 5200 }));
  assert.ok((await ring(db, until + 501)).some((x) => x.erase === 130));
  assert.equal((await ring(db, at + 3 * day)).length, 0);
  assert.equal(db.run('SELECT count(*) n FROM bill_msgs')[0].n, 0);
});
test('Bekleyen bildirim ödeme ve atlama anında silinir', async (t) => {
  const b = make(),
    db = start(t, b);
  db.tick(at);
  assert.ok(db.next());
  db.commit(pay(b, paidPatch('skip')));
  assert.equal((await ring(db, at + 30)).length, 0);
});
test('Sohbette tutar sorusu, yeni taslak, erteleme ve komutlar birbirine karışmaz', async (t) => {
  const b = make(),
    db = start(t, b);
  await ring(db, at);
  let seq = 0;
  const speak = (text) => db.receive({ update_id: ++seq, message: { text, message_id: seq + 20 } });
  const press = (a) =>
    db.receive({
      update_id: ++seq,
      callback_query: { data: a + ':' + b.id + ':' + key, message: { message_id: 123 } },
    });
  t.mock.method(Date, 'now', () => at + 1000);
  speak('Migros 245 TL');
  speak('15');
  assert.equal(db.get('draft').entry.cents, 1500);
  press('be');
  speak('15');
  assert.equal(db.read().bills[0].periods[key].snooze.until, at + 901000);
  speak('/odenecek');
  speak('Faturalar');
  assert.ok(db.run('select * from jobs').some((x) => x.data.includes('Ödenecekler')));
  press('bd');
  press('bd');
  assert.equal(db.read().entries.length, 0);
  assert.ok(db.get('billAmount'));
  assert.equal(db.run('SELECT * FROM jobs').filter((x) => x.data.includes('Ne kadar')).length, 1);
  speak('452,30');
  assert.equal(db.read().entries[0].cents, 45230);
  assert.equal(db.get('billAmount'), null);
});
test('Sesli fatura taslağı onaydan önce kaydolmaz, eski düğme tekrar kullanılamaz', (t) => {
  const db = book(t);
  db.receive(
    { update_id: 45, message: { voice: {} } },
    'Elektrik faturası her ayın 28’i ile sonraki ayın 5’i arası',
  );
  const draft = db.get('billDraft');
  assert.ok(draft);
  assert.equal(db.read().bills.length, 0);
  for (const update_id of [46, 47])
    db.receive({ update_id, callback_query: { data: 'badd:' + draft.id, message: { message_id: 4 } } });
  assert.equal(db.read().bills.length, 1);
});
test('Fotoğraf yalnız bekleyen dönem için saklanır. Gönderim kapandığında silinir', (t) => {
  const id = UID(),
    b = make('su', { periods: { [key]: { photo: id } } }),
    db = start(t, b),
    p = db.bots;
  assert.deepEqual(p.missing(db.read().bills), [id]);
  assert.equal(p.storePhoto({ id, data: 'abcd' }), false);
  assert.ok(p.storePhoto({ id, data: '/9j//9k=' }));
  db.commit(operation('bill', { ...db.read().bills[0], today: now().date, tgPhoto: false }));
  assert.equal(db.run('select * from bill_photos').length, 0);
  assert.deepEqual(p.missing(db.read().bills), []);
});
test('Yinelenen gönderimler aynı dönemi çoğaltmaz, üçüncü başarısızlık görünür', async (t) => {
  const b = make(),
    db = start(t, b);
  db.tick(at);
  let attempts = 0;
  for (let i = 0; i < 4; i++)
    await db.drain(
      async () => {
        attempts++;
        throw Error();
      },
      at + i * 60000,
    );
  assert.equal(attempts, 3);
  assert.equal(db.status().failed.length, 1);
});
test('Fotoğraf yüklenemezse yazı, eski mesaj silinemezse düğmesiz kart kalır', async (t) => {
  const called = [];
  t.mock.method(globalThis, 'fetch', async (url, req) => {
    const method = url.split('/').pop();
    called.push(method);
    return Response.json(
      ['deleteMessage', 'sendPhoto'].includes(method)
        ? { ok: false, error_code: 400, description: 'invalid' }
        : { ok: true, result: { message_id: 1 } },
    );
  });
  const env = { TELEGRAM_USER_ID: 1, BOT_TOKEN: 'test' };
  await deliver(env, { text: 'deneme', attachment: { file_id: 'pic' } });
  await deliver(env, { erase: 125, card: true });
  assert.deepEqual(called, ['sendPhoto', 'sendMessage', 'deleteMessage', 'editMessageReplyMarkup']);
});
test('Örnek ayda kategori, gün, fatura ve gelir toplamları aynı deftere bağlanır', () => {
  const r = monthlyData(scenario(), '2027-01-31');
  assert.equal(r.entries.length, 50);
  assert.equal(r.paid.length, 11);
  assert.equal(r.flow.received, 7100000);
  assert.equal(sum(r.groups), 4669184);
  assert.equal(sum(r.days), r.flow.spent);
  assert.equal(r.fixed, 2271834);
  assert.equal(r.flow.net, 2430816);
  assert.equal(
    r.entries.some((e) => e.title.includes('Ekstresi')),
    false,
  );
  assert.equal(initial().bills.length, 0);
});

test('Kuyruğa alınmış eski saatin bildirimi daha sonra gönderilmez', async (t) => {
  const bill = make(),
    db = start(t, bill);
  db.tick(at);
  db.commit(operation('bill', { ...db.read().bills[0], time: '11:00', today: '2026-12-28' }));
  assert.equal((await ring(db, at + 1000)).length, 0);
  assert.equal((await ring(db, at + 7200000)).length, 1);
});
