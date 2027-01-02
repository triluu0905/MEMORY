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
        // A non-breaking space: the same words in Vietnamese, but one person ("Member"), not the list ("Members").
        member: 'Thành viên',
        owner: 'Chủ sở hữu',
        editor: 'Có thể sửa',
        viewer: 'Chỉ xem',
      } as Record<string, string>
    )[role] || role,
  );
const roleOptions = (chosen: string) =>
  ['member', 'admin']
    .map((r) => `<option value="${r}"${r === chosen ? ' selected' : ''}>${roleName(r)}</option>`)
    .join('');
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
  const [members, invitations, slugRequests, shared, me] = admin
    ? await Promise.all([
        request<{ members: Member[] }>(`/orgs/${slug}/members`),
        request<{
          invitations: Array<{ id: string; email: string; role: string; expires_at: string }>;
        }>(`/orgs/${slug}/invitations`),
        request<{
          requests: Array<{ id: string; new_slug: string; status: string; reason: string | null }>;
        }>(`/orgs/${slug}/slug-change`),
        request<{ link: { role: string; expires_at: string } | null }>(`/orgs/${slug}/share-link`),
        request<{ user: { id: string } }>('/me'),
      ])
    : [null, null, null, null, null];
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
    <section data-pane="team"><h2>${t('Team')}</h2><ul class="team-list">${
      org.workspaces
        .map((w) => {
          const row = teams?.row(w);
          const link = `<a href="${businessWorkspacePath({ ...w, org_slug: slug })}">${esc(w.name)}</a>`;
          // A lab admin can edit every team, so the access tag only tells a plain member something.
          if (!row)
            return `<li class="team"><div class="team-head">${link}<span class="tag">${roleName(w.role)}</span></div></li>`;
          return `<li class="team"><div class="team-head">${row.toggle}${link}${row.count}<button type="button" ${btnClass(['sm', 'icon'])} data-rename="${w.id}" aria-label="${t('Đổi tên team')}" title="${t('Đổi tên team')}">${iconSvg('edit', { hidden: true })}</button><button type="button" ${btnClass(['sm', 'icon', 'dg'])} data-delete="${w.id}" data-name="${esc(w.name)}" aria-label="${t('Xóa team')}" title="${t('Xóa team')}">${iconSvg('trash', { hidden: true })}</button></div>${row.panel}</li>`;
        })
        .join('') || `<li class="lab-empty">${t('Chưa có team nào bạn được truy cập.')}</li>`
    }</ul>
      ${admin ? `<form id="ws"><input name="name" placeholder="${t('Tên team mới')}" aria-label="${t('Tên team mới')}" required><button ${btnClass(['pri'])}>${iconSvg('plus', { hidden: true })}${t('Thêm team')}</button></form><p class="hint">${t('Admin lab vào được mọi team nên không có trong danh sách này.')}</p>` : ''}</section>
    ${pane('chemicals', chem.html)}
    ${pane('catalog', catalog.html)}
    ${
      admin
        ? `<section data-pane="members"><h2>${t('Thành viên')}</h2><ul class="mems">${[
            ...members!.members,
          ]
            .sort(
              (a, b) =>
                Number(b.role === 'admin') - Number(a.role === 'admin') ||
                a.name.localeCompare(b.name),
            )
            .map(
              (m) =>
                `<li><span class="who"><b>${esc(m.name)}</b><span>${esc(m.email)}</span>${teams!.teamless(m) ? `<span class="tag">${t('Chưa vào team nào')}</span>` : ''}</span><select ${selClass()} data-member="${m.user_id}" data-name="${esc(m.name)} · ${esc(m.email)}" data-was="${m.role}" data-menu="1" aria-label="${t('Quyền')}">${roleOptions(m.role)}</select><button type="button" ${btnClass(['sm', 'icon', 'dg'])} data-remove="${m.user_id}" data-name="${esc(m.name)} · ${esc(m.email)}" aria-label="${t('Xóa thành viên')}" title="${t('Xóa thành viên')}">${iconSvg('trash', { hidden: true })}</button></li>`,
            )
            .join('')}</ul>
      <h3>${t('Mời')}</h3><form id="invite"><input name="email" type="email" placeholder="email@lab.edu" aria-label="Email" required><select ${selClass()} name="role" data-menu="1" aria-label="${t('Quyền')}">${roleOptions('member')}</select><button ${btnClass()}>${iconSvg('plus', { hidden: true })}${t('Tạo lời mời')}</button></form><p id="invite-result"></p>
      <form id="share"><b>${t('Link mời chung')}</b><select ${selClass()} name="role" data-menu="1" aria-label="${t('Quyền')}">${roleOptions('member')}</select><button ${btnClass()}>${iconSvg('plus', { hidden: true })}${shared!.link ? t('Tạo link mới') : t('Tạo link')}</button>${shared!.link ? `<button ${btnClass()} type="button" id="share-revoke">${iconSvg('x', { hidden: true })}${t('Thu hồi')}</button>` : ''}</form><p class="hint" id="share-warn" hidden>${t('Ai có link này đều thành admin: xóa được team và thành viên.')}</p><p class="hint" id="share-result" role="status">${shared!.link ? `${t('Đang có link, quyền')} ${roleName(shared!.link.role)}, ${t('hết hạn')} ${date(shared!.link.expires_at)}. ${t('Muốn sao chép lại thì tạo link mới.')}` : t('Ai có link đều vào được. Link hết hạn sau 7 ngày.')}</p>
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
  main.querySelectorAll<HTMLSelectElement>('[data-member]').forEach((select) =>
    select.addEventListener('change', async () => {
      const self = select.dataset.member === me!.user.id;
      const toAdmin = select.value === 'admin';
      const effect = toAdmin
        ? t('Người này sẽ thành admin: xóa được team và thành viên.')
        : self
          ? t('Bạn sẽ không còn quản lý được lab này.')
          : t('Người này sẽ không còn quản lý được lab.');
      const yes = await confirmAction({
        title: t('Đổi quyền thành viên'),
        message: `${select.dataset.name}. ${effect}`,
        submit: t('Đổi quyền'),
        cancel: t('Hủy'),
        danger: toAdmin || self,
      });
      // Saying no reloads too, which puts the old role back in the box.
      if (!yes) return void (await load().catch(fail));
      try {
        await request(
          `/orgs/${slug}/members/${select.dataset.member}`,
          json('PATCH', { role: select.value }),
        );
      } catch (error) {
        flash = { text: messageOf(error), failed: true };
      }
      // Reload either way, so the box never shows a role the server refused.
      await load().catch(fail);
    }),
  );
  act('[data-remove]', async (el) => {
    const self = el.dataset.remove === me!.user.id;
    if (
      !(await confirmAction({
        title: self ? t('Rời lab') : t('Xóa thành viên'),
        message: self
          ? t('Bạn đang xóa chính mình. Muốn vào lại lab thì cần lời mời mới.')
          : `${t('Người sẽ bị xóa khỏi lab')}: ${el.dataset.name}`,
        submit: self ? t('Rời lab') : t('Xóa'),
        cancel: t('Hủy'),
        danger: true,
      }))
    )
      return false;
    await request(`/orgs/${slug}/members/${el.dataset.remove}`, del());
    if (!self) return;
    // This page is closed to someone who has left, so go to their own page.
    location.assign('/me');
    return false;
  });
  act('[data-revoke]', (el) => request(`/orgs/${slug}/invitations/${el.dataset.revoke}`, del()));
  act('[data-cancel]', (el) => request(`/orgs/${slug}/slug-change/${el.dataset.cancel}`, del()));
}
void load().catch(fail);
