import { readFileSync, writeFileSync, cpSync, mkdirSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
const origin = new URL(config.vars.APP_ORIGIN).origin;
assert.equal(origin, config.vars.APP_ORIGIN);
assert.ok(origin.startsWith('https://'));
const dest = '.wrangler/pages';
mkdirSync(dest, { recursive: true });
for (const name of ['app.css', 'manifest.webmanifest', 'sw.js', 'icons', 'fonts', 'js']) {
  cpSync('web/' + name, dest + '/' + name, { recursive: true });
}
const headers =
  '<meta name="cep-api" content="' +
  origin +
  "\"><meta name=\"referrer\" content=\"no-referrer\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; img-src 'self' blob: https://cdn.jsdelivr.net https://logoapi.sh; style-src 'self' 'unsafe-inline'; connect-src 'self' https://images.financialmodelingprep.com https://cdn.jsdelivr.net https://logoapi.sh https://api.binance.me https://data-api.binance.vision " +
  origin +
  "; base-uri 'none'; form-action 'self'\">";
const page = readFileSync('web/index.html', 'utf8').replace('<head>', '<head>\n' + headers);
assert.doesNotMatch(page, /(href|src)="\//);
writeFileSync(dest + '/index.html', page);
writeFileSync(dest + '/.nojekyll', '');
for (const p of readdirSync(dest, { recursive: true }))
  assert.ok(!p.includes('..') && !p.endsWith('.env'));
console.log('GitHub Pages için ' + dest + ' hazır.');
