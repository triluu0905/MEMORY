import '../styles/landing.css';
import '../lib/auth-language';
import { auth } from '../lib/auth';
import { language, setLanguage } from '../lib/i18n';
import { mountMolecule } from './molecule';

mountMolecule(document.querySelector<HTMLButtonElement>('.molecule button')!);

// Going on to sign up or sign in keeps the language being read: those pages are written in Vietnamese.
document
  .querySelectorAll('a[href="login.html"],a[href="signup.html"]')
  .forEach((link) => link.addEventListener('click', () => setLanguage(language())));
void auth
  .restore()
  .then((user) => {
    if (!user) return;
    document.querySelectorAll('a[href="login.html"]').forEach((link) => link.remove());
    document.querySelectorAll<HTMLAnchorElement>('a[href="signup.html"]').forEach((link) => {
      link.href = '/me';
      link.textContent = link.closest('[data-lang="vi"]') ? 'Vào sổ tay' : 'Open notebook';
    });
  })
  .catch(() => {});

// Each screenshot rises once, as it scrolls into view. It is never hidden first, so it shows even if this does not run.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      target.animate([{ opacity: 0, transform: 'translateY(56px)' }, {}], {
        duration: 800,
        easing: 'cubic-bezier(.2,.7,.2,1)',
      });
    }
  });
  document.querySelectorAll('section:not(.hero) figure').forEach((figure) => seen.observe(figure));
}
