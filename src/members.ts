import { ApiError, json, request } from './api';
import { auth } from './auth';
import { confirmAction, notice } from './dialog';
import { fail } from './fail';
import { locale, setLanguage, translateText } from './i18n';
import { personalAppPath, personalMembersPath, workspaceIdFromLocation } from './urls';

type Workspace = { id: string; role: 'owner' | 'editor' | 'viewer'; name: string; email: string };
type Member = { user_id: string; role: string; joined_at: string; name: string; email: string };
const main = document.querySelector<HTMLElement>('main')!;
let workspaceId: string | null = null;
let userId = '';
let workspaces: Workspace[] = [];

function esc(value: unknown) { return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!)); }
const appUrl = (id: string) => personalAppPath(id, userId);
const initials = (name: string) => (name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('') || '?').slice(0, 2);
function t(value: string) { return translateText(value); }
function roleLabel(role: string) { return t(({ owner: 'Chủ sở hữu', editor: 'Có thể sửa', viewer: 'Chỉ xem' } as Record<string, string>)[role] || role); }
async function load(): Promise<void> {
  const user = await auth.restore();
  if (!user) { location.replace(`/login.html?next=${encodeURIComponent(location.pathname + location.search)}`); return; }
  userId = user.id;
  setLanguage(user.language);
  workspaceId = (await workspaceIdFromLocation()).id;
  workspaces = (await request<{ workspaces: Workspace[] }>('/workspaces')).workspaces;
  workspaceId = workspaceId || workspaces[0]?.id || null;
  if (!workspaceId) throw new Error('Không tìm thấy workspace');
  const [membersResult, activitiesResult, invitationsResult] = await Promise.all([
    request<{ members: Member[]; role: string }>(`/workspaces/${workspaceId}/members`),
    request<{ activities: Array<{ type: string; created_at: string; name: string | null; email: string | null }> }>(`/workspaces/${workspaceId}/activities`),
    request<{ invitations: Array<{ id: string; email: string; role: string; expires_at: string }> }>(`/workspaces/${workspaceId}/invitations`).catch(error => error instanceof ApiError && error.status === 403 ? { invitations: [] } : Promise.reject(error))
  ]);
  const current = workspaces.find(item => item.id === workspaceId)!;
  const canManage = membersResult.role === 'owner';
  main.innerHTML = `<header><a href="${appUrl(workspaceId)}">${t('← Quay lại')}</a><h1>${t('Thành viên')}</h1><p>${esc(current.name)} · ${t('Quyền của bạn')}: <b>${roleLabel(current.role)}</b></p></header>
    <section><h2>${t('Không gian làm việc')}</h2><select id="workspace" aria-label="${t('Không gian làm việc')}">${workspaces.map(item => `<option value="${item.id}" ${item.id === workspaceId ? 'selected' : ''}>${esc(item.name)} (${roleLabel(item.role)})</option>`).join('')}</select></section>
    ${canManage ? `<section><h2>${t('Mời thành viên')}</h2><p class="hint">${t('Tạo liên kết mời và gửi cho người bạn muốn thêm vào workspace.')}</p><form id="invite"><input name="email" type="email" placeholder="email@lab.edu" required><select name="role"><option value="editor">${t('Có thể sửa')}</option><option value="viewer">${t('Chỉ xem')}</option></select><button>${t('Tạo liên kết mời')}</button></form><p id="invite-result"></p></section>` : ''}
    <section><h2>${t('Đã tham gia')}</h2><ul>${membersResult.members.map(member => `<li><span class="who"><i class="av">${esc(initials(member.name || member.email))}</i><span><b>${esc(member.name)}</b> · ${esc(member.email)}<small>${t('Tham gia')} ${new Date(member.joined_at).toLocaleString(locale())}</small></span></span><span class="row-actions"><span class="tag">${roleLabel(member.role)}</span>${canManage && member.role !== 'owner' ? `<button data-remove="${member.user_id}">${t('Xóa')}</button>` : ''}</span></li>`).join('')}</ul></section>
    ${canManage && invitationsResult.invitations.length ? `<section><h2>${t('Đang chờ')}</h2><ul>${invitationsResult.invitations.map(invite => `<li><span class="who"><i class="av">${esc(initials(invite.email))}</i><span>${esc(invite.email)}<small>${t('Hết hạn')} ${new Date(invite.expires_at).toLocaleString(locale())}</small></span></span><span class="tag">${roleLabel(invite.role)}</span></li>`).join('')}</ul></section>` : ''}
    <section><h2>${t('Hoạt động gần đây')}</h2><ul>${activitiesResult.activities.length ? activitiesResult.activities.map(event => `<li>${esc(event.name || event.email || t('Một thành viên'))} ${event.type === 'member_joined' ? t('đã tham gia') : event.type === 'member_removed' ? t('đã bị xóa') : t('đã rời đi')} <small>${new Date(event.created_at).toLocaleString(locale())}</small></li>`).join('') : `<li>${t('Chưa có hoạt động.')}</li>`}</ul></section>`;
  document.querySelector<HTMLSelectElement>('#workspace')!.onchange = event => { location.href = personalMembersPath((event.target as HTMLSelectElement).value, userId); };
  document.querySelector<HTMLFormElement>('#invite')?.addEventListener('submit', async event => {
    event.preventDefault(); const form = new FormData(event.currentTarget as HTMLFormElement);
    const result = await request<{ token: string; expiresInDays: number }>(`/workspaces/${workspaceId}/invitations`, json('POST', { email: form.get('email'), role: form.get('role') }));
    const link = `${location.origin}/app.html?invite=${encodeURIComponent(result.token)}`;
    const output = document.querySelector<HTMLElement>('#invite-result')!;
    output.innerHTML = `${t('Gửi liên kết này. Hết hạn sau')} ${result.expiresInDays} ${t('ngày')}: <a href="${link}">${esc(link)}</a> <button id="copy">${t('Sao chép')}</button>`;
    document.querySelector<HTMLButtonElement>('#copy')!.onclick = async () => { await navigator.clipboard.writeText(link); document.querySelector<HTMLButtonElement>('#copy')!.textContent = t('Đã sao chép'); };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach(button => button.onclick = async () => { if (!await confirmAction({ title: translateText('Xóa thành viên'), message: translateText('Xóa thành viên này khỏi workspace?'), submit: translateText('Xóa'), cancel: translateText('Hủy'), danger: true })) return; try { await request(`/workspaces/${workspaceId}/members/${button.dataset.remove}`, { method: 'DELETE' }); await load(); } catch (error) { notice(main, error instanceof ApiError ? error.message : String(error), true); } });
}
void load().catch(fail);
