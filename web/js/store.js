import { apply, initial, operation } from './domain.js';
import { firstLink, reconcile } from './sync.js';

let db, record, redraw, active, timer;
const tab = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('cep-payi-v1') : null;
export const model = () => record.state;
export const differences = () => ({ remote: record.conflict, op: record.queue[0] });
export const connection = () => ({
  paired: Boolean(record.token),
  link: record.link?.url,
  device: record.link?.device,
  pending: record.queue.length,
  conflict: !!record.conflict,
  error: record.error,
  status: record.status,
});
export async function openStore(paint) {
  redraw = paint;
  db = await new Promise((ok, fail) => {
    const req = indexedDB.open('cep-payi', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('local');
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
  await change(() => {});
  navigator.storage?.persist?.().catch(() => {});
  if (tab) tab.onmessage = () => change(() => {}, false);
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  refresh();
}
// Okuma ve yazma tek işlemde. Aynı anda açık iki sekme birbirinin kuyruğunu ezmez.
function change(fn, publish = true) {
  return new Promise((resolve, reject) => {
    const t = db.transaction('local', 'readwrite'),
      s = t.objectStore('local'),
      r = s.get('record');
    let rec, err;
    r.onsuccess = () => {
      rec = r.result || { state: initial(), queue: [], token: '', error: '' };
      try {
        fn(rec);
        if (publish) s.put(rec, 'record');
      } catch (e) {
        err = e;
        t.abort();
      }
    };
    t.onabort = () => reject(err || t.error || Error('Kayıt tamamlanamadı.'));
    t.oncomplete = () => {
      record = rec;
      if (publish) tab?.postMessage('refresh');
      redraw();
      resolve();
    };
  });
}
export async function save(kind, value) {
  const op = operation(kind, value);
  await change((r) => {
    if (r.conflict) throw Error('Önce Ayarlar bölümündeki eşitleme sorununu çöz.');
    r.state = apply(r.state, op);
    if (r.everLinked || r.token) r.queue.push(op);
  });
  refresh();
}
async function request(path, data = {}, token = record.token) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = 'Bearer ' + token;
  const signal = AbortSignal.timeout?.(18000);
  const api = document.querySelector('meta[name="cep-api"]')?.content || '';
  const response = await fetch(api + '/api/' + path, {
    method: 'POST',
    body: JSON.stringify(data),
    cache: 'no-store',
    headers,
    signal,
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error || 'İşlem başarısız oldu.'), {
      status: response.status,
      code: result.code,
      remote: result.state,
    });
  return result;
}
export async function startLink() {
  const link = await request('link/start');
  await change((r) => {
    r.link = link;
    r.error = '';
  });
  refresh();
}
export async function siriCode(revoke = false) {
  if (!record.token) throw Error('Önce Telegram’a bağlan.');
  const token = record.token;
  let result;
  try {
    result = await request(revoke ? 'siri/revoke' : 'siri/issue', {}, token);
  } catch (e) {
    throw Error(e.status ? e.message : 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  }
  if (!revoke && !/^cp_[a-z0-9]{48}$/.test(result.code)) throw Error('Kod oluşturulamadı.');
  await change((r) => {
    if (r.token === token) r.status = { ...r.status, siri: !revoke };
  });
  return result.code;
}
export async function command(path) {
  await request(path);
  if (path === 'unlink')
    await change((r) => {
      r.token = '';
      r.status = null;
      r.error = '';
      r.link = null;
    });
  else setTimeout(refresh, 1500);
}
export async function resolveConflict(keep) {
  await change((r) => {
    if (!r.conflict) return;
    Object.assign(r, reconcile(r.conflict, r.queue, keep), { conflict: null, error: '' });
  });
  refresh();
}
async function sync() {
  if (!navigator.onLine || record.conflict) return;
  if (record.link) {
    const token = record.link.token;
    const check = await request('link/check', {}, token);
    if (check.linked || !check.active)
      await change((r) => {
        if (r.link?.token !== token) return;
        if (check.linked) {
          if (!r.everLinked) Object.assign(r, firstLink(r.state));
          r.everLinked = true;
          r.token = token;
          r.error = '';
        } else r.error = 'Bağlantı onaylanmadı veya süresi doldu. Yeniden bağlanabilirsin.';
        r.link = null;
      });
  }
  if (!record.token) return;
  const token = record.token;
  do {
    const op = record.queue[0];
    const res = await request('sync', { op }, token);
    await change((r) => {
      if (r.token !== token) return;
      if (op && r.queue[0]?.id === op.id) r.queue.shift();
      r.status = res.status;
      r.error = '';
      if (!r.queue.length) r.state = res.state;
    });
  } while (record.queue.length && record.token === token && !record.conflict);
}
export function refresh() {
  clearTimeout(timer);
  if (!record || document.hidden || (!record.token && !record.link)) return;
  if (active) return active;
  active = sync()
    .catch(async (e) => {
      await change((r) => {
        if (e.status === 401) r.token = '';
        r.error = e.status ? e.message : 'Sunucuya ulaşılamadı. Kayıtların bu cihazda duruyor.';
        if (e.remote) r.conflict = e.remote;
      });
    })
    .finally(() => {
      active = null;
      if (!document.hidden && (record.token || record.link) && !record.conflict)
        timer = setTimeout(
          refresh,
          record.link
            ? 3000
            : record.error
              ? 15000
              : record.queue.length
                ? 300
                : record.status?.pending
                  ? 5000
                  : 45000,
        );
    });
  return active;
}
