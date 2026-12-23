import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read = (p) => readFileSync(p, 'utf8');
const dirs = ['web', 'worker', 'scripts', 'tests'];
const files = dirs
  .flatMap((dir) => readdirSync(dir, { recursive: true }).map((p) => dir + '/' + p))
  .filter((p) => /\.(?:m?js|html|css|webmanifest)$/.test(p));
for (const path of files) {
  if (/\.m?js$/.test(path)) execFileSync(process.execPath, ['--check', path]);
  assert.doesNotMatch(read(path), /[\u2013\u2014]/u, path);
}
const manifest = JSON.parse(read('web/manifest.webmanifest'));
const pkg = JSON.parse(read('package.json'));
const conf = JSON.parse(read('wrangler.jsonc'));
assert.equal(manifest.name, 'Cep Payı');
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.lang, 'tr');
assert.equal(pkg.name, conf.name);
assert.match(read('web/index.html'), /apple-touch-icon/);
for (const path of files.filter((f) => f.startsWith('web/') && /\.(html|js)$/.test(f))) {
  assert.doesNotMatch(
    read(path),
    /<(?:select|datalist)\b|\.showPicker\(|<input[^>]*type=["']?(?:date|time)\b/i,
    path,
  );
}
assert.match(read('web/_headers'), /\/harcama-ekle\.shortcut[\s\S]*?filename="Harcama Ekle\.shortcut"/);
let urls, version;
const listeners = {};
const context = vm.createContext({
  self: {
    skipWaiting: async () => {},
    addEventListener: (name, fn) => {
      listeners[name] = fn;
    },
  },
  caches: {
    open: async (v) => {
      version = v;
      return { addAll: async (reqs) => (urls = reqs.map((r) => r.url)) };
    },
  },
  Request: class {
    constructor(url) {
      this.url = url;
    }
  },
});
vm.runInContext(read('web/sw.js'), context);
let installed;
listeners.install({
  waitUntil: (p) => {
    installed = p;
  },
});
await installed;
assert.equal(version, pkg.name + '-' + pkg.version);
assert.ok(urls.includes('/'));
for (const url of urls) assert.ok(existsSync('web' + url), url);
for (const file of files.filter(
  (p) => p.startsWith('web/') && !['web/sw.js', 'web/index.html'].includes(p),
))
  assert.ok(urls.includes(file.slice(3)), file);
for (const icon of [...manifest.icons, { src: '/icons/180.png', sizes: '180x180' }]) {
  const path = new URL(icon.src, 'https://example.test/').pathname;
  const bytes = readFileSync('web' + path);
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  assert.equal(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20), icon.sizes);
  assert.ok(urls.includes(path));
}
console.log(
  files.length +
    ' kaynak dosyası, ' +
    urls.length +
    ' çevrimdışı kaynak ve uygulama simgeleri doğrulandı.',
);
