// Generic context menu (right-click, long-press, or a ⋯ button).
// Items are plain buttons with data-act / data-* attributes, so the page's
// existing click delegate runs the action. This module only builds, places,
// and closes the menu.

export interface MenuItem {
  label?: string;
  icon?: string; // id of an <symbol> in app.html, such as "i-edit"
  act?: string;
  data?: Record<string, string>;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  heading?: string; // non-clickable caption line
  checked?: boolean; // set (true or false) to show a checkbox row
  keepOpen?: boolean; // clicking toggles the checkbox here and leaves the menu open
  selectAll?: boolean; // keepOpen row that ticks every checkbox row
  primary?: boolean; // filled call-to-action row
}

let menu: HTMLElement | null = null;
let onClose: (() => void) | null = null;
let returnFocus: HTMLElement | null = null;

const EDGE = 8;

export function closeContextMenu(restoreFocus = false): void {
  if (!menu) return;
  menu.remove();
  menu = null;
  document.removeEventListener('pointerdown', onOutside, true);
  document.removeEventListener('keydown', onKey, true);
  document.removeEventListener('scroll', onDismiss, true);
  removeEventListener('resize', onDismiss);
  removeEventListener('blur', onDismiss);
  const done = onClose;
  onClose = null;
  if (done) done();
  if (restoreFocus && returnFocus && document.contains(returnFocus)) returnFocus.focus();
  returnFocus = null;
}

export function isContextMenuOpen(): boolean {
  return menu !== null;
}

export function openContextMenu(
  items: MenuItem[],
  x: number,
  y: number,
  options: { label?: string; opener?: HTMLElement | null; onClose?: () => void } = {},
): void {
  closeContextMenu();
  returnFocus = options.opener || null;
  onClose = options.onClose || null;

  const el = document.createElement('div');
  el.className = 'ctxmenu';
  el.setAttribute('role', 'menu');
  if (options.label) el.setAttribute('aria-label', options.label);

  for (const item of items) {
    if (item.separator) {
      const hr = document.createElement('div');
      hr.className = 'ctx-sep';
      hr.setAttribute('role', 'separator');
      el.appendChild(hr);
      continue;
    }
    if (item.heading) {
      const hd = document.createElement('div');
      hd.className = 'ctx-head';
      hd.textContent = item.heading;
      el.appendChild(hd);
      continue;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ctx-item' + (item.danger ? ' danger' : '') + (item.primary ? ' primary' : '');
    if (item.keepOpen) b.dataset.keep = item.selectAll ? 'all' : '1';
    b.setAttribute('role', typeof item.checked === 'boolean' ? 'menuitemcheckbox' : 'menuitem');
    if (typeof item.checked === 'boolean') {
      b.setAttribute('aria-checked', String(item.checked));
      const cb = document.createElement('span');
      cb.className = 'ctx-cb' + (item.checked ? ' on' : '');
      cb.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
      b.appendChild(cb);
    }
    b.tabIndex = -1;
    if (item.act) b.dataset.act = item.act;
    for (const [k, v] of Object.entries(item.data || {})) b.setAttribute('data-' + k, v);
    if (item.disabled) b.disabled = true;
    if (item.icon) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'i');
      const use = document.createElementNS(ns, 'use');
      use.setAttribute('href', '#' + item.icon);
      svg.appendChild(use);
      b.appendChild(svg);
    }
    const span = document.createElement('span');
    span.textContent = item.label || '';
    b.appendChild(span);
    el.appendChild(b);
  }

  // Close after the page's click delegate has handled the item.
  el.addEventListener('click', (e) => {
    const keep = (e.target as HTMLElement).closest<HTMLElement>('.ctx-item[data-keep]');
    if (keep) {
      const boxes = Array.from(el.querySelectorAll<HTMLElement>('.ctx-item[aria-checked]'));
      const flip = (box: HTMLElement, on: boolean) => {
        box.setAttribute('aria-checked', String(on));
        box.querySelector('.ctx-cb')?.classList.toggle('on', on);
      };
      if (keep.dataset.keep === 'all') boxes.forEach((box) => flip(box, true));
      else flip(keep, keep.getAttribute('aria-checked') !== 'true');
      return;
    }
    setTimeout(() => closeContextMenu(), 0);
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  document.body.appendChild(el);
  menu = el;

  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const left = Math.max(EDGE, Math.min(x, innerWidth - w - EDGE));
  const top = Math.max(EDGE, Math.min(y, innerHeight - h - EDGE));
  el.style.left = left + 'px';
  el.style.top = top + 'px';

  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('scroll', onDismiss, true);
  addEventListener('resize', onDismiss);
  addEventListener('blur', onDismiss);

  const first = enabledItems()[0];
  if (first) first.focus();
}

function enabledItems(): HTMLButtonElement[] {
  return menu
    ? Array.from(menu.querySelectorAll<HTMLButtonElement>('.ctx-item:not(:disabled)'))
    : [];
}

function onOutside(e: Event): void {
  if (menu && !menu.contains(e.target as Node)) closeContextMenu();
}

function onDismiss(e?: Event): void {
  // A scroll inside the menu itself must not close it.
  if (e && menu && e.target instanceof Node && menu.contains(e.target)) return;
  closeContextMenu();
}

function onKey(e: KeyboardEvent): void {
  if (!menu) return;
  const list = enabledItems();
  const i = list.indexOf(document.activeElement as HTMLButtonElement);
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeContextMenu(true);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    list[(i + 1) % list.length]?.focus();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    list[(i - 1 + list.length) % list.length]?.focus();
  } else if (e.key === 'Home') {
    e.preventDefault();
    list[0]?.focus();
  } else if (e.key === 'End') {
    e.preventDefault();
    list[list.length - 1]?.focus();
  } else if (e.key === 'Tab') {
    closeContextMenu(true);
  }
}
