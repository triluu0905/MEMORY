import { showDate } from '../ui/date';
import { iconSvg } from '../ui/icon';
import { btnClass } from '../ui/button';
import { pageHead } from '../ui/page-head';
import '../shell/page-entry';
import '../ui/select-menu';
import { ApiError, json, request } from '../lib/api';
import { auth } from '../lib/auth';
import { ask, confirmAction, notice } from '../ui/dialog';
import { fail } from '../lib/fail';
import { esc } from '../lib/text';
import { setLanguage, translateText } from '../lib/i18n';
import { businessWorkspacePath } from '../lib/urls';
import { chemicalsSection } from '../chemicals/business-chemicals';
import { labCatalogSection } from '../chemicals/business-catalog';

type Workspace = { id: string; name: string; role: string; slug?: string | null };
type Overview = {
  id: string;
  name: string;
  slug: string;
  status: string;
  role: 'admin' | 'member';
  workspaces: Workspace[];
  plan: { code: string | null; expiresAt: string | null; active: boolean; warning: string };
};
type Member = { user_id: string; role: string; name: string; email: string };
const main = document.querySelector<HTMLElement>('main')!;
const t = (value: string) => translateText(value);
const roleName = (role: string) =>
  t(
    (
      {
        admin: 'Admin',
        member: 'Thành viên',
        owner: 'Chủ sở hữu',
        editor: 'Có thể sửa',
        viewer: 'Chỉ xem',
      } as Record<string, string>
    )[role] || role,
  );
let flash: { text: string; failed: boolean } | null = null;
const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : String(error));
const slug = location.pathname.replace(/^\/|\/$/g, '');
const date = showDate;
const del = (confirmName?: string): RequestInit => ({
  method: 'DELETE',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(confirmName === undefined ? {} : { confirmName }),
});

