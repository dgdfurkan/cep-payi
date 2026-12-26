import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, operation, apply } from '../web/js/domain.js';
import { nextPending, resumePending, showRemote, reconcile } from '../web/js/sync.js';

const salary = () =>
  operation('add', {
    date: '2027-01-05',
    time: '09:00',
    title: 'Maaş',
    category: 'income',
    cents: 3700000,
  });
const buy = () =>
  operation('add', {
    date: '2027-01-05',
    time: '09:15',
    title: 'Ekmek',
    category: 'market',
    cents: 4500,
  });

test('Eski bildirim hatasında bekleyen maaş ve sonraki silme kimlikleriyle korunur', () => {
  const remote = initial();
  const addition = salary();
  const added = apply(remote, addition);
  const deletion = operation('remove', added.entries[0]);
  for (const queue of [[addition], [addition, deletion], [deletion]]) {
    const conflict = queue[0] === deletion ? added : remote;
    const r = { conflict, error: 'Kayıt değişmiş', queue, state: queue.reduce(apply, conflict) };
    const copy = structuredClone(r);
    resumePending(r);
    assert.equal(r.conflict, null);
    assert.equal(r.error, '');
    assert.deepEqual(r.state, copy.state);
    assert.deepEqual(r.queue, copy.queue);
    assert.equal(nextPending(r), queue[0]);
  }
});

test('Gerçek çakışmada bekleyen silme korunur, Telegram kayıtları gelir ve bağımsız bir maaş eşitlenebilir', () => {
  const initialState = apply(initial(), buy());
  const original = initialState.entries[0];
  const edit = operation('edit', { ...original, cents: 5000 });
  const afterEdit = apply(initialState, edit);
  const del = operation('remove', afterEdit.entries[0]);
  const addition = salary();
  const remote = apply(initialState, operation('edit', { ...original, cents: 5200 }));
  const r = {
    state: apply(apply(afterEdit, del), addition),
    conflict: remote,
    queue: [edit, del, addition],
  };
  resumePending(r);
  assert.equal(r.conflict, remote);
  assert.equal(nextPending(r), addition);
  const telegram = buy();
  const latest = apply(apply(remote, telegram), addition);
  r.queue.pop();
  showRemote(r, latest);
  assert.equal(nextPending(r), undefined);
  assert.deepEqual(
    r.state.entries.map((e) => e.id),
    [addition.id, telegram.id],
  );
  assert.equal(r.conflict.entries.find((e) => e.id === original.id).cents, 5200);
  assert.equal(r.queue[1].base, edit.id);
});

test('Aynı anda iki çakışma olduğunda birincinin çözümü ikincisine uygulanmaz', () => {
  const original = apply(apply(initial(), buy()), salary());
  const pending = original.entries.map((e) => operation('edit', { ...e, cents: e.cents + 500 }));
  const local = pending.reduce(apply, original);
  const remote = original.entries
    .map((e) => operation('edit', { ...e, cents: e.cents + 700 }))
    .reduce(apply, original);
  for (const keep of [false, true]) {
    const r = reconcile(remote, pending, keep, local);
    const first = r.state.entries.find((e) => e.id === pending[0].value.id);
    assert.equal(first.cents, original.entries[0].cents + (keep ? 500 : 700));
    assert.equal(r.queue.at(-1).id, pending[1].id);
    assert.equal(
      r.state.entries.find((e) => e.id === pending[1].value.id).cents,
      pending[1].value.cents,
    );
    const next = keep ? apply(remote, r.queue[0]) : remote;
    const resolved = reconcile(next, [pending[1]], false, r.state);
    assert.equal(resolved.queue.length, 0);
    assert.deepEqual(resolved.state, next);
  }
});
