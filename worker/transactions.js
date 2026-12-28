import {
  UID,
  operation,
  cats,
  cleanPrefs,
  cleanEntry,
  expense,
  fold,
  parseMoney,
  remaining,
  personal,
  debt,
  now,
  entryTitle,
} from '../web/js/domain.js';
import { buttons, summary, escape, draftView } from './reports.js';

export function receiptActions(e) {
  const tag = (a) => 'tx:' + a + ':' + e.rev;
  const rows = [
    [
      ['Adı Düzenle', tag('name')],
      ['Tutarı Düzenle', tag('amount')],
    ],
  ];
  const other = [['Kaydı Sil', tag('del')]];
  if (expense(e)) other.unshift(['Kategoriyi Düzenle', tag('cats')]);
  rows.push(other);
  if (personal(e) && remaining(e) > 0) rows.push([[debt(e) ? 'Ödedim' : 'Tahsil Ettim', tag('paid')]]);
  return buttons(...rows);
}
function card(db, state, e, edit, heading = '') {
  db.enqueue({ text: summary(state, e, heading), edit, reply_markup: receiptActions(e) });
}
export function draftCard(db, state, e, edit = 0) {
  const entry = cleanEntry(e, state.prefs, e.id);
  if (e.learn) entry.learn = true;
  db.put('draft', { at: Date.now(), entry, mid: edit });
  db.enqueue({ ...draftView(state, entry), edit, draft: entry.id });
}
function options(db, state, e, edit, draft = false, error = '') {
  const list = Object.entries(cats(state.prefs)),
    rows = [],
    rev = e.rev;
  while (list.length)
    rows.push(
      list
        .splice(0, 2)
        .map(([id, c]) => [
          (id === e.category ? '✓ ' : '') + c[0],
          (draft ? 'set:' : 'tc:') + rev + ':' + id,
        ]),
    );
  rows.push([
    ['Yeni Kategori', 'tx:new:' + rev],
    ['Vazgeç', 'tx:back:' + rev],
  ]);
  db.put('txEdit', { rev, mode: 'cats', edit, draft, at: Date.now() });
  db.enqueue({
    edit,
    text:
      escape(entryTitle(e.title)) +
      ' · <b>Kategori Seç</b>\n' +
      (error || 'Bir kategoriye dokun veya adını yaz.'),
    reply_markup: buttons(...rows),
  });
}
function restore(db, state, e, edit, draft) {
  if (draft) draftCard(db, state, e, edit);
  else card(db, state, e, edit);
}
function changeCategory(db, state, e, edit, draft, category) {
  if (!Object.hasOwn(cats(state.prefs), category)) return;
  db.del('txEdit');
  const item = { ...e, category, learn: true };
  if (draft) return draftCard(db, state, item, edit);
  if (expense(e)) db.write(operation('edit', item), edit);
}
function outdated(db, edit) {
  db.enqueue({
    edit,
    text: 'Bu kayıt değişti. Güncel bilgileri Cep Payı’nda görebilirsin.',
    reply_markup: buttons(),
  });
}
export function transactionButton(db, state, cb, active) {
  const edit = cb.message.message_id,
    [kind, a, b] = cb.data.split(':');
  const draft = ['cat', 'set'].includes(kind) || (kind === 'tx' && active?.id === b);
  const rev = kind === 'tx' ? b : a;
  const e = draft ? active : state.entries.find((entry) => entry.rev === rev);
  if (!e || e.rev !== rev) {
    // Daha yeni bir düzenlemeyi aynı karttaki gecikmiş bir dokunuşla kapatma.
    const id = db
      .run("SELECT k FROM kv WHERE k LIKE 'receipt:%' AND v=? LIMIT 1", String(edit))[0]
      ?.k.slice(8);
    const current = id && state.entries.find((x) => x.id === id);
    if (current) return card(db, state, current, edit);
    return outdated(db, edit);
  }
  const previous = db.get('txEdit');
  db.del('txEdit');
  if (kind === 'cat' || (a === 'cats' && expense(e))) return options(db, state, e, edit, draft);
  if (kind === 'set' || kind === 'tc') return changeCategory(db, state, e, edit, draft, b);
  const tag = (act) => 'tx:' + act + ':' + rev,
    back = ['Vazgeç', tag('back')];
  const show = (note, ...rows) =>
    db.enqueue({ edit, text: summary(state, e) + '\n\n' + note, reply_markup: buttons(...rows) });
  if (a === 'back') return restore(db, state, e, edit, draft);
  if (a === 'new' || (!draft && ['amount', 'name'].includes(a))) {
    db.put('txEdit', { rev, mode: a, edit, draft, at: Date.now() });
    const hint = {
      new: 'Yeni kategorinin adını yaz.',
      amount: 'Yeni tutarı yaz. Örneğin 245,50 TL.',
      name: 'Yeni işlem adını yaz. Tutar ve kategori aynı kalacak.',
    };
    return show(hint[a], [back]);
  }
  if (
    a === 'create' &&
    previous?.rev === rev &&
    previous.name &&
    previous.edit === edit &&
    Date.now() - previous.at < 600000
  ) {
    const category = UID(),
      p = state.prefs;
    const op = operation('prefs', { ...p, custom: { ...p.custom, [category]: [previous.name] } });
    try {
      cleanPrefs(op.value, op.id);
    } catch (err) {
      return options(db, state, e, edit, draft, escape(err.message));
    }
    db.write(op);
    return changeCategory(db, db.read(), e, edit, draft, category);
  }
  if (draft) return restore(db, state, e, edit, true);
  // Eski iletilerdeki düğme de kayıt oluşturmaz, güncel kartı gösterir.
  if (a === 'done') return card(db, state, e, edit);
  if (a === 'menu') {
    db.put('txEdit', { rev, mode: 'amount', edit, draft, at: Date.now() });
    return show(
      'Yeni tutarı yazabilir veya bir seçenek belirleyebilirsin.',
      [
        ['Adı Düzenle', tag('name')],
        ['Tutarı Düzenle', tag('amount')],
      ],
      ...(expense(e) ? [[['Kategoriyi Düzenle', tag('cats')]]] : []),
      [['Kaydı Sil', tag('del')], back],
    );
  }
  if (a === 'del') return show('Bu kaydı silmek istiyor musun?', [['Evet, Sil', tag('remove')], back]);
  if (a === 'remove') return db.write(operation('remove', e), edit);
  if (a === 'paid' && personal(e) && remaining(e))
    return show(
      debt(e)
        ? 'Kalan borcun tamamını bugün ödedin mi?'
        : 'Kalan tutarın tamamını bugün tahsil ettin mi?',
      [['Evet', tag('pay')], back],
    );
  if (a === 'pay' && personal(e) && remaining(e) && now().date >= e.date)
    return db.write(
      operation('edit', { ...e, payments: [...e.payments, { date: now().date, cents: remaining(e) }] }),
      edit,
    );
  return card(db, state, e, edit);
}
// Sadece açık bir düzenleme isteğinin kısa cevabını tüket. Yeni bir harcama normal akışa döner.
export function transactionText(db, state, active, text) {
  const prompt = db.get('txEdit');
  if (!prompt) return false;
  const { rev, edit, draft, mode } = prompt;
  db.del('txEdit');
  const e = draft ? active : state.entries.find((e) => e.rev === rev);
  if (!e || e.rev !== rev || Date.now() - prompt.at > 600000) return false;
  if (['vazgec', '/iptal', 'iptal'].includes(fold(text))) {
    restore(db, state, e, edit, draft);
    return true;
  }
  if (!text || text.startsWith('/')) {
    restore(db, state, e, edit, draft);
    return false;
  }
  const retry = (msg) => {
    db.put('txEdit', prompt);
    db.enqueue({
      edit,
      text: summary(state, e) + '\n\n' + msg,
      reply_markup: buttons([['Vazgeç', 'tx:back:' + rev]]),
    });
    return true;
  };
  if (mode === 'name') {
    // Düzenleme açıkken gönderilen başka bir işlem, adın yerine geçmesin.
    if (
      /(?:₺|(?:^|\s)\d+(?:[.,]\d+)*(?:\s*(?:tl|lira))?$|\b(?:lira|tl|kurus|harcadim|odedim|aldim|yatti)\b)/u.test(
        fold(text),
      )
    ) {
      restore(db, state, e, edit, draft);
      return false;
    }
    const title = entryTitle(text);
    if (!title || title.length > 64) return retry('İşlem adı 1 ile 64 karakter arasında olmalı.');
    if (title === e.title) restore(db, state, e, edit, draft);
    else db.write(operation('edit', { ...e, title }), edit);
    return true;
  }
  if (mode === 'amount') {
    const cents = parseMoney(text);
    if (!cents && !/^[₺\d.,\s]+(?:tl|lira)?$/i.test(text)) {
      restore(db, state, e, edit, draft);
      return false;
    }
    if (!cents) return retry('Tutarı kontrol et. Örneğin 125,50 TL.');
    const changed = { ...e, cents };
    try {
      cleanEntry(changed, state.prefs, rev);
    } catch (err) {
      return retry(escape(err.message));
    }
    db.write(operation('edit', changed), edit);
    return true;
  }
  const match = Object.entries(cats(state.prefs)).find(([, v]) => fold(v[0]) === fold(text));
  if (match) {
    changeCategory(db, state, e, edit, draft, match[0]);
    return true;
  }
  if ((/\d/.test(text) && mode !== 'new') || /\s\d+(?:[.,]\d+)?(?:\s*(?:tl|lira))?$/i.test(text)) {
    restore(db, state, e, edit, draft);
    return false;
  }
  if (mode === 'cats') {
    options(
      db,
      state,
      e,
      edit,
      draft,
      'Bu adı bulamadım. Listeden seçebilir veya yeni bir kategori ekleyebilirsin.',
    );
    return true;
  }
  if (mode === 'new') {
    const name = entryTitle(text);
    if (name.length > 20) return retry('Kategori adı en fazla 20 karakter olabilir.');
    db.put('txEdit', { ...prompt, name });
    db.enqueue({
      edit,
      text: '<b>' + escape(name) + '</b> kategorisi oluşturulup bu kayda eklensin mi?',
      reply_markup: buttons([
        ['Oluştur', 'tx:create:' + rev],
        ['Vazgeç', 'tx:back:' + rev],
      ]),
    });
    return true;
  }
  return false;
}
