import assert from 'node:assert/strict';
export async function testReports({ p, act, shot, tap, wait, choose, entry }) {
  const top = async (s) => {
    await p
      .locator('.sheet-root.open:not([inert]) ' + s)
      .first()
      .tap();
    await wait(400);
  };
  const changeDate = async (field, value) => {
    await top(field + ' [data-picker=date]');
    await top('[data-date="' + value + '"]');
  };
  const done = () => top('[data-sheet=right]');
  const rules = () => p.evaluate(async () => (await import('./js/store.js')).model().prefs.schedules);
  await entry('Dün Migros 250 TL');
  await entry('Bugün taksi 100 TL');
  await act('tab', 'report');
  await act('period', 'week');
  await act('monthly');
  await shot('hafta-raporu');
  assert.match(await p.locator('.mr-hero').innerText(), /350,00 TL/);
  assert.equal(await p.locator('.mr [data-daily]').count(), 7);
  await top('[data-window=month]');
  assert.equal(await p.locator('.mr [data-daily]').count(), 31);
  await top('[data-window=custom]');
  await changeDate('[data-from]', '2027-01-05');
  await changeDate('[data-to]', '2027-01-05');
  assert.equal(await p.locator('.mr [data-daily]').count(), 1);
  assert.match(await p.locator('.mr-hero').innerText(), /100,00 TL/);
  await shot('aralik-raporu');
  await top('[data-sheet=close]');
  await act('tab', 'settings');
  await act('plans');
  await top('[data-create]');
  await shot('pazar-raporu');
  assert.match(await p.locator('.plan-next').innerText(), /10 Ocak 2027 · 20:00/);
  await done();
  await top('[data-create]');
  await choose('period', 'previousMonth');
  await choose('mode', 'monthly');
  await changeDate('[data-first]', '2027-01-01');
  assert.match(await p.locator('.plan-next').innerText(), /1 Şubat 2027/);
  assert.match(await p.locator('.example').last().innerText(), /1 Ocak ile 31 Ocak 2027/);
  await top('[data-month-end]');
  assert.match(await p.locator('.plan-next').innerText(), /31 Ocak 2027/);
  await top('[data-month-end]');
  await shot('aylik-tekrar');
  await done();
  await top('[data-create]');
  await choose('mode', 'once');
  await choose('period', 'custom');
  await changeDate('[data-to]', '2027-01-15');
  assert.match(await p.locator('.plan-next').innerText(), /önce olamaz/);
  await changeDate('[data-first]', '2027-01-16');
  assert.match(await p.locator('.plan-next').innerText(), /16 Ocak 2027/);
  await shot('ozel-rapor-plani');
  await p.setViewportSize({ width: 320, height: 568 });
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await shot('dar-ozel-rapor');
  await done();
  await p.reload({ waitUntil: 'networkidle' });
  await act('tab', 'settings');
  await act('plans');
  assert.equal(await p.locator('[data-rule]').count(), 3);
  const [weekly, monthly, once] = await rules();
  assert.deepEqual(weekly.days, [7]);
  assert.equal(weekly.format, 'pdf');
  assert.equal(monthly.mode, 'monthly');
  assert.equal(monthly.period, 'previousMonth');
  assert.deepEqual(
    [once.from, once.to, once.start, once.time],
    ['2027-01-01', '2027-01-15', '2027-01-16', '20:00'],
  );
  await shot('rapor-planlari');
  await top('[data-rule="' + once.id + '"] [data-edit]');
  assert.equal(await p.locator('[data-from] button').getAttribute('value'), once.from);
  await choose('mode', 'days');
  await top('[data-weekday="3"]');
  await done();
  assert.deepEqual((await rules()).at(-1).days, [3]);
  assert.equal(await p.locator('select, input[type=date],input[type=time]').count(), 0);
  console.log('Haftalık rapor, özel tarih aralığı ve üç bağımsız plan doğrulandı.');
}
