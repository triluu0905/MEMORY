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

const style = `dialog.md{border:1px solid var(--line,#dde8e4);border-radius:14px;padding:20px;max-width:420px;width:calc(100% - 32px);background:var(--raised,#fff);color:var(--ink,#0e2123);font:calc(15px*var(--fs,1)) system-ui,sans-serif}
dialog.md::backdrop{background:#0e212355}dialog.md h2{margin:0 0 8px;font-size:calc(18px*var(--fs,1))}dialog.md p{margin:0 0 12px;color:var(--muted,#59706b)}
dialog.md label{display:block;margin:10px 0 4px;font-weight:600}dialog.md input{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid var(--line,#c9d8d3);border-radius:8px;background:var(--card,#fff);color:inherit;font:inherit}
dialog.md .row{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}dialog.md .err{color:var(--rose-t,#b3261e);margin:10px 0 0;min-height:1.2em}
dialog.md button{padding:8px 14px;border-radius:8px;border:1px solid var(--line,#c9d8d3);background:var(--card,#fff);color:inherit;font:inherit;cursor:pointer}
dialog.md button.go{background:#1fb5bd;border-color:#1fb5bd;color:#fff}dialog.md button.danger{background:#b3261e;border-color:#b3261e;color:#fff}
@media (max-width:860px){dialog.md input{font-size:16px}}@media (pointer:coarse){dialog.md button,dialog.md input{min-height:44px}}
.notice{padding:10px 14px;border-radius:10px;margin-bottom:16px;background:var(--cyan2,#e8f6f4);color:var(--ink,#0e2123)}.notice.err{background:var(--rose2,#fdecea);color:var(--rose-t,#b3261e)}`;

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
    const title = document.createElement('h2');
    title.textContent = options.title;
    form.append(title);
    if (options.message) {
      const p = document.createElement('p');
      p.textContent = options.message;
      form.append(p);
    }
    for (const field of fields) {
      const label = document.createElement('label');
      label.textContent = field.label;
      const input = document.createElement('input');
      input.name = field.name;
      input.type = field.type ?? 'text';
      input.required = field.required ?? true;
      if (field.placeholder) input.placeholder = field.placeholder;
      if (field.min !== undefined) input.min = String(field.min);
      if (field.value !== undefined) input.value = field.value;
      if (field.maxLength !== undefined) input.maxLength = field.maxLength;
      label.append(input);
      form.append(label);
    }
    const error = document.createElement('p');
    error.className = 'err';
    error.setAttribute('role', 'alert');
    const row = document.createElement('div');
    row.className = 'row';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = options.cancel;
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = options.danger ? 'danger' : 'go';
    ok.textContent = options.submit;
    row.append(cancel, ok);
    form.append(error, row);
    dialog.append(form);
    document.body.append(dialog);
    const finish = (value: Record<string, string> | null) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    cancel.onclick = () => finish(null);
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
    form.querySelector('input')?.focus();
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
