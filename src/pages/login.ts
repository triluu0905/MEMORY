import '../lib/auth-language';
import { keepNext, safeNext } from '../lib/next';
import { auth } from '../lib/auth';
import { initPasswordToggle } from '../lib/pw-toggle';
import { ApiError } from '../lib/api';

keepNext(document.querySelectorAll<HTMLAnchorElement>('a[href="signup.html"]'));

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const message = (value: string) => {
  const el = document.getElementById('msg')!;
  el.className = 'msg on err';
  el.textContent = value;
};
const password = field('p');
initPasswordToggle(password);
document.querySelectorAll<HTMLButtonElement>('[data-soc]').forEach((button) => {
  button.disabled = true;
  button.title = 'Chưa hỗ trợ';
});
document.getElementById('useDemo')?.remove();
document.getElementById('fg')?.setAttribute('href', 'forgot-password.html');
if (new URLSearchParams(location.search).has('reset'))
  message('Mật khẩu đã được đặt lại. Hãy đăng nhập bằng mật khẩu mới.');
if (new URLSearchParams(location.search).has('out')) message('Bạn đã đăng xuất.');
void auth
  .restore()
  .then((user) => {
    if (user) location.replace(safeNext(new URLSearchParams(location.search).get('next')));
  })
  .catch((error) => message(String(error)));
document.getElementById('f')!.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = field('u').value.trim();
  const pass = password.value;
  if (!email || !pass) {
    message('Nhập email hoặc tên đăng nhập và mật khẩu.');
    return;
  }
  const button = document.querySelector<HTMLButtonElement>('#f button[type="submit"]');
  if (button) button.disabled = true;
  try {
    await auth.login(email, pass, field('rm').checked);
    location.href = safeNext(new URLSearchParams(location.search).get('next'));
  } catch (error) {
    message(error instanceof ApiError ? error.message : 'Đăng nhập thất bại.');
  } finally {
    if (button) button.disabled = false;
  }
});
