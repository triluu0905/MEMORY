import components from '../styles/components.css?inline';
import frame from '../styles/dialog.css?inline';
import { translateText } from '../lib/i18n';
import { btnNames, xClass } from './button';
import { iconSvg } from './icon';
import { iptClass } from './field';
export type Field = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'email';
  required?: boolean;
  placeholder?: string;
  min?: number;
  value?: string;
  maxLength?: number;
};
type Options = {
  title: string;
  message?: string;
  fields?: Field[];
  submit: string;
  cancel: string;
  danger?: boolean;
  /** The exact text the user must type before the action is allowed. */
  confirmText?: string;
  confirmLabel?: string;
};

/* The frame, fields and buttons are the app's own (components.css, dialog.css). Pages outside the workspace do
   not load those sheets, so they are nested under dialog.md here and cannot restyle the page behind. */
const style = `dialog.md{${components}
${frame}}
dialog.md{border:0;padding:0;background:transparent;color:var(--ink);width:min(448px,calc(100% - 25.6px));max-width:none;overflow:visible}
dialog.md::backdrop{background:rgba(var(--shade),.5);-webkit-backdrop-filter:blur(2.4px);backdrop-filter:blur(2.4px)}
dialog.md .dlg{width:100%;transform:none}
dialog.md .db p{margin:0}dialog.md .err:empty{display:none}dialog.md .err{color:var(--rose-t)}
@media (max-width:860px){dialog.md .dlg .ipt,dialog.md input{font-size:16px}}@media (pointer:coarse){dialog.md .dlg :is(.btn,.ipt){min-height:44px}dialog.md .dh .x{width:44px;height:44px}}
.notice{padding:10px 14px;border-radius:10px;margin-bottom:16px;background:var(--cyan2);color:var(--ink)}.notice.err{background:var(--rose2);color:var(--rose-t)}`;

function ensureStyle(): void {
  if (document.getElementById('md-style')) return;
  const el = document.createElement('style');
  el.id = 'md-style';
  el.textContent = style;
  document.head.append(el);
}

/** Open a modal form. Resolves with the typed values, or null when cancelled. Nothing is sent from here. */
export function ask(options: Options): Promise<Record<string, string> | null> {
  ensureStyle();
  const fields: Field[] = [...(options.fields ?? [])];
  if (options.confirmText !== undefined)
    fields.push({ name: '__confirm', label: options.confirmLabel ?? '', required: true });
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'md';
    const form = document.createElement('form');
    form.className = 'dlg';
    // Only fixed markup goes in as HTML; every caller's text is set with textContent below.
    form.innerHTML = `<div class="dh"><h3></h3><button ${xClass()} type="button">${iconSvg('x', { hidden: true })}</button></div><div class="db"></div><div class="df"></div>`;
    const [body, row] = [form.querySelector('.db')!, form.querySelector('.df')!];
    const close = form.querySelector<HTMLButtonElement>('.dh button')!;
    close.setAttribute('aria-label', translateText('Đóng'));
    form.querySelector('h3')!.textContent = options.title;
    if (options.message) {
      const p = document.createElement('p');
      p.textContent = options.message;
      body.append(p);
    }
    for (const field of fields) {
      const label = document.createElement('label');
      label.className = 'fcol';
      label.textContent = field.label;
      label.insertAdjacentHTML('beforeend', `<input ${iptClass()}>`);
      const input = label.querySelector('input')!;
      input.name = field.name;
      input.type = field.type ?? 'text';
      input.required = field.required ?? true;
      if (field.placeholder) input.placeholder = field.placeholder;
      if (field.min !== undefined) input.min = String(field.min);
      if (field.value !== undefined) input.value = field.value;
      if (field.maxLength !== undefined) input.maxLength = field.maxLength;
      body.append(label);
    }
    const error = document.createElement('p');
    error.className = 'err';
    error.setAttribute('role', 'alert');
    body.append(error);
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = btnNames();
    cancel.textContent = options.cancel;
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = btnNames([options.danger ? 'dg' : 'pri']);
    ok.textContent = options.submit;
    row.append(cancel, ok);
    dialog.append(form);
    document.body.append(dialog);
    const finish = (value: Record<string, string> | null) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    close.onclick = cancel.onclick = () => finish(null);
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(null);
    });
    form.onsubmit = (event) => {
      event.preventDefault();
      const values = new FormData(form);
      const data: Record<string, string> = {};
      for (const field of fields) data[field.name] = String(values.get(field.name) ?? '').trim();
      if (options.confirmText !== undefined && data.__confirm !== options.confirmText) {
        error.textContent = options.confirmLabel ?? '';
        return;
      }
      delete data.__confirm;
      finish(data);
    };
    dialog.showModal();
    (form.querySelector('input') ?? cancel).focus();
  });
}

/** Yes or no, with no typed input. */
export async function confirmAction(options: {
  title: string;
  message: string;
  submit: string;
  cancel: string;
  danger?: boolean;
}): Promise<boolean> {
  return (await ask({ ...options, fields: [] })) !== null;
}

/** Show a message at the top of the page. It stays until the next call. */
export function notice(root: HTMLElement, text: string, failed = false): void {
  ensureStyle();
  let el = root.querySelector<HTMLElement>('.notice');
  if (!el) {
    el = document.createElement('div');
    el.setAttribute('role', 'status');
    root.prepend(el);
  }
  el.className = failed ? 'notice err' : 'notice';
  el.textContent = text;
}
