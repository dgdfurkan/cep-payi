import { initial, operation, apply, RecordError, UID } from './domain.js';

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
export function reconcile(remote, pending, keep, local) {
  let state = remote;
  const queue = [],
    ids = new Map(),
    revs = new Map();
  const first = pending[0];
  let deferred = -1;
  function stage(op, original) {
    // Başka bir kayıt da değiştiyse ilk karar kaybolmasın. İkinci kaydı
    // kendi sürümüyle beklet, sıradaki eşitlemede ayrıca karşılaştır.
    if (deferred < 0) {
      try {
        state = apply(state, op);
      } catch (error) {
        if (!local || original === first || !(error instanceof RecordError)) throw error;
        deferred = queue.length;
      }
    }
    queue.push(op);
  }
  for (const original of pending) {
    const id = ids.get(original.value.id) || original.value.id;
    const trade = investmentOps.includes(original.kind);
    if (original.kind === 'trade-import') {
      if (original !== first || keep) {
        stage(original, original);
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
      stage(original, original);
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
    stage(op, original);
  }
  if (deferred >= 0) state = withPending(local, state, queue.slice(deferred));
  return { queue, state };
}

const movement = (op) => ['add', 'edit', 'remove'].includes(op.kind);

function applicable(remote, op) {
  try {
    apply(remote, op);
    return true;
  } catch {
    return false;
  }
}

// 0.12 ve öncesi, bildirim hazırlanırken oluşan sunucu hatalarını da çakışma
// olarak saklıyordu. Sürüm denetimi geçen işlemi aynı kimlikle yeniden gönder.
export function resumePending(r) {
  if (!r.conflict || r.conflictCode) return;
  const first = r.queue[0];
  if (!first || applicable(r.conflict, first)) {
    r.conflict = null;
    r.error = '';
  }
}

export function nextPending(r) {
  if (!r.conflict) return r.queue[0];
  // Karar bekleyen bir hareketin sonraki düzenlemeleri sırayı atlayamaz.
  const held = new Set();
  for (const op of r.queue) {
    if (!movement(op) || held.has(op.value.id)) continue;
    held.add(op.value.id);
    if (op !== r.queue[0] && applicable(r.conflict, op)) return op;
  }
}

// Çakışma açıkken de Telegram'dan gelen hareketleri göster. Cihazda bekleyen
// değişiklikler, silmeler ve faturaya bağlı ödemeler yerel halleriyle kalır.
export function showRemote(r, remote) {
  if (!r.queue.length) {
    r.state = remote;
    r.conflict = null;
    r.conflictCode = '';
    r.error = '';
    return;
  }
  if (!r.conflict) return;
  r.conflict = remote;
  r.state = withPending(r.state, remote, r.queue);
}

function withPending(local, remote, queue) {
  const held = new Set(queue.filter(movement).map((op) => op.value.id));
  const pendingBills = new Set(
    queue.filter((op) => ['bill', 'bill-remove', 'period'].includes(op.kind)).map((op) => op.value.id),
  );
  for (const b of [...(remote.bills || []), ...(local.bills || [])]) {
    if (!pendingBills.has(b.id)) continue;
    for (const period of Object.values(b.periods)) if (period.entry) held.add(period.entry);
  }
  const pendingPrefs = queue.some((op) => op.kind === 'prefs');
  const learned = queue.some((op) => op.value.learn || op.kind === 'edit')
    ? local.prefs.learned
    : remote.prefs.learned;
  return {
    ...remote,
    prefs: pendingPrefs ? local.prefs : { ...remote.prefs, learned },
    investments: queue.some((op) => investmentOps.includes(op.kind))
      ? local.investments
      : remote.investments,
    bills: [
      ...(local.bills || []).filter((b) => pendingBills.has(b.id)),
      ...(remote.bills || []).filter((b) => !pendingBills.has(b.id)),
    ],
    entries: [
      ...local.entries.filter((e) => held.has(e.id)),
      ...remote.entries.filter((e) => !held.has(e.id)),
    ],
  };
}
