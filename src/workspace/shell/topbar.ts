import { locale } from '../../lib/i18n';
import { showDate } from '../../ui/date';
import { iconSvg } from '../../ui/icon';
import { $, esc } from '../core/util';
import { S, STORE } from '../core/state';
import type { Project, Sample } from '../../lib/workspace-types';
import { active, codeOf, finalYield, walk } from '../core/tree';
import { paBellOpened, paNotesHtml, paUnread } from '../../access/project-access-ui';
import { go } from '../core/route';
import { openSample } from '../project/open-sample';
import { hideToast, historyKey, redoLast, typing, undoLast } from '../core/feedback';
import { closeDlg } from '../dialogs/dialogs';
import { editing } from '../project/table-layout-store';
import { travelLayout } from '../project/table-layout-bar';
/** One row in the search popup: kind, title, subtitle, project id, optional sample id. */
type SearchHit = { ty: string; t: string; s: string; p: string; sid?: string };
/* ---------- topbar ---------- */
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
function notifs() {
  var n = 0,
    first: { p: Project; s: Sample } | null = null;
  active().forEach(function (p) {
    p.samples.forEach(function (s) {
      if (
        finalYield(s) == null &&
        s.steps.some(function (x) {
          return x.chems.length;
        })
      ) {
        n++;
        first ??= { p: p, s: s };
      }
    });
  });
  const hit = first as { p: Project; s: Sample } | null;
  return hit
    ? [
        {
          c: 'var(--amber)',
          // The count sits in its own element, so the translator cannot tell one from many.
          h:
            '<b>' +
            n +
            '</b> ' +
            (n === 1 && locale() === 'en-GB'
              ? 'sample without a yield'
              : 'mẫu thử chưa có hiệu suất'),
          // The project name stays translatable: a default name such as "Dự án mới 2" follows the language.
          s:
            '<span translate="no">' +
            esc(hit.s.code) +
            ' · </span><span>' +
            esc(hit.p.name) +
            '</span>',
          p: hit.p.id,
          sid: hit.s.id,
        },
      ]
    : [];
}
var memberEvents: any[] = [];
function renderBell() {
  var a: any[] = memberEvents
    .map(function (e) {
      return {
        c: 'var(--cyan)',
        h:
          '<b>' +
          esc(e.name || e.email || 'Một thành viên') +
          '</b> ' +
          (e.type === 'member_joined' ? 'đã tham gia' : 'đã thay đổi thành viên'),
        s: showDate(e.created_at),
      };
    })
    .concat(notifs());
  var srv = paNotesHtml(),
    cnt = a.length + paUnread();
  $('bn').textContent = cnt;
  $('bn').style.display = cnt ? '' : 'none';
  $('npop').innerHTML =
    (a.length || srv ? '' : '<div><span>Không có thông báo mới</span></div>') +
    srv +
    a
      .map(function (n) {
        // A row that leads somewhere is a button, so the keyboard reaches it.
        var tag = n.p ? 'button' : 'div';
        return (
          '<' +
          tag +
          (n.p ? ' type="button" data-goP="' + esc(n.p) + '" data-goS="' + esc(n.sid) + '"' : '') +
          '><i style="background:' +
          n.c +
          '"></i><span>' +
          n.h +
          '<br><small>' +
          n.s +
          '</small></span></' +
          tag +
          '>'
        );
      })
      .join('');
}
if (STORE.workspaceId)
  fetch('/api/workspaces/' + encodeURIComponent(STORE.workspaceId) + '/activities', {
    credentials: 'same-origin',
  })
    .then(function (r) {
      return r.ok ? r.json() : null;
    })
    .then(function (v) {
      if (v && Array.isArray(v.activities)) {
        memberEvents = v.activities;
        renderBell();
      }
    })
    .catch(function () {});
