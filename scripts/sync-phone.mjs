import assert from 'node:assert/strict';
import { apply, initial, operation, RecordError } from '../web/js/domain.js';

// Önceki sürümün IndexedDB kaydını okuyarak başla. Gerçek bir cihaza veya bota bağlanılmaz.
export async function testSync({ p, act, tap, wait, fill, shot }) {
  const base = { date: '2027-01-05', time: '17:00', category: 'income', title: 'Maaş', cents: 3700000 };
  const salary = operation('add', base);
  const old = initial();
  const token = 'd'.repeat(48);
  const locked = {
    token,
    everLinked: true,
    state: apply(old, salary),
    queue: [salary],
    conflict: old,
    error: 'Kayıt değişmiş veya veriler geçersiz. Kayıtlarını karşılaştır.',
  };
  const siri = operation('add', {
    ...base,
    category: 'yemek',
    cents: 30000,
    title: 'Migros yemek çiğ köfte',
  });
  let remote = apply(old, siri);
  remote.entries[0].title = siri.value.title;
  const posted = new Set();
  let transient = false;
  const status = { pending: 0, failed: [] };
  const decisions = [];
  for (const path of ['retry', 'dismiss'])
    await p.route('**/api/' + path, async (route) => {
      const req = route.request();
      assert.equal(req.headers().authorization, 'Bearer ' + token);
      const { id } = req.postDataJSON();
      const before = status.failed.length;
      status.failed = status.failed.filter((x) => x.id !== id);
      decisions.push([path, id]);
      return route.fulfill({ json: { ok: true, queued: status.failed.length < before } });
    });
  await p.route('**/api/sync', async (route) => {
    const req = route.request();
    assert.equal(req.headers().authorization, 'Bearer ' + token);
    const { op } = req.postDataJSON();
    if (op && !posted.has(op.id)) {
      if (transient) {
        transient = false;
        return route.fulfill({
          status: 503,
          json: { code: 'SYNC_RETRY', error: 'Eşitleme tamamlanamadı.' },
        });
      }
      try {
        remote = apply(remote, op);
        posted.add(op.id);
      } catch (err) {
        if (!(err instanceof RecordError)) throw err;
        return route.fulfill({
          status: 409,
          json: { state: remote, code: 'CHANGE_REJECTED', error: err.message },
        });
      }
    }
    return route.fulfill({ json: { state: remote, status } });
  });
  await p.evaluate(
    (record) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('cep-payi', 1);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('local', 'readwrite');
          tx.objectStore('local').put(record, 'record');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
    locked,
  );
  await p.addInitScript(() => {
    const speech = class {
      start() {
        window.mockSpeech = this;
        this.onstart();
      }
      abort() {}
      stop() {
        this.onend();
      }
    };
    Object.defineProperty(window, 'SpeechRecognition', { value: speech });
  });
  await p.reload({ waitUntil: 'networkidle' });
  const row = (id) => '[data-row="' + id + '"]';
  const open = (id) => tap(row(id) + ' .task');
  const remove = async (id) => {
    await open(id);
    await tap('.delete-link');
    await tap('.action-sheet [data-i="0"]');
    await wait(450);
  };
  const refresh = async () => {
    await p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
    await p.waitForLoadState('networkidle');
    await wait(350);
  };
  const dictate = async (text, isFinal = true) => {
    await act('add');
    await tap('.record');
    await p.evaluate(
      ({ text, isFinal }) => {
        const r = window.mockSpeech;
        const line = [{ transcript: text }];
        line.isFinal = isFinal;
        r.onresult({ results: [line] });
        r.onend();
        r.onend();
      },
      { text, isFinal },
    );
    await wait(500);
  };
  await p.waitForSelector(row(siri.id));
  assert.equal(await p.locator(row(siri.id) + ' strong').innerText(), 'Migros Yemek Çiğ Köfte');
  assert.ok(posted.has(salary.id));
  assert.equal(remote.entries.length, 2);
  assert.equal(await p.locator('.notice').count(), 0);
  await p.locator(row(siri.id)).scrollIntoViewIfNeeded();
  await p.evaluate(() => {
    const main = document.querySelector('#main');
    main.scrollTop = main.scrollHeight;
  });
  assert.ok(
    await p
      .locator(row(siri.id) + ' strong')
      .evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
  );
  await shot('esitleme');
  await remove(salary.id);
  assert.equal(remote.entries.length, 1);
  assert.equal(remote.entries[0].id, siri.id);
  await act('add');
  await tap('[data-kind=income]');
  await tap('[data-source="Maaş"]');
  await fill('.amount input', '38000');
  await tap('.commit');
  await wait(450);
  assert.equal(remote.entries[0].category, 'income');
  assert.equal(remote.entries[0].cents, 3800000);
  const newSalary = remote.entries[0];
  await dictate('Dışarıda kahve 150 TL', false);
  assert.equal(remote.entries.length, 2);
  await tap('[data-sheet=close]');
  await wait(400);
  await dictate('migros yemek çiğ köfte 300 TL yemek kategorisi');
  assert.equal(remote.entries.length, 3);
  assert.equal(remote.entries[0].title, 'Migros Yemek Çiğ Köfte');
  assert.equal(remote.entries[0].category, 'yemek');
  assert.equal(remote.entries[0].cents, 30000);
  const voice = remote.entries[0];
  remote = apply(remote, operation('edit', { ...voice, title: 'öğle yemeği' }));
  await refresh();
  assert.equal(await p.locator(row(voice.id) + ' strong').innerText(), 'Öğle Yemeği');
  assert.equal(await p.locator('.task').count(), 3);
  transient = true;
  await remove(newSalary.id);
  assert.equal(remote.entries.length, 3);
  assert.equal(await p.locator('[data-act=conflict]').count(), 0);
  await refresh();
  assert.equal(remote.entries.length, 2);
  assert.equal(await p.locator('.notice').count(), 0);
  // Aynı kayıt eş zamanlı değiştiğinde sunucudaki sürümün üzerine yazma.
  await open(siri.id);
  remote = apply(
    remote,
    operation('edit', { ...remote.entries.find((x) => x.id === siri.id), title: 'yeni işlem adı' }),
  );
  await fill('.amount input', '315');
  await tap('.commit');
  await p.waitForSelector('.notice[data-act=conflict]');
  const other = operation('add', { ...base, category: 'ev', title: 'ev alışverişi', cents: 3200 });
  remote = apply(remote, other);
  await refresh();
  await p.waitForSelector(row(other.id));
  await remove(other.id);
  assert.ok(!remote.entries.some((e) => e.id === other.id));
  assert.equal(remote.entries.find((e) => e.id === siri.id).cents, 30000);
  await tap('.notice');
  await tap('[data-choice=server]');
  await wait(520);
  assert.equal(await p.locator(row(siri.id) + ' strong').innerText(), 'Yeni İşlem Adı');
  assert.equal(await p.locator('.notice').count(), 0);
  assert.equal(remote.entries.length, 2);
  const stamp = Date.parse('2026-11-10T18:25:00+03:00');
  status.reports = {
    'bist-close': { when: stamp, status: 'unknown' },
    'bist-open': { when: stamp - 29400000, status: 'sent', at: stamp - 29400000 + 4600 },
  };
  await refresh();
  assert.equal(await p.locator('.notice').count(), 0);
  await act('tab', 'settings');
  await act('delivery');
  const dialog = p.locator('.delivery-status');
  assert.match(await dialog.innerText(), /Teslim Doğrulanamadı/);
  assert.match(await dialog.innerText(), /PDF Gönderildi/);
  assert.equal(await dialog.locator('[data-retry]').count(), 0);
  await shot('gonderimler');
  await tap('[data-sheet=close]');
  await act('tab', 'home');
  status.failed = [
    { id: 64, due: stamp, status: 'unknown' },
    { id: 65, due: stamp + 60000, status: 'failed' },
  ];
  await refresh();
  await tap('.notice[data-act=delivery]');
  await shot('teslim-sorunu');
  await tap('[data-dismiss="65"]');
  await tap('.action-sheet [data-i="0"]');
  await p.waitForSelector('[data-dismiss="65"]', { state: 'detached' });
  await tap('[data-sheet=close]');
  assert.match(await p.locator('.notice').innerText(), /teslim onayı/);
  await tap('.notice');
  await tap('[data-retry="64"]');
  await tap('.action-sheet [data-i="-1"]');
  assert.deepEqual(decisions, [['dismiss', 65]]);
  await tap('[data-retry="64"]');
  await tap('.action-sheet [data-i="0"]');
  await p.waitForSelector('[data-retry="64"]', { state: 'detached' });
  await tap('[data-sheet=close]');
  await refresh();
  assert.equal(await p.locator('.notice').count(), 0);
  assert.deepEqual(decisions, [
    ['dismiss', 65],
    ['retry', 64],
  ]);
  assert.equal(remote.entries.length, 2);
  console.log('Geçmiş seanslar, tek bildirim seçimi ve teslim onayı uyarıları geçti.');
  console.log(
    'Eski maaş kuyruğu, silme, kesintili dikte, sesli kayıt, Telegram düzenlemesi, yeniden deneme ve çakışma geçti.',
  );
}
