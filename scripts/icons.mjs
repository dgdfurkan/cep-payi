import { readFileSync, writeFileSync } from 'node:fs';
import { initWasm, Resvg } from '@resvg/resvg-wasm';

await initWasm(readFileSync(new URL(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))));
const source = readFileSync('marka/cep-payi.svg', 'utf8');
for (const size of [180, 192, 512, 1024]) {
  const svg = new Resvg(source, { fitTo: { mode: 'width', value: size } });
  const image = svg.render();
  writeFileSync(size === 1024 ? 'marka/cep-payi.png' : 'web/icons/' + size + '.png', image.asPng());
  image.free();
  svg.free();
}
