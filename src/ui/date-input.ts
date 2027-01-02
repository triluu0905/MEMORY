// The browser's own date field follows the browser's language (MM/DD/YYYY in an English one), so every
// date input is drawn as a text field in the lab's format with a calendar button. The native input stays
// in the page, hidden, as the source of truth: .value is still YYYY-MM-DD and its "input"/"change" fire.

import { dateFormat, showDate } from './date';
import { iconSvg } from './icon';

const SELECTOR = 'input[type="date"]:not([data-date-on])';

/** "5/3/2027" in the lab's order to "2027-03-05"; '' for an empty field, null for a day that does not exist. */
function parseDay(text: string): string | null {
  if (!text.trim()) return '';
  const yearFirst = dateFormat() === 'yyyy-mm-dd';
  const m = (
    yearFirst
      ? /^\s*(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})\s*$/
      : /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/
  ).exec(text);
  if (!m) return null;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [day, month, year] = yearFirst
    ? [c, b, a]
    : dateFormat() === 'mm/dd/yyyy'
      ? [b, a, c]
      : [a, b, c];
  const date = new Date(year, month - 1, day);
  if (date.getDate() !== day || date.getMonth() !== month - 1) return null;
  return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

function enhance(native: HTMLInputElement): void {
  native.dataset.dateOn = '1';
  const box = document.createElement('span');
  const text = document.createElement('input');
  const button = document.createElement('button');
  box.className = 'date-f';
  text.type = 'text';
  text.className = native.className;
  text.placeholder = dateFormat();
  text.inputMode = 'numeric';
  text.autocomplete = 'off';
  text.maxLength = 10;
  text.disabled = button.disabled = native.disabled;
  const label = native.labels?.[0];
  const name = (label?.querySelector('span') || label)?.textContent?.trim();
  if (name) text.setAttribute('aria-label', name);
  button.type = 'button';
  button.setAttribute('aria-label', 'Mở lịch');
  button.innerHTML = iconSvg('calendar');
  native.tabIndex = -1;
  native.setAttribute('aria-hidden', 'true');

  const sync = () => {
    text.value = showDate(native.value);
    text.removeAttribute('aria-invalid');
  };
  const commit = () => {
    const value = parseDay(text.value);
    // A day that cannot be read is not saved; leaving the field puts the saved day back.
    if (value === null) return void text.setAttribute('aria-invalid', 'true');
    if (value === native.value) return sync();
    native.value = value;
    native.dispatchEvent(new Event('input', { bubbles: true }));
    native.dispatchEvent(new Event('change', { bubbles: true }));
  };
  text.addEventListener('change', commit);
  text.addEventListener('blur', sync);
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
  });
  native.addEventListener('change', sync);
  native.addEventListener('focus', () => text.focus());
  button.addEventListener('click', () => {
    if (native.showPicker) native.showPicker();
    else native.click();
  });

  native.before(box);
  box.append(text, button, native);
  sync();
}

function scan(root: ParentNode): void {
  root.querySelectorAll<HTMLInputElement>(SELECTOR).forEach(enhance);
}

new MutationObserver(() => scan(document)).observe(document.body, {
  childList: true,
  subtree: true,
});
scan(document);
