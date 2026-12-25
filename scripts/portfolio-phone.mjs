import assert from 'node:assert/strict';

export async function testOrdering({ p, choose, tap, shot }) {
  const list = async (selector = '.iv-list') =>
    p.locator(selector + ' [data-asset]').evaluateAll((nodes) => nodes.map((n) => n.dataset.asset));
  const high = ['gold:GRA', 'us:AAPL', 'gold:CEYREKALTIN', 'bist:THYAO', 'fx:USD'];
  const byGain = ['gold:GRA', 'gold:CEYREKALTIN', 'bist:THYAO', 'fx:USD', 'us:AAPL'];
  const byName = ['us:AAPL', 'gold:CEYREKALTIN', 'gold:GRA', 'bist:THYAO', 'fx:USD'];
  const reverse = () => tap('[data-iv=direction]');
  const check = async (expected) => {
    assert.deepEqual(await list(), expected);
    assert.deepEqual(await list('.iv-bars'), expected);
    assert.equal(await p.locator('.iv-hero > strong').innerText(), '55.055,00 TL');
  };
  await check(high);
  await reverse();
  await check(high.slice().reverse());
  await choose('assetSort', 'name');
  await check(byName);
  await reverse();
  await check(byName.slice().reverse());
  await choose('assetSort', 'pct');
  await check(byGain);
  await reverse();
  await check(byGain.slice().reverse());
  await choose('assetSort', 'gain');
  await check(byGain.slice().reverse());
  await shot('kar-zarar-artan');
  await reverse();
  await check(byGain);
  await reverse();
  assert.equal(await p.locator('[data-iv=direction]').innerText(), 'Artan');
}
export async function testRefresh({ p, tap, shot }) {
  const button = '[data-iv=refresh]';
  const idle = () => p.waitForSelector(button + '[aria-busy=false]');
  const detail = () => p.locator('.iv-refresh-note').innerText();
  const source = () => p.locator('.iv-top .asset-mark img').getAttribute('src');
  const price = () => p.locator('.iv-hero > strong').innerText();
  await p.evaluate(async () => {
    const original = window.fetch;
    const saved = await caches.open('cp-symbols-v1');
    const url = document.querySelector('.iv-top .asset-mark').dataset.logo;
    // Bağlantı olmadığında da aynı senaryoyu yerel bir PNG ile çalıştır.
    const good = await (
      (await saved.match(url, { ignoreVary: true })) || (await original('./icons/180.png'))
    ).blob();
    const probe = { prices: [], logos: [], mode: 'normal', good, url };
    window.refreshProbe = probe;
    window.fetch = async (resource, options) => {
      if (String(resource).endsWith('/api/market')) {
        const body = JSON.parse(options.body);
        if (body.refresh) {
          probe.prices.push(body.assets);
          const quote = (price) => ({
            price,
            at: Date.parse('2027-01-05T18:10:00+03:00'),
            source: 'Örnek Piyasa',
          });
          if (probe.mode === 'broken') return Response.json({ prices: {} });
          if (probe.mode === 'delayed') await new Promise((done) => (probe.releasePrice = done));
          return Response.json({
            prices: { 'us:AAPL': quote(probe.mode === 'delayed' ? 170 : 165), 'fx:USD': quote(42) },
          });
        }
      }
      if (resource === 'https://images.financialmodelingprep.com/symbol/AAPL.png') {
        probe.backup = (probe.backup || 0) + 1;
        return probe.mode === 'normal' ? new Response(good) : new Response(null, { status: 404 });
      }
      if (resource === url && options.cache === 'no-store') {
        probe.logos.push(options.credentials);
        if (probe.mode === 'normal') return new Response(null, { status: 404 });
        if (probe.mode === 'delayed') await new Promise((done) => (probe.releaseLogo = done));
        if (probe.mode === 'broken')
          return new Response('broken', { headers: { 'Content-Type': 'image/png' } });
        if (probe.mode === 'offline') throw new TypeError('Çevrimdışı');
        return new Response(good);
      }
      return original(resource, options);
    };
    probe.restore = () => {
      window.fetch = original;
    };
  });
  await tap(button);
  await idle();
  assert.match(await detail(), /Fiyat değişmedi\. Logo yenilendi\./);
  assert.equal(await p.evaluate(() => window.refreshProbe.backup), 1);
  await p.waitForSelector('.iv-top .asset-mark.logo-ready img');
  const first = await source();
  await p.evaluate(() => {
    window.refreshProbe.mode = 'delayed';
  });
  await tap(button);
  await p.waitForFunction(() => window.refreshProbe.releaseLogo && window.refreshProbe.releasePrice);
  assert.ok(await p.locator(button).isDisabled());
  assert.equal(await source(), first);
  await p.locator(button).evaluate((b) => b.click());
  await p.evaluate(() => window.refreshProbe.releasePrice());
  await p.waitForFunction(() =>
    document.querySelector('.iv-refresh-note').innerText.includes('Fiyat güncellendi.'),
  );
  assert.equal(await price(), '17.850,00 TL');
  assert.equal(await source(), first);
  assert.ok(await p.locator(button).isDisabled());
  await p.evaluate(() => window.refreshProbe.releaseLogo());
  await idle();
  assert.match(await detail(), /Fiyat güncellendi\. Logo yenilendi\./);
  const good = await source();
  assert.notEqual(good, first);
  await shot('hisse-yenilendi');
  await p.evaluate(() => {
    window.refreshProbe.mode = 'broken';
  });
  await tap(button);
  await idle();
  assert.match(await detail(), /Son fiyat ve kur kullanılıyor\. Kayıtlı logo korundu\./);
  assert.equal(await source(), good);
  assert.equal(await price(), '17.850,00 TL');
  assert.ok(
    await p.evaluate(async () => {
      const store = await caches.open('cp-symbols-v1');
      const cached = await store.match(window.refreshProbe.url);
      return cached && (await cached.blob()).size === window.refreshProbe.good.size;
    }),
  );
  await p.evaluate(() => {
    window.refreshProbe.mode = 'offline';
  });
  await tap(button);
  await idle();
  assert.match(await detail(), /Kayıtlı logo korundu/);
  assert.equal(await source(), good);
  assert.equal(await price(), '17.325,00 TL');
  const requests = await p.evaluate(() => {
    const { prices, logos, restore } = window.refreshProbe;
    restore();
    return { prices, logos };
  });
  assert.equal(requests.prices.length, 4);
  assert.deepEqual(requests.logos, ['omit', 'omit', 'omit', 'omit']);
  for (const batch of requests.prices)
    assert.deepEqual(batch, [
      { market: 'fx', symbol: 'USD' },
      { market: 'us', symbol: 'AAPL' },
    ]);
  console.log(
    'İki yönde sıralama, fiyat ve logo için bağımsız yenileme, gecikme, bozuk simge ve bağlantı kaybı doğrulandı.',
  );
}
