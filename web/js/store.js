import { supplementQuotes } from './coinquotes.js';
import { apply, initial, operation } from './domain.js';
const subscribers = new Set();
export const onRecord = (fn) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};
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
  await change((r) => {
    r.state.bills ??= [];
    r.state.investments ??= [];
  });
  collectPhotos();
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
      for (const fn of subscribers) fn();
      resolve();
    };
  });
}
export async function save(kind, value) {
  return saveBatch([[kind, value]]);
}
// Aynı formda gün ve tutar değişikliği, telefonda tek transaction içinde uygulanır.
export async function saveBatch(actions) {
  const ops = actions.map(([kind, value]) => operation(kind, value));
  await change((r) => {
    if (r.conflict) throw Error('Önce Ayarlar bölümündeki eşitleme sorununu çöz.');
    for (const op of ops) {
      r.state = apply(r.state, op);
      if (r.everLinked || r.token) r.queue.push(op);
    }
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
export const marketHistory = (market, symbol, year) =>
  request('market', { history: { market, symbol, year } }, '');
export const marketCatalog = (market) => request('market', { catalog: market }, '');
export async function marketQuotes(assets, at, refresh = false) {
  const { prices } = await request('market', { assets, at, refresh }, '');
  return supplementQuotes(assets, at, prices, refresh);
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
export async function sendInvestmentReport(market) {
  if (!record.token) throw Error('Önce Telegram bağlantısını kur.');
  if (record.queue.length) await refresh();
  if (record.queue.length || record.conflict) throw Error('Rapor için önce bekleyen işlemleri eşitle.');
  try {
    await request('investment-report', { market });
  } catch (e) {
    throw Error(e.status ? e.message : 'Rapor isteği doğrulanamadı. Telegram’ı kontrol et.');
  }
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
    if (!record.queue.length && record.token === token && res.needPhotos?.length) {
      for (const id of res.needPhotos) {
        if (record.token !== token || record.queue.length) break;
        const file = await getPhoto(id);
        if (!file) continue;
        const bytes = new Uint8Array(await file.arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 16384)
          bin += String.fromCharCode(...bytes.subarray(i, i + 16384));
        try {
          await request('photo', { id, data: btoa(bin) }, token);
        } catch (e) {
          if (e.status === 401) throw e;
          await change((r) => {
            r.error = 'Fatura fotoğrafı yüklenemedi. Yeniden denenecek.';
          });
          break;
        }
      }
    }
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

function photoRequest(mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('local', mode);
    const req = fn(tx.objectStore('local'));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error || Error('Fotoğraf saklanamadı.'));
  });
}
// WebKit gizli oturumlarda Blob saklayamayabilir. JPEG baytlarını doğrudan sakla.
export async function putPhoto(id, blob) {
  const data = await blob.arrayBuffer();
  return photoRequest('readwrite', (s) => s.put({ data, at: Date.now() }, 'photo:' + id));
}
export async function getPhoto(id) {
  const row = await photoRequest('readonly', (s) => s.get('photo:' + id));
  return row?.data ? new Blob([row.data], { type: 'image/jpeg' }) : null;
}
export const dropPhoto = (id) =>
  photoRequest('readwrite', (s) => s.delete('photo:' + id)).catch(() => {});
// Yeni çekilen fotoğraf başka sekmede henüz açık bir forma ait olabilir.
function collectPhotos() {
  const refs = new Set(
    record.state.bills.flatMap((b) => Object.values(b.periods).map((p) => 'photo:' + p.photo)),
  );
  const tx = db.transaction('local', 'readwrite');
  const r = tx.objectStore('local').openCursor(IDBKeyRange.bound('photo:', 'photo;'));
  r.onsuccess = () => {
    const cur = r.result;
    if (!cur) return;
    if (!refs.has(cur.key) && cur.value.at < Date.now() - 3600000) cur.delete();
    cur.continue();
  };
}
