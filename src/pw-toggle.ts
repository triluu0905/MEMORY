import { translateText as tr } from './i18n';
/** Eye button inside a password field: swaps the input type, the icon, and the accessible name. */
export function initPasswordToggle(input: HTMLInputElement): void {
  const button = document.getElementById('tg') as HTMLButtonElement;
  button.addEventListener('click', () => {
    const shown = input.type === 'password';
    input.type = shown ? 'text' : 'password';
    const label = tr(shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    button.setAttribute('aria-pressed', String(shown));
    button.setAttribute('aria-label', label);
    button.title = label;
    button.classList.toggle('on', shown);
  });
}
