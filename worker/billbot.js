import { UID, now, add, money, fold, parseMoney, operation } from '../web/js/domain.js';
import {
  BILL_TYPES,
  installmentTitle,
  isCycle,
  periodOf,
  billSpan,
  openBills,
  billText,
  billState,
  spanText,
  remindText,
  whenText,
  paidWord,
  cycleDays,
  nextLine,
  snoozeOf,
  makeSnooze,
  paidPatch,
  freshTitle,
} from '../web/js/bills.js';
import { partOf } from '../web/js/contract.js';
import { parseReport } from '../web/js/parse.js';
import { parseBill, parseWhen } from '../web/js/billtext.js';
import { localTime } from '../web/js/repeat.js';
import { buttons, escape } from './reports.js';

const minute = 60000,
  day = 1440 * minute,
  lengths = [10, 20, 30, 60, 120, 1440];
const pending = (b, k) => b && isCycle(b, k) && !b.periods[k]?.status;
const price = (p) => (p?.cents ? ' · ' + money(p.cents) : '');
const span = (b, k) => {
  const { start, end } = billSpan(b, k);
  return spanText(start, end);
};
const draftText = (b) =>
  [
    '<b>' + escape(b.title) + '</b>',
    billText(b),
    'İlk dönem · ' + span(b, b.first) + price(b.periods?.[b.first]),
    remindText(b) + ' · ' + b.time,
  ].join('\n');
export function billCard(b, key, ts, menu = false) {
  const id = b.id + ':' + key,
    z = snoozeOf(b, key),
    until = z?.until > ts ? z.until : 0;
  const future = cycleDays(b, key)
    .map((d) => localTime(d, b.time))
    .filter((d) => d > Math.max(until, ts));
  const text = [
    '<b>' + escape(installmentTitle(b, key)) + '</b>',
    span(b, key) + price(periodOf(b, key)),
    billSpan(b, key).original
      ? '<i>Önceki Vade · ' + spanText(billSpan(b, key).original, billSpan(b, key).original) + '</i>'
      : '',
    until ? 'Ertelendi · ' + whenText(until, ts) : '',
    nextLine(future, ts),
    menu ? '\n<i>Süreye dokun veya sohbete “45 dk”, “3 saat” ya da “1 gün” yaz.</i>' : '',
  ]
    .filter(Boolean)
    .join('\n');
  const snooze = (n) => [
    n < 60 ? n + ' dk' : n === 1440 ? 'Yarın' : n / 60 + ' saat',
    'bz:' + id + ':' + n,
  ];
  return {
    text,
    reply_markup: menu
      ? buttons(lengths.slice(0, 3).map(snooze), lengths.slice(3).map(snooze), [['Geri', 'bb:' + id]])
      : buttons([
          [paidWord(b), 'bd:' + id],
          [until ? 'Değiştir' : 'Ertele', 'be:' + id],
        ]),
  };
}

