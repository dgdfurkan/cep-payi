import { execFileSync } from 'node:child_process';
// Kurulumda üretilmiş simgeler depoda bulunur. Bu komut yalnız logo değiştiğinde gerekir.
for (const size of [180, 192, 512]) {
  execFileSync('magick', [
    'marka/cep-payi.png',
    '-resize',
    String(size),
    '-strip',
    'web/icons/' + size + '.png',
  ]);
}
