// Who is in which team of a lab (lab page, admins only). A lab admin reaches every team, so only plain members
// are listed. The server enforces all of it; a person in no team sees no project of the lab.
import { json, request } from '../lib/api';
import { translateText as t } from '../lib/i18n';
import { esc } from '../lib/text';
import { btnClass, xClass } from '../ui/button';
import { confirmAction } from '../ui/dialog';
import { selClass } from '../ui/field';
import { iconSvg } from '../ui/icon';

type Team = { id: string; name: string };
type LabMember = { user_id: string; role: string; name: string; email: string };

/* Teams left open, kept while the page is drawn again after a save. */
const open = new Set<string>();

export async function labTeams(
  slug: string,
  teams: Team[],
  labMembers: LabMember[],
): Promise<{
  /** The parts of one team row: the button that opens it, its head count and the people under it. */
  row: (team: Team) => { toggle: string; count: string; panel: string };
  /** True for a plain member who is in no team. */
  teamless: (member: LabMember) => boolean;
  bind: (root: HTMLElement, reload: () => Promise<void>, fail: (error: unknown) => void) => void;
}> {
  const people = labMembers.filter((member) => member.role !== 'admin');
  const roles = new Map<string, Map<string, string>>();
  await Promise.all(
    teams.map(async (team) => {
      const { members } = await request<{ members: { user_id: string; role: string }[] }>(
        `/orgs/${slug}/workspaces/${team.id}/members`,
      );
      roles.set(team.id, new Map(members.map((m) => [m.user_id, m.role])));
    }),
  );
  const roleIn = (team: Team, userId: string) => roles.get(team.id)?.get(userId) ?? '';

  const row = (team: Team) => {
    const inside = people.filter((member) => roleIn(team, member.user_id)).length;
    const list = people.map((member) => {
      const role = roleIn(team, member.user_id);
      const option = (value: string, label: string) =>
        `<option value="${value}"${value === role ? ' selected' : ''}>${t(label)}</option>`;
      return `<li><span class="who"><b translate="no">${esc(member.name)}</b><span translate="no">${esc(member.email)}</span></span><select ${selClass()} data-menu="1" data-team="${team.id}" data-user="${member.user_id}" data-was="${role}" aria-label="${t('Quyền trong team')}: ${esc(member.name)}">${option('', 'Không ở team này')}${option('editor', 'Có thể sửa')}${option('viewer', 'Chỉ xem')}</select></li>`;
    });
    const shown = open.has(team.id);
    const total = inside ? t(`${inside} thành viên`) : t('Chưa có thành viên');
    return {
      toggle: `<button type="button" ${xClass('team-toggle')} data-toggle-team="${team.id}" aria-expanded="${shown}" aria-controls="people-${team.id}" aria-label="${t('Thành viên')}: ${esc(team.name)}">${iconSvg('right', { hidden: true })}</button>`,
      count: `<span class="team-count">${total}</span>`,
      panel: `<div class="team-people" id="people-${team.id}"${shown ? '' : ' hidden'}>${list.length ? `<ul>${list.join('')}</ul>` : `<p class="lab-empty">${t('Lab chưa có thành viên nào ngoài admin.')}</p><button type="button" ${btnClass()} data-invite-lab>${iconSvg('plus', { hidden: true })}${t('Mời vào lab')}</button>`}</div>`,
    };
  };

  const bind = (root: HTMLElement, reload: () => Promise<void>, fail: (error: unknown) => void) => {
    /* The whole head row opens the team; its link and its other buttons keep their own job. */
    root.querySelectorAll<HTMLElement>('.team-head').forEach((head) => {
      const toggle = head.querySelector<HTMLButtonElement>('[data-toggle-team]');
      if (!toggle) return;
      head.addEventListener('click', (event) => {
        const hit = (event.target as Element).closest('a, button');
        if (hit && hit !== toggle) return;
        const id = toggle.dataset.toggleTeam!;
        const show = !open.has(id);
        if (show) open.add(id);
        else open.delete(id);
        toggle.setAttribute('aria-expanded', String(show));
        head.parentElement!.querySelector<HTMLElement>('.team-people')!.hidden = !show;
      });
    });
    /* The Members tab of the lab page holds the invite link and the email invitation. */
    root
      .querySelectorAll<HTMLButtonElement>('[data-invite-lab]')
      .forEach((el) => el.addEventListener('click', () => (location.hash = 'members')));
    root.querySelectorAll<HTMLSelectElement>('select[data-team]').forEach((el) =>
      el.addEventListener('change', async () => {
        const path = `/orgs/${slug}/workspaces/${el.dataset.team}/members`;
        try {
          if (el.value)
            await request(path, json('POST', { userId: el.dataset.user, role: el.value }));
          else {
            const yes = await confirmAction({
              title: t('Đưa người này ra khỏi team'),
              message: t(
                'Họ không xem được dự án của team nữa. Dự án chỉ có họ làm chủ sẽ chuyển cho admin lab.',
              ),
              submit: t('Đưa ra'),
              cancel: t('Hủy'),
              danger: true,
            });
            if (yes)
              await request(`${path}/${el.dataset.user}`, {
                method: 'DELETE',
                headers: { 'content-type': 'application/json' },
                body: '{}',
              });
          }
          await reload();
        } catch (error) {
          /* Draw the saved role again, then say why the new one was refused. */
          await reload();
          fail(error);
        }
      }),
    );
  };
  return {
    row,
    teamless: (member) =>
      member.role !== 'admin' && !teams.some((team) => roleIn(team, member.user_id)),
    bind,
  };
}
