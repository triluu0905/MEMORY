/*
 * Inline text editor: edit one text value in place, inside the card that shows it.
 * Use it for a single field (a purpose, a note, a name). Use `dialog` for several fields.
 *
 * Styles live in src/styles/components.css (.ie, .ie-ta, .ie-foot, .ie-cnt); buttons use the app's .btn classes.
 * Built for string-template screens that re-render often:
 * - `inlineEditHtml` returns the markup; the screen puts it where the read-only text was.
 * - The draft is kept per `key`, so a re-render does not lose what the user typed.
 * - No element ids: every lookup goes through the nearest `.ie`, so two editors (or an
 *   editor and a dialog) never share a counter or a save button.
 * - Escape presses the cancel button, Ctrl or Cmd with Enter presses the save button.
 *   The screen handles both buttons through its own `data-act` names.
 */
export type InlineEditOptions = {
  /** Identifies the value being edited; the draft is stored under it. */
  key: string;
  /** Saved value, used when there is no draft yet. */
  value: string;
  max: number;
  saveAct: string;
  cancelAct: string;
  /** Id of the visible heading that names the field. */
  labelledBy?: string;
  placeholder?: string;
  rows?: number;
  saveLabel?: string;
  cancelLabel?: string;
  /** Extra attributes for both buttons, for example data-proc="...". */
  attrs?: string;
};

const drafts: Record<string, string> = {};
let bound = false;

function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}

function ensure(): void {
  if (bound) return;
  bound = true;
  document.addEventListener('input', (e) => {
    const ta = e.target as HTMLTextAreaElement;
    if (!ta?.classList?.contains('ie-ta')) return;
    const box = ta.closest('.ie') as HTMLElement | null;
    if (!box) return;
    drafts[box.dataset.ieKey || ''] = ta.value;
    const max = Number(box.dataset.ieMax) || Infinity;
    const over = ta.value.length > max;
    const cnt = box.querySelector('.ie-cnt');
    if (cnt) {
      cnt.textContent = ta.value.length + '/' + max;
      cnt.classList.toggle('bad', over);
    }
    const save = box.querySelector('[data-ie="save"]') as HTMLButtonElement | null;
    if (save) save.disabled = over;
  });
  document.addEventListener(
    'keydown',
    (e) => {
      const ta = e.target as HTMLElement;
      if (!ta?.classList?.contains('ie-ta')) return;
      const box = ta.closest('.ie');
      let btn: HTMLButtonElement | null = null;
      if (e.key === 'Escape') btn = box?.querySelector('[data-ie="cancel"]') ?? null;
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey))
        btn = box?.querySelector('[data-ie="save"]') ?? null;
      if (!btn || btn.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      btn.click();
    },
    true,
  );
}

export function inlineEditHtml(o: InlineEditOptions): string {
  ensure();
  const v = inlineDraft(o.key, o.value);
  const over = v.length > o.max;
  const a = o.attrs ? ' ' + o.attrs : '';
  return (
    '<div class="ie" data-ie-key="' +
    esc(o.key) +
    '" data-ie-max="' +
    o.max +
    '">' +
    '<textarea class="ta ie-ta" rows="' +
    (o.rows ?? 4) +
    '"' +
    (o.labelledBy ? ' aria-labelledby="' + esc(o.labelledBy) + '"' : '') +
    (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') +
    '>' +
    esc(v) +
    '</textarea>' +
    '<div class="ie-foot"><span class="ie-cnt' +
    (over ? ' bad' : '') +
    '" aria-live="polite">' +
    v.length +
    '/' +
    o.max +
    '</span>' +
    '<button type="button" class="btn sm" data-ie="cancel" data-act="' +
    esc(o.cancelAct) +
    '"' +
    a +
    '>' +
    esc(o.cancelLabel ?? 'Hủy') +
    '</button>' +
    '<button type="button" class="btn sm pri" data-ie="save" data-act="' +
    esc(o.saveAct) +
    '"' +
    a +
    (over ? ' disabled' : '') +
    '>' +
    esc(o.saveLabel ?? 'Lưu') +
    '</button>' +
    '</div></div>'
  );
}

/** The draft for `key`, or `fallback` when the user has not typed yet. */
export function inlineDraft(key: string, fallback = ''): string {
  return Object.prototype.hasOwnProperty.call(drafts, key) ? drafts[key] : fallback;
}

/** Drop the draft once the value is saved or the edit is cancelled. */
export function clearInlineDraft(key: string): void {
  delete drafts[key];
}

/** Put the cursor at the end of the editor for `key`, after the screen has rendered it. */
export function focusInlineEdit(key: string): void {
  const box = document.querySelector('.ie[data-ie-key="' + CSS.escape(key) + '"]');
  const ta = box?.querySelector('.ie-ta') as HTMLTextAreaElement | null;
  if (ta) {
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
}
