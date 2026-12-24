import { initial, operation, apply, UID } from './domain.js';

import { ordered, investmentOps } from './invest.js';
import { isCycle } from './bills.js';
// İlk bağlantıda, geçmişte silinen hareketler ve düzenlemelerin eski hâlleri gönderilmez.
export function firstLink(state) {
  const queue = [];
  if (state.prefs.rev || state.prefs.learned?.length)
    queue.push(operation('prefs', { ...state.prefs, rev: '', seed: true }, state.prefs.rev || UID()));
  const trades = [...(state.investments || [])].sort(ordered);
  while (trades.length)
    queue.push(operation('trade-import', { rows: trades.splice(0, 100), history: true }));
  for (const e of [...state.entries].reverse()) {
    queue.push({ ...operation('add', { ...e, rev: '' }, e.id), history: true });
  }
  for (const b of state.bills || []) queue.push(operation('bill', { ...b, rev: '' }, b.id));
  return { queue, state: queue.reduce(apply, initial()) };
}

// Yalnızca kullanıcının karar verdiği değişikliği günceller.
// Aynı hareketin sonraki düzenlemeleri yeni sürümü izler.
export function reconcile(remote, pending, keep) {
  let state = remote;
  const queue = [],
    ids = new Map(),
    revs = new Map();
  const first = pending[0];
  for (const original of pending) {
    const id = ids.get(original.value.id) || original.value.id;
    const trade = investmentOps.includes(original.kind);
    if (original.kind === 'trade-import') {
      if (original !== first || keep) {
        state = apply(state, original);
        queue.push(original);
      }
      continue;
    }
    const bill = ['bill', 'bill-remove', 'period'].includes(original.kind);
    const item = (trade ? state.investments || [] : bill ? state.bills || [] : state.entries).find(
      (e) => e.id === id,
    );
    const current = original.kind === 'prefs' ? state.prefs : item;
    if (original === first && !keep) {
      revs.set(original.id, current?.rev || '');
      if (!current) ids.set(original.value.id, null);
      continue;
    }
    if (original.kind !== 'prefs' && ids.get(original.value.id) === null) continue;
    if (
      original.kind === 'period' &&
      (!item || (!isCycle(item, original.value.key) && original === first))
    )
      continue;
    if (original.kind === 'period' && id === original.value.id) {
      state = apply(state, original);
      queue.push(original);
      continue;
    }
    let op = original;
    if (original === first && keep && original.kind !== 'prefs' && !item) {
      if (
        original.kind === 'trade-remove' ||
        original.kind === 'remove' ||
        original.kind === 'bill-remove'
      )
        continue;
      const newId = UID();
      ids.set(original.value.id, newId);
      op = trade
        ? operation('trade', { ...original.value, id: newId, rev: '' })
        : bill
          ? operation('bill', { ...original.value, id: newId, rev: '', periods: {} }, newId)
          : { ...operation('add', original.value, newId), history: original.history };
    } else if (original === first || revs.has(original.base) || id !== original.value.id) {
      const rev = original === first ? current?.rev : (revs.get(original.base) ?? original.base);
      const kind = original.kind === 'add' && item ? 'edit' : original.kind;
      op = { ...operation(kind, { ...original.value, id, rev }), history: original.history };
    }
    if (op.id !== original.id) revs.set(original.id, op.id);
    state = apply(state, op);
    queue.push(op);
  }
  return { queue, state };
}
