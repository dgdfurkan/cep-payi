// Ortak arayüz parçaları: alt sayfa, işlem menüsü, bildirim, dokunsal geri bildirim.
import { icon } from './icons.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// iOS 18+: gizli "switch" etiketine tıklamak sistem titreşimini tetikler. Android'de vibrate.
let hapticLabel;
export function haptic(kind = 'light') {
  try {
    if (navigator.vibrate) {
      navigator.vibrate(kind === 'success' ? [8, 40, 8] : 8);
      return;
    }
    if (!hapticLabel) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.id = 'haptic-x';
      input.hidden = true;
      hapticLabel = document.createElement('label');
      hapticLabel.htmlFor = 'haptic-x';
      hapticLabel.hidden = true;
      document.body.append(input, hapticLabel);
    }
    hapticLabel.click();
    if (kind === 'success') setTimeout(() => hapticLabel.click(), 90);
  } catch {
    /* desteklenmiyor */
  }
}

// --- Bildirim (toast) ---
let toastTimer;
export function toast(text, action) {
  const el = $('#toast');
  clearTimeout(toastTimer);
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  if (action)
    el.querySelector('button').onclick = () => {
      hide();
      action.run();
    };
  el.classList.add('show');
  const hide = () => el.classList.remove('show');
  toastTimer = setTimeout(hide, action ? 4500 : 2400);
}

// --- Alt sayfa (iOS kart modalı) ---
const stack = [];
export function sheet({
  title = '',
  left = 'Vazgeç',
  right = '',
  rightDisabled = false,
  body = '',
  cls = '',
  onRight,
  onClose,
  onMount,
  full = true,
  nav = true,
}) {
  clearTimeout(toastTimer);
  $('#toast')?.classList.remove('show');
  const root = document.createElement('div');
  root.className = 'sheet-root';
  root.innerHTML = `<div class="sheet-backdrop"></div>
    <section class="sheet ${full ? 'full' : 'auto'} ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="grabber"></div>
      ${
        nav
          ? `<header class="sheet-nav">
        <button type="button" class="nav-btn" data-sheet="close">${esc(left)}</button>
        <h2>${esc(title)}</h2>
        ${right ? `<button type="button" class="nav-btn strong" data-sheet="right" ${rightDisabled ? 'disabled' : ''}>${esc(right)}</button>` : '<span class="nav-btn"></span>'}
      </header>`
          : ''
      }
      <div class="sheet-body">${body}</div>
    </section>`;
  document.body.append(root);
  const el = root.querySelector('.sheet');
  const below = stack.at(-1);
  if (below) below.root.inert = true;
  const api = {
    root,
    el,
    body: root.querySelector('.sheet-body'),
    setRight(disabled) {
      const b = root.querySelector('[data-sheet=right]');
      if (b) b.disabled = disabled;
    },
    close(result) {
      if (api.closed) return;
      api.closed = true;
      if (root.contains(document.activeElement)) document.activeElement.blur();
      root.inert = true;
      root.classList.remove('open');
      root.classList.add('closing');
      stack.splice(stack.indexOf(api), 1);
      if (!stack.length) {
        document.documentElement.classList.remove('sheet-open');
        stopKeyboard();
      } else {
        stack.at(-1).root.inert = false;
        scheduleKeyboard();
      }
      onClose?.(result);
      setTimeout(() => root.remove(), reduced() ? 0 : 320);
    },
  };
  root.querySelector('.sheet-backdrop').onclick = () => api.close();
  root.querySelector('[data-sheet=close]')?.addEventListener('click', () => api.close());
  root.querySelector('[data-sheet=right]')?.addEventListener('click', () => onRight?.(api));
  dragToClose(api);
  stack.push(api);
  if (stack.length === 1) startKeyboard();
  document.documentElement.classList.add('sheet-open');
  onMount?.(api);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!api.closed) root.classList.add('open');
    }),
  );
  return api;
}

