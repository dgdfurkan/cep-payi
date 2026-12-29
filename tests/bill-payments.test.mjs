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
  planPeriods,
  isCycle,
  billTable,
  nextBill,
  billTimes,
  newBill,
  futureBills,
  periodOf,
  paidPatch,
  makeSnooze,
  billSpan,
} from '../web/js/bills.js';
import { contractDraft, feePart, planLabel, stage, feeAmount, feeBalance } from '../web/js/contract.js';
import { monthlyData, billRows } from '../web/js/monthly.js';
import { scheduledReport } from '../worker/reports.js';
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
test('33 ödeme türünün her birinde geçerli bir çizgi simgesi var', () => {
  assert.equal(Object.keys(BILL_TYPES).length, 33);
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

const housingPlan = (mode = 'extra', opts = {}) =>
  make('sinpas', {
    first: key,
    time: '09:00',
    from: 28,
    to: 28,
    before: [],
    after: [],
    plan: {
      principal: 72000000,
      monthly: 1200000,
      count: 60,
      mode,
      muted: false,
      early: Array.from({ length: 5 }, (_, i) => ({ day: i ? 31 : 28, cents: 345000 + i * 100 })),
      ...opts,
    },
  });
test('Konut takviminde aynı ayın iki taksiti ayrıdır. Altıncı ay normal, son ay kesindir', () => {
  const b = apply(initial(), operation('bill', housingPlan())).bills[0];
  const rows = planPeriods(b);
  assert.equal(rows.length, 65);
  assert.equal(rows[0].key, '2026-12-01');
  assert.equal(rows[1].key, '2026-12-02');
  assert.equal(rows[1].start, '2026-12-28');
  assert.equal(rows[5].start, '2027-02-28');
  assert.equal(rows[10].start, '2027-05-28');
  assert.equal(rows[10].cents, 1200000);
  assert.equal(rows.at(-1).start, '2031-11-28');
  assert.equal(isCycle(b, '2031-12-01'), false);
  assert.equal(nextBill(b, localTime('2031-11-28', '09:00')), null);
  assert.equal(futureBills([b], '2026-12-27').nextTotals.known, 1545000);
  assert.equal(futureBills([b], '2026-12-28').dueTotals.known, 1545000);
  assert.equal(billTable([b], '2026-12-29').rows.length, 2);
  const single = apply(initial(), operation('bill', housingPlan('replace'))).bills[0];
  assert.equal(planPeriods(single).length, 60);
  assert.equal(periodOf(single, key).cents, 345000);
  assert.equal(periodOf(single, '2027-05-01').cents, 1200000);
  assert.equal(billSpan(single, '2027-01-01').start, '2027-01-31');
  assert.equal(isCycle(single, '2027-01-02'), false);
  assert.throws(() => apply(initial(), operation('bill', housingPlan('extra', { count: 0 }))));
  assert.throws(() =>
    apply(initial(), operation('bill', housingPlan('extra', { early: [{ day: 32, cents: 50 }] }))),
  );
});
test('Sinpaş ek taksiti Telegram’dan ödendiğinde aynı günün ana taksiti açık kalır', async (t) => {
  const b = housingPlan(),
    db = start(t, b);
  assert.equal(db.nextEvent(), at);
  assert.equal((await ring(db, at - 1)).length, 0);
  const messages = [];
  let mid = 120;
  db.tick(at);
  db.tick(at);
  await db.drain(async (m) => {
    messages.push(m);
    return { message_id: ++mid };
  }, at);
  assert.equal(messages.length, 2);
  const idx = messages.findIndex((m) => m.text.includes('Ek Taksit'));
  assert.ok(idx >= 0);
  const tag = messages[idx].reply_markup.inline_keyboard[0][0].callback_data;
  assert.ok(tag.endsWith('2026-12-02'));
  t.mock.method(Date, 'now', () => at + 1000);
  const press = (update_id) =>
    db.receive({ update_id, callback_query: { data: tag, message: { message_id: 121 + idx } } });
  press(321);
  press(321);
  press(322);
  const state = db.read();
  assert.equal(state.entries.length, 1);
  const [e] = state.entries;
  assert.equal(e.category, 'ev');
  assert.equal(e.cents, 345000);
  assert.equal(e.date, '2026-12-28');
  assert.match(e.title, /1\. Ek Taksit/);
  assert.equal(futureBills(state.bills, e.date).dueTotals.known, 1200000);
  assert.equal(
    db.run('SELECT due FROM events WHERE id=?', 'bill:' + b.id)[0].due,
    localTime('2027-01-28', '09:00'),
  );
  const saved = state.bills[0];
  assert.throws(() =>
    db.commit(operation('bill', { ...saved, today: e.date, plan: { ...saved.plan, mode: 'replace' } })),
  );
  db.commit(pay(b, paidPatch(null), '2026-12-02'));
  assert.equal(db.read().entries.length, 0);
  assert.equal(periodOf(db.read().bills[0], '2026-12-02').cents, 345000);
});
test('Taksit saatleri İstanbul saatine göre ötelenir. Ödeme, kapatma ve silme bekleyen uyarıları temizler', async (t) => {
  const b = { ...housingPlan('extra', { count: 1, early: [] }), before: [1], after: [3] };
  const db = start(t, b);
  const expected = [at - day, at, at + 3 * day];
  assert.deepEqual(
    billTimes(db.read().bills[0], at - 2 * day, at + 4 * day).map((x) => x.due),
    expected,
  );
  const modify = (patch) =>
    db.commit(operation('bill', { ...db.read().bills[0], today: '2026-12-27', ...patch }));
  modify({ time: '09:07' });
  assert.equal(db.nextEvent(), at + 420000);
  modify({ plan: { ...b.plan, muted: true } });
  assert.equal(db.nextEvent(), null);
  modify({ plan: b.plan });
  assert.equal(db.nextEvent(), at + 420000);
  db.tick(at + 420000);
  db.commit(pay(b, paidPatch('done', now(at + 420000))));
  assert.equal(db.nextEvent(), null);
  assert.equal((await ring(db, at + 3 * day + 420000)).length, 0);
  const current = db.read().bills[0];
  db.commit(operation('bill-remove', current));
  assert.equal(db.read().entries.length, 1);
  assert.equal(db.nextEvent(), null);
});

test('Taksit vadesi ve gerçekleşen ödeme korunur. İlk eşitlemede, raporda ve tekrar onayda tutar bir kez sayılır', () => {
  const b = housingPlan();
  const extra = '2027-01-02',
    expected = 310000;
  let s = apply(initial(), operation('bill', b));
  s = apply(s, pay(b, { ...done, cents: expected }, extra));
  s = apply(s, pay(b, { ...done, cents: 355000 }, extra));
  const saved = s.bills[0];
  const early = saved.plan.early.map((o) => ({ ...o, day: 20, cents: 400000 }));
  s = apply(s, operation('bill', { ...saved, plan: { ...saved.plan, early }, today: '2027-01-03' }));
  const synced = firstLink(s).state;
  const actual = periodOf(synced.bills[0], extra);
  assert.equal(actual.start, '2027-01-31');
  assert.equal(actual.cents, expected);
  assert.equal(actual.paidOn, '2027-01-02');
  assert.equal(periodOf(synced.bills[0], '2027-02-02').start, '2027-02-20');
  assert.equal(periodOf(synced.bills[0], '2027-02-02').cents, 400000);
  const date = '2027-01-04';
  const month = monthlyData(synced, date);
  assert.equal(month.fixed, expected);
  assert.equal(month.flow.spent, expected);
  assert.match(billRows(month), /sinpas-yts.png/);
  const pdf = scheduledReport(
    synced,
    { period: 'month', scope: 'all', format: 'pdf' },
    { date, time: '15:00' },
  )[0].pdf;
  assert.equal(pdf.flow.spent, expected);
  assert.equal(pdf.paid.length, 1);
  assert.equal(pdf.paid[0].title, 'Sinpaş YTS · 2. Ek Taksit');
  assert.equal(pdf.ledger.filter((e) => e.billed).length, 1);
});

const contract = (fee = {}) => {
  const input = {
    format: 'cep-payi-konut-1',
    signed: '2026-12-28',
    principal: 720000,
    monthly: 12000,
    count: 60,
    first: '2027-01-31',
    fee: { total: 52000, initialFee: 18000, count: 5, first: '2027-01-18', ...fee },
    allocation: { from: 4, month: 24, date: '2028-12-28', savings: 288000 },
  };
  const draft = contractDraft(JSON.stringify(input));
  return { ...housingPlan(), first: '2027-01-01', from: 31, to: 31, plan: draft.plan };
};
const freeze = (s, k) => {
  const b = s.bills[0];
  return apply(
    s,
    operation('bill', {
      ...b,
      today: '2026-12-28',
      plan: { ...b.plan, moves: [...(b.plan.moves || []), { scope: 'freeze', months: 1, key: k }] },
    }),
  );
};
test('Organizasyon ücreti sözleşme günü başlar. İlk ve sonraki ücret taksitleri tasarruftan ayrıdır', () => {
  const s = apply(initial(), operation('bill', contract())),
    b = s.bills[0];
  const rows = planPeriods(b);
  assert.equal(s.entries.length, 0);
  assert.equal(rows.length, 66);
  assert.equal(rows[0].start, b.plan.signed);
  assert.equal(rows[0].cents, 1800000);
  assert.equal(planLabel(b, rows[0].key), 'Organizasyon Ücreti · 1/6');
  for (let i = 0; i < 5; i++) {
    const o = rows[1 + 2 * i];
    assert.equal(o.start, '2027-0' + (i + 1) + '-18');
    assert.equal(o.cents, 680000);
    assert.equal(planLabel(b, o.key), 'Organizasyon Ücreti · ' + (i + 2) + '/6');
  }
  assert.equal(sum(rows.filter((o) => feePart(o.key))), 5200000);
  assert.equal(sum(rows), 77200000);
  assert.equal(stage(b, '2028-11-01'), 'Tasarruf Dönemi');
  assert.equal(stage(b, '2028-12-01'), 'Tahsisat Ayı');
  assert.equal(stage(b, '2029-01-01'), 'Finansman Dönemi');
  assert.equal(futureBills([b], '2027-01-06').nextTotals.known, 1880000);
  const f = contract({ total: 52000.03 }).plan.fee;
  assert.equal(feeAmount(f, 0), 680000);
  assert.equal(feeAmount(f, 4), 680003);
  assert.throws(() => contract({ initialFee: 90000 }));
  assert.throws(() => contract({ first: '2026-11-30' }));
  assert.throws(() => contractDraft({ format: 'wrong' }));
});
test('İlk ücret taksitinin kısmi ödemesi ve bakiyesi iki ayrı harcama olur. Yeniden eşitlemede toplam değişmez', () => {
  const original = apply(initial(), operation('bill', contract())),
    b = original.bills[0];
  const k = '2026-12-03',
    rest = '2026-12-05';
  assert.throws(
    () => apply(original, pay(b, { ...done, paidOn: '2026-12-27', cents: 1600000 }, k)),
    /sözleşme tarihinden önce/,
  );
  assert.throws(() => apply(original, pay(b, done, k)), /ödediğin tutarı gir/);
  const partial = pay(b, { ...done, cents: 1600000 }, k);
  const s = apply(original, partial);
  assert.equal(feeBalance(s.bills[0]), 200000);
  assert.equal(periodOf(s.bills[0], rest).cents, 200000);
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].cents, 1600000);
  assert.match(s.entries[0].title, /Organizasyon Ücreti · 1\/6/);
  assert.equal(sum(planPeriods(s.bills[0])), 77200000);
  assert.equal(feeBalance(firstLink(s).state.bills[0]), 200000);
  const full = apply(s, pay(b, done, rest));
  assert.equal(sum(full.entries), 1800000);
  assert.equal(sum(planPeriods(firstLink(full).state.bills[0])), 77200000);
  assert.throws(() => apply(full, pay(b, paidPatch(null), k)));
  const undone = apply(apply(full, pay(b, paidPatch(null), rest)), pay(b, paidPatch(null), k));
  assert.equal(undone.entries.length, 0);
  assert.equal(isCycle(undone.bills[0], rest), false);
  assert.throws(() => apply(original, pay(b, { ...done, cents: 1800001 }, k)));
  assert.throws(() => apply(original, pay(b, { ...done, cents: 1700000 }, '2027-01-04')));
});
test('Bir aylık dondurma sonraki ana taksitleri kaydırır. Ücret, tahsisat, ödenmiş vadeler ve ay sonları korunur', () => {
  const b = contract(),
    k = '2027-01-01';
  const initialPlan = apply(initial(), operation('bill', b));
  const s = freeze(initialPlan, k),
    changed = s.bills[0];
  assert.equal(billSpan(changed, k).start, '2027-02-28');
  assert.equal(billSpan(changed, k).original, '2027-01-31');
  assert.equal(billSpan(changed, '2027-02-01').start, '2027-03-31');
  assert.equal(billSpan(changed, '2027-01-04').start, '2027-01-18');
  assert.equal(changed.plan.allocation.date, b.plan.allocation.date);
  assert.equal(planPeriods(changed).at(-1).start, '2032-01-31');
  assert.equal(
    nextBill(changed, localTime('2031-12-31', '09:01')).due,
    localTime('2032-01-31', '09:00'),
  );
  assert.equal(nextBill(changed, localTime('2032-01-31', '09:00')), null);
  const paid = apply(s, pay(changed, done, k));
  const twice = freeze(paid, '2027-02-01');
  assert.equal(billSpan(twice.bills[0], k).start, '2027-02-28');
  assert.equal(billSpan(twice.bills[0], '2027-02-01').start, '2027-04-30');
  const past = billTable(twice.bills, '2027-02-28');
  const cell = past.rows.flatMap((r) => r.cells).find((c) => c?.o.key === k);
  assert.equal(cell.state, 'done');
  assert.equal(cell.o.start, '2027-02-28');
  const again = firstLink(twice).state;
  assert.equal(again.entries.length, 1);
  assert.equal(billSpan(again.bills[0], k).start, '2027-02-28');
  assert.throws(() => freeze(s, '2027-03-04'));
  assert.throws(() =>
    apply(
      s,
      operation('bill', {
        ...changed,
        today: '2027-01-02',
        plan: { ...changed.plan, moves: [{ key: k, scope: 'single', months: 1 }] },
      }),
    ),
  );
});
test('Ücret taksiti Telegram’da onaylanır. Dondurulan ayın eski uyarısı düşer ve yeni vadede yalnız bir kez gönderilir', async (t) => {
  const b = contract(),
    db = start(t, b);
  const [msg] = await ring(db, at, 630);
  assert.match(msg.text, /Organizasyon Ücreti · 1\/6/);
  t.mock.method(Date, 'now', () => at + 1000);
  db.receive({
    update_id: 812,
    callback_query: {
      data: msg.reply_markup.inline_keyboard[0][0].callback_data,
      message: { message_id: 630 },
    },
  });
  assert.equal(db.read().entries.length, 0);
  assert.equal(db.get('billAmount').firstFee, 1800000);
  db.receive({ update_id: 813, message: { text: '19000 TL' } });
  assert.equal(db.read().entries.length, 0);
  db.receive({ update_id: 814, message: { text: '18000 TL' } });
  assert.equal(db.read().entries[0].cents, 1800000);
  const saved = db.read().bills[0];
  db.commit(
    operation('bill', {
      ...saved,
      today: '2026-12-28',
      plan: { ...saved.plan, moves: [{ key: '2027-01-01', months: 1, scope: 'freeze' }] },
    }),
  );
  const alarms = async (d) =>
    (await ring(db, localTime(d, '09:00'))).filter((m) => m.text && !m.edit && m.reply_markup);
  assert.match((await alarms('2027-01-18'))[0].text, /Organizasyon Ücreti · 2\/6/);
  assert.equal((await alarms('2027-01-31')).length, 0);
  assert.match((await alarms('2027-02-18'))[0].text, /Organizasyon Ücreti · 3\/6/);
  const final = await alarms('2027-02-28');
  assert.equal(final.length, 1);
  assert.match(final[0].text, /1\. Taksit/);
  assert.equal((await alarms('2027-02-28')).length, 0);
});

test('İlk ücret taksitinde iptal, kısmi ödeme ve yinelenen düğme tutarı değiştirmez', async (t) => {
  const b = contract(),
    db = start(t, b);
  const [msg] = await ring(db, at, 770);
  t.mock.method(Date, 'now', () => at + 1000);
  let n = 902;
  const press = () =>
    db.receive({
      update_id: n++,
      callback_query: {
        message: { message_id: 770 },
        data: msg.reply_markup.inline_keyboard[0][0].callback_data,
      },
    });
  const write = (text) => db.receive({ update_id: n++, message: { text } });
  press();
  press();
  assert.equal(
    (await ring(db, at + 2000)).filter((m) => m.text?.includes('Ödediğin tutarı yaz')).length,
    1,
  );
  write('/atla');
  assert.equal(db.read().entries.length, 0);
  press();
  write('16000');
  press();
  assert.equal(db.read().entries.length, 1);
  assert.equal(db.read().entries[0].cents, 1600000);
  assert.equal(feeBalance(db.read().bills[0]), 200000);
});