$('bell').onclick = function (e: MouseEvent) {
  e.stopPropagation();
  renderBell();
  $('npop').classList.toggle('on');
  $('upop').classList.remove('on');
  if ($('npop').classList.contains('on'))
    void paBellOpened().then(function () {
      var n = notifs().length + memberEvents.length;
      $('bn').textContent = String(n);
      $('bn').style.display = n ? '' : 'none';
    });
};
$('npop').addEventListener('click', function (e: MouseEvent) {
  if ((e.target as HTMLElement).closest('[data-pa]')) return;
  var d = (e.target as HTMLInputElement).closest('[data-goP]');
  if (d) {
    $('npop').classList.remove('on');
    openSample(d.getAttribute('data-goP')!, d.getAttribute('data-goS') || undefined);
  }
});
$('avBtn').onclick = function (e: MouseEvent) {
  e.stopPropagation();
  $('upop').classList.toggle('on');
  $('npop').classList.remove('on');
};
document.addEventListener('click', function (e) {
  if (!(e.target as HTMLInputElement).closest('#upop')) $('upop').classList.remove('on');
  if (!(e.target as HTMLInputElement).closest('#npop')) $('npop').classList.remove('on');
  if (!(e.target as HTMLInputElement).closest('.srch')) $('sres').classList.remove('on');
});

/* search */
var hits: SearchHit[] = [],
  hi = 0;
$('q').addEventListener('input', function (this: HTMLInputElement) {
  var q = this.value.trim().toLowerCase();
  if (!q) {
    $('sres').classList.remove('on');
    return;
  }
  hits = [];
  walk(S.projects, function (p) {
    if (p.name.toLowerCase().indexOf(q) > -1)
      hits.push({ ty: 'Dự án', t: p.name, s: codeOf(p), p: p.id });
    p.samples.forEach(function (s) {
      if (s.code.toLowerCase().indexOf(q) > -1)
        hits.push({ ty: 'Mẫu', t: s.code, s: p.name, p: p.id, sid: s.id });
      s.steps.forEach(function (st, i) {
        st.chems.forEach(function (c) {
          if ((c.name || '').toLowerCase().indexOf(q) > -1)
            hits.push({
              ty: 'Hóa chất',
              t: c.name,
              s: p.name + ' · ' + s.code + ' / bước ' + (i + 1),
              p: p.id,
              sid: s.id,
            });
        });
        if ((st.note + ' ' + st.procText).toLowerCase().indexOf(q) > -1)
          hits.push({
            ty: 'Ghi chú',
            t: (st.note || st.procText).slice(0, 60),
            s: p.name + ' · ' + s.code,
            p: p.id,
            sid: s.id,
          });
      });
    });
  });
  hits = hits.slice(0, 12);
  hi = 0;
  drawHits();
  $('sres').classList.add('on');
});
function drawHits() {
  $('sres').innerHTML = hits.length
    ? hits
        .map(function (h, i) {
          return (
            '<button data-i="' +
            i +
            '" class="' +
            (i === hi ? 'hi' : '') +
            '"><span class="ty">' +
            h.ty +
            '</span><span><b>' +
            esc(h.t) +
            '</b><small>' +
            esc(h.s) +
            '</small></span></button>'
          );
        })
        .join('')
    : '<div class="none">Không tìm thấy kết quả.</div>';
}
function pickHit(h: { p: string; sid?: string }) {
  $('sres').classList.remove('on');
  $('q').value = '';
  openSample(h.p, h.sid);
}
$('sres').addEventListener('click', function (e: MouseEvent) {
  var b = (e.target as HTMLInputElement).closest('button');
  if (b) pickHit(hits[Number(b.dataset.i)]);
});
$('q').addEventListener('keydown', function (this: HTMLInputElement, e: KeyboardEvent) {
  if (!hits.length) return;
  if (e.key === 'ArrowDown') {
    hi = (hi + 1) % hits.length;
    drawHits();
    e.preventDefault();
  }
  if (e.key === 'ArrowUp') {
    hi = (hi - 1 + hits.length) % hits.length;
    drawHits();
    e.preventDefault();
  }
  if (e.key === 'Enter') pickHit(hits[hi]);
  if (e.key === 'Escape') {
    $('sres').classList.remove('on');
    this.blur();
  }
});
var gk = 0;
addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && $('npop').classList.contains('on')) {
    $('npop').classList.remove('on');
    $('bell').focus();
    return;
  }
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
  if (e.key === '/') {
    e.preventDefault();
    $('q').focus();
    return;
  }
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

export { crumb, renderUser, renderBell, pickHit, closeSide };
