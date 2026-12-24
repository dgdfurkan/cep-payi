import assert from 'node:assert/strict';
import { apply, initial, operation } from '../web/js/domain.js';
import { spokenExpense } from '../worker/siri.js';

// Yapay boyut değişiklikleri gerçek iPhone'da kare hızı ölçümü değildir.
export async function keyboardCase(p) {
  await p.locator('.amount input').tap();
  const metrics = await p.evaluate(async () => {
    const vv = visualViewport,
      el = document.querySelector('.sheet'),
      input = el.querySelector('.amount input');
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const original = Object.getOwnPropertyDescriptor(vv, 'height');
    const height = vv.height;
    let h = height,
      styles = 0;
    const watch = new MutationObserver((changes) => {
      styles += changes.length;
    });
    watch.observe(el, { attributeFilter: ['style'] });
    Object.defineProperty(vv, 'height', { configurable: true, get: () => h });
    try {
      for (let i = 1; i <= 20; i++) {
        h = height - i * 14;
        vv.dispatchEvent(new Event('resize'));
        vv.dispatchEvent(new Event('scroll'));
        await sleep(9);
      }
      await sleep(235);
      const bounds = input.getBoundingClientRect(),
        body = el.querySelector('.sheet-body').getBoundingClientRect();
      return {
        styles,
        visible: bounds.top >= body.top - 1 && bounds.bottom <= h + 1,
        focused: document.activeElement === input,
        transition: getComputedStyle(el).transitionProperty,
        offset: el.style.getPropertyValue('--kb'),
      };
    } finally {
      watch.disconnect();
      if (original) Object.defineProperty(vv, 'height', original);
      else delete vv.height;
      vv.dispatchEvent(new Event('resize'));
    }
  });
  assert.equal(metrics.focused, true);
  assert.equal(metrics.visible, true, JSON.stringify(metrics));
  assert.equal(metrics.offset, '280px');
  assert.ok(metrics.styles <= 2);
  assert.ok(!metrics.transition.includes('bottom'));
  await p.waitForTimeout(220);
  console.log('40 klavye olayında yerleşim güncellemesi', metrics.styles);
}
export async function linkedPhone(b, options, url, folder) {
  const c = await b.newContext({ ...options, serviceWorkers: 'block' });
  const p = await c.newPage(),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(7200);
  await p.clock.setFixedTime(new Date('2027-01-05T18:42:00+03:00'));
  let state = initial(),
    granted = false;
  const code = 'cp_' + 'z'.repeat(48);
  const token = 'b'.repeat(48);
  const at = { date: '2027-01-05', time: '17:00' };
  state = apply(
    state,
    operation('add', spokenExpense('Dün Migros 178,50 TL kategorisiz kaydet', state.prefs, at)),
  );
  const original = state.entries[0];
  await p.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.testCopied = text;
        },
      },
    });
  });
  await p.route('**/api/**', async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    const json = (obj) => route.fulfill({ json: obj });
    if (path === '/api/link/start') return json({ device: 'TEST', url: 'https://example.test/', token });
    assert.equal(request.headers().authorization, 'Bearer ' + token);
    if (path === '/api/link/check') return json({ active: false, linked: true });
    if (path === '/api/siri/issue') {
      granted = true;
      return json({ code });
    }
    if (path === '/api/siri/revoke') {
      granted = false;
      return json({ ok: true });
    }
    if (path === '/api/sync') {
      const op = request.postDataJSON().op;
      if (op) state = apply(state, op);
      return json({ state, status: { siri: granted } });
    }
    return route.abort();
  });
  const tap = async (s) => {
    await p.locator(s).first().tap();
    await p.waitForTimeout(395);
  };
  const shot = async (name) => {
    await p.waitForTimeout(250);
    const rects = await p
      .locator('.sheet-root.open .sheet-body,.view')
      .evaluateAll((items) => items.map((el) => el.scrollWidth));
    assert.ok(
      rects.every((w) => w <= p.viewportSize().width + 1),
      JSON.stringify(rects),
    );
    await p.screenshot({ path: folder + '/' + name + '.png', scale: 'css', animations: 'disabled' });
  };
  try {
    await p.goto(url, { waitUntil: 'networkidle' });
    await tap('[data-act=tab][data-id=settings]');
    await tap('[data-act=link]');
    await tap('.action-sheet [data-i="0"]');
    await p.waitForSelector('[data-act=test]');
    await tap('[data-act=siri]');
    await shot('siri');
    await tap('[data-siri=auto]');
    assert.equal(state.prefs.siriAuto, false);
    await tap('[data-siri=auto]');
    assert.equal(state.prefs.siriAuto, true);
    await tap('[data-siri=issue]');
    await tap('[data-siri=copy]');
    assert.equal(await p.evaluate(() => window.testCopied), code);
    assert.doesNotMatch(await p.locator('body').innerText(), /cp_z{48}/);
    assert.equal(
      await p.locator('[data-install]').getAttribute('href'),
      new URL('/harcama-ekle.shortcut', url).href,
    );
    await shot('siri-kod');
    await tap('[data-siri=revoke]');
    await tap('.action-sheet [data-i="0"]');
    assert.equal(granted, false);
    await tap('[data-sheet=close]');
    await tap('[data-act=tab][data-id=home]');
    await tap('[data-act=uncategorized]');
    await shot('eksikler');
    await tap('[data-review]');
    await tap('.category-field');
    await tap('[data-key=market]');
    await p.locator('.amount input').fill('180,15');
    await tap('.commit');
    await p.waitForFunction(() => !document.querySelector('[data-act=uncategorized]'));
    assert.equal(state.entries.length, 1);
    assert.equal(state.entries[0].id, original.id);
    assert.equal(state.entries[0].category, 'market');
    assert.equal(state.entries[0].cents, 18015);
    await p.setViewportSize({ width: 320, height: 568 });
    await tap('[data-act=tab][data-id=settings]');
    await tap('[data-act=dates]');
    await tap('[data-select=month]');
    await tap('[data-option=payday]');
    await tap('[data-sheet=right]');
    await tap('[data-act=format]');
    await tap('[data-select=report]');
    await tap('[data-option=chart]');
    await tap('[data-sheet=right]');
    assert.equal(state.prefs.month, 'payday');
    assert.equal(state.prefs.report, 'chart');
    await tap('[data-act=plans]');
    await tap('[data-create]');
    await shot('dar-plan');
    for (const [key, val] of [
      ['period', 'payday'],
      ['scope', 'market'],
      ['format', 'both'],
      ['mode', 'interval'],
    ]) {
      await tap('[data-select=' + key + ']');
      await tap('[data-option=' + val + ']');
    }
    await shot('dar-plan-2');
    await tap('.schedule-editor [data-picker=time]');
    await p.locator('.time-part input').last().fill('62');
    await tap('.choice-sheet [data-sheet=right]');
    assert.equal(await p.locator('.choice-sheet').count(), 1);
    await p.locator('.time-part input').last().fill('07');
    await tap('.choice-sheet [data-sheet=right]');
    await tap('.schedule-editor [data-picker=date]');
    await tap('[data-view]');
    await tap('[data-month="2027-02-01"]');
    await tap('[data-date="2027-02-15"]');
    await tap('.sheet-root.open:not([inert]) [data-sheet=right]');
    assert.equal(state.prefs.schedules[0].time, '20:07');
    assert.equal(state.prefs.schedules[0].start, '2027-02-15');
    assert.deepEqual(errors, []);
    console.log('Siri kodu, iptal, sonradan düzenleme ve dar ekranda özel seçimler başarılı.');
  } catch (err) {
    console.log(errors);
    await p.screenshot({ path: folder + '/ios-hata.png', scale: 'css' });
    throw err;
  } finally {
    await c.close();
  }
}
