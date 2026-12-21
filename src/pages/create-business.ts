import '../shell/page-entry';
import { ApiError, json, request } from '../lib/api';
import { auth } from '../lib/auth';
import { fail } from '../lib/fail';
import { setLanguage, translateText } from '../lib/i18n';

const main = document.querySelector<HTMLElement>('main')!;
const t = (value: string) => translateText(value);
const reasons: Record<string, string> = {
  empty: 'Nhập slug.',
  length: 'Slug dài 3 đến 40 ký tự.',
  format:
    'Chỉ dùng chữ thường, số và dấu gạch ngang, không bắt đầu hoặc kết thúc bằng dấu gạch ngang.',
  reserved: 'Slug này được hệ thống dành riêng.',
  taken: 'Slug đã được dùng.',
};
function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

async function start(): Promise<void> {
  const user = await auth.restore();
  if (!user) {
    location.replace('login.html?next=/create-business.html');
    return;
  }
  setLanguage(user.language);
  main.innerHTML = `<header><a href="/me">${t('← Quay lại')}</a><h1>${t('Tạo business')}</h1><p>${t('Business là một phòng lab có nhiều thành viên và nhiều workspace. Workspace cá nhân của bạn giữ nguyên.')}</p></header>
    <section><form id="f"><input name="name" placeholder="${t('Tên phòng lab')}" maxlength="120" required><input name="slug" placeholder="slug-cua-lab" maxlength="40" required><button>${t('Tạo')}</button></form><p id="hint"></p></section>`;
  const form = document.querySelector<HTMLFormElement>('#f')!;
  const name = form.elements.namedItem('name') as HTMLInputElement,
    slug = form.elements.namedItem('slug') as HTMLInputElement;
  const hint = document.querySelector<HTMLElement>('#hint')!;
  let touched = false,
    timer: number | undefined;
  slug.addEventListener('input', () => {
    touched = true;
    check();
  });
  name.addEventListener('input', () => {
    if (!touched) {
      slug.value = slugify(name.value);
      check();
    }
  });
  function check() {
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      if (!slug.value) {
        hint.textContent = '';
        return;
      }
      const result = await request<{ available: boolean; reason: string | null }>(
        `/slug-check?slug=${encodeURIComponent(slug.value)}`,
      ).catch(() => null);
      if (!result) return;
      hint.className = result.available ? 'ok' : 'err';
      hint.textContent = result.available
        ? t('Slug dùng được.')
        : t(reasons[result.reason || ''] || 'Slug không dùng được.');
    }, 300);
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const created = await request<{ slug: string }>(
        '/orgs',
        json('POST', { name: name.value, slug: slug.value }),
      );
      location.href = `/${created.slug}`;
    } catch (error) {
      hint.className = 'err';
      hint.textContent = error instanceof ApiError ? error.message : String(error);
    }
  });
}
void start().catch(fail);
