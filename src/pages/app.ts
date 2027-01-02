import { mountVerifyBanner } from '../shell/verify-banner';
import { auth } from '../lib/auth';
import { fail } from '../lib/fail';
import { setLanguage, translateText as t } from '../lib/i18n';
import { workspace } from '../lib/workspace';
import { mountMembers } from '../access/members';
import {
  legacyViewSuffix,
  personalAppPath,
  workspaceBase,
  workspaceIdFromLocation,
} from '../lib/urls';
import { mountAppShell } from '../shell/app-shell';
import { renderBusinessNav } from '../shell/business-nav';
import { SIDEBAR_ACTION, type SidebarAction } from '../shell/sidebar-html';

declare global {
  interface Window {
    MemoryAuth: typeof auth;
    MemoryWorkspace: typeof workspace;
  }
}

type InviteInfo = {
  ownerName?: string;
  inviterName?: string;
  role?: string;
  invitedEmailMasked?: string;
  emailMatches?: boolean;
  signedInEmail?: string;
};
/** Ask the invited person to join or decline. Never joins on page load. Resolves 'stay' when the card shows a dead end. */
function showInviteCard(info: InviteInfo | null): Promise<'join' | 'declined' | 'stay'> {
  return new Promise((resolve) => {
    const card = document.createElement('div');
    card.style.cssText =
      'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.45);z-index:9999';
    const box = document.createElement('div');
    box.setAttribute('role', 'dialog');
    box.style.cssText =
      'background:var(--card,#fff);color:var(--ink,#111);max-width:420px;width:100%;padding:20px;border-radius:12px;overflow-wrap:anywhere;font:16px system-ui,sans-serif';
    const p = (text: string, heading = false) => {
      const e = document.createElement(heading ? 'h2' : 'p');
      e.textContent = text;
      e.style.margin = '0 0 12px';
      box.append(e);
    };
    const button = (label: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'min-height:44px;padding:0 16px;margin:4px 8px 0 0;font-size:16px';
      b.onclick = onClick;
      box.append(b);
    };
    if (!info) {
      p(t('Lời mời không dùng được'), true);
      p(t('Lời mời đã hết hạn, bị thu hồi hoặc đã được dùng. Hãy nhờ người mời gửi lại.'));
      button(t('Về trang của tôi'), () => location.replace('/me'));
      resolve('stay');
    } else if (!info.emailMatches) {
      p(t('Sai tài khoản'), true);
      p(
        `${t('Lời mời này gửi cho')} ${info.invitedEmailMasked ?? ''}. ${t('Bạn đang đăng nhập bằng')} ${info.signedInEmail ?? ''}.`,
      );
      button(t('Đăng xuất và đổi tài khoản'), () => {
        void auth
          .logout()
          .then(() =>
            location.replace(
              `/login.html?next=${encodeURIComponent(location.pathname + location.search)}`,
            ),
          );
      });
      button(t('Về trang của tôi'), () => location.replace('/me'));
      resolve('stay');
    } else {
      p(t('Lời mời cùng làm việc'), true);
      p(
        `${info.inviterName || info.ownerName} ${t('mời bạn cùng làm các dự án cá nhân của')} ${info.ownerName} ${t('với quyền')} ${t(info.role === 'editor' ? 'Có thể sửa' : 'Chỉ xem')}.`,
      );
      button(t('Tham gia'), () => {
        card.remove();
        resolve('join');
      });
      button(t('Từ chối'), () => {
        card.remove();
        resolve('declined');
      });
    }
    card.append(box);
    document.body.append(card);
  });
}

