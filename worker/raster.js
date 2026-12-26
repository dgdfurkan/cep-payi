import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { chartSVG } from './reports.js';

let ready;
export async function raster(svg, wasm, font, requireMark = false) {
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
    if (requireMark) {
      const pixels = rendered.pixels;
      let visible = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i + 3] > 32 && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 236) visible++;
      if (visible < 12) return;
    }
    return rendered.asPng().slice();
  } finally {
    rendered?.free();
    image.free();
  }
}
export const pngChart = (chart, wasm, font) => raster(chartSVG(chart), wasm, font);
