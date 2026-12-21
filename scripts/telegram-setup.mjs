import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

// Kimliği, yeni botun özel sohbetine gönderilen tek kullanımlık bağlantıyla belirle.
export async function verifyOwner({ api, show, attempts = 36 }) {
  const me = await api('getMe', {});
  const hook = await api('getWebhookInfo', {});
  if (!me.is_bot || !/^[A-Za-z0-9_]{5,32}$/.test(me.username)) throw Error('Bot doğrulanamadı.');
  if (hook.url) throw Error('Bu botun etkin bir bağlantısı var. Cep Payı için yeni bir bot kullan.');
  const challenge = 'cep_' + crypto.randomUUID().replaceAll('-', '');
  show('https://t.me/' + me.username + '?start=' + challenge);
  for (let i = 0; i < attempts; i++) {
    const updates = await api('getUpdates', { timeout: 5, limit: 100 });
    const match = updates.find((u) => {
      const m = u.message;
      return (
        m?.text === '/start ' + challenge &&
        m.chat?.type === 'private' &&
        m.from?.is_bot === false &&
        Number.isSafeInteger(m.from.id) &&
        m.from.id > 0 &&
        m.from.id === m.chat.id
      );
    });
    if (match) {
      if ((await api('getWebhookInfo', {})).url) throw Error('Bot artık başka bir uygulamaya bağlı.');
      return String(match.message.from.id);
    }
    if (updates.length >= 100) throw Error('Yeni ve kullanılmamış bir botla yeniden dene.');
    if (updates.length) await delay(2000);
  }
  throw Error('Eşleştirme süresi doldu. Kurulumu yeniden başlatabilirsin.');
}
async function askToken() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw Error('Bu komutu kendi terminalinde çalıştır.');
  const hidden = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const terminal = createInterface({
    input: process.stdin,
    output: hidden,
    terminal: true,
    historySize: 0,
  });
  try {
    process.stdout.write(
      'Cep Payı için yeni botun BotFather anahtarını yapıştır ve Enter tuşuna bas. Yazdıkların görünmez.\n',
    );
    const key = (await terminal.question('')).trim();
    if (!/^\d{5,14}:[A-Za-z0-9_-]{30,90}$/.test(key))
      throw Error('Bot anahtarının biçimini kontrol et.');
    return key;
  } finally {
    terminal.close();
    process.stdout.write('\n');
  }
}
function upload(secrets) {
  // Anahtar komut satırı bağımsız değişkeni, ortam değişkeni veya dosya olarak yazılmaz.
  const result = spawnSync(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', 'secret', 'bulk', '--name', 'cep-payi'],
    {
      input: JSON.stringify(secrets),
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 90000,
    },
  );
  if (result.status !== 0) throw Error('Cloudflare kaydı tamamlanamadı. Wrangler oturumunu kontrol et.');
}
async function setup() {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  const origin = config.vars.APP_ORIGIN;
  if (config.name !== 'cep-payi' || new URL(origin).protocol !== 'https:')
    throw Error('Worker bilgilerini kontrol et.');
  const status = await fetch(origin + '/health', { signal: AbortSignal.timeout(10000) }).then((r) =>
    r.json(),
  );
  if (status.service !== 'cep-payi' || status.telegram !== false)
    throw Error('Hedef hazır değil veya zaten bir bot bağlı. Mevcut ayarlara dokunulmadı.');
  const token = await askToken();
  async function api(method, data) {
    try {
      const res = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
        method: 'POST',
        redirect: 'error',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(16000),
      });
      const result = await res.json();
      if (!res.ok || !result.ok) throw Error();
      return result.result;
    } catch {
      throw Error(
        'Telegram’a bağlanılamadı. Anahtarı, botun kullanım durumunu ve bağlantını kontrol et.',
      );
    }
  }
  const user = await verifyOwner({
    api,
    show: (url) => {
      console.log(
        'Bağlantıyı yalnızca kendi Telegram hesabında aç ve Başlat düğmesine dokun. Bu bağlantıyı kimseyle paylaşma.',
      );
      console.log(url);
    },
  });
  upload({ BOT_TOKEN: token, TELEGRAM_USER_ID: user });
  console.log(
    'Bot doğrulandı. Cep Payı’nda Ayarlar bölümünü aç ve Telegram’a bağlan seçeneğine dokun. Cihaz kodlarını karşılaştırıp bağlantıyı onayla.',
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  setup().catch((e) => {
    console.error(
      e.name === 'Error'
        ? e.message
        : 'Kurulum tamamlanamadı. İnternet bağlantını ve Cloudflare oturumunu kontrol et.',
    );
    process.exitCode = 1;
  });
}
