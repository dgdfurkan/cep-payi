import { positions, investmentOps } from '../web/js/invest.js';
import { sessions, nextReport } from '../web/js/sessions.js';
import { draftCard, transactionButton, transactionText, receiptActions } from './transactions.js';
import { BillBot } from './billbot.js';
import { nextBill, dueBills } from '../web/js/bills.js';
import {
  apply,
  initial,
  operation,
  UID,
  cats,
  now,
  cleanText,
  money,
  remaining,
  loan,
  debt,
  personal,
  remindersOf,
  nextReminder,
  entryTitle,
  expense,
  fold,
} from '../web/js/domain.js';
import { spokenExpense, SpokenError } from '../web/js/spoken.js';
import { detailedRequest } from './report-command.js';
import { localTime, nextRun, latestDue } from '../web/js/repeat.js';
import { parseExpense, parseReport } from '../web/js/parse.js';
import { buttons, escape, report, summary, scheduledReport, fmtDate } from './reports.js';

export const help =
  'İşlemi yaz veya sesli mesaj gönder.\n\nDün Migros’ta 245 lira harcadım.\nGelir ek iş 3.000 TL\nAlacak Deniz 1.500 TL\nBorç Selin 900 TL\n\nBir kategoriyi görmek için adını yaz. Dönemi ve görünümü de ekleyebilirsin.\n\nMarket\nMarket bu hafta tablo\nBu ay yemek grafiği\n/rapor hafta\n/rapor geçen ay\n/rapor 01.01.2027 15.01.2027\n/limit hafta\n/gelirler\n/odenecek\nElektrik faturası her ayın 10’u ile 15’i arası\n/alacaklar\n/borclar\n/portfoy\n/portfoy bist\n/portfoy abd\n/portfoy altın\n/portfoy döviz\n/portfoy binance\n/portfoy binance tr\n/ozet\n/kategoriler';

