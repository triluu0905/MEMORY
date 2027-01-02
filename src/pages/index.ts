import '../styles/landing.css';
import '../lib/auth-language';
import { auth } from '../lib/auth';
void auth
  .restore()
  .then((user) => {
    if (!user) return;
    document.querySelectorAll('a[href="login.html"]').forEach((link) => link.remove());
    document.querySelectorAll<HTMLAnchorElement>('a[href="signup.html"]').forEach((link) => {
      link.href = '/me';
      link.textContent = link.closest('[data-lang="vi"]') ? 'Vào workspace' : 'Open workspace';
    });
  })
  .catch(() => {});