// Hatırlatma, ödeme, süre ipucu ve fotoğraf aynı dönem anahtarıyla izlenir.
export class BillBot {
  constructor(db) {
    this.db = db;
    db.run(
      'CREATE TABLE IF NOT EXISTS bill_msgs (mid INTEGER PRIMARY KEY, bill TEXT, period TEXT, kind TEXT, photo TEXT, at INTEGER)',
    );
    db.run('CREATE INDEX IF NOT EXISTS billcards ON bill_msgs(bill,period,kind)');
    db.run(
      'CREATE TABLE IF NOT EXISTS bill_photos (id TEXT PRIMARY KEY, data BLOB, file_id TEXT, expires INTEGER)',
    );
  }
  one(id) {
    const row = this.db.run('SELECT data FROM bills WHERE id=?', id)[0];
    return row && JSON.parse(row.data);
  }
  media(bills, ts = Date.now()) {
    const photos = new Map();
    for (const b of bills)
      if (b.tgPhoto)
        for (const [k, p] of Object.entries(b.periods)) {
          if (!p.photo || !pending(b, k)) continue;
          const end = billSpan(b, k).end,
            expires = localTime(add(end, Math.max(0, ...b.after) + 2), '00:00');
          if (expires > ts) photos.set(p.photo, expires);
        }
    return photos;
  }
  missing(bills) {
    const ids = this.media(bills);
    for (const row of this.db.run('SELECT id FROM bill_photos')) ids.delete(row.id);
    return [...ids.keys()].slice(0, 12);
  }
  storePhoto({ id, data }) {
    if (!/^[a-z0-9]{24}$/.test(id) || typeof data !== 'string' || data.length > 1400000) return false;
    const expires = this.media(this.db.read().bills).get(id);
    if (!expires) return false;
    let bytes;
    try {
      bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    } catch {
      return false;
    }
    if (
      bytes.length > 1048576 ||
      bytes[0] !== 255 ||
      bytes[1] !== 216 ||
      bytes[2] !== 255 ||
      bytes.at(-2) !== 255 ||
      bytes.at(-1) !== 217
    )
      return false;
    this.db.run("INSERT OR IGNORE INTO bill_photos VALUES (?,?,'',?)", id, bytes.buffer, expires);
    this.collect();
    return true;
  }
  collect(ts = Date.now()) {
    const db = this.db;
    db.run('DELETE FROM bill_photos WHERE expires<=?', ts);
    db.run('DELETE FROM bill_msgs WHERE at<=?', ts - 7 * day);
    const expiry = db.run('SELECT min(expires) AS due FROM bill_photos')[0].due,
      msg = db.run('SELECT min(at) AS due FROM bill_msgs')[0].due;
    db.setEvent(
      'cleanup:bill',
      Math.min(expiry ?? Infinity, msg == null ? Infinity : msg + 7 * day) === Infinity
        ? null
        : Math.min(expiry ?? Infinity, msg == null ? Infinity : msg + 7 * day),
    );
  }
  forget({ mid, kind }) {
    this.db.run('DELETE FROM bill_msgs WHERE mid=?', mid);
    this.db.enqueue({ erase: mid, card: kind === 'r' });
  }
  clear(id, key, kind) {
    const db = this.db;
    for (const row of db.run('SELECT * FROM bill_msgs WHERE bill=? AND period=?', id, key))
      if (!kind || kind === row.kind) this.forget(row);
    if (kind !== 'x')
      db.run(
        "DELETE FROM jobs WHERE json_extract(data,'$.bill')=? AND json_extract(data,'$.period')=?",
        id,
        key,
      );
  }
  afterWrite(before, after, op) {
    const db = this.db,
      id = op.value.id,
      b = after.bills.find((x) => x.id === id),
      key = op.value.key;
    if (key) {
      const prev = before.bills.find((x) => x.id === id)?.periods[key]?.entry;
      const entry = b.periods[key]?.entry;
      if (prev && !entry) db.run('DELETE FROM entries WHERE id=?', prev);
      if (entry && before.entries !== after.entries)
        db.run(
          'INSERT OR REPLACE INTO entries VALUES (?,?)',
          entry,
          JSON.stringify(after.entries.find((e) => e.id === entry)),
        );
    }
    const wanted = this.media(after.bills);
    for (const row of db.run('SELECT id,expires FROM bill_photos')) {
      const exp = wanted.get(row.id);
      if (!exp) db.run('DELETE FROM bill_photos WHERE id=?', row.id);
      else if (row.expires !== exp) db.run('UPDATE bill_photos SET expires=? WHERE id=?', exp, row.id);
    }
    if (!b) db.run("DELETE FROM jobs WHERE json_extract(data,'$.bill')=?", id);
    for (const m of db.run('SELECT * FROM bill_msgs WHERE bill=?', id)) {
      if (key && m.period !== key) continue;
      if (!pending(b, m.period) || b.plan?.muted) this.forget(m);
      else if (m.kind === 'r') {
        if (m.photo && (!b.tgPhoto || m.photo !== b.periods[m.period]?.photo)) this.forget(m);
        else this.edit(m);
      }
    }
    if (key && !pending(b, key)) this.clear(id, key);
    for (const name of ['billMenu', 'billAmount']) {
      const o = db.get(name);
      if (
        o?.bill === id &&
        (!b ||
          (name === 'billMenu' || o.firstFee
            ? !pending(b, o.period) || (o.firstFee && b.plan?.fee?.initialFee !== o.firstFee)
            : b.periods[o.period]?.status !== 'done' || b.periods[o.period]?.cents))
      )
        db.del(name);
    }
    this.collect();
  }
  edit(m, menu = false) {
    this.db.run(
      "DELETE FROM jobs WHERE json_extract(data,'$.bill')=? AND json_extract(data,'$.edit')=?",
      m.bill,
      m.mid,
    );
    this.db.enqueue({ bill: m.bill, period: m.period, edit: m.mid, photo: !!m.photo, menu });
  }
  remember(mid, ref, kind, ts, photo = '') {
    if (Number.isSafeInteger(mid))
      this.db.run(
        'INSERT OR REPLACE INTO bill_msgs VALUES (?,?,?,?,?,?)',
        mid,
        ref.bill,
        ref.period,
        kind,
        photo,
        ts,
      );
  }
  prepare(job, ts) {
    const b = this.one(job.bill),
      key = job.period;
    if (!pending(b, key) || b.plan?.muted) return null;
    if (!job.edit && snoozeOf(b, key)?.until > ts) return null;
    // Bekleme süresinde değişen bir planın eski bildirimini yeniden gönderme.
    if (!job.edit && job.when) {
      if (ts - job.when > (job.later ? day : 30 * minute)) return null;
      if (
        job.later
          ? snoozeOf(b, key)?.until !== job.when
          : !cycleDays(b, key).some((d) => localTime(d, b.time) === job.when)
      )
        return null;
    }
    if (
      job.edit &&
      !this.db.run(
        "SELECT 1 FROM bill_msgs WHERE mid=? AND bill=? AND period=? AND kind='r'",
        job.edit,
        b.id,
        key,
      ).length
    )
      return null;
    const card = billCard(b, key, ts, job.menu);
    if (job.edit) return { ...card, edit: job.edit, captionEdit: job.photo, card: true };
    const photoId = b.tgPhoto && b.periods[key]?.photo;
    const photo =
      photoId && this.db.run('SELECT * FROM bill_photos WHERE id=? AND expires>?', photoId, ts)[0];
    return { ...card, attachment: photo || null };
  }
  delivered(job, msg, result, ts) {
    const mid = result?.message_id,
      db = this.db;
    if (!mid) return;
    if (job.hint) {
      this.remember(mid, job.hint, 'x', ts);
      return;
    }
    if (!job.bill || job.edit) return;
    const b = this.one(job.bill),
      key = job.period;
    const file = result?.photo?.at(-1)?.file_id;
    if (!pending(b, key) || (file && (!b.tgPhoto || b.periods[key]?.photo !== msg.attachment?.id))) {
      db.enqueue({ erase: mid, card: true });
      return;
    }
    if (file && msg.attachment)
      db.run('UPDATE bill_photos SET file_id=? WHERE id=?', file, msg.attachment.id);
    for (const row of db.run(
      'SELECT * FROM bill_msgs WHERE bill=? AND period=? AND mid!=?',
      b.id,
      key,
      mid,
    ))
      this.forget(row);
    this.remember(mid, job, 'r', ts, file ? msg.attachment?.id || '' : '');
    if (msg.text !== billCard(b, key, ts).text) this.edit({ mid, ...job, photo: !!file });
    this.collect(ts);
  }
  snooze(m, b, until, ts) {
    const db = this.db;
    db.del('billMenu');
    this.clear(m.bill, m.period, 'x');
    db.write(
      operation('period', {
        id: b.id,
        key: m.period,
        patch: { snooze: makeSnooze(b, m.period, until, ts) },
      }),
    );
    return 'Ertelendi · ' + whenText(until, ts);
  }
  button(cb, ts = Date.now()) {
    const [action, id, key, delay] = cb.data.split(':'),
      mid = cb.message.message_id,
      db = this.db;
    if (['badd', 'bno'].includes(action)) {
      const b = db.get('billDraft');
      if (!b || b.id !== id || ts - b.at > day) return 'Bu taslak artık geçerli değil.';
      db.del('billDraft');
      if (action === 'bno') {
        db.enqueue({ edit: mid, text: 'Fatura taslağı silindi.' });
        return 'Vazgeçildi';
      }
      db.write(operation('bill', b));
      db.enqueue({ edit: mid, text: 'Fatura eklendi.\n' + draftText(b) });
      return 'Fatura eklendi';
    }
    const b = this.one(id);
    const m = db.run(
      "SELECT * FROM bill_msgs WHERE mid=? AND bill=? AND period=? AND kind='r'",
      mid,
      id,
      key,
    )[0];
    if (!b || !/^20\d\d-\d\d-0[1-5]$/.test(key) || !isCycle(b, key)) return 'Bu fatura artık yok.';
    if (!pending(b, key)) return 'Bu dönem zaten tamamlandı.';
    if (!m) return 'En son hatırlatmayı kullan.';
    if (action === 'bd') {
      if (b.plan && partOf(key) === 'firstFee') {
        if (now(ts).date < b.plan.signed) return 'Ödeme tarihi sözleşme tarihinden önce olamaz.';
        const previous = db.get('billAmount');
        if (previous?.bill === id && previous.period === key && ts - previous.at < 15 * minute)
          return 'Ödediğin tutarı sohbete yaz.';
        const firstFee = b.plan.fee.initialFee;
        db.put('billAmount', { bill: id, period: key, at: ts, firstFee });
        db.enqueue({
          text:
            '<b>' +
            escape(installmentTitle(b, key)) +
            '</b>\nPlanlanan Tutar · ' +
            money(firstFee) +
            '\n\nÖdediğin tutarı yaz. Kısmi ödemede kalan tutarı bu taksitin bakiyesi olarak göstereceğim.\n\n<i>Vazgeçmek için /atla yaz.</i>',
          amount: { bill: id, period: key },
        });
        return 'Ödenen tutarı gir.';
      }
      db.write(operation('period', { id, key, patch: paidPatch('done', now(ts)) }));
      const p = this.one(id).periods[key];
      if (!p.cents) {
        db.put('billAmount', { bill: id, period: key, at: ts });
        db.enqueue({
          text:
            escape(b.title) +
            ' · Ne kadar ödedin?' +
            (b.track
              ? ' Tutarı yazarsan harcamalarına eklerim.'
              : ' Tutarı fatura geçmişine ekleyebilirsin.') +
            '\nAtlamak için /atla yaz.',
          amount: { bill: id, period: key },
        });
      }
      return (b.auto ? 'Çekildi' : 'Ödendi') + (p.entry ? ' · Harcamalara eklendi.' : '');
    }
    if (action === 'bz' && lengths.includes(Number(delay)))
      return this.snooze(m, b, ts + Number(delay) * minute, ts);
    const menu = action === 'be';
    if (menu) db.put('billMenu', { ...m, at: ts });
    else db.del('billMenu');
    this.edit(m, menu);
    return menu ? 'Süreye dokun ya da sohbete yaz.' : '';
  }

