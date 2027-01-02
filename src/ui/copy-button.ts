import { translateText as t } from '../lib/i18n';
import { btnClass } from './button';
import { iconSvg } from './icon';

const SHOWN_MS = 2000;
const face = (icon: string, label: string) => iconSvg(icon, { hidden: true }) + label;

export const copyButton = (id: string) =>
  `<button ${btnClass()} type="button" id="${id}">${iconSvg('copy', { hidden: true })}${t('Sao chép')}</button>`;

/** Copies on click and shows "copied" on the button for a moment. The returned function does the same
    without a click; it resolves false when the browser refuses the clipboard. */
export function bindCopy(button: HTMLButtonElement, text: string): () => Promise<boolean> {
  let timer = 0;
  const copy = async () => {
    const ok = await navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    );
    if (!ok) return false;
    button.innerHTML = face('check', t('Đã sao chép'));
    clearTimeout(timer);
    timer = window.setTimeout(() => (button.innerHTML = face('copy', t('Sao chép'))), SHOWN_MS);
    return true;
  };
  button.onclick = () => void copy();
  return copy;
}
