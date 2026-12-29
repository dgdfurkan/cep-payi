import assert from 'node:assert/strict';

export async function testCategories({ p, act, wait, fill, shot, tap }) {
  const preview = async (s, category, glyph, amount) => {
    await fill('.speech textarea', s);
    assert.ok((await p.locator('.category-field').innerText()).includes(category), s);
    assert.equal(await p.locator('.category-field .tile').getAttribute('data-glyph'), glyph, s);
    assert.equal(await p.locator('.amount input').inputValue(), amount, s);
  };
  for (const [s, category, glyph, amount] of [
    ['A 101’de 370 TL harcadım.', 'Market', 'cart', '370'],
    ['Semt pazarından 230 liralık alışveriş yaptım.', 'Market', 'stall', '230'],
    ['Otoparka iki saat için 90 TL verdim', 'Ulaşım', 'parking', '90'],
    ['Kitap alışverişine 325 TL verdim', 'Eğitim', 'book', '325'],
    ['Dışarıda bir kahve içtim, 85 lira ödedim', 'Kahve', 'coffee', '85'],
    ['Mont aldım 900 TL', 'Giyim', 'coat', '900'],
    ['Spor ayakkabı aldım 500 TL', 'Giyim', 'shoe', '500'],
  ]) {
    await act('add');
    await preview(s, category, glyph, amount);
    await tap('.commit');
    await wait(360);
  }
  assert.equal(await p.locator('.task').count(), 7);
  await p.setViewportSize({ width: 390, height: 1130 });
  await shot('urunler', 2500);
  await act('add');
  await preview('Arabamın deposunu doldurdum, iki bin lira tuttu.', 'Ulaşım', 'fuel', '2000');
  await preview('Dışarıda bir şeyler yedik, 850 lira ödedim.', 'Yemek', 'food', '850');
  await preview('Türk Telekom internet faturamı ödedim, 400 lira.', 'Faturalar', 'wifi', '400');
  await preview('A101’den mont aldım 900 TL', 'Giyim', 'coat', '900');
  await preview('A101’den ayakkabı aldım 500 TL', 'Giyim', 'shoe', '500');
  await p.setViewportSize({ width: 320, height: 568 });
  await shot('urun-onceligi');
  await tap('.category-field');
  await shot('kategoriler-dar');
  await tap('[data-key=market]');
  await wait(420);
  await preview('Kitap 400 TL', 'Market', 'cart', '400');
  await tap('[data-sheet=close]');
  await wait(440);
  await act('tab', 'report');
  await act('period', 'month');
  await act('monthly');
  await p.waitForSelector('.mr-hero');
  const rows = await p.locator('.mr-details summary').allInnerTexts();
  assert.ok(rows.some((row) => row.includes('Giyim') && row.includes('1.400,00 TL')));
  assert.ok(rows.some((row) => row.includes('Market') && row.includes('600,00 TL')));
  assert.equal(rows.length, 5);
  assert.match(await p.locator('.mr-hero').innerText(), /2\.500,00 TL/);
  await shot('urun-ozeti');
  await tap('[data-sheet=close]');
  await wait(420);
  await p.setViewportSize({ width: 390, height: 844 });
  await act('tab', 'budget');
  await act('new-category');
  await fill('[aria-label="Kategori Adı"]', 'Kişisel Bakım');
  assert.equal(
    await p.locator('[data-symbol][aria-pressed=true]').getAttribute('data-symbol'),
    'sparkle',
  );
  await fill('[aria-label="Kategori Adı"]', 'Yardımlaşma');
  await tap('[data-symbol=charity]');
  await tap('[data-swatch="#23814c"]');
  await shot('kategori-simgeleri');
  await tap('[data-sheet=close]');
  await wait(450);
  await act('tab', 'home');
  await act('add');
  await preview('Kategorisiz kaydet, otopark 88 TL', 'Kategorisiz', 'untagged', '88');
  await tap('.commit');
  await wait(490);
  await act('uncategorized');
  await tap('[data-review]');
  await wait(450);
  assert.match(await p.locator('.category-suggestion').innerText(), /Ulaşım/);
  await tap('.category-suggestion');
  assert.equal(await p.locator('.category-field .tile').getAttribute('data-glyph'), 'parking');
  await tap('.commit');
  await wait(450);
  assert.equal(await p.locator('[data-act=uncategorized]').count(), 0);
  console.log('Yedi işlem doğru simgelerle kaydedildi. Elle seçim ve beş kategori toplamı doğrulandı.');
}
