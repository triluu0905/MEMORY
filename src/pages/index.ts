import '../lib/auth-language';
import { auth } from '../lib/auth';
void auth
  .restore()
  .then((user) => {
    if (!user) return;
    document
      .querySelectorAll<HTMLAnchorElement>('a[href="login.html"],a[href="signup.html"]')
      .forEach((link) => {
        link.href = '/me';
        if (link.textContent?.trim() === 'Đăng nhập' || link.textContent?.trim() === 'Đăng ký')
          link.textContent = 'Vào workspace';
      });
  })
  .catch(() => {});