  receive(m, text, state, draft, ts = Date.now()) {
    const db = this.db,
      q = fold(text).replace(/^\//, ''),
      send = (text) => db.enqueue({ text });
    if (/^odenecek(ler)?$/.test(q)) {
      const today = now(ts).date,
        list = openBills(state.bills, today);
      if (!list.length) send('Bekleyen ödeme yok.');
      for (let i = 0; i < list.length; i += 16)
        send(
          '<b>Ödenecekler</b>\n' +
            list
              .slice(i, i + 16)
              .map(
                (o) =>
                  '• ' +
                  escape(installmentTitle(o.bill, o.key)) +
                  ' · ' +
                  spanText(o.start, o.end) +
                  price(o) +
                  ' · ' +
                  billState(o, today).text,
              )
              .join('\n'),
        );
      return true;
    }
    const amount = db.get('billAmount');
    if (q === 'atla' && amount) {
      db.del('billAmount');
      send(
        amount.firstFee
          ? 'Ödeme kaydedilmedi. Taksit bekleyen ödemelerde kaldı.'
          : 'Ödeme kaydı korundu. Tutarı daha sonra ekleyebilirsin.',
      );
      return true;
    }
    if (text.startsWith('/')) return false;
    const reply = m?.reply_to_message?.message_id;
    const direct = reply && db.run("SELECT * FROM bill_msgs WHERE mid=? AND kind='r'", reply)[0];
    const menu = db.get('billMenu'),
      invited =
        direct ||
        (!reply &&
          menu &&
          ts - menu.at < 15 * minute &&
          db.run("SELECT * FROM bill_msgs WHERE kind='r' AND mid=?", menu.mid)[0]);
    if (
      amount?.firstFee &&
      (!direct || (direct.bill === amount.bill && direct.period === amount.period))
    ) {
      const cents = parseMoney(text);
      const b = this.one(amount.bill);
      if (
        ts - amount.at >= 15 * minute ||
        !pending(b, amount.period) ||
        b.plan?.fee?.initialFee !== amount.firstFee
      ) {
        db.del('billAmount');
        if (cents) {
          send('Ödeme isteğinin süresi doldu veya taksit değişti. Güncel hatırlatmadan tekrar dene.');
          return true;
        }
      } else if (cents || /^\s*[\d.,]+\s*(?:TL|₺)?\s*$/i.test(text)) {
        if (!cents || cents > amount.firstFee) {
          send(
            'Ödediğin tutar sıfırdan büyük olmalı ve ' + money(amount.firstFee) + ' tutarını aşmamalı.',
          );
          return true;
        }
        const patch = { ...paidPatch('done', now(amount.at)), cents };
        db.write(operation('period', { id: b.id, key: amount.period, patch }));
        db.del('billAmount');
        const rest = amount.firstFee - cents;
        send(
          '<b>' +
            escape(installmentTitle(b, amount.period)) +
            '</b>\n\nÖdenen Tutar · ' +
            money(cents) +
            (rest ? '\nKalan Tutar · ' + money(rest) : '\nTaksitin tamamı ödendi.'),
        );
        return true;
      }
    }
    if (amount && !amount.firstFee && !direct) {
      const b = this.one(amount.bill),
        p = b?.periods[amount.period],
        cents = parseMoney(text);
      db.del('billAmount');
      if (ts - amount.at < 15 * minute && p?.status === 'done' && !p.cents && cents) {
        if (cents >= 1e10) {
          db.put('billAmount', amount);
          send('Tutarı kontrol et.');
          return true;
        }
        db.write(operation('period', { id: b.id, key: amount.period, patch: { cents } }));
        send(
          escape(b.title) +
            ' · ' +
            money(cents) +
            (p.tracked ? ' harcamalarına eklendi.' : ' fatura geçmişine eklendi.'),
        );
        return true;
      }
    }
    const latest =
      !reply &&
      db.run(
        "SELECT * FROM bill_msgs WHERE kind='r' AND at>=? ORDER BY at DESC,mid DESC LIMIT 1",
        ts - 2 * day,
      )[0];
    const target = invited || latest,
      b = target && this.one(target.bill),
      bare = /^\d{1,4}$/.test(text);
    const preferDraft = !invited && bare && draft && (!target || draft.at >= target.at);
    const until = !preferDraft && parseWhen(text, ts, !!invited || (!!target && bare));
    if (until) {
      if (!target || !pending(b, target.period)) {
        send('Ertelenecek bir hatırlatma yok.');
        return true;
      }
      this.remember(m.message_id, target, 'x', ts);
      this.snooze(target, b, until, ts);
      return true;
    }
    if (invited) {
      if (
        !parseMoney(text) &&
        !/\d+\s*(tl|lira|₺)/i.test(text) &&
        !parseReport(text, state.prefs, now(ts)) &&
        (!q.includes(' ') || (q.split(' ').length <= 4 && /\b(dakika|dk|saat|ertele)\b/.test(q)))
      ) {
        this.remember(m.message_id, invited, 'x', ts);
        db.enqueue({
          text: 'Süreyi anlayamadım. “42 dk”, “1 gün 5 saat” veya “21:30” yazabilirsin.',
          hint: invited,
        });
        return true;
      }
      db.del('billMenu');
      if (!direct) this.edit(invited);
    }
    const raw = parseBill(text, now(ts).date);
    if (!raw) return false;
    if (raw.type === 'sinpas') {
      send('Sinpaş YTS için Bütçe bölümünden ilk taksit tarihini ve ödeme planını belirleyebilirsin.');
      return true;
    }
    if (raw.title.length > 64 || raw.interval > 120 || raw.interval < 1) {
      send('Fatura adını ve kaç ayda bir ödeneceğini kontrol et.');
      return true;
    }
    if (fold(raw.title) === fold(BILL_TYPES[raw.type].title))
      raw.title = freshTitle(raw.type, state.bills);
    const id = UID(),
      bill = { ...raw, id, at: ts };
    db.put('billDraft', bill);
    db.enqueue({
      text: '<b>Fatura Taslağı</b>\n' + draftText(bill),
      reply_markup: buttons([
        ['Ekle', 'badd:' + id],
        ['Vazgeç', 'bno:' + id],
      ]),
    });
    return true;
  }
}