async function acceptInvite(token: string): Promise<void> {
  try {
    await request('/org-invitations/accept', json('POST', { token }));
  } catch (error) {
    flash = { text: messageOf(error), failed: true };
  }
  history.replaceState(null, '', `/${slug}`);
}
async function load(): Promise<void> {
  const user = await auth.restore();
  const invite = new URLSearchParams(location.search).get('invite');
  if (!user) {
    location.replace(`login.html?next=${encodeURIComponent(location.pathname + location.search)}`);
    return;
  }
  setLanguage(user.language);
  if (invite) await acceptInvite(invite);
  let org: Overview;
  try {
    org = await request<Overview>(`/orgs/${slug}`);
  } catch (error) {
    main.innerHTML = pageHead(
      t('Không tìm thấy business'),
      t('Địa chỉ không tồn tại hoặc bạn chưa là thành viên.'),
      `<a href="/me">${t('Về workspace cá nhân')}</a>`,
    );
    if (!(error instanceof ApiError)) throw error;
    return;
  }
  if ((org as unknown as { redirectTo?: string }).redirectTo) {
    location.replace(`/${(org as unknown as { redirectTo: string }).redirectTo}`);
    return;
  }
  const admin = org.role === 'admin';
  const [members, invitations, slugRequests] = admin
    ? await Promise.all([
        request<{ members: Member[] }>(`/orgs/${slug}/members`),
        request<{
          invitations: Array<{ id: string; email: string; role: string; expires_at: string }>;
        }>(`/orgs/${slug}/invitations`),
        request<{
          requests: Array<{ id: string; new_slug: string; status: string; reason: string | null }>;
        }>(`/orgs/${slug}/slug-change`),
      ])
    : [null, null, null];
  const openRequest = slugRequests?.requests.find(
    (item) => item.status === 'pending' || item.status === 'approved',
  );
  const planText = org.plan.code
    ? `${esc(org.plan.code)} · ${org.plan.active ? t('còn hạn đến') : t('đã hết hạn')} ${org.plan.expiresAt ? date(org.plan.expiresAt) : ''}`
    : t('Chưa có gói');
  const chem = await chemicalsSection(slug, admin, org.status === 'suspended');
  const catalog = await labCatalogSection(slug, admin, org.status === 'suspended');
  const head = pageHead(
    esc(org.name),
    `/${esc(org.slug)} · ${admin ? t('Bạn là admin') : t('Bạn là thành viên')}${org.status === 'suspended' ? ` · <b class="err">${t('Đang bị tạm khóa, chỉ đọc')}</b>` : ''}${admin ? ` · ${t('Gói')}: ${planText}` : ''}`,
    `<a href="/me">${t('← Workspace cá nhân')}</a>`,
  );
  main.innerHTML = `${head}
    <section><h2>Workspace</h2><ul>${org.workspaces.map((w) => `<li><span><a href="${businessWorkspacePath({ ...w, org_slug: slug })}">${esc(w.name)}</a> <span class="tag">${roleName(w.role)}</span></span>${admin ? `<span><button ${btnClass()} data-rename="${w.id}">${iconSvg('edit', { hidden: true })}${t('Đổi tên')}</button> <button ${btnClass()} data-delete="${w.id}" data-name="${esc(w.name)}" aria-label="${t('Xóa workspace')}">${iconSvg('trash', { hidden: true })}${t('Xóa')}</button></span>` : ''}</li>`).join('') || `<li class="lab-empty">${t('Chưa có workspace nào bạn được truy cập.')}</li>`}</ul>
      ${admin ? `<form id="ws"><input name="name" placeholder="${t('Tên workspace mới')}" required><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${t('Thêm workspace')}</button></form>` : ''}</section>
    ${chem.html}
    ${catalog.html}
    ${
      admin
        ? `<section><h2>${t('Thành viên')}</h2><ul>${members!.members.map((m) => `<li><span><b>${esc(m.name)}</b> · ${esc(m.email)} <span class="tag">${roleName(m.role)}</span></span><span><button ${btnClass()} data-toggle="${m.user_id}" data-role="${m.role}">${m.role === 'admin' ? iconSvg('arrow-down', { hidden: true }) + t('Hạ xuống thành viên') : iconSvg('up', { hidden: true }) + t('Nâng lên admin')}</button> <button ${btnClass()} data-remove="${m.user_id}" aria-label="${t('Xóa thành viên')}">${iconSvg('trash', { hidden: true })}${t('Xóa')}</button></span></li>`).join('')}</ul>
      <h3>${t('Mời')}</h3><form id="invite"><input name="email" type="email" placeholder="email@lab.edu" required><select name="role" data-menu="1" aria-label="${t('Quyền')}"><option value="member">${t('Thành viên')}</option><option value="admin">${t('Admin')}</option></select><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${t('Tạo lời mời')}</button></form><p id="invite-result"></p>
      <ul>${invitations!.invitations.map((i) => `<li><span>${esc(i.email)} <span class="tag">${roleName(i.role)}</span> <small>${t('Hết hạn')} ${date(i.expires_at)}</small></span><button ${btnClass()} data-revoke="${i.id}">${iconSvg('x', { hidden: true })}${t('Thu hồi')}</button></li>`).join('')}</ul></section>
      <section><details ${openRequest ? 'open' : ''}><summary><b>${t('Đổi địa chỉ (slug)')}</b></summary>${openRequest ? `<p>${t('Yêu cầu đang xử lý')}: /${esc(openRequest.new_slug)} (${esc(openRequest.status)})</p>${openRequest.status === 'pending' ? `<button ${btnClass()} data-cancel="${openRequest.id}">${iconSvg('x', { hidden: true })}${t('Hủy yêu cầu')}</button>` : ''}` : `<form id="slug"><input name="slug" placeholder="slug-moi" required><button ${btnClass(['pri'])}>${iconSvg('check', { hidden: true })}${t('Gửi yêu cầu')}</button></form><p id="slug-msg"></p>`}
      <small>${t('Quản trị hệ thống duyệt, sau đó địa chỉ mới áp dụng trong khoảng 1 giờ. Địa chỉ cũ chuyển hướng 30 ngày.')}</small></details></section>`
        : ''
    }`;
  chem.bind(main, load, (text) => notice(main, text, true));
  catalog.bind(main, load);
  if (flash) {
    notice(main, flash.text, flash.failed);
    flash = null;
  }
  const act = (selector: string, handler: (el: HTMLButtonElement) => Promise<unknown>) =>
    document.querySelectorAll<HTMLButtonElement>(selector).forEach(
      (el) =>
        (el.onclick = async () => {
          try {
            if ((await handler(el)) === false) return;
            await load();
          } catch (error) {
            notice(main, messageOf(error), true);
          }
        }),
    );
  const form = (
    selector: string,
    handler: (data: FormData, el: HTMLFormElement) => Promise<unknown>,
  ) =>
    document.querySelector<HTMLFormElement>(selector)?.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        await handler(
          new FormData(event.currentTarget as HTMLFormElement),
          event.currentTarget as HTMLFormElement,
        );
      } catch (error) {
        const out = document.querySelector<HTMLElement>('#slug-msg');
        const text = messageOf(error);
        if (out && event.currentTarget === document.querySelector('#slug')) {
          out.className = 'err';
          out.textContent = text;
        } else notice(main, text, true);
      }
    });
  form('#ws', async (d) => {
    await request(`/orgs/${slug}/workspaces`, json('POST', { name: d.get('name') }));
    await load();
  });
  form('#invite', async (d) => {
    const r = await request<{ token: string }>(
      `/orgs/${slug}/invitations`,
      json('POST', { email: d.get('email'), role: d.get('role') }),
    );
    const link = `${location.origin}/${slug}?invite=${encodeURIComponent(r.token)}`;
    await load();
    document.querySelector<HTMLElement>('#invite-result')!.innerHTML =
      `${t('Đã gửi email. Có thể gửi thêm liên kết này')}: <a href="${esc(link)}">${esc(link)}</a>`;
  });
  form('#slug', async (d) => {
    await request(`/orgs/${slug}/slug-change`, json('POST', { slug: d.get('slug') }));
    await load();
  });
  act('[data-rename]', async (el) => {
    const answer = await ask({
      title: t('Đổi tên workspace'),
      fields: [{ name: 'name', label: t('Tên mới') }],
      submit: t('Lưu'),
      cancel: t('Hủy'),
    });
    if (!answer) return false;
    await request(
      `/orgs/${slug}/workspaces/${el.dataset.rename}`,
      json('PATCH', { name: answer.name }),
    );
  });
  act('[data-delete]', async (el) => {
    const name = el.dataset.name || '';
    const answer = await ask({
      title: t('Xóa workspace'),
      message: t('Không thể hoàn tác. Dữ liệu trong workspace sẽ mất.'),
      confirmText: name,
      confirmLabel: `${t('Nhập đúng tên workspace để xóa')}: ${name}`,
      submit: t('Xóa'),
      cancel: t('Hủy'),
      danger: true,
    });
    if (!answer) return false;
    await request(`/orgs/${slug}/workspaces/${el.dataset.delete}`, del(name));
  });
  act('[data-toggle]', (el) =>
    request(
      `/orgs/${slug}/members/${el.dataset.toggle}`,
      json('PATCH', { role: el.dataset.role === 'admin' ? 'member' : 'admin' }),
    ),
  );
  act('[data-remove]', async (el) => {
    if (
      !(await confirmAction({
        title: t('Xóa thành viên'),
        message: t('Xóa thành viên này khỏi business?'),
        submit: t('Xóa'),
        cancel: t('Hủy'),
        danger: true,
      }))
    )
      return false;
    await request(`/orgs/${slug}/members/${el.dataset.remove}`, del());
  });
  act('[data-revoke]', (el) => request(`/orgs/${slug}/invitations/${el.dataset.revoke}`, del()));
  act('[data-cancel]', (el) => request(`/orgs/${slug}/slug-change/${el.dataset.cancel}`, del()));
}
void load().catch(fail);
