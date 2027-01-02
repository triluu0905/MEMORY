import '../lib/auth-language';
import { language } from '../lib/i18n';
import { keepNext, safeNext } from '../lib/next';
import { auth } from '../lib/auth';
import { initPasswordToggle } from '../lib/pw-toggle';
import { ApiError } from '../lib/api';

keepNext(document.querySelectorAll<HTMLAnchorElement>('a[href="login.html"]'));

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const message = (value: string) => {
  const el = document.getElementById('msg')!;
  el.className = 'msg on err';
  el.textContent = value;
};
const clearMessage = () => {
  const el = document.getElementById('msg')!;
  el.className = 'msg';
  el.textContent = '';
};
const password = field('p');
const validationAttempted = { value: false };
const setFieldError = (id: string, value: string) => {
  const input = field(id);
  const fieldContainer = input.closest('.field')!;
  const error =
    id === 'p'
      ? document.getElementById('ml')!
      : (() => {
          let node = fieldContainer.querySelector<HTMLElement>('.field-error');
          if (!node) {
            node = document.createElement('div');
            node.className = 'mlabel field-error';
            node.id = `error-${id}`;
            node.setAttribute('aria-live', 'polite');
            input.insertAdjacentElement('afterend', node);
          }
          return node;
        })();
  error.textContent = value;
  error.classList.toggle('err-text', Boolean(value));
  if (value) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', error.id);
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
};
const validateFields = () => {
  const email = field('e').value.trim();
  const username = field('un').value.trim().toLowerCase();
  const errors = [
    !email ? 'Nhập email.' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? 'Email không hợp lệ.' : '',
    !password.value
      ? 'Nhập mật khẩu.'
      : password.value.length < 12
        ? 'Mật khẩu cần ít nhất 12 ký tự.'
        : '',
    !username
      ? 'Nhập tên đăng nhập.'
      : !/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)
        ? 'Tên đăng nhập gồm 3 đến 30 ký tự: chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.'
        : '',
  ];
  ['e', 'p', 'un'].forEach((id, index) => setFieldError(id, errors[index]));
  return errors;
};
document.querySelectorAll<HTMLButtonElement>('[data-soc]').forEach((button) => {
  button.disabled = true;
  button.title = 'Chưa hỗ trợ';
});
initPasswordToggle(password);
const bars = document.querySelectorAll<HTMLElement>('.meter i');
password.addEventListener('input', () => {
  const score = Math.min(
    4,
    Number(password.value.length >= 12) +
      Number(/[A-Z]/.test(password.value)) +
      Number(/\d/.test(password.value)) +
      Number(/[^A-Za-z0-9]/.test(password.value)),
  );
  bars.forEach((bar, index) => {
    bar.style.background = index < score ? '#5E9C8F' : '';
  });
  if (validationAttempted.value) setFieldError('p', validateFields()[1]);
});
['e', 'un'].forEach((id) =>
  field(id).addEventListener('input', () => {
    if (validationAttempted.value) validateFields();
  }),
);
document.getElementById('f')!.addEventListener('input', clearMessage);
void auth
  .restore()
  .then((user) => {
    if (user) location.replace(safeNext(new URLSearchParams(location.search).get('next')));
  })
  .catch((error) => message(String(error)));
document.getElementById('f')!.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = field('e').value.trim(),
    username = field('un').value.trim().toLowerCase(),
    pass = password.value;
  validationAttempted.value = true;
  const errors = validateFields();
  if (errors.some(Boolean)) {
    clearMessage();
    field(['e', 'p', 'un'][errors.findIndex(Boolean)]).focus();
    return;
  }
  if (!field('ag').checked) {
    message('Bạn cần đồng ý với Điều khoản và Chính sách bảo mật.');
    return;
  }
  const button = document.querySelector<HTMLButtonElement>('#f button[type="submit"]');
  if (button) button.disabled = true;
  try {
    await auth.register({ name: username, email, username, pass, language: language() });
    location.href = safeNext(new URLSearchParams(location.search).get('next'));
  } catch (error) {
    message(error instanceof ApiError ? error.message : 'Đăng ký thất bại.');
  } finally {
    if (button) button.disabled = false;
  }
});
