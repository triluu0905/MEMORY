import { bindCopy, copyButton } from '../ui/copy-button';
import { DATE_FORMATS, dateFormat, setDateFormat, showDate } from '../ui/date';
import { iconSvg } from '../ui/icon';
import { btnClass } from '../ui/button';
import { pageHead } from '../ui/page-head';
import { selClass } from '../ui/field';
import { tabsBar } from '../ui/tabs';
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
import { labTeams } from '../access/lab-teams';
import { labCatalogSection } from '../chemicals/business-catalog';

type Workspace = { id: string; name: string; role: string; slug?: string | null };
type Overview = {
  id: string;
  name: string;
  slug: string;
  status: string;
  role: 'admin' | 'member';
  dateFormat: string;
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
/** The open tab lives in the address, so a reload or a redraw after saving stays on it. */
function showTab(): void {
  const panes = Array.from(main.querySelectorAll<HTMLElement>('section[data-pane]'));
  const links = Array.from(main.querySelectorAll<HTMLAnchorElement>('.ptab'));
  const wanted = location.hash.slice(1);
  const open = panes.some((pane) => pane.dataset.pane === wanted) ? wanted : 'team';
  panes.forEach((pane) => (pane.hidden = pane.dataset.pane !== open));
  links.forEach((link) => {
    const on = link.hash === `#${open}`;
    link.classList.toggle('on', on);
    link.setAttribute('aria-selected', String(on));
  });
}
addEventListener('hashchange', showTab);
const del = (confirmName?: string): RequestInit => ({
  method: 'DELETE',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(confirmName === undefined ? {} : { confirmName }),
});

function joinError(error: unknown): string {
  return error instanceof ApiError && error.code === 'admin_elsewhere'
    ? t(
        'Bạn đang là admin của lab khác, mà mỗi tài khoản chỉ làm admin một lab. Hãy xin link quyền Thành viên.',
      )
    : messageOf(error);
}
async function acceptInvite(token: string): Promise<void> {
  try {
    await request('/org-invitations/accept', json('POST', { token }));
  } catch (error) {
    flash = { text: joinError(error), failed: true };
  }
  history.replaceState(null, '', `/${slug}`);
}
/** A shared link can reach anyone, so it asks before joining. */
async function acceptShareLink(token: string): Promise<void> {
  try {
    const info = await request<{ name: string; role: string }>(
      '/org-share-links/preview',
      json('POST', { token }),
    );
    const yes = await confirmAction({
      title: t('Tham gia business'),
      message: `${info.name} · ${t('Quyền')}: ${roleName(info.role)}`,
      submit: t('Tham gia'),
      cancel: t('Từ chối'),
    });
    if (yes) await request('/org-share-links/accept', json('POST', { token }));
  } catch (error) {
    flash = { text: joinError(error), failed: true };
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
  const join = new URLSearchParams(location.search).get('join');
  if (join) await acceptShareLink(join);
  let org: Overview;
  try {
    org = await request<Overview>(`/orgs/${slug}`);
  } catch (error) {
    // A failed join lands here too, so say why instead of "not found".
    main.innerHTML = pageHead(
      flash ? t('Chưa tham gia được') : t('Không tìm thấy business'),
      flash ? esc(flash.text) : t('Địa chỉ không tồn tại hoặc bạn chưa là thành viên.'),
      `<a href="/me">${t('Về trang cá nhân')}</a>`,
    );
    if (!(error instanceof ApiError)) throw error;
    return;
  }
  if ((org as unknown as { redirectTo?: string }).redirectTo) {
    location.replace(`/${(org as unknown as { redirectTo: string }).redirectTo}`);
    return;
  }
  setDateFormat(org.dateFormat);
  const admin = org.role === 'admin';
  const [members, invitations, slugRequests, shared] = admin
    ? await Promise.all([
        request<{ members: Member[] }>(`/orgs/${slug}/members`),
        request<{
          invitations: Array<{ id: string; email: string; role: string; expires_at: string }>;
        }>(`/orgs/${slug}/invitations`),
        request<{
          requests: Array<{ id: string; new_slug: string; status: string; reason: string | null }>;
        }>(`/orgs/${slug}/slug-change`),
        request<{ link: { role: string; expires_at: string } | null }>(`/orgs/${slug}/share-link`),
      ])
    : [null, null, null, null];
  const teams = admin ? await labTeams(slug, org.workspaces, members!.members) : null;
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
    `<a href="/me">${t('← Trang cá nhân')}</a>`,
  );
  const tab = (id: string, icon: string, text: string, count?: number) => ({
    href: `#${id}`,
    icon,
    text: t(text),
    count,
    on: false,
  });
  const tabs = tabsBar(t('Các phần của lab'), [
    tab('team', 'i-home', 'Team', org.workspaces.length),
    ...(admin ? [tab('members', 'i-user', 'Thành viên', members!.members.length)] : []),
    tab('chemicals', 'i-flask', 'Hóa chất'),
    tab('catalog', 'i-rows', 'Danh mục'),
    ...(admin ? [tab('address', 'i-gear', 'Cài đặt')] : []),
  ]);
  const pane = (id: string, html: string) => html.replace('<section', `<section data-pane="${id}"`);
  main.innerHTML = `${head}<div class="ptabrow">${tabs}</div>
    <section data-pane="team"><h2>${t('Team')}</h2><ul>${org.workspaces.map((w) => `<li><span><a href="${businessWorkspacePath({ ...w, org_slug: slug })}">${esc(w.name)}</a> <span class="tag">${roleName(w.role)}</span></span>${admin ? `<span><button ${btnClass()} data-rename="${w.id}">${iconSvg('edit', { hidden: true })}${t('Đổi tên')}</button> <button ${btnClass()} data-delete="${w.id}" data-name="${esc(w.name)}" aria-label="${t('Xóa team')}">${iconSvg('trash', { hidden: true })}${t('Xóa')}</button></span>${teams!.rows(w)}` : ''}</li>`).join('') || `<li class="lab-empty">${t('Chưa có team nào bạn được truy cập.')}</li>`}</ul>
      ${admin ? `<form id="ws"><input name="name" placeholder="${t('Tên team mới')}" required><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${t('Thêm team')}</button></form>` : ''}</section>
    ${pane('chemicals', chem.html)}
    ${pane('catalog', catalog.html)}
    ${
      admin
        ? `<section data-pane="members"><h2>${t('Thành viên')}</h2><ul>${members!.members.map((m) => `<li><span><b>${esc(m.name)}</b> · ${esc(m.email)} <span class="tag">${roleName(m.role)}</span>${teams!.teamless(m) ? ` <span class="tag">${t('Chưa vào team nào')}</span>` : ''}</span><span><button ${btnClass()} data-toggle="${m.user_id}" data-role="${m.role}">${m.role === 'admin' ? iconSvg('arrow-down', { hidden: true }) + t('Hạ xuống thành viên') : iconSvg('up', { hidden: true }) + t('Nâng lên admin')}</button> <button ${btnClass()} data-remove="${m.user_id}" aria-label="${t('Xóa thành viên')}">${iconSvg('trash', { hidden: true })}${t('Xóa')}</button></span></li>`).join('')}</ul>
      <h3>${t('Link mời chung')}</h3><p class="hint">${t('Ai có link và đã đăng nhập đều vào được, không cần email. Link hết hạn sau 7 ngày. Tạo link mới sẽ vô hiệu link cũ.')}</p><form id="share"><select ${selClass()} name="role" data-menu="1" aria-label="${t('Quyền')}"><option value="member">${t('Thành viên')}</option><option value="admin" ${shared!.link?.role === 'admin' ? 'selected' : ''}>${t('Admin')}</option></select><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${shared!.link ? t('Tạo link mới') : t('Tạo link')}</button>${shared!.link ? `<button ${btnClass()} type="button" id="share-revoke">${iconSvg('x', { hidden: true })}${t('Thu hồi')}</button>` : ''}</form><p class="hint" id="share-warn" ${shared!.link?.role === 'admin' ? '' : 'hidden'}>${t('Ai có link này đều thành admin: xóa được team và thành viên.')}</p><p id="share-result" role="status">${shared!.link ? `${t('Đang có link, quyền')} ${roleName(shared!.link.role)}, ${t('hết hạn')} ${date(shared!.link.expires_at)}. ${t('Link chỉ hiện lúc tạo, hãy tạo link mới nếu cần sao chép lại.')}` : ''}</p>
      <h3>${t('Mời qua email')}</h3><form id="invite"><input name="email" type="email" placeholder="email@lab.edu" required><select name="role" data-menu="1" aria-label="${t('Quyền')}"><option value="member">${t('Thành viên')}</option><option value="admin">${t('Admin')}</option></select><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${t('Tạo lời mời')}</button></form><p id="invite-result"></p>
      <ul>${invitations!.invitations.map((i) => `<li><span>${esc(i.email)} <span class="tag">${roleName(i.role)}</span> <small>${t('Hết hạn')} ${date(i.expires_at)}</small></span><button ${btnClass()} data-revoke="${i.id}">${iconSvg('x', { hidden: true })}${t('Thu hồi')}</button></li>`).join('')}</ul></section>
      <section data-pane="address"><h2>${t('Cài đặt')}</h2><h3>${t('Định dạng ngày')}</h3><p class="hint">${t('Áp dụng cho mọi thành viên khi mở lab này.')}</p><form id="datefmt"><select ${selClass()} name="dateFormat" data-menu="1" aria-label="${t('Định dạng ngày')}">${DATE_FORMATS.map((f) => `<option value="${f}"${f === dateFormat() ? ' selected' : ''}>${f.toUpperCase()}</option>`).join('')}</select><button ${btnClass(['pri'])}>${iconSvg('check', { hidden: true })}${t('Lưu')}</button></form><h3>${t('Đổi địa chỉ (slug)')}</h3>${openRequest ? `<p>${t('Yêu cầu đang xử lý')}: /${esc(openRequest.new_slug)} (${esc(openRequest.status)})</p>${openRequest.status === 'pending' ? `<button ${btnClass()} data-cancel="${openRequest.id}">${iconSvg('x', { hidden: true })}${t('Hủy yêu cầu')}</button>` : ''}` : `<form id="slug"><input name="slug" placeholder="slug-moi" required><button ${btnClass(['pri'])}>${iconSvg('check', { hidden: true })}${t('Gửi yêu cầu')}</button></form><p id="slug-msg"></p>`}
      <small>${t('Quản trị hệ thống duyệt, sau đó địa chỉ mới áp dụng trong khoảng 1 giờ. Địa chỉ cũ chuyển hướng 30 ngày.')}</small></section>`
        : ''
    }`;
  showTab();
  chem.bind(main, load, (text) => notice(main, text, true));
  catalog.bind(main, load);
  teams?.bind(main, load, (error) => notice(main, messageOf(error), true));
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
  const shareRole = main.querySelector<HTMLSelectElement>('#share select');
  shareRole?.addEventListener('change', () => {
    document.querySelector<HTMLElement>('#share-warn')!.hidden = shareRole.value !== 'admin';
  });
  form('#share', async (d) => {
    const result = await request<{ link: string; expiresInDays: number }>(
      `/orgs/${slug}/share-link`,
      json('POST', { role: d.get('role') }),
    );
    await load();
    const output = document.querySelector<HTMLElement>('#share-result')!;
    output.innerHTML = `<span></span> ${copyButton('share-copy')}`;
    const status = output.querySelector('span')!;
    // The address the admin is using works now; the server's configured one can go stale when the IP changes.
    const url = new URL(result.link);
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const link = local ? result.link : location.origin + url.pathname + url.search;
    const copy = bindCopy(output.querySelector<HTMLButtonElement>('#share-copy')!, link);
    // The browser may refuse the clipboard; the button stays as the second try.
    const ok = await copy();
    status.textContent = `${ok ? t('Đã sao chép link, hết hạn sau') : t('Link mời, hết hạn sau')} ${result.expiresInDays} ${t('ngày')}.`;
  });
  act('#share-revoke', async () => {
    if (
      !(await confirmAction({
        title: t('Thu hồi link mời chung'),
        message: t('Link này sẽ không dùng được nữa. Người đã vào vẫn ở lại.'),
        submit: t('Thu hồi'),
        cancel: t('Hủy'),
        danger: true,
      }))
    )
      return false;
    await request(`/orgs/${slug}/share-link`, { method: 'DELETE' });
  });
  form('#datefmt', async (d) => {
    await request(`/orgs/${slug}`, json('PATCH', { dateFormat: d.get('dateFormat') }));
    await load();
    notice(main, t('Đã lưu định dạng ngày.'), false);
  });
  form('#slug', async (d) => {
    await request(`/orgs/${slug}/slug-change`, json('POST', { slug: d.get('slug') }));
    await load();
  });
  act('[data-rename]', async (el) => {
    const answer = await ask({
      title: t('Đổi tên team'),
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
      title: t('Xóa team'),
      message: t('Không thể hoàn tác. Dữ liệu trong team sẽ mất.'),
      confirmText: name,
      confirmLabel: `${t('Nhập đúng tên team để xóa')}: ${name}`,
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
