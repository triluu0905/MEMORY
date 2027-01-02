/** The one top bar of the app: the workspace screen and the standalone pages draw and wire the same search and bell. */
import { locale } from '../lib/i18n';
import { samplesWithoutYield, searchProjects, type SearchHit } from '../lib/project-search';
import { esc } from '../lib/text';
import type { Project } from '../lib/workspace-types';
import { paBellOpened, paMine, paNotesHtml, paUnread } from '../access/project-access-ui';
import { showDate } from '../ui/date';
import { iconSvg } from '../ui/icon';

/** `status` is the only slot that differs: the workspace screen puts its save state there. */
export const topbarHtml = (status = '') => `<header class="top">
   <button class="burger" id="burger" aria-label="Ẩn/hiện menu" aria-expanded="true">${iconSvg('menu')}</button>
   <div class="crumb" id="crumb"></div>
   <span class="sp"></span>
   ${status}
   <div class="srch">
    ${iconSvg('search')}
    <input id="q" type="search" placeholder="Tìm kiếm…" title="Tìm dự án, mẫu, hóa chất" autocomplete="off" aria-label="Thanh tìm kiếm">
    <kbd>/</kbd>
    <div class="sres" id="sres"></div>
   </div>
   <button class="bell" id="themeBtn" type="button" aria-label="Chuyển sang giao diện tối" title="Chuyển sang giao diện tối" aria-pressed="false">${iconSvg('moon')}</button>
   <div style="position:relative">
    <button class="bell" id="bell" aria-label="Thông báo">${iconSvg('bell')}<span class="n" id="bn" style="display:none">0</span></button>
    <div class="npop" id="npop" role="region" aria-label="Thông báo"></div>
   </div>
   <div class="uname"><svg viewBox="0 0 24 24"><use href="#i-user"/></svg><span id="topName"></span></div>
  </header>`;

export interface TopbarHost {
  projects(): Project[];
  workspaceId(): string | null;
  /** Show one project, on the row of one sample when given. */
  open(projectId: string, sampleId?: string): void;
}

/** A result picked on another page waits here until the workspace screen has loaded. */
export const OPEN_SAMPLE = 'memory.openSample';

const $ = (id: string) => document.getElementById(id)!;

/** Projects shown to this person that are not archived. */
function active(list: Project[]): Project[] {
  return (list ?? []).flatMap((p) =>
    p.archived ? [] : [...(paMine(p.id) ? [p] : []), ...active(p.children)],
  );
}

/** `say` shows one line in the bell list, for a page that has no toast of its own. */
export function bindTopbar(host: TopbarHost): {
  renderBell: () => void;
  say: (message: string) => void;
} {
  let message = '';
  const q = $('q') as HTMLInputElement;
  let memberEvents: any[] = [];
  let hits: SearchHit[] = [];
  let hi = 0;

  /* bell */
  function notifs() {
    const { count, first } = samplesWithoutYield(active(host.projects()));
    if (!first) return [];
    return [
      {
        c: 'var(--amber)',
        // The count sits in its own element, so the translator cannot tell one from many.
        h:
          '<b>' +
          count +
          '</b> ' +
          (count === 1 && locale() === 'en-GB'
            ? 'sample without a yield'
            : 'mẫu thử chưa có hiệu suất'),
        // The project name stays translatable: a default name such as "Dự án mới 2" follows the language.
        s:
          '<span translate="no">' +
          esc(first.s.code) +
          ' · </span><span>' +
          esc(first.p.name) +
          '</span>',
        p: first.p.id,
        sid: first.s.id,
      },
    ];
  }
  function badge(count: number) {
    $('bn').textContent = String(count);
    $('bn').style.display = count ? '' : 'none';
  }
  function renderBell() {
    const a: any[] = memberEvents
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
    const srv = paNotesHtml();
    badge(a.length + paUnread());
    $('npop').innerHTML =
      (message ? '<div role="status"><span>' + esc(message) + '</span></div>' : '') +
      (a.length || srv ? '' : '<div><span>Không có thông báo mới</span></div>') +
      srv +
      a
        .map(function (n) {
          // A row that leads somewhere is a button, so the keyboard reaches it.
          const tag = n.p ? 'button' : 'div';
          return (
            '<' +
            tag +
            (n.p
              ? ' type="button" data-goP="' + esc(n.p) + '" data-goS="' + esc(n.sid) + '"'
              : '') +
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
  const workspaceId = host.workspaceId();
  if (workspaceId)
    fetch('/api/workspaces/' + encodeURIComponent(workspaceId) + '/activities', {
      credentials: 'same-origin',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (v && Array.isArray(v.activities)) {
          memberEvents = v.activities;
          renderBell();
        }
      })
      .catch(() => undefined);
  $('bell').onclick = function (e: MouseEvent) {
    e.stopPropagation();
    renderBell();
    $('npop').classList.toggle('on');
    $('upop').classList.remove('on');
    if ($('npop').classList.contains('on'))
      void paBellOpened().then(() => badge(notifs().length + memberEvents.length));
  };
  $('npop').addEventListener('click', function (e: MouseEvent) {
    if ((e.target as HTMLElement).closest('[data-pa]')) return;
    const d = (e.target as HTMLElement).closest('[data-goP]');
    if (d) {
      $('npop').classList.remove('on');
      host.open(d.getAttribute('data-goP')!, d.getAttribute('data-goS') || undefined);
    }
  });
  document.addEventListener('click', function (e) {
    const t = e.target as HTMLElement;
    if (!t.closest('#npop')) $('npop').classList.remove('on');
    if (!t.closest('.srch')) $('sres').classList.remove('on');
  });

  /* search */
  function drawHits() {
    $('sres').innerHTML = hits.length
      ? hits
          .map(
            (h, i) =>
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
              '</small></span></button>',
          )
          .join('')
      : '<div class="none">Không tìm thấy kết quả.</div>';
  }
  function pick(h: SearchHit) {
    $('sres').classList.remove('on');
    q.value = '';
    host.open(h.p, h.sid);
  }
  q.addEventListener('input', function () {
    if (!q.value.trim()) {
      $('sres').classList.remove('on');
      return;
    }
    hits = searchProjects(host.projects(), q.value);
    hi = 0;
    drawHits();
    $('sres').classList.add('on');
  });
  $('sres').addEventListener('click', function (e: MouseEvent) {
    const b = (e.target as HTMLElement).closest('button');
    if (b) pick(hits[Number(b.dataset.i)]!);
  });
  q.addEventListener('keydown', function (e: KeyboardEvent) {
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      hi = (hi + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      drawHits();
      e.preventDefault();
    }
    if (e.key === 'Enter') pick(hits[hi]!);
    if (e.key === 'Escape') {
      $('sres').classList.remove('on');
      q.blur();
    }
  });
  addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('npop').classList.contains('on')) {
      // Handled here: the screen's own Escape must not also act on it.
      e.stopImmediatePropagation();
      $('npop').classList.remove('on');
      $('bell').focus();
      return;
    }
    const at = document.activeElement as HTMLElement | null;
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (at && (/INPUT|TEXTAREA|SELECT/.test(at.tagName) || at.isContentEditable)) return;
    if (at?.closest('dialog')) return;
    e.preventDefault();
    q.focus();
  });
  return {
    renderBell,
    say: (text) => {
      message = text;
      renderBell();
    },
  };
}
