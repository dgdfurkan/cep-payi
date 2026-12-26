import { label, money, now, operation, short } from '../web/js/domain.js';
import { spokenExpense } from '../web/js/spoken.js';
export { spokenExpense, SpokenError } from '../web/js/spoken.js';
const unknown = 'uncategorized';

// Yalnız ekleme yapılır. Tekrarlanan ağ istekleri ikinci kayıt ve ikinci bildirim üretmez.
export function addSpoken(db, owner, raw, fingerprint, stamp = Date.now()) {
  return db.tx(() => {
    const prefs = db.get('prefs') || db.read().prefs;
    const entry = spokenExpense(raw, prefs, now(stamp));
    const recent = db.get('siriLast:' + owner);
    if (
      recent &&
      stamp - recent.at < 10000 &&
      recent.fingerprint === fingerprint &&
      db.run('SELECT 1 FROM entries WHERE id=?', recent.id).length
    )
      return 'Bu harcama az önce kaydedildi. İkinci kez eklenmedi.';
    const op = operation('add', entry);
    db.write(op);
    db.put('siriLast:' + owner, { at: stamp, id: op.id, fingerprint });
    return (
      entry.title +
      ' · ' +
      money(entry.cents) +
      '\n' +
      short(entry.date) +
      ' · ' +
      (entry.category === unknown ? 'Kategorisiz' : label(prefs, entry.category)) +
      '\n' +
      (entry.category === unknown
        ? 'Kaydedildi. Kategoriyi Cep Payı’nda seçebilirsin.'
        : 'Harcama kaydedildi.')
    );
  });
}