const reportTTL = 30 * 60000;
export class Ledger {
  constructor(sql, transaction) {
    this.run = (q, ...v) => [...sql.exec(q, ...v)];
    this.tx = transaction;
    this.run('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY,v TEXT NOT NULL)');
    this.run('CREATE TABLE IF NOT EXISTS trades (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
    this.run('CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
    this.run('CREATE TABLE IF NOT EXISTS seen (id TEXT PRIMARY KEY)');
    this.run('CREATE TABLE IF NOT EXISTS bills (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
    this.run(
      "CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL, due INTEGER NOT NULL, attempts INTEGER DEFAULT 0, status TEXT DEFAULT 'pending')",
    );
    this.run('CREATE INDEX IF NOT EXISTS pending ON jobs(status,due)');
    this.run('CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY,due INTEGER NOT NULL)');
    this.bots = new BillBot(this);
    this.run('CREATE INDEX IF NOT EXISTS upcoming ON events(due)');
  }
  get(k) {
    const hit = this.run('SELECT v FROM kv WHERE k=?', k)[0];
    return hit ? JSON.parse(hit.v) : null;
  }
  put(k, value) {
    this.run('INSERT OR REPLACE INTO kv VALUES (?,?)', k, JSON.stringify(value));
  }
  del(k) {
    this.run('DELETE FROM kv WHERE k=?', k);
  }
  read() {
    return {
      investments: this.run('SELECT data FROM trades ORDER BY rowid').map((x) => JSON.parse(x.data)),
      prefs: this.get('prefs') || initial().prefs,
      entries: this.run('SELECT data FROM entries ORDER BY rowid DESC').map((x) => JSON.parse(x.data)),
      bills: this.run('SELECT data FROM bills ORDER BY rowid').map((x) => JSON.parse(x.data)),
    };
  }
  enqueue(data, ts = Date.now()) {
    this.run('INSERT INTO jobs (data,due) VALUES (?,?)', JSON.stringify(data), ts);
  }
  // Her zaman dilimi için yalnızca son raporun sonucunu sakla.
  noteReport(spec, status, at) {
    if (!spec.when || !Object.hasOwn(sessions, spec.session)) return;
    const reports = this.get('reportStatus') || {};
    if (reports[spec.session]?.when > spec.when) return;
    reports[spec.session] = { when: spec.when, status, at };
    this.put('reportStatus', reports);
  }
  expireReports(ts) {
    // Eski sürümlerde yanıt alınamayan raporlar süresiz olarak uyarı veriyordu.
    // Zamanı geçmiş bir seans asla yeni günün fiyatlarıyla gönderilmemeli.
    const stale = this.run(
      "SELECT id,status,json_extract(data,'$.session') AS session,json_extract(data,'$.when') AS stamp FROM jobs WHERE status IN ('failed','unknown') AND json_extract(data,'$.session') IS NOT NULL AND json_extract(data,'$.when') <= ?",
      ts - reportTTL,
    );
    if (stale.length)
      this.tx(() => {
        for (const job of stale) {
          this.noteReport({ session: job.session, when: job.stamp }, job.status);
          this.run('DELETE FROM jobs WHERE id=?', job.id);
        }
      });
  }
  status() {
    this.expireReports(Date.now());
    return {
      pending: this.run("SELECT count(*) AS n FROM jobs WHERE status='pending'")[0].n,
      failed: this.run(
        "SELECT id,due,status,attempts,json_extract(data,'$.session') AS session,json_extract(data,'$.when') AS stamp FROM jobs WHERE status IN ('failed','unknown') ORDER BY id LIMIT 50",
      ),
      reports: this.get('reportStatus') || {},
      last: this.get('sent'),
      nextEvent: this.nextEvent(),
    };
  }
  setEvent(id, due) {
    this.run('DELETE FROM events WHERE id=?', id);
    this.run("DELETE FROM jobs WHERE json_extract(data,'$.event')=?", id);
    if (due != null) this.run('INSERT INTO events VALUES (?,?)', id, due);
  }
  nextEvent() {
    return this.run('SELECT min(due) AS t FROM events')[0].t;
  }
  plan(before, after, ts = Date.now()) {
    for (const key of Object.keys(sessions)) {
      const on = after.sessions?.includes(key);
      if (
        !!on !== !!before.sessions?.includes(key) ||
        (on && before.sessionTimes?.[key] !== after.sessionTimes?.[key])
      )
        this.setEvent('session:' + key, on ? nextReport(key, ts, after.sessionTimes) : null);
    }
    const previous = before.schedules || [],
      current = after.schedules || [];
    for (const old of previous)
      if (!current.some((r) => r.id === old.id)) this.setEvent('rule:' + old.id, null);
    for (const rule of current) {
      const old = previous.find((r) => r.id === rule.id);
      if (JSON.stringify(old) !== JSON.stringify(rule))
        this.setEvent('rule:' + rule.id, nextRun(rule, ts));
    }
  }
  // Fatura başına tek olay: sıradaki an. Zamanı gelmiş ama işlenmemiş olay varsa o korunur.
  planBill(bill, ts = Date.now()) {
    const id = 'bill:' + bill.id,
      old = this.run('SELECT due FROM events WHERE id=?', id)[0],
      next = nextBill(bill, Math.min(ts, (old?.due ?? Infinity) - 1));
    this.run('DELETE FROM events WHERE id=?', id);
    if (next) this.run('INSERT INTO events VALUES (?,?)', id, next.due);
  }
  planReminders(prev, entry, historical = false) {
    const base = 'item:' + (entry || prev).id;
    const times = (e) => new Set(remindersOf(e).map((r) => localTime(r.date, r.time)));
    const old = times(prev),
      next = times(entry);
    // Eski sürüm tek hatırlatmayı doğrudan hareket kimliğiyle saklıyordu.
    if (prev?.reminder) {
      const t = localTime(prev.reminder.date, prev.reminder.time);
      this.run('UPDATE events SET id=? WHERE id=? AND due=?', base + ':' + t, base, t);
      if (!next.has(t)) this.setEvent(base, null);
    }
    for (const t of old) if (!next.has(t)) this.setEvent(base + ':' + t, null);
    for (const t of next)
      if (!old.has(t) && (!historical || t >= Date.now())) this.setEvent(base + ':' + t, t);
  }
  reminderMessage(e, event, when) {
    const r = remindersOf(e).find((x) => localTime(x.date, x.time) === when);
    if (!r || (personal(e) && !remaining(e))) return null;
    const text = [
      debt(e)
        ? '<b>Borç Hatırlatması</b>'
        : loan(e)
          ? '<b>Alacak Hatırlatması</b>'
          : '<b>Kayıt Hatırlatması</b>',
      escape(entryTitle(e.title)) + ' · ' + money(e.cents),
      personal(e) ? (debt(e) ? 'Kalan Borç · ' : 'Kalan Alacak · ') + money(remaining(e)) : null,
      r.date.split('-').reverse().join('.') + ' · ' + r.time + ' · İstanbul',
    ]
      .filter(Boolean)
      .join('\n');
    return {
      text,
      event,
      when,
      ...(personal(e)
        ? { reply_markup: buttons([[debt(e) ? 'Ödedim' : 'Tahsil Ettim', 'tx:paid:' + e.rev]]) }
        : {}),
    };
  }
  // Bir zaman dilimini kuyruğa alma ve sıradaki zamanı belirleme bölünmez bir işlemdir.
  tick(ts = Date.now()) {
    this.expireReports(ts);
    this.tx(() => {
      const due = this.run('SELECT * FROM events WHERE due<=? ORDER BY due,id LIMIT 32', ts);
      if (!due.length) return;
      const state = this.read();
      const sentSlots = new Set();
      for (const { id, due: when } of due) {
        this.run('DELETE FROM events WHERE id=?', id);
        const [type, key] = id.split(':');
        if (type === 'session') {
          if (!state.prefs.sessions?.includes(key)) continue;
          // Önceki sürümün tam seans saatine kurduğu alarmı rapor saatine taşı.
          const intended = nextReport(key, when - 1, state.prefs.sessionTimes);
          if (intended > ts) {
            this.setEvent(id, intended);
            continue;
          }
          this.setEvent(id, nextReport(key, ts, state.prefs.sessionTimes));
          const market = key.split('-')[0],
            slot = market + ':' + intended;
          if (
            !sentSlots.has(slot) &&
            positions(state.investments).some((t) => t.quantity && t.market === market)
          ) {
            const spec = { session: key, event: id, when: intended };
            if (ts - intended < reportTTL) this.enqueue(spec, ts);
            else this.noteReport(spec, 'expired');
            sentSlots.add(slot);
          }
        } else if (type === 'rule') {
          const r = state.prefs.schedules?.find((r) => r.id === key && r.enabled);
          if (!r) continue;
          const next = nextRun(r, ts);
          if (next != null) this.run('INSERT INTO events VALUES (?,?)', id, next);
          const stamp = now(latestDue(r, when, ts));
          for (const msg of scheduledReport(state, r, stamp)) this.enqueue({ ...msg, event: id }, ts);
        } else if (type === 'cleanup') {
          this.bots.collect(ts);
        } else if (type === 'bill') {
          const b = state.bills.find((b) => b.id === key);
          if (!b) continue;
          this.planBill(b, ts);
          // Yazı burada üretilmez. Gönderirken dönemin son durumuna yeniden bakılır.
          for (const j of dueBills(b, ts, when)) {
            const same =
              "json_extract(data,'$.bill')=? AND json_extract(data,'$.period')=? AND json_extract(data,'$.edit') IS NULL AND status='pending'";
            if (!this.run('SELECT 1 FROM jobs WHERE ' + same, b.id, j.key).length)
              this.enqueue({ bill: b.id, period: j.key, when: j.due, later: !!j.snoozed }, ts);
          }
        } else {
          const e = state.entries.find((e) => e.id === key);
          const alarm = this.reminderMessage(e, id, when);
          if (alarm) this.enqueue(alarm, ts);
        }
      }
    });
  }
  mark(id) {
    if (this.run('SELECT 1 FROM seen WHERE id=?', id).length) return false;
    this.run('INSERT INTO seen VALUES (?)', id);
    return true;
  }
  // Hem cihaz kuyruğunun hem de bot onayının kullandığı tek yazma yolu.
  write(op, mid = 0, directReply = false) {
    if (!this.mark('op:' + op.id)) return;
    const before = this.read(),
      after = apply(before, op);
    if (investmentOps.includes(op.kind)) {
      if (op.kind === 'trade-remove') this.run('DELETE FROM trades WHERE id=?', op.value.id);
      else
        for (const t of after.investments)
          if (t.rev === op.id)
            this.run('INSERT OR REPLACE INTO trades VALUES (?,?)', t.id, JSON.stringify(t));
      return;
    }
    if (['bill', 'bill-remove', 'period'].includes(op.kind)) {
      this.bots.afterWrite(before, after, op);
      const b = after.bills.find((b) => b.id === op.value.id);
      if (b) {
        this.run('INSERT OR REPLACE INTO bills VALUES (?,?)', b.id, JSON.stringify(b));
        this.planBill(b);
      } else {
        this.run('DELETE FROM bills WHERE id=?', op.value.id);
        this.run('DELETE FROM events WHERE id=?', 'bill:' + op.value.id);
      }
      return;
    }
    if (op.kind === 'prefs') {
      this.plan(before.prefs, after.prefs);
      this.put('prefs', after.prefs);
      return;
    }
    if (before.prefs !== after.prefs) this.put('prefs', after.prefs);
    const entry =
      op.kind === 'remove' ? before.entries.find((e) => e.id === op.value.id) : after.entries[0];
    if (op.kind === 'remove') this.run('DELETE FROM entries WHERE id=?', entry.id);
    else this.run('INSERT OR REPLACE INTO entries VALUES (?,?)', entry.id, JSON.stringify(entry));
    const prev = before.entries.find((e) => e.id === entry.id);
    this.planReminders(
      prev,
      op.kind === 'remove' ? null : entry,
      op.history === true && op.kind === 'add',
    );
    if (
      (op.history === true && op.kind === 'add') ||
      (!mid && !directReply && after.prefs.receipt === false)
    )
      return;
    const heading =
      op.kind === 'remove'
        ? 'Kayıt silindi.'
        : op.kind === 'edit'
          ? 'Kayıt güncellendi.'
          : expense(entry)
            ? 'Harcama kaydedildi.'
            : loan(entry)
              ? 'Alacak kaydedildi.'
              : debt(entry)
                ? 'Borç kaydedildi.'
                : 'Gelir kaydedildi.';
    const message = {
      text: summary(after, entry, heading),
      receipt: entry.id,
      edit: mid || this.get('receipt:' + entry.id) || undefined,
    };
    if (op.kind !== 'remove') message.reply_markup = receiptActions(entry);
    else this.del('receipt:' + entry.id);
    this.enqueue(message);
  }
  commit(op) {
    return this.tx(() => this.write(op));
  }
  receive(update, transcript) {
    const m = update.message,
      cb = update.callback_query;
    return this.tx(() => {
      if (!this.mark('tg:' + update.update_id)) return;
      const state = this.read(),
        p = state.prefs;
      const reply = (text) => this.enqueue({ text });
      const draft = this.get('draft');
      const active = draft && Date.now() - draft.at < 86400000 ? draft.entry : null;
      if (cb) {
        if (/^(tx|tc|cat|set):/.test(cb.data)) return transactionButton(this, state, cb, active);
        this.del('txEdit');
        if (/^b(d|e|z|b|add|no):/.test(cb.data)) return this.bots.button(cb);
        const [action, id, value] = String(cb.data || '').split(':');
        const mid = cb.message.message_id;
        if (action === 'pdf') return this.enqueue(detailedRequest(state, '/rapor ' + (id || ''), now()));
        if (action === 'undo' || action === 'remove') {
          const old = state.entries.find((e) => e.id === id);
          if (!old || old.rev !== value) return reply('Kayıt değişti veya daha önce geri alındı.');
          if (action === 'undo')
            return this.enqueue({
              text: escape(old.title) + ' kaydını geri almak istiyor musun?',
              reply_markup: buttons([
                ['Evet, geri al', 'remove:' + id + ':' + value],
                ['Vazgeç', 'keep'],
              ]),
            });
          this.write(operation('remove', old), mid);
          return;
        }
        if (action === 'keep') return this.enqueue({ edit: mid, text: 'Kayıt korundu.' });
        if (!active || active.id !== id) return reply('Bu taslak artık geçerli değil.');
        if (action === 'ok') {
          this.write(operation('add', active, id), mid);
          this.del('draft');
          return;
        }
        if (action === 'cancel') {
          this.del('draft');
          return this.enqueue({ edit: mid, text: 'Taslak silindi.' });
        }
        return;
      }
      const text = cleanText(transcript ?? m?.text).slice(0, 500);
      if (transactionText(this, state, active, text)) return;
      if (m?.voice && !text)
        return reply('Sesini anlayamadım. Yeniden deneyebilir veya harcamanı yazabilirsin.');
      if (/^\/(start|yardim|help)/.test(text)) return reply(help);
      if (/^\/kategoriler/.test(text))
        return reply(
          'Harcama raporu için bir kategori adı yaz.\n\n' +
            Object.values(cats(p))
              .map((v) => escape(v[0]))
              .join(' · '),
        );
      const stamp = now(m?.date ? m.date * 1000 : Date.now());
      const question = fold(text).replace(/^\//, '');
      const portfolio = /^portfoy(?:um)?(?:\s+(.+))?$/.exec(question);
      if (portfolio) {
        const target = (portfolio[1] || 'tum').replace(/\s+/g, '');
        const scopes = {
          tum: 'all',
          hepsi: 'all',
          pdf: 'all',
          bist: 'bist',
          abd: 'us',
          us: 'us',
          altin: 'gold',
          doviz: 'fx',
          binance: 'binance',
          binancetr: 'binancetr',
          kripto: 'crypto',
        };
        if (!Object.hasOwn(scopes, target))
          return reply(
            'Bir piyasa seç. Örneğin /portfoy bist, /portfoy abd, /portfoy altın, /portfoy döviz veya /portfoy kripto yaz.',
          );
        return this.enqueue({ session: scopes[target] });
      }
      if (/^(alacaklar|borclar)(im)?$/.test(question)) {
        const owing = question.startsWith('borc');
        const open = state.entries.filter((e) => (owing ? debt(e) : loan(e)) && remaining(e) > 0);
        if (!open.length) return reply(owing ? 'Açık borcun yok.' : 'Açık alacağın yok.');
        const total = open.reduce((n, e) => n + remaining(e), 0);
        for (let i = 0; i < open.length; i += 20)
          reply(
            (owing ? '<b>Borçlar · ' : '<b>Alacaklar · ') +
              money(total) +
              '</b>\n' +
              open
                .slice(i, i + 20)
                .map((e) => {
                  const next = nextReminder(e, stamp);
                  return (
                    escape(entryTitle(e.title)) +
                    ' · ' +
                    money(remaining(e)) +
                    (next ? '\nHatırlatma · ' + fmtDate(next.date) + ' · ' + next.time : '')
                  );
                })
                .join('\n'),
          );
        return;
      }
      if (/^limit(?:ler|lerim)?(?: (?:bugun|gun|hafta|ay|maas))?$/.test(question)) {
        const period =
          { bugun: 'day', gun: 'day', hafta: 'week', maas: 'payday', ay: 'month' }[
            question.split(' ')[1]
          ] || 'week';
        return this.enqueue(scheduledReport(state, { scope: 'all', period, format: 'brief' }, stamp)[0]);
      }
      const detailed = detailedRequest(state, text, stamp);
      if (detailed) return this.enqueue(detailed);
      if (this.bots.receive(m, text, state, active ? draft : null)) return;
      const q = parseReport(text, p, stamp);
      if (q) {
        for (const message of report(state, q)) this.enqueue(message);
        return;
      }
      const parsed = parseExpense(text, p, stamp);
      if (m?.voice && expense(parsed) && (parsed.title || !active)) {
        let entry;
        try {
          entry = spokenExpense(text, { ...p, siriAuto: true }, stamp);
        } catch (error) {
          if (!(error instanceof SpokenError)) throw error;
          return reply(escape(error.message));
        }
        // Yazılı taslakların onayından bağımsız, tek işlem ve tek yanıt.
        return this.write(operation('add', entry), 0, true);
      }
      if (!parsed.cents)
        return reply(
          'Tutarı anlayamadım. Tek bir tutar yazabilir misin?\n\nMigros 245,50 TL\n\nRapor için kategori adını yazabilirsin.',
        );
      if (!parsed.title && !active)
        return reply('İş yerini veya kategoriyi de ekle. Örneğin “Market 245 TL” yazabilirsin.');
      if (parsed.title.length > 64)
        return reply('Açıklamayı 64 karakteri geçmeyecek şekilde kısaltabilir misin?');
      const e = parsed.title ? parsed : { ...active, cents: parsed.cents };
      // Yeni kimlik, eski taslaktaki Kaydet düğmesinin başka bir tutarı onaylamasını önler.
      draftCard(this, state, { ...e, id: UID() }, !parsed.title && active ? draft.mid : 0);
    });
  }
  next() {
    return this.run("SELECT min(due) AS t FROM jobs WHERE status='pending'")[0].t;
  }
  retry(id) {
    const ts = Date.now();
    this.expireReports(ts);
    return (
      this.run(
        "UPDATE jobs SET status='pending',attempts=0,due=? WHERE status IN ('failed','unknown') AND (? IS NULL OR id=?) RETURNING id",
        ts,
        id ?? null,
        id ?? null,
      ).length > 0
    );
  }
  dismiss(id) {
    this.run("DELETE FROM jobs WHERE id=? AND status IN ('failed','unknown')", id);
  }
  async drain(send, ts = Date.now(), prepareReport) {
    const rows = this.run(
      "SELECT * FROM jobs WHERE status='pending' AND due<=? ORDER BY due,id LIMIT 8",
      ts,
    );
    for (const job of rows) {
      if (!this.run("SELECT 1 FROM jobs WHERE id=? AND status='pending'", job.id).length) continue;
      const spec = JSON.parse(job.data);
      // Portföy işi kendi alarmında çalışır. Aynı turda başka işin ağ bütçesini tüketmez.
      if (spec.session && job !== rows[0]) break;
      let msg = spec.bill ? this.bots.prepare(spec, ts) : spec;
      if (spec.event?.startsWith('item:') && spec.when) {
        const entry = this.read().entries.find((e) => e.id === spec.event.split(':')[1]);
        msg = this.reminderMessage(entry, spec.event, spec.when);
      }
      if (spec.session && spec.when && ts - spec.when >= reportTTL) {
        this.noteReport(spec, 'expired');
        msg = null;
      }
      if (spec.receipt && msg && !msg.edit) msg.edit = this.get('receipt:' + spec.receipt) || undefined;
      if (spec.amount) {
        const current = this.get('billAmount');
        if (
          current?.bill !== spec.amount.bill ||
          current.period !== spec.amount.period ||
          ts - current.at >= 15 * 60000
        )
          msg = null;
      }
      if (!msg) {
        this.run('DELETE FROM jobs WHERE id=?', job.id);
        continue;
      }
      try {
        if (spec.session && prepareReport) {
          msg = spec.summaryOnly ? { text: spec.summaryOnly } : await prepareReport(spec);
          if (msg.quotes) {
            // İlerleme kalıcıdır. Bu bir teslim denemesi değildir.
            this.run(
              "UPDATE jobs SET data=?,due=? WHERE id=? AND status='pending'",
              JSON.stringify({ ...spec, quotes: msg.quotes }),
              Date.now(),
              job.id,
            );
            return;
          }
        }
        const result = await send(msg);
        this.tx(() => {
          this.run('DELETE FROM jobs WHERE id=?', job.id);
          if (spec.receipt && result?.message_id && spec.reply_markup)
            this.put('receipt:' + spec.receipt, result.message_id);
          const draft = spec.draft && this.get('draft');
          if (draft && draft.entry.id === spec.draft && result?.message_id)
            this.put('draft', { ...draft, mid: result.message_id });
          this.bots.delivered(spec, msg, result, ts);
          this.noteReport(spec, spec.summaryOnly ? 'summary' : msg.pdf ? 'sent' : 'empty', Date.now());
          if (!spec.erase) this.put('sent', { at: Date.now(), mid: result?.message_id || null });
        });
      } catch (e) {
        const tries = job.attempts + 1;
        if (spec.session && msg.pdf && (e.code === 400 || e.code === 413 || e.renderFailed)) {
          const summaryOnly =
            msg.caption
              .replace(
                /<i>Eksik fiyatların ayrıntılarını PDF’de bulabilirsin\.<\/i>| Ayrıntılar PDF’de\./g,
                '',
              )
              .trim() + '\n\nPDF gönderilemediği için yalnızca özeti paylaşıyorum.';
          this.run(
            'UPDATE jobs SET data=?,due=? WHERE id=?',
            JSON.stringify({ ...spec, quotes: undefined, summaryOnly }),
            Date.now(),
            job.id,
          );
          return;
        }
        const billJob = spec.bill || spec.erase || spec.hint || spec.amount;
        if (billJob && spec.edit && e.code === 400) {
          this.run('DELETE FROM jobs WHERE id=?', job.id);
          continue;
        }
        if (
          billJob &&
          (tries >= 3 || e.code === 403 || /chat not found|bot was blocked/i.test(e.description || ''))
        ) {
          this.run("UPDATE jobs SET status='failed',attempts=? WHERE id=?", tries, job.id);
          continue;
        }
        if (!billJob && msg.edit && e.code === 400) {
          if (spec.receipt) this.del('receipt:' + spec.receipt);
          delete msg.edit;
          this.run('UPDATE jobs SET data=? WHERE id=?', JSON.stringify(msg), job.id);
        } else if (msg.pdf && (e.code === 400 || e.code === 413)) {
          msg = {
            event: msg.event,
            text: msg.caption + '\nPDF gönderilemedi. Raporu yeniden istemek için /rapor yazabilirsin.',
          };
          this.run('UPDATE jobs SET data=? WHERE id=?', JSON.stringify(msg), job.id);
        } else if (msg.chart && e.code === 400) {
          msg = { text: msg.caption + '\nGrafik hazırlanamadı. Tablo için /tablo yazabilirsin.' };
          this.run('UPDATE jobs SET data=? WHERE id=?', JSON.stringify(msg), job.id);
        } else if (
          !billJob &&
          (e.uncertain || tries >= 6 || (e.code >= 400 && e.code < 500 && e.code !== 429))
        ) {
          this.noteReport(spec, e.uncertain ? 'unknown' : 'failed');
          this.run(
            'UPDATE jobs SET status=?, attempts=? WHERE id=?',
            e.uncertain ? 'unknown' : 'failed',
            tries,
            job.id,
          );
          if (spec.session) break;
          continue;
        }
        const delay = billJob
          ? Math.max(60, e.retryAfter || 0)
          : e.retryAfter || Math.min(300, 2 ** tries);
        const retryAt = (prepareReport ? Date.now() : ts) + Math.ceil(delay * 1000);
        this.run('UPDATE jobs SET attempts=?,due=? WHERE id=?', tries, retryAt, job.id);
        if (e.code === 429) {
          this.run("UPDATE jobs SET due=max(due,?) WHERE status='pending'", retryAt);
          break;
        }
      }
      if (spec.session) break;
    }
  }
}
