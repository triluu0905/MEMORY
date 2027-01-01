import { translateText } from '../lib/i18n';

/** Cookie notice. The only cookie is the sign-in one (memory_session), which is essential, so the choice is a notice plus "OK". It is kept in localStorage, not in a cookie. */
const KEY = 'memory.cookie-notice';

const seen = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
const remember = (): void => {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* storage may be blocked */
  }
};

const CSS = `
.cookie-banner{position:fixed;left:16px;right:16px;bottom:16px;z-index:80;max-width:560px;margin:0 auto;display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px 16px;background:var(--card,#fff);color:var(--ink,#0E2123);border:1px solid var(--line,#CBCDCF);border-radius:var(--r,11px);box-shadow:var(--sh2,0 12px 32px rgba(11,36,34,.22));font:400 calc(13px*var(--fs,1))/1.5 var(--sans,system-ui,sans-serif)}
.cookie-banner p{flex:1 1 260px;margin:0}
.cookie-banner b{font-weight:600}
.cookie-banner a{color:inherit;text-decoration:underline;font-weight:600;white-space:nowrap}
.cookie-banner button{flex:0 0 auto;padding:7px 16px;border:0;border-radius:8px;background:var(--g700,#2E5C57);color:#fff;font:600 calc(13px*var(--fs,1)) var(--sans,system-ui,sans-serif);cursor:pointer}
.cookie-banner button:hover{background:var(--g800,#1B3F3B)}
.cookie-banner button:focus-visible{outline:2px solid var(--cyan,#1FB5BD);outline-offset:2px}
`;

function mount(): void {
  if (seen() || document.querySelector('.cookie-banner')) return;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const box = document.createElement('div');
  box.className = 'cookie-banner';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', translateText('Thông báo cookie'));
  const text = document.createElement('p');
  text.innerHTML = '<b></b> <span></span> <a href="/privacy.html#cookie"></a>';
  text.querySelector('b')!.textContent = translateText('Chúng tôi dùng cookie.');
  text.querySelector('span')!.textContent = translateText(
    'MEMORY chỉ dùng một cookie cần thiết để giữ đăng nhập. Không có cookie quảng cáo hay theo dõi.',
  );
  text.querySelector('a')!.textContent = translateText('Tìm hiểu thêm');
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.textContent = translateText('Đã hiểu');
  ok.addEventListener('click', () => {
    remember();
    box.remove();
    style.remove();
  });
  box.append(text, ok);
  document.body.appendChild(box);
}

// i18n.ts imports this file, so wait one tick until i18n has finished evaluating.
const start = (): void => {
  setTimeout(mount, 0);
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
