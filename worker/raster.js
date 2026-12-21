import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { chartSVG } from './reports.js';

let ready;
export async function raster(svg, wasm, font) {
  ready ??= initWasm(wasm);
  await ready;
  const image = new Resvg(
    svg,
    font
      ? { font: { fontBuffers: [new Uint8Array(font)], defaultFontFamily: 'Plus Jakarta Sans' } }
      : {},
  );
  let rendered;
  try {
    rendered = image.render();
    return rendered.asPng().slice();
  } finally {
    rendered?.free();
    image.free();
  }
}
export const pngChart = (chart, wasm, font) => raster(chartSVG(chart), wasm, font);
