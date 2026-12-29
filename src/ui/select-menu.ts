// Replaces the browser's own dropdown list with the app's menu (context-menu.ts).
// Opt in per select with data-menu. The <select> stays in the page (hidden) as the
// source of truth, so every existing "change" handler keeps working unchanged.
// data-menu="dot": show a colored dot before each option; the dot class comes from
// the option value (sm-dot-<value>).

import { openContextMenu } from './context-menu';

const SELECTOR = 'select[data-menu]:not([data-menu-on])';

function cleanLabel(text: string): string {
  return text.replace(/^[●✓]\s*/, '').trim();
}

function paint(btn: HTMLButtonElement, sel: HTMLSelectElement): void {
  const opt = sel.selectedOptions[0];
  const dot =
    sel.dataset.menu === 'dot' && opt ? '<i class="sm-dot sm-dot-' + opt.value + '"></i>' : '';
  // An option marked translate="no" (a language's own name) keeps its text in the button and the menu.
  const keep = opt?.getAttribute('translate') === 'no' ? ' translate="no"' : '';
  btn.innerHTML = dot + '<span class="sm-txt"' + keep + '></span>';
  (btn.querySelector('.sm-txt') as HTMLElement).textContent = opt
    ? cleanLabel(opt.textContent || '')
    : '';
}

/**
 * `data-options="g|mg"`: a select drawn with only its chosen option gets the others here. Each has its own value,
 * so the language switch changes the label and never what is saved.
 */
function fill(sel: HTMLSelectElement): void {
  const list = sel.dataset.options;
  if (!list) return;
  const value = sel.value;
  sel.replaceChildren(...list.split('|').map((o) => new Option(o, o, false, o === value)));
  delete sel.dataset.options;
}

function open(btn: HTMLButtonElement, sel: HTMLSelectElement): void {
  fill(sel);
  const items = Array.from(sel.options).map((o) => ({
    label: cleanLabel(o.textContent || ''),
    data: { 'sm-val': o.value },
    disabled: o.disabled,
  }));
  const r = btn.getBoundingClientRect();
  openContextMenu(items, r.left, r.bottom + 4, {
    label: sel.getAttribute('aria-label') || undefined,
    opener: btn,
    onClose: () => btn.setAttribute('aria-expanded', 'false'),
  });
  btn.setAttribute('aria-expanded', 'true');
  const menu = document.querySelector<HTMLElement>('.ctxmenu');
  if (!menu) return;
  menu.classList.add('sm-menu');
  menu.style.minWidth = r.width + 'px';
  const left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8));
  menu.style.left = left + 'px';
  const dots = sel.dataset.menu === 'dot';
  menu.querySelectorAll<HTMLButtonElement>('.ctx-item').forEach((b) => {
    const val = b.getAttribute('data-sm-val') || '';
    const on = val === sel.value;
    b.setAttribute('role', 'menuitemradio');
    b.setAttribute('aria-checked', String(on));
    b.classList.toggle('on', on);
    const source = Array.from(sel.options).find((o) => o.value === val);
    if (source?.getAttribute('translate') === 'no') b.setAttribute('translate', 'no');
    if (dots) b.insertAdjacentHTML('afterbegin', '<i class="sm-dot sm-dot-' + val + '"></i>');
    if (on) b.focus();
  });
  menu.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sm-val]');
    if (!b) return;
    const val = b.getAttribute('data-sm-val') || '';
    if (val === sel.value) return;
    sel.value = val;
    paint(btn, sel);
    // Like a native select: some screens listen for "input", others for "change".
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    // The menu closes first; then put focus back, on the new button if the view re-rendered.
    setTimeout(
      () =>
        (document.contains(btn) ? btn : btn.id ? document.getElementById(btn.id) : null)?.focus(),
      0,
    );
  });
}

function enhance(sel: HTMLSelectElement): void {
  sel.dataset.menuOn = '1';
  // A big table draws the button itself (unitSelect in project/cells.ts); only the behaviour is missing.
  const drawn = sel.nextElementSibling;
  if (drawn instanceof HTMLButtonElement && drawn.classList.contains('sm-btn')) {
    drawn.disabled = sel.disabled;
    connect(sel, drawn);
    return;
  }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = (sel.className + ' sm-btn').trim();
  if (sel.id) btn.id = sel.id + 'Btn';
  const label = sel.getAttribute('aria-label');
  if (label) btn.setAttribute('aria-label', label);
  btn.setAttribute('aria-haspopup', 'menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.disabled = sel.disabled;
  paint(btn, sel);
  connect(sel, btn);
  sel.style.display = 'none';
  sel.tabIndex = -1;
  sel.setAttribute('aria-hidden', 'true');
  sel.after(btn);
}

function connect(sel: HTMLSelectElement, btn: HTMLButtonElement): void {
  btn.addEventListener('click', () => open(btn, sel));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open(btn, sel);
    }
  });
  sel.addEventListener('change', () => paint(btn, sel));
  // A screen may swap the options (steps of the chosen sample); the button follows.
  new MutationObserver(() => paint(btn, sel)).observe(sel, { childList: true });
}

function scan(): void {
  document.querySelectorAll<HTMLSelectElement>(SELECTOR).forEach(enhance);
}

if (typeof document !== 'undefined') {
  const start = () => {
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
}
