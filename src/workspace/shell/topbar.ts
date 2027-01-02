import { iconSvg } from '../../ui/icon';
import { $, esc } from '../core/util';
import { S, STORE } from '../core/state';
import { workspaceBase } from '../../lib/urls';
import { bindTopbar } from '../../shell/topbar';
import { go } from '../core/route';
import { openSample } from '../project/open-sample';
import { hideToast, historyKey, redoLast, typing, undoLast } from '../core/feedback';
import { closeDlg } from '../dialogs/dialogs';
import { editing } from '../project/table-layout-store';
import { travelLayout } from '../project/table-layout-bar';
/* Search and bell are the shared top bar (src/shell/topbar.ts). */
const { renderBell } = bindTopbar({
  projects: () => S.projects,
  workspaceId: () => STORE.workspaceId,
  open: openSample,
});
/* ---------- topbar ---------- */
/** First breadcrumb: my personal page, another person's projects shared with me (/w/<id>), or a lab team. */
function spaceName() {
  const base = workspaceBase();
  return base === '/me' ? 'Cá nhân' : base.startsWith('/w/') ? 'Được chia sẻ' : 'Team';
}
function crumb(parts: string[]) {
  $('crumb').innerHTML = parts
    .map(function (p: string, i: number) {
      return (
        (i ? iconSvg('right') : '') +
        (i === parts.length - 1 ? '<b>' + esc(p) + '</b>' : '<span>' + esc(p) + '</span>')
      );
    })
    .join('');
}
function renderUser() {
  var n = S.user.name || 'Người dùng';
  $('topName').textContent = n;
  $('upName').textContent = n;
  $('upAv').textContent = n.trim().charAt(0).toUpperCase();
  $('upLab').textContent = S.user.lab ? 'researcher · ' + S.user.lab : 'researcher';
}
$('avBtn').onclick = function (e: MouseEvent) {
  e.stopPropagation();
  $('upop').classList.toggle('on');
  $('npop').classList.remove('on');
};
document.addEventListener('click', function (e) {
  if (!(e.target as HTMLInputElement).closest('#upop')) $('upop').classList.remove('on');
});

var gk = 0;
addEventListener('keydown', function (e) {
  if (
    e.key === 'Escape' &&
    $('toast').classList.contains('act') &&
    !$('scrim').classList.contains('on')
  ) {
    hideToast();
    return;
  }
  if (e.key === 'Escape' && $('scrim').classList.contains('on')) {
    closeDlg();
    return;
  }
  // The flow chart handles its own shortcut and marks the event, so it is not undone twice.
  var dir = historyKey(e);
  if (dir && !e.defaultPrevented && !typing() && !$('scrim').classList.contains('on')) {
    e.preventDefault();
    // While the table layout is edited, the keys travel its own history, not the data's (R11).
    if (editing()) travelLayout(dir === 'undo');
    else if (dir === 'undo') undoLast();
    else redoLast();
    return;
  }
  var tag = document.activeElement ? document.activeElement.tagName : '';
  if (
    /INPUT|TEXTAREA|SELECT/.test(tag) ||
    (document.activeElement as HTMLElement).isContentEditable
  )
    return;
  if (e.key === 'g') {
    gk = Date.now();
    return;
  }
  if (Date.now() - gk < 900) {
    var m = { m: 'menu', c: 'calc', h: 'chart', e: 'export' }[e.key];
    if (m) go(m);
    gk = 0;
  }
});

/* mobile side */
function closeSide() {
  $('side').classList.remove('on');
  $('sidescrim').classList.remove('on');
  syncBurger();
}
var SIDEKEY = 'memory.sidebarHidden',
  wide = window.matchMedia('(min-width:861px)'),
  appEl = document.querySelector('.app') as HTMLElement;
function syncBurger() {
  $('burger').setAttribute(
    'aria-expanded',
    String(
      wide.matches ? !appEl.classList.contains('sidehide') : $('side').classList.contains('on'),
    ),
  );
}
try {
  if (localStorage.getItem(SIDEKEY) === '1') appEl.classList.add('sidehide');
} catch {
  /* storage unavailable */
}
syncBurger();
$('sidetog').onclick = function () {
  $('burger').click();
};
$('burger').onclick = function () {
  if (wide.matches) {
    var h = appEl.classList.toggle('sidehide');
    try {
      localStorage.setItem(SIDEKEY, h ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  } else {
    $('side').classList.add('on');
    $('sidescrim').classList.add('on');
  }
  syncBurger();
};
wide.addEventListener('change', syncBurger);
$('sidescrim').onclick = closeSide;

export { crumb, spaceName, renderUser, renderBell, closeSide };
