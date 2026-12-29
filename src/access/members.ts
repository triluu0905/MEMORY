import { showDate } from '../ui/date';
import { iconSvg } from '../ui/icon';
import { selClass } from '../ui/field';
import { btnClass } from '../ui/button';
import { pageHead } from '../ui/page-head';
import { ApiError, json, request } from '../lib/api';
import { auth } from '../lib/auth';
import { confirmAction, notice } from '../ui/dialog';
import { fail } from '../lib/fail';
import { esc } from '../lib/text';
import { setLanguage, translateText } from '../lib/i18n';
import { personalAppPath, personalMembersPath, workspaceIdFromLocation } from '../lib/urls';

type Workspace = { id: string; role: 'owner' | 'editor' | 'viewer'; name: string; email: string };
type Member = { user_id: string; role: string; joined_at: string; name: string; email: string };
let main: HTMLElement;
let embedded = false;
let workspaceId: string | null = null;
let userId = '';
let workspaces: Workspace[] = [];

const appUrl = (id: string) => personalAppPath(id, userId);
const initials = (name: string) =>
  (
    name
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0])
      .join('') || '?'
  ).slice(0, 2);
function t(value: string) {
  return translateText(value);
}
function roleLabel(role: string) {
  return t(
    ({ owner: 'Chủ sở hữu', editor: 'Có thể sửa', viewer: 'Chỉ xem' } as Record<string, string>)[
      role
    ] || role,
  );
}
/** Standalone page (members.html). Embedded in the workspace shell, use mountMembers instead. */
export async function startMembersPage(): Promise<void> {
  main = document.querySelector<HTMLElement>('main')!;
  embedded = false;
  const user = await auth.restore();
  if (!user) {
    location.replace(`/login.html?next=${encodeURIComponent(location.pathname + location.search)}`);
    return;
  }
  userId = user.id;
  setLanguage(user.language);
  workspaceId = (await workspaceIdFromLocation()).id;
  await load();
}

/** Render the members view inside the workspace shell. The shell already knows the user and workspace. */
export async function mountMembers(host: HTMLElement, id: string, user: string): Promise<void> {
  main = host;
  embedded = true;
  workspaceId = id;
  userId = user;
  await load();
}

