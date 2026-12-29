import { showDate } from '../ui/date';
import { btnClass } from '../ui/button';
import { pageHead } from '../ui/page-head';
import '../shell/page-entry';
import { ApiError, json, request } from '../lib/api';
import { auth } from '../lib/auth';
import { fail } from '../lib/fail';
import { esc } from '../lib/text';
import { ask, notice } from '../ui/dialog';
import { setLanguage, translateText } from '../lib/i18n';

const main = document.querySelector<HTMLElement>('main')!;
const t = (value: string) => translateText(value);
const date = showDate;
type Req = {
  id: string;
  old_slug: string;
  new_slug: string;
  organization_name: string;
  requested_by: string;
  created_at: string;
};
type Org = {
  id: string;
  name: string;
  slug: string;
  status: string;
  plan_code: string | null;
  plan_expires_at: string | null;
  member_count: number;
  admin_count: number;
};
type FailedMail = {
  id: string;
  recipient: string;
  subject: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  resendable: boolean;
};
let query = '';

async function load(): Promise<void> {
  const user = await auth.restore();
  if (!user) {
    location.replace('login.html?next=/admin.html');
    return;
  }
  setLanguage(user.language);
  const ok = await request('/admin/me').then(
    () => true,
    () => false,
  );
  if (!ok) {
    main.innerHTML = pageHead('404', '', `<a href="/me">${t('Về ứng dụng')}</a>`);
    return;
  }
  const [requests, orgs, audit, failedMail] = await Promise.all([
    request<{ requests: Req[] }>('/admin/slug-requests?status=pending'),
    request<{ organizations: Org[] }>(`/admin/orgs?q=${encodeURIComponent(query)}`),
    request<{
      audit: Array<{
        action: string;
        actor_email: string | null;
        created_at: string;
        detail: unknown;
      }>;
    }>('/admin/audit'),
    request<{ mail: FailedMail[] }>('/admin/mail-failed'),
  ]);
  const head = pageHead(
    t('Quản trị hệ thống'),
    t('Chỉ quản lý business. Không xem hay sửa nội dung workspace.'),
  );
  main.innerHTML = `${head}
    <section><h2>${t('Yêu cầu đổi slug')}</h2><ul>${requests.requests.map((r) => `<li><span><b>${esc(r.organization_name)}</b>: /${esc(r.old_slug)} → /${esc(r.new_slug)}<small>${esc(r.requested_by)} · ${date(r.created_at)}</small></span><span><button ${btnClass()} data-approve="${r.id}">${t('Duyệt')}</button> <button ${btnClass()} data-reject="${r.id}">${t('Từ chối')}</button></span></li>`).join('') || `<li>${t('Không có yêu cầu nào.')}</li>`}</ul></section>
    <section><h2>Business</h2><form id="search"><input name="q" value="${esc(query)}" placeholder="${t('Tìm theo tên hoặc slug')}"><button ${btnClass(['pri'])}>${t('Tìm')}</button></form><ul>${orgs.organizations
      .map(
        (
          o,
        ) => `<li><span><b>${esc(o.name)}</b> /${esc(o.slug)} <span class="tag">${esc(o.status)}</span><small>${o.member_count} ${t('thành viên')}, ${o.admin_count} admin · ${esc(o.plan_code || t('chưa có gói'))} ${date(o.plan_expires_at)}</small></span><span>
      <button ${btnClass()} data-${o.status === 'active' ? 'suspend' : 'unsuspend'}="${o.id}">${o.status === 'active' ? t('Tạm khóa') : t('Mở khóa')}</button> <button ${btnClass()} data-plan="${o.id}">${t('Kích hoạt gói')}</button>${o.admin_count === 0 ? ` <button ${btnClass()} data-reassign="${o.id}">${t('Chỉ định admin')}</button>` : ''}</span></li>`,
      )
      .join('')}</ul></section>
    <section><h2>${t('Mail gửi lỗi')}</h2><ul>${failedMail.mail.map((m) => `<li><span><b>${esc(m.recipient)}</b>: ${esc(m.subject)}<small>${m.attempts} ${t('lần thử')} · ${date(m.created_at)}${m.last_error ? ` · ${esc(m.last_error)}` : ''}${m.resendable ? '' : ` · ${t('Mail có liên kết dùng một lần, người dùng cần yêu cầu lại.')}`}</small></span><span>${m.resendable ? `<button ${btnClass()} data-mail-resend="${m.id}">${t('Gửi lại')}</button> ` : ''}<button ${btnClass()} data-mail-dismiss="${m.id}">${t('Xóa')}</button></span></li>`).join('') || `<li>${t('Không có mail lỗi.')}</li>`}</ul></section>
    <section><h2>${t('Nhật ký')}</h2><ul>${audit.audit
      .slice(0, 20)
      .map(
        (a) =>
          `<li><span>${esc(a.action)} <small>${esc(a.actor_email)} · ${date(a.created_at)}</small></span></li>`,
      )
      .join('')}</ul></section>`;
  const act = (selector: string, handler: (el: HTMLButtonElement) => Promise<unknown>) =>
    document.querySelectorAll<HTMLButtonElement>(selector).forEach(
      (el) =>
        (el.onclick = async () => {
          try {
            if ((await handler(el)) === false) return;
            await load();
          } catch (error) {
            notice(main, error instanceof ApiError ? error.message : String(error), true);
          }
        }),
    );
  act('[data-approve]', (el) =>
    request(`/admin/slug-requests/${el.dataset.approve}/approve`, json('POST', {})),
  );
  act('[data-reject]', async (el) => {
    const a = await ask({
      title: t('Từ chối yêu cầu'),
      fields: [{ name: 'reason', label: t('Lý do từ chối') }],
      submit: t('Từ chối'),
      cancel: t('Hủy'),
      danger: true,
    });
    if (!a) return false;
    await request(
      `/admin/slug-requests/${el.dataset.reject}/reject`,
      json('POST', { reason: a.reason }),
    );
  });
  act('[data-suspend]', async (el) => {
    const a = await ask({
      title: t('Tạm khóa business'),
      fields: [{ name: 'reason', label: t('Lý do tạm khóa') }],
      submit: t('Tạm khóa'),
      cancel: t('Hủy'),
      danger: true,
    });
    if (!a) return false;
    await request(`/admin/orgs/${el.dataset.suspend}/suspend`, json('POST', { reason: a.reason }));
  });
  act('[data-unsuspend]', (el) =>
    request(`/admin/orgs/${el.dataset.unsuspend}/unsuspend`, json('POST', {})),
  );
  act('[data-plan]', async (el) => {
    const a = await ask({
      title: t('Kích hoạt gói'),
      fields: [
        { name: 'planCode', label: t('Mã gói') },
        { name: 'days', label: t('Số ngày'), type: 'number', min: 1 },
      ],
      submit: t('Kích hoạt'),
      cancel: t('Hủy'),
    });
    if (!a) return false;
    const days = Number(a.days);
    if (!a.planCode || !Number.isInteger(days) || days < 1)
      throw new Error(t('Cần mã gói và số ngày lớn hơn 0'));
    await request(
      `/admin/orgs/${el.dataset.plan}/activate-plan`,
      json('POST', { planCode: a.planCode, days }),
    );
  });
  act('[data-reassign]', async (el) => {
    const a = await ask({
      title: t('Chỉ định admin'),
      message: t('Người này phải đã là thành viên của business.'),
      fields: [{ name: 'email', label: 'Email', type: 'email' }],
      submit: t('Chỉ định'),
      cancel: t('Hủy'),
    });
    if (!a) return false;
    await request(
      `/admin/orgs/${el.dataset.reassign}/reassign-admin`,
      json('POST', { email: a.email }),
    );
  });
  act('[data-mail-resend]', (el) =>
    request(`/admin/mail/${el.dataset.mailResend}/resend`, json('POST', {})),
  );
  act('[data-mail-dismiss]', (el) =>
    request(`/admin/mail/${el.dataset.mailDismiss}/dismiss`, json('POST', {})),
  );
  document.querySelector<HTMLFormElement>('#search')!.onsubmit = (event) => {
    event.preventDefault();
    query = String(new FormData(event.currentTarget as HTMLFormElement).get('q') || '');
    void load();
  };
}
void load().catch(fail);
