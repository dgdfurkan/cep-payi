import { DurableObject } from 'cloudflare:workers';
import wasm from '@resvg/resvg-wasm/index_bg.wasm';
import font from '../web/fonts/font-700.ttf';
import { reportPdf } from './pdf.js';
import { pngChart } from './raster.js';
import { deliver, privateUpdate, tg, transcribe } from './telegram.js';
import { references } from './reference.js';
import { marketHistory } from './history.js';
import { catalog } from './listings.js';
import { pricesFor, prepareReport } from './market.js';
import { sessionGroups } from '../web/js/sessions.js';
import { Ledger, help } from './ledger.js';
import { buttons } from './reports.js';
import { UID, cleanText, fold, RecordError } from '../web/js/domain.js';
import { addSpoken, SpokenError } from './siri.js';

const plain = (message, status = 200) =>
  new Response(message, {
    status,
    headers: { 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8' },
  });
const invalidSiri = () =>
  plain('Siri kodu geçersiz. Cep Payı’nda Ayarlar bölümünden kestirmeyi yeniden bağla.', 401);
function clearSiri(db, device) {
  db.del('siri:' + device);
  db.del('siriLast:' + device);
}

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const digest = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
const hookKey = (env) => digest('cep-payi/webhook/' + env.BOT_TOKEN);
const ready = (env) => !!env.BOT_TOKEN && /^\d+$/.test(env.TELEGRAM_USER_ID || '');
export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin');
    if (
      !new URL(req.url).pathname.startsWith('/api/') ||
      !env.PAGES_ORIGIN ||
      origin !== env.PAGES_ORIGIN
    )
      return route(req, env);
    const result =
      req.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await route(req, env);
    const response = new Response(result.body, result);
    response.headers.set('Access-Control-Allow-Origin', env.PAGES_ORIGIN);
    response.headers.set('Access-Control-Allow-Methods', 'POST');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    response.headers.set('Vary', 'Origin');
    return response;
  },
};
async function route(req, env) {
  const url = new URL(req.url);
  const path = url.pathname;
  if (path === '/health')
    return json({ service: 'cep-payi', version: '0.15.1', telegram: ready(env), voice: !!env.AI });
  if (!path.startsWith('/api/') && path !== '/telegram/webhook') return env.ASSETS.fetch(req);
  if (req.method !== 'POST') return json({ error: 'Bu istek desteklenmiyor.' }, 405);
  const quick = path === '/api/quick';
  if (quick && !ready(env))
    return plain('Harcama eklenmedi. Önce Cep Payı’nda Telegram kurulumunu tamamla.', 503);
  if (path !== '/api/market' && !ready(env))
    return json(
      {
        code: 'BOT_SETUP',
        error: 'Telegram botunun kurulumu tamamlanmadı. Kayıtların bu cihazda saklanıyor.',
      },
      503,
    );
  if (path === '/telegram/webhook') {
    if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== (await hookKey(env)))
      return json({}, 403);
  } else {
    if (
      (!(quick && !req.headers.has('origin')) &&
        req.headers.get('origin') !== url.origin &&
        (!env.PAGES_ORIGIN || req.headers.get('origin') !== env.PAGES_ORIGIN)) ||
      !req.headers.get('content-type')?.includes('application/json')
    )
      return json({}, 403);
    if ((quick || path === '/api/market' || path.startsWith('/api/link/')) && env.LIMITER) {
      const { success } = await env.LIMITER.limit({
        key:
          (quick ? 'quick:' : path === '/api/market' ? 'market:' : '') +
          (req.headers.get('CF-Connecting-IP') || 'local'),
      });
      if (!success)
        return quick
          ? plain('Bir dakika sonra tekrar dene.', 429)
          : json({ error: 'Bir dakika sonra yeniden dene.' }, 429);
    }
  }
  if (path === '/api/market') {
    try {
      const raw = await req.text();
      if (raw.length > 2200) return json({}, 413);
      const data = JSON.parse(raw);
      if (data?.catalog) return json(await catalog(data.catalog));
      if (data?.compareAt != null) return json(await references(data));
      if (data?.history) return json({ history: await marketHistory(data.history) });
      return json(await pricesFor(data));
    } catch {
      return json({ error: 'Piyasa isteğini kontrol et.' }, 400);
    }
  }
  return env.ACCOUNT.get(env.ACCOUNT.idFromName('owner:' + env.TELEGRAM_USER_ID)).fetch(req);
}
export class Account extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = new Ledger(ctx.storage.sql, (fn) => ctx.storage.transactionSync(fn));
  }
  async commands() {
    if (this.db.get('menuVersion') === 6) return;
    if (!this.commandTask)
      this.commandTask = (async () => {
        await tg(this.env, 'setMyCommands', {
          commands: [
            { command: 'odenecek', description: 'Bekleyen faturalar ve son ödeme günleri' },
            { command: 'rapor', description: 'Haftalık, aylık veya iki tarih arasında ayrıntılı PDF' },
            { command: 'portfoy', description: 'Tüm portföyün veya seçili piyasanın PDF raporu' },
            { command: 'ozet', description: 'Bu ayın özeti' },
            { command: 'limit', description: 'Hafta başından beri harcama ve kalan limit' },
            { command: 'gelirler', description: 'Bu dönemdeki gelirler' },
            { command: 'borclar', description: 'Ödemediğin borçlar ve kalan tutarlar' },
            { command: 'alacaklar', description: 'Tahsil edilmeyen alacaklar' },
            { command: 'kategoriler', description: 'Kategoriler' },
            { command: 'tablo', description: 'Harcama tablosu' },
            { command: 'grafik', description: 'Harcama grafiği' },
            { command: 'yardim', description: 'Kullanım örnekleri' },
          ],
        });

        this.db.put('menuVersion', 6);
      })().finally(() => {
        this.commandTask = null;
      });
    return this.commandTask;
  }
  async prepare(origin) {
    if (origin !== this.env.APP_ORIGIN || !origin.startsWith('https://'))
      throw Error('Geçersiz uygulama adresi.');
    const secret = await hookKey(this.env);
    let bot = this.db.get('bot');
    if (!bot || bot.key !== secret || bot.origin !== origin) {
      const me = await tg(this.env, 'getMe', {});
      const url = origin + '/telegram/webhook';
      const hook = await tg(this.env, 'getWebhookInfo', {});
      if (hook.url && hook.url !== url)
        throw Error('Bu bot başka bir uygulamada kullanılıyor. Cep Payı için ayrı bir bot seç.');
      await tg(this.env, 'setWebhook', {
        url,
        secret_token: secret,
        allowed_updates: ['message', 'callback_query'],
        max_connections: 1,
      });
      this.db.del('menuVersion');
      bot = { name: me.username, key: secret, origin };
      this.db.put('bot', bot);
    }
    await this.commands();
    const code = UID(),
      token = UID() + UID(),
      hash = await digest(token);
    const links = (this.db.get('links') || []).filter((x) => x.expires > Date.now()).slice(-49);
    const device = UID().slice(0, 6).toUpperCase();
    links.push({ code, device, hash, expires: Date.now() + 900000 });
    this.db.put('links', links);
    return { url: 'https://t.me/' + bot.name + '?start=' + code, code, device, token };
  }
  async webhook(u) {
    if (!privateUpdate(u, this.env.TELEGRAM_USER_ID)) return json({ ok: true });
    const db = this.db;
    const billButton = /^b(d|e|z|b|add|no):/.test(u.callback_query?.data || '');
    if (u.callback_query && !billButton)
      this.ctx.waitUntil(
        tg(this.env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => {}),
      );
    if (db.run('SELECT 1 FROM seen WHERE id=?', 'tg:' + u.update_id).length) return json({ ok: true });
    const start = /^\/start ([a-z0-9]{24})$/.exec(u.message?.text || '');
    const approval = /^(pair|reject):([a-z0-9]{24})$/.exec(u.callback_query?.data || '');
    const text = u.message?.voice
      ? await transcribe(this.env, u.message.voice).catch(() => '')
      : undefined;
    await this.arm();
    if (start || approval) {
      db.tx(() => {
        if (!db.mark('tg:' + u.update_id)) return;
        const code = start?.[1] || approval[2];
        const links = db.get('links') || [],
          pass = links.find((x) => x.code === code && x.expires > Date.now());
        if (!pass)
          return db.enqueue({ text: 'Bağlantının süresi doldu. Uygulamadan yeni bağlantı iste.' });
        if (start)
          return db.enqueue({
            text:
              '<b>Cihaz Kodu · ' +
              pass.device +
              '</b>\n\nYalnızca Cep Payı ayarlarında aynı kodu görüyorsan onayla. Bu cihaz harcamalarını görebilecek ve değiştirebilecek.',
            reply_markup: buttons([
              ['Cihazı Bağla', 'pair:' + code],
              ['Reddet', 'reject:' + code],
            ]),
          });
        db.put(
          'links',
          links.filter((x) => x !== pass),
        );
        const edit = u.callback_query.message.message_id;
        if (approval[1] === 'reject') return db.enqueue({ edit, text: 'Bağlantı isteği reddedildi.' });
        const previous = db.get('devices') || [];
        for (const device of previous.slice(0, -4)) clearSiri(db, device);
        db.put('devices', [...previous.slice(-4), pass.hash]);
        db.enqueue({ edit, text: '<b>Cep Payı bağlandı.</b>\n\n' + help });
      });
    } else {
      const answer = db.receive(u, text);
      if (billButton)
        this.ctx.waitUntil(
          tg(this.env, 'answerCallbackQuery', {
            callback_query_id: u.callback_query.id,
            text: answer || '',
          }).catch(() => {}),
        );
    }
    this.flush();
    return json({ ok: true });
  }
  async arm() {
    const alarm = await this.ctx.storage.getAlarm();
    if (!alarm || alarm > Date.now() + 5000) await this.ctx.storage.setAlarm(Date.now() + 5000);
  }
  flush() {
    if (this.running) return;
    this.running = this.sendPending().finally(() => {
      this.running = null;
    });
    this.ctx.waitUntil(this.running);
  }
  async sendPending() {
    this.db.tick();
    await this.db.drain(
      (msg) =>
        deliver(
          this.env,
          msg,
          (chart) => pngChart(chart, wasm, font),
          (pdf) => reportPdf(pdf, wasm, font, fetch),
        ),
      Date.now(),
      (spec) => prepareReport(this.db.read(), spec, this.db),
    );
    const next = Math.min(this.db.next() ?? Infinity, this.db.nextEvent() ?? Infinity);
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(Math.max(Date.now() + 300, next));
  }
  async alarm() {
    if (this.running) await this.running;
    if (this.db.next() || this.db.nextEvent()) {
      this.running = this.sendPending().finally(() => {
        this.running = null;
      });
      await this.running;
    }
  }
  async quick(req) {
    const token = /^Bearer (cp_[a-z0-9]{48})$/.exec(req.headers.get('authorization') || '')?.[1];
    if (!token) return invalidSiri();
    const raw = await req.text();
    if (raw.length > 2000) return plain('Kayıt eklenmedi. Daha kısa bir cümle söyle.', 413);
    let text;
    try {
      text = JSON.parse(raw)?.text;
    } catch {
      return plain('Kestirmeden gelen metin okunamadı.', 400);
    }
    const hash = await digest(token);
    const fingerprint = await digest(
      hash + '|' + (typeof text === 'string' ? fold(cleanText(text)) : ''),
    );
    const db = this.db;
    const findOwner = () =>
      (db.get('devices') || []).find((device) => db.get('siri:' + device) === hash);
    const owner = findOwner();
    if (!owner) return invalidSiri();
    await this.arm();
    if (findOwner() !== owner) return invalidSiri();
    let reply;
    try {
      reply = addSpoken(db, owner, text, fingerprint);
    } catch (e) {
      if (e instanceof SpokenError) return plain(e.message);
      throw e;
    }
    this.flush();
    return plain(reply);
  }
  async fetch(req) {
    const { pathname: path, origin } = new URL(req.url),
      db = this.db;
    try {
      if (path === '/api/quick') return await this.quick(req);
      const raw = await req.text();
      if (raw.length > (path === '/api/photo' ? 1400100 : path === '/api/sync' ? 450000 : 150000))
        return json({}, 413);
      const body = JSON.parse(raw || '{}');
      if (path === '/telegram/webhook') return await this.webhook(body);
      if (path === '/api/link/start') {
        try {
          return json(await this.prepare(origin));
        } catch (e) {
          return json(
            {
              error: e.message.startsWith('Bu bot')
                ? e.message
                : 'Bot bağlantısı kurulamadı. Uygulama adresini ve bot ayarlarını kontrol et.',
            },
            503,
          );
        }
      }
      const token = /^Bearer ([a-z0-9]{48})$/.exec(req.headers.get('authorization') || '')?.[1] || '';
      if (!/^[a-z0-9]{48}$/.test(token)) return json({}, 401);
      const hash = await digest(token),
        devices = db.get('devices') || [];
      const linked = devices.includes(hash);
      if (path === '/api/link/check')
        return json({
          linked,
          active: (db.get('links') || []).some((x) => x.hash === hash && x.expires > Date.now()),
        });
      if (!linked) return json({ error: 'Telegram bağlantısını yenile.' }, 401);
      if (path === '/api/investment-report') {
        const market = body.market;
        if (typeof market !== 'string' || (market !== 'all' && !Object.hasOwn(sessionGroups, market)))
          return json({ error: 'Geçersiz piyasa.' }, 400);
        await this.arm();
        if (!(db.get('devices') || []).includes(hash)) return json({}, 401);
        const last = 'manualReport:' + market;
        if (Date.now() - (db.get(last) || 0) < 15000)
          return json({ error: 'Bu raporu az önce istedin. Telegram’ı kontrol et.' }, 429);
        db.tx(() => {
          db.put(last, Date.now());
          db.enqueue({ session: market });
        });
        this.flush();
        return json({ ok: true });
      }
      if (path === '/api/photo') {
        await this.arm();
        if (!(db.get('devices') || []).includes(hash)) return json({}, 401);
        const ok = db.tx(() => db.bots.storePhoto(body));
        return ok ? json({ ok }) : json({ error: 'Bu fotoğraf beklenmiyor.' }, 400);
      }
      if (path === '/api/siri/issue') {
        // Her telefonun tek bir yazma izni vardır. Eşitleme anahtarı kestirmeye verilmez.
        const code = 'cp_' + UID() + UID();
        const siriHash = await digest(code);
        if (!(db.get('devices') || []).includes(hash))
          return json({ error: 'Cihazı yeniden bağla.' }, 401);
        db.put('siri:' + hash, siriHash);
        return json({ code });
      }
      if (path === '/api/siri/revoke') {
        clearSiri(db, hash);
        return json({ ok: true });
      }
      if (path === '/api/unlink') {
        clearSiri(db, hash);
        db.put(
          'devices',
          devices.filter((x) => x !== hash),
        );
        return json({ ok: true });
      }
      if (path === '/api/sync') {
        if (body.op) {
          await this.arm();
          try {
            db.commit(body.op);
          } catch (error) {
            // Beklenmedik bir sunucu hatası cihazın kuyruğunu kalıcı olarak kilitlememeli.
            if (!(error instanceof RecordError))
              return json(
                {
                  code: 'SYNC_RETRY',
                  error:
                    'Eşitleme tamamlanamadı. Kayıtların bu cihazda güvende. Otomatik olarak yeniden denenecek.',
                },
                503,
              );
            return json(
              {
                code: 'CHANGE_REJECTED',
                error: error.message || 'Bu değişikliği kontrol et.',
                state: db.read(),
              },
              409,
            );
          }
          this.flush();
        }
        if (!body.op && !this.running) {
          // Güncelleme veya kesinti sonrasında takvim, yeni kayıt beklemeden toparlanır.
          const next = Math.min(db.next() ?? Infinity, db.nextEvent() ?? Infinity);
          if (Number.isFinite(next)) {
            const alarm = await this.ctx.storage.getAlarm();
            if (!this.running && (!alarm || alarm > next))
              await this.ctx.storage.setAlarm(Math.max(Date.now() + 300, next));
          }
        }
        this.ctx.waitUntil(this.commands().catch(() => {}));
        const state = db.read();
        return json({
          state,
          needPhotos: db.bots.missing(state.bills),
          status: { ...db.status(), siri: !!db.get('siri:' + hash) },
        });
      }
      if (path === '/api/dismiss' || path === '/api/retry' || path === '/api/test') {
        if (
          (path === '/api/dismiss' || body.id !== undefined) &&
          (!Number.isSafeInteger(body.id) || body.id < 1)
        )
          return json({ error: 'Bildirim seçimini kontrol et.' }, 400);
        if (path === '/api/dismiss') {
          db.dismiss(body.id);
          return json({ ok: true });
        }
        await this.arm();
        let queued = true;
        if (path.endsWith('retry')) queued = db.retry(body.id);
        else db.enqueue({ text: 'Harcama bildirimlerin bu sohbete gelecek.' });
        this.flush();
        return json({ ok: true, queued });
      }
      return json({}, 404);
    } catch {
      if (path === '/api/quick')
        return plain('Kayıt doğrulanamadı. Cep Payı’nda hareketlerini kontrol et.', 503);
      return json({ error: 'İşlem tamamlanamadı.' }, 503);
    }
  }
}