async function load(): Promise<void> {
  workspaces = (await request<{ workspaces: Workspace[] }>('/workspaces')).workspaces;
  workspaceId = workspaceId || workspaces[0]?.id || null;
  if (!workspaceId) throw new Error(t('Không tìm thấy workspace'));
  const [membersResult, activitiesResult, invitationsResult, shareResult] = await Promise.all([
    request<{ members: Member[]; role: string }>(`/workspaces/${workspaceId}/members`),
    request<{
      activities: Array<{
        type: string;
        created_at: string;
        name: string | null;
        email: string | null;
      }>;
    }>(`/workspaces/${workspaceId}/activities`),
    request<{
      invitations: Array<{
        id: string;
        email: string;
        role: string;
        expires_at: string;
        last_mail_at: string | null;
        resend_count: number;
      }>;
    }>(`/workspaces/${workspaceId}/invitations`).catch((error) =>
      error instanceof ApiError && error.status === 403
        ? { invitations: [] }
        : Promise.reject(error),
    ),
    request<{ link: { role: string; expires_at: string } | null }>(
      `/workspaces/${workspaceId}/share-link`,
    ).catch((error) =>
      error instanceof ApiError && error.status === 403 ? { link: null } : Promise.reject(error),
    ),
  ]);
  const current = workspaces.find((item) => item.id === workspaceId)!;
  const canManage = membersResult.role === 'owner';
  const solo = membersResult.members.length < 2 && !invitationsResult.invitations.length;
  const head = pageHead(
    t('Thành viên'),
    `${esc(current.name)} · ${t('Quyền của bạn')}: <b>${roleLabel(current.role)}</b>`,
    embedded ? '' : `<a href="${appUrl(workspaceId)}">${t('← Quay lại')}</a>`,
  );
  main.innerHTML = `${embedded ? '<div class="mbr">' : ''}${head}
    ${workspaces.length > 1 ? `<section><h2>${t('Không gian làm việc')}</h2><select id="workspace" ${selClass()} data-menu="1" aria-label="${t('Không gian làm việc')}">${workspaces.map((item) => `<option value="${item.id}" ${item.id === workspaceId ? 'selected' : ''}>${esc(item.name)} (${roleLabel(item.role)})</option>`).join('')}</select></section>` : ''}
    ${canManage ? `<section><h2>${t('Mời thành viên')}</h2><p class="hint">${solo ? t('Bạn đang làm một mình. Nhập email đồng nghiệp để mời cùng làm việc. Họ phải đồng ý trước khi vào workspace.') : t('Nhập email người bạn muốn thêm. Họ sẽ nhận thư mời và phải đồng ý trước khi vào workspace.')}</p><form id="invite"><input name="email" type="email" placeholder="email@lab.edu" required aria-label="Email"><select name="role" data-menu="1" aria-label="${t('Quyền')}"><option value="editor">${t('Có thể sửa')}</option><option value="viewer">${t('Chỉ xem')}</option></select><label class="chk"><input name="notify" type="checkbox" checked><span>${t('Gửi thư thông báo')}</span></label><textarea name="message" maxlength="500" rows="2" placeholder="${t('Lời nhắn (tùy chọn)')}" aria-label="${t('Lời nhắn')}"></textarea><button ${btnClass(['pri'])}>${t('Gửi lời mời')}</button></form><p id="invite-result" role="status"></p></section>` : ''}
    ${canManage ? `<section><h2>${t('Link mời chung')}</h2><p class="hint">${t('Ai có link và đã đăng nhập đều vào được, không cần email. Link hết hạn sau 7 ngày. Tạo link mới sẽ vô hiệu link cũ.')}</p><form id="share"><select name="role" data-menu="1" aria-label="${t('Quyền')}"><option value="viewer" ${shareResult.link?.role !== 'editor' ? 'selected' : ''}>${t('Chỉ xem')}</option><option value="editor" ${shareResult.link?.role === 'editor' ? 'selected' : ''}>${t('Có thể sửa')}</option></select><button ${btnClass(['pri'])}>${shareResult.link ? t('Tạo link mới') : t('Tạo link')}</button>${shareResult.link ? `<button ${btnClass(['pri'])} type="button" id="share-revoke">${t('Thu hồi')}</button>` : ''}</form><p id="share-result" role="status">${shareResult.link ? `${t('Đang có link, quyền')} ${roleLabel(shareResult.link.role)}, ${t('hết hạn')} ${showDate(shareResult.link.expires_at)}. ${t('Link chỉ hiện lúc tạo, hãy tạo link mới nếu cần sao chép lại.')}` : ''}</p></section>` : ''}
    ${solo ? '' : `<section><h2>${t('Đã tham gia')}</h2><ul>${membersResult.members.map((member) => `<li><span class="who"><i class="av">${esc(initials(member.name || member.email))}</i><span><b>${esc(member.name)}</b> · ${esc(member.email)}<small>${t('Tham gia')} ${showDate(member.joined_at)}</small></span></span><span class="row-actions"><span class="tag">${roleLabel(member.role)}</span>${canManage && member.role !== 'owner' ? `<button ${btnClass(['sm', 'icon'])} data-remove="${member.user_id}" title="${t('Xóa thành viên')}" aria-label="${t('Xóa thành viên')}">${iconSvg('trash', { hidden: true })}</button>` : ''}</span></li>`).join('')}</ul></section>`}
    ${canManage && invitationsResult.invitations.length ? `<section><h2>${t('Đang chờ')}</h2><ul>${invitationsResult.invitations.map((invite) => `<li><span class="who"><i class="av">${esc(initials(invite.email))}</i><span>${esc(invite.email)}<small>${invite.last_mail_at ? `${t('Đã gửi thư')} ${showDate(invite.last_mail_at)} · ` : ''}${t('Hết hạn')} ${showDate(invite.expires_at)}</small></span></span><span class="row-actions"><span class="tag">${roleLabel(invite.role)}</span><button ${btnClass()} data-resend="${esc(invite.id)}">${t('Gửi lại')}</button><button ${btnClass()} data-revoke="${esc(invite.id)}">${t('Thu hồi')}</button></span></li>`).join('')}</ul></section>` : ''}
    ${activitiesResult.activities.length ? `<section><h2>${t('Hoạt động gần đây')}</h2><ul>${activitiesResult.activities.map((event) => `<li>${esc(event.name || event.email || t('Một thành viên'))} ${event.type === 'member_joined' ? t('đã tham gia') : event.type === 'member_removed' ? t('đã bị xóa') : t('đã rời đi')} <small>${showDate(event.created_at)}</small></li>`).join('')}</ul></section>` : ''}${embedded ? '</div>' : ''}`;
  main.querySelector<HTMLSelectElement>('#workspace')?.addEventListener('change', (event) => {
    const next = (event.target as HTMLSelectElement).value;
    location.href = embedded
      ? personalAppPath(next, userId) + '/members'
      : personalMembersPath(next, userId);
  });
  const showResult = (
    result: { token: string; expiresInDays: number; mailed: boolean },
    email: string,
  ) => {
    const link = `${location.origin}/me?invite=${encodeURIComponent(result.token)}`;
    const output = main.querySelector<HTMLElement>('#invite-result')!;
    output.innerHTML = `${result.mailed ? `${t('Đã gửi thư mời tới')} ${esc(email)}.` : `${t('Chưa gửi thư.')}`} ${t('Liên kết mời, hết hạn sau')} ${result.expiresInDays} ${t('ngày')}: <button ${btnClass()} id="copy">${t('Sao chép')}</button>`;
    main.querySelector<HTMLButtonElement>('#copy')!.onclick = async () => {
      await navigator.clipboard.writeText(link);
      main.querySelector<HTMLButtonElement>('#copy')!.textContent = t('Đã sao chép');
    };
  };
  main.querySelector<HTMLFormElement>('#invite')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formEl = event.currentTarget as HTMLFormElement,
      form = new FormData(formEl);
    try {
      const result = await request<{ token: string; expiresInDays: number; mailed: boolean }>(
        `/workspaces/${workspaceId}/invitations`,
        json('POST', {
          email: form.get('email'),
          role: form.get('role'),
          notify: form.get('notify') === 'on',
          message: form.get('message'),
        }),
      );
      showResult(result, String(form.get('email')));
      await load();
      showResult(result, String(form.get('email')));
    } catch (error) {
      notice(main, error instanceof ApiError ? error.message : String(error), true);
    }
  });
  main.querySelector<HTMLFormElement>('#share')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const result = await request<{ link: string; expiresInDays: number }>(
        `/workspaces/${workspaceId}/share-link`,
        json('POST', { role: new FormData(event.currentTarget as HTMLFormElement).get('role') }),
      );
      await load();
      const output = main.querySelector<HTMLElement>('#share-result')!;
      output.innerHTML = `${t('Link mời, hết hạn sau')} ${result.expiresInDays} ${t('ngày')}: <button ${btnClass()} id="share-copy">${t('Sao chép')}</button>`;
      const copy = main.querySelector<HTMLButtonElement>('#share-copy')!;
      copy.onclick = async () => {
        await navigator.clipboard.writeText(result.link);
        copy.textContent = t('Đã sao chép');
      };
    } catch (error) {
      notice(main, error instanceof ApiError ? error.message : String(error), true);
    }
  });
  main.querySelector<HTMLButtonElement>('#share-revoke')?.addEventListener('click', async () => {
    if (
      !(await confirmAction({
        title: t('Thu hồi link mời chung'),
        message: t('Link này sẽ không dùng được nữa. Người đã vào vẫn ở lại.'),
        submit: t('Thu hồi'),
        cancel: t('Hủy'),
        danger: true,
      }))
    )
      return;
    try {
      await request(`/workspaces/${workspaceId}/share-link`, { method: 'DELETE' });
      await load();
    } catch (error) {
      notice(main, error instanceof ApiError ? error.message : String(error), true);
    }
  });
  main.querySelectorAll<HTMLButtonElement>('[data-resend]').forEach(
    (button) =>
      (button.onclick = async () => {
        try {
          await request(`/workspaces/${workspaceId}/invitations/${button.dataset.resend}/resend`, {
            method: 'POST',
          });
          await load();
          notice(main, t('Đã gửi lại thư mời.'));
        } catch (error) {
          notice(main, error instanceof ApiError ? error.message : String(error), true);
        }
      }),
  );
  main.querySelectorAll<HTMLButtonElement>('[data-revoke]').forEach(
    (button) =>
      (button.onclick = async () => {
        if (
          !(await confirmAction({
            title: t('Thu hồi lời mời'),
            message: t('Liên kết mời này sẽ không dùng được nữa.'),
            submit: t('Thu hồi'),
            cancel: t('Hủy'),
            danger: true,
          }))
        )
          return;
        try {
          await request(`/workspaces/${workspaceId}/invitations/${button.dataset.revoke}`, {
            method: 'DELETE',
          });
          await load();
        } catch (error) {
          notice(main, error instanceof ApiError ? error.message : String(error), true);
        }
      }),
  );
  main.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach(
    (button) =>
      (button.onclick = async () => {
        if (
          !(await confirmAction({
            title: translateText('Xóa thành viên'),
            message: translateText('Xóa thành viên này khỏi workspace?'),
            submit: translateText('Xóa'),
            cancel: translateText('Hủy'),
            danger: true,
          }))
        )
          return;
        try {
          await request(`/workspaces/${workspaceId}/members/${button.dataset.remove}`, {
            method: 'DELETE',
          });
          await load();
        } catch (error) {
          notice(main, error instanceof ApiError ? error.message : String(error), true);
        }
      }),
  );
}
