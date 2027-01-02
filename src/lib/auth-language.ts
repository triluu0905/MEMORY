import { installTranslations, language, setLanguage, storedLanguage } from './i18n';

// Public pages have no signed-in user yet, so the choice lives in this browser only.
const button = document.createElement('button');
button.type = 'button';
button.setAttribute('data-no-translate', '');
button.style.cssText =
  'position:fixed;top:12px;right:12px;z-index:50;padding:6px 12px;border-radius:999px;border:1px solid rgba(0,0,0,.2);background:#fff;color:#1f2937;font:600 13px system-ui,sans-serif;cursor:pointer';
const refresh = () => {
  button.textContent = language() === 'en' ? 'VI' : 'EN';
  button.setAttribute(
    'aria-label',
    language() === 'en' ? 'Chuyển sang tiếng Việt' : 'Switch to English',
  );
};
button.addEventListener('click', () => {
  setLanguage(language() === 'en' ? 'vi' : 'en');
  refresh();
});
// Opening a page is not a choice: only the button above stores one.
setLanguage(storedLanguage(), false);
installTranslations();
document.body.appendChild(button);
refresh();
