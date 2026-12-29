import assert from 'node:assert/strict';
export async function testHousing({ p, act, tap, wait, fill, shot }) {
  const active = (s) => '.sheet-root.open:not([inert]) ' + s;
  const click = async (s) => {
    await tap(active(s));
    await wait(340);
  };
  const close = () => click('[data-sheet=close]');
  const save = () => click('[data-sheet=right]');
  const state = () => p.evaluate(async () => (await import('./js/store.js')).model());
  await act('tab', 'budget');
  await act('housing');
  await wait(300);
  assert.ok(await p.locator('.yts-head img').evaluate((el) => el.naturalWidth > 0));
  await p.locator('[data-yts=principal]').evaluate((el) => {
    const e = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'clipboardData', { value: { getData: () => '720.000 / 12.000' } });
    el.dispatchEvent(e);
  });
  await p.locator('[data-estimate]').waitFor({ state: 'visible' });
  assert.match(await p.locator('[data-estimate]').innerText(), /60/);
  await click('[data-estimate]');
  await click('.yts-first button');
  await click('[data-date="2027-01-31"]');
  await fill('[data-part="0"] input', '3450');
  await click('[data-copy-early]');
  await click('[data-early-date="1"]');
  await click('[data-date="2027-02-12"]');
  await click('[data-early=replace]');
  assert.match(await p.locator('.yts-preview[aria-live]').innerText(), /677\.250,00 TL/);
  await click('[data-early=extra]');
  await click('[data-rule=before][value="3"]');
  await click('[data-rule=after][value="1"]');
  await click('.yts-time button');
  await p.locator('.time-part input').last().fill('37');
  await save();
  await p.locator('.yts-head').scrollIntoViewIfNeeded();
  await shot('konut-plan');
  await p.locator('[data-save-plan]').scrollIntoViewIfNeeded();
  await shot('konut-saat');
  await save();
  const b = (await state()).bills[0];
  assert.equal(b.type, 'sinpas');
  assert.equal(b.time, '09:37');
  assert.equal(b.plan.early[1].day, 12);
  assert.deepEqual(b.before, [1, 3]);
  assert.deepEqual(b.after, [1]);
  await act('housing');
  await wait(350);
  assert.equal(await p.locator('[data-payment-key]').count(), 65);
  await shot('konut-takvim');
  await click('[data-payment-key="2027-01-02"]');
  await click('[data-pay-plan]');
  let s = await state();
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].cents, 345000);
  assert.equal(s.entries[0].category, 'ev');
  assert.match(s.entries[0].title, /Ek Taksit/);
  await click('[data-pay-tab=paid]');
  await click('[data-payment-key]');
  await click('[data-undo-plan]');
  await tap('.action-sheet [data-i="0"]');
  await wait(420);
  assert.equal((await state()).entries.length, 0);
  await close();
  // Aynı plana eski ek taksitlerden ayrı organizasyon ücreti ve tahsisat bilgileri aktar.
  const raw = {
    format: 'cep-payi-konut-1',
    principal: 720000,
    monthly: 12000,
    count: 60,
    signed: '2026-12-05',
    first: '2027-01-21',
    fee: { total: 52000, initialFee: 18000, count: 5, first: '2027-01-19' },
    allocation: { from: 3, month: 24, date: '2028-12-27', savings: 288000 },
  };
  await act('housing');
  await click('[data-sheet=right]');
  await click('[data-import-contract]');
  await p.locator('[data-contract-file]').setInputFiles({
    name: 'ornek.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(raw)),
  });
  await wait(600);
  assert.match(await p.locator('[data-fee-summary]').innerText(), /6\.800,00 TL/);
  await click('[data-yts-switch=paid]');
  assert.equal(await p.locator('[data-yts=firstFeePaid]').inputValue(), '');
  await fill('[data-yts=firstFeePaid]', '17000');
  await p.locator('[data-first-fee]').scrollIntoViewIfNeeded();
  await shot('konut-ucret');
  await save();
  s = await state();
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].date, raw.signed);
  assert.equal(s.entries[0].cents, 1700000);
  assert.equal(s.bills.length, 1);
  assert.equal(s.bills[0].plan.fee.total, 5200000);
  await click('.yts-other summary');
  await p.locator('.allocation-info').scrollIntoViewIfNeeded();
  await shot('konut-tahsisat', 2600);
  assert.match(await p.locator('.allocation-info').innerText(), /432\.000,00 TL/);
  await click('.yts-other summary');
  assert.equal(await p.locator('[data-payment-key]').count(), 66);
  assert.match(await p.locator('[data-payment-key="2026-12-05"]').innerText(), /1\.000,00 TL/);
  await click('[data-payment-key="2027-01-01"]');
  assert.match(
    await p.locator('[data-payment-key="2027-01-04"]').innerText(),
    /Organizasyon Ücreti · 2\/6/,
  );
  await click('[data-move]');
  assert.match(await p.locator(active('.yts-preview')).innerText(), /18\.800,00 TL/);
  assert.equal(await p.locator('[data-shift-kind=single]').count(), 0);
  await shot('konut-ertele');
  await click('[data-move-save]');
  await wait(400);
  assert.match(await p.locator('[data-payment-key="2027-01-01"]').innerText(), /21 Şubat 2027/);
  assert.match(await p.locator('[data-payment-key="2027-01-04"]').innerText(), /19 Ocak 2027/);
  assert.match(await p.locator('[data-payment-key="2031-12-01"]').innerText(), /21 Ocak 2032/);
  await p.locator('.yts-history').scrollIntoViewIfNeeded();
  await shot('konut-yeni-vade', 2600);
  await click('[data-revert-move]');
  await tap('.action-sheet [data-i="0"]');
  await wait(420);
  assert.match(await p.locator('[data-payment-key="2027-01-01"]').innerText(), /21 Ocak 2027/);
  await close();
  await act('ledger', 'debt');
  await click('[data-record]');
  await fill('.amount input', '5000');
  await fill('.title', 'deniz');
  await click('[data-expand=reminder]');
  await click('[data-more-alarm]');
  await shot('borc-ekle');
  await click('.commit');
  s = await state();
  assert.equal(s.entries[0].category, 'debt');
  assert.equal(s.entries[0].moreReminders.length, 1);
  await act('tab', 'budget');
  await act('ledger', 'debt');
  await click('[data-item]');
  await click('[data-payment]');
  await fill('[aria-label="Ödeme Tutarı"]', '1200');
  await click('[data-sheet=right]');
  await click('.commit');
  assert.equal((await state()).entries[0].payments[0].cents, 120000);
  await act('tab', 'budget');
  await act('ledger', 'debt');
  await shot('borclar');
  await close();
  await p.setViewportSize({ width: 320, height: 660 });
  await shot('butce-dar');
  await act('housing');
  await shot('konut-dar');
  await click('[data-sheet=right]');
  await shot('konut-duzenle');
  await click('[data-yts-switch=remind]');
  await save();
  assert.equal((await state()).bills[0].plan.muted, true);
  await close();
  await act('ledger', 'debt');
  await click('[data-item]');
  await shot('borc-dar');
  await click('[data-drop-alarm]');
  await click('.commit');
  assert.equal((await state()).entries[0].moreReminders, undefined);
  console.log(
    'Konut planı, ek taksit, ödeme, geri alma, kısmi borç ve birden çok hatırlatma doğrulandı.',
  );
}