async function boot(): Promise<void> {
  try {
    mountAppShell(document.getElementById('shell')!);
    const user = await auth.restore();
    if (!user) {
      location.replace(
        `/login.html?next=${encodeURIComponent(location.pathname + location.search)}`,
      );
      return;
    }
    setLanguage(user.language);
    mountVerifyBanner(user);
    const params = new URLSearchParams(location.search);
    const invite = params.get('invite');
    const located = await workspaceIdFromLocation();
    if (located.redirected) return;
    // The bare old address /app.html is the signed-in user's own workspace: show /me, keeping an old #/view.
    if (location.pathname === '/app.html' && !invite && !params.has('workspace'))
      history.replaceState(null, '', '/me' + legacyViewSuffix());
    let workspaceId = located.id;
    if (invite) {
      const post = (path: string) =>
        fetch(path, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: invite }),
        });
      const previewResponse = await post('/api/invitations/preview');
      const info = (await previewResponse.json()) as {
        ownerName?: string;
        inviterName?: string;
        role?: string;
        invitedEmailMasked?: string;
        emailMatches?: boolean;
        signedInEmail?: string;
        error?: string;
      };
      const decided = await showInviteCard(previewResponse.ok ? info : null);
      if (decided === 'declined') {
        await post('/api/invitations/decline');
        location.replace('/me');
        return;
      }
      if (decided !== 'join') return;
      const response = await post('/api/invitations/accept');
      const accepted = (await response.json()) as { workspaceId?: string; error?: string };
      if (!response.ok || !accepted.workspaceId)
        throw new Error(accepted.error || t('Không thể nhận lời mời'));
      workspaceId = accepted.workspaceId;
      history.replaceState(null, '', personalAppPath(workspaceId, user.id));
    }
    await workspace.load(workspaceId);
    // Leaving the page closes this person's open change sessions so owners are told promptly (D-27, P28).
    addEventListener('pagehide', () => {
      try {
        navigator.sendBeacon('/api/project-changes/close');
      } catch {
        /* best effort */
      }
    });
    window.MemoryAuth = auth;
    window.MemoryWorkspace = workspace;
    const membersLink = document.querySelector<HTMLAnchorElement>('#membersLink');
    // Personal workspaces show members inside the shell. Business workspaces link to the business page (set below).
    if (membersLink && workspace.workspaceId) {
      membersLink.href = workspaceBase() + '/members';
      membersLink.dataset.go = 'members';
    }
    (
      window as unknown as { MemoryMountMembers: (host: HTMLElement) => Promise<void> }
    ).MemoryMountMembers = (host) => mountMembers(host, workspace.workspaceId!, user.id);
    // Own workspace leaves the old ?workspace= address here. Any other is replaced by renderBusinessNav, which knows if it is a business.
    if (params.has('workspace') && workspace.workspaceId === user.id && !invite)
      history.replaceState(null, '', '/me' + legacyViewSuffix());
    void renderBusinessNav(membersLink, workspace.workspaceId);
    window.addEventListener('online', () => {
      void workspace.flush();
    });
    const loadUi = import.meta.glob('../workspace/entry.ts')['../workspace/entry.ts'];
    if (!loadUi) throw new Error('Workspace renderer missing');
    await loadUi();
    // Actions picked in another page's sidebar finish here.
    const picked = sessionStorage.getItem(SIDEBAR_ACTION);
    if (picked) {
      sessionStorage.removeItem(SIDEBAR_ACTION);
      runSidebarAction(JSON.parse(picked) as SidebarAction);
    }
  } catch (error) {
    fail(error);
  }
}
/** A project action has no button of its own here, so one stands in for the menu item that was picked. */
function runSidebarAction({ act, pid }: SidebarAction): void {
  const own = pid
    ? null
    : document.querySelector<HTMLElement>(`#side [data-act="${CSS.escape(act)}"]`);
  if (own) {
    own.click();
    return;
  }
  // The name field is in the sidebar, which starts closed on a phone.
  if (act === 'renameTree' && matchMedia('(max-width: 860px)').matches)
    for (const id of ['side', 'sidescrim']) document.getElementById(id)?.classList.add('on');
  const button = document.createElement('button');
  button.dataset.act = act;
  if (pid) button.dataset.pid = pid;
  document.body.append(button);
  button.click();
  button.remove();
}
void boot();
