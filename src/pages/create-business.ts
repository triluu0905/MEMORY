import { btnClass } from '../ui/button';
import { pageHead } from '../ui/page-head';
import '../shell/page-entry';
import { ApiError, json, request } from '../lib/api';
import { auth } from '../lib/auth';
import { fail } from '../lib/fail';
import { slugify } from '../lib/text';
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
async function start(): Promise<void> {
  const user = await auth.restore();
  if (!user) {
    location.replace('login.html?next=/create-business.html');
    return;
  }
  setLanguage(user.language);
  const head = pageHead(
    t('Tạo business'),
    t(
      'Business là một phòng lab có nhiều thành viên và một hoặc nhiều team. Dự án cá nhân của bạn giữ nguyên.',
    ),
    `<a href="/me">${t('← Quay lại')}</a>`,
  );
  main.innerHTML = `${head}
    <section><form id="f"><input name="name" placeholder="${t('Tên phòng lab')}" maxlength="120" required><input name="slug" placeholder="slug-cua-lab" maxlength="40" required><button ${btnClass(['pri'])}>${t('Tạo')}</button></form><p id="hint"></p></section>`;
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