// iOS klavye geçişi boyunca birden çok scroll ve resize olayı yollar.
// Boyut sabitlenince yalnızca en üstteki formun kullanılabilir alanını değiştir.
let keyboardTimer, keyboardFrame, focusFrame;
function stopKeyboard() {
  const vv = window.visualViewport;
  clearTimeout(keyboardTimer);
  cancelAnimationFrame(keyboardFrame);
  cancelAnimationFrame(focusFrame);
  vv?.removeEventListener('resize', scheduleKeyboard);
  vv?.removeEventListener('scroll', scheduleKeyboard);
  document.removeEventListener('focusin', scheduleKeyboard);
  document.removeEventListener('focusout', scheduleKeyboard);
}
function startKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  vv.addEventListener('resize', scheduleKeyboard, { passive: true });
  vv.addEventListener('scroll', scheduleKeyboard, { passive: true });
  document.addEventListener('focusin', scheduleKeyboard);
  document.addEventListener('focusout', scheduleKeyboard);
}
function scheduleKeyboard() {
  clearTimeout(keyboardTimer);
  cancelAnimationFrame(keyboardFrame);
  cancelAnimationFrame(focusFrame);
  keyboardTimer = setTimeout(() => {
    keyboardFrame = requestAnimationFrame(fitKeyboard);
  }, 75);
}
function fitKeyboard() {
  const top = stack.at(-1),
    vv = window.visualViewport;
  if (!top || !vv || vv.scale > 1.02) return;
  const { el, body } = top;
  const focused = document.activeElement;
  const editing = el.contains(focused) && focused.matches('input,textarea');
  const inset = editing ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0;
  const size = inset > 65 ? inset + 'px' : '';
  if (el.style.getPropertyValue('--kb') !== size) {
    el.style.setProperty('--kb', size);
    el.classList.toggle('kb', !!size);
  }
  if (!editing) return;
  focusFrame = requestAnimationFrame(() => {
    if (top.closed || top !== stack.at(-1) || focused !== document.activeElement) return;
    const rect = focused.getBoundingClientRect(),
      area = body.getBoundingClientRect();
    const above = rect.top - Math.max(vv.offsetTop, area.top) - 12;
    const below = rect.bottom - Math.min(vv.offsetTop + vv.height, area.bottom) + 12;
    if (below > 0 || above < 0) body.scrollTop += below > 0 ? below : above;
  });
}
export const topSheet = () => stack.at(-1);

// Sayfayı tutamaktan veya başlıktan aşağı sürükleyerek kapatma.
function dragToClose(api) {
  const el = api.el,
    handle =
      el.querySelector('.sheet-nav') || el.querySelector('.cmp-head') || el.querySelector('.grabber'),
    grab = el.querySelector('.grabber');
  let y0 = null,
    dy = 0;
  const down = (e) => {
    if (e.target.closest('button,input,textarea')) return;
    y0 = e.touches[0].clientY;
    dy = 0;
    el.style.transition = 'none';
  };
  const move = (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    el.style.transform = `translateY(${dy}px)`;
  };
  const up = () => {
    if (y0 === null) return;
    el.style.transition = '';
    el.style.transform = '';
    if (dy > 110) api.close();
    y0 = null;
  };
  for (const h of new Set([handle, grab])) {
    h.addEventListener('touchstart', down, { passive: true });
    h.addEventListener('touchmove', move, { passive: true });
    h.addEventListener('touchend', up);
  }
}

// --- İşlem menüsü (iOS action sheet) ---
export function actions(title, list) {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'sheet-root action-root';
    root.innerHTML = `<div class="sheet-backdrop"></div><div class="action-sheet" role="dialog" aria-modal="true">
      <div class="action-group">${title ? `<p class="action-title">${esc(title)}</p>` : ''}
      ${list.map((a, i) => `<button type="button" data-i="${i}" class="${a.danger ? 'danger' : ''}">${esc(a.label)}</button>`).join('')}</div>
      <div class="action-group"><button type="button" data-i="-1" class="strong">Vazgeç</button></div></div>`;
    document.body.append(root);
    const finish = (i) => {
      root.classList.remove('open');
      root.classList.add('closing');
      setTimeout(() => root.remove(), reduced() ? 0 : 300);
      resolve(i >= 0 ? (list[i].value ?? i) : null);
    };
    root.querySelector('.sheet-backdrop').onclick = () => finish(-1);
    root.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        haptic();
        finish(+b.dataset.i);
      };
    });
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
  });
}
export const confirmDanger = async (title, label) =>
  (await actions(title, [{ label, danger: true, value: true }])) === true;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const row = ({ ic, label, value = '', act = '', chev = true, cls = '', data = '' }) =>
  `<button type="button" class="cell ${cls}" ${act ? `data-act="${act}"` : ''} ${data}>${ic ? `<span class="cell-ic">${icon(ic)}</span>` : ''}<span class="cell-label">${label}</span><span class="cell-value">${value}</span>${chev ? icon('chevR', 'chev') : ''}</button>`;

// Tema: <html data-color="yesil" data-theme="light|dark">. "system" telefonun ayarını izler.
let followSystem = null;
export function applyTheme(color = 'yesil', mode = 'light', animate = false) {
  try {
    localStorage.setItem('cep-payi-theme', JSON.stringify({ color, mode }));
  } catch {
    /* özel mod */
  }
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const set = () => {
    const root = document.documentElement;
    root.dataset.color = color;
    root.dataset.theme = mode === 'system' ? (mq.matches ? 'dark' : 'light') : mode;
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg || '#faf8ff');
  };
  if (followSystem) mq.removeEventListener('change', followSystem);
  followSystem = mode === 'system' ? set : null;
  if (followSystem) mq.addEventListener('change', followSystem);
  if (animate && document.startViewTransition && !reduced()) document.startViewTransition(set);
  else set();
}
