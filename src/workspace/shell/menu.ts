import { cardHead } from '../../ui/card-head';
import { feedList } from '../../ui/activity-feed';
import { showDate } from '../../ui/date';
import { iconSvg } from '../../ui/icon';
import { iptClass } from '../../ui/field';
import { btnClass } from '../../ui/button';
import { paCanEdit } from '../../access/project-access-ui';
import { pageHead } from '../../ui/page-head';
import { crumb, spaceName } from './topbar';
import { S } from '../core/state';
import { active, archived, codeOf, pathOf, walk } from '../core/tree';
import { $, emptyBlock, esc, fdate } from '../core/util';
import { assigneesOf, taskStatus, todayLocal } from '../../lib/task-status';
import { latestOpenSample, nextOpenStep, trialProgress } from '../../lib/trial-progress';
import { PEOPLE, loadPeople } from '../project/process';
import type { Project } from '../../lib/workspace-types';
/* ---------- MAIN MENU ---------- */
var MOL =
  '<svg class="mol" viewBox="0 0 420 240" fill="none" stroke="#fff" stroke-width="1.5"><g><polygon points="250,40 285,60 285,100 250,120 215,100 215,60"/><polygon points="285,100 320,120 320,160 285,180 250,160 250,120"/><line x1="222" y1="64" x2="222" y2="96"/><line x1="292" y1="124" x2="313" y2="136"/><line x1="285" y1="60" x2="320" y2="40"/><line x1="320" y1="40" x2="355" y2="60"/><line x1="320" y1="40" x2="320" y2="6"/><line x1="326" y1="40" x2="326" y2="8"/><line x1="320" y1="160" x2="355" y2="180"/><line x1="355" y1="180" x2="390" y2="160"/><circle cx="355" cy="60" r="4" fill="#fff"/><circle cx="390" cy="160" r="4" fill="#fff"/><circle cx="215" cy="60" r="3"/></g><text x="355" y="76" font-family="Be Vietnam Pro" font-size="11" fill="#fff" stroke="none">OH</text><text x="395" y="176" font-family="Be Vietnam Pro" font-size="11" fill="#fff" stroke="none">CH₃</text></svg>';
function vArchive() {
  crumb([spaceName(), 'Lưu trữ']);
  var q = (S.open.archQ || '').toLowerCase(),
    ar = archived();
  var list = ar.filter(function (p) {
    return !q || p.name.toLowerCase().indexOf(q) > -1;
  });
  var rows = list
    .map(function (p: Project) {
      var samples = 0,
        subs = -1;
      walk([p], function (x) {
        subs++;
        samples += x.samples.length;
      });
      var at = new Date(p.archived || 0).getTime();
      return {
        p: p,
        at: at,
        samples: samples,
        subs: subs,
        days: Math.floor((Date.now() - at) / 864e5),
      };
    })
    .sort(function (x, y) {
      return y.at - x.at;
    });
  // A count column with no value in any row is left out.
  var hasSamples = rows.some((r) => r.samples),
    hasSubs = rows.some((r) => r.subs),
    span = 3 + (hasSamples ? 1 : 0) + (hasSubs ? 1 : 0);
  var count = (label: string, n: number) => '<td data-label="' + label + '">' + (n || '') + '</td>';
  var row = function (r: (typeof rows)[number]) {
    var id = esc(r.p.id);
    return (
      '<tr><td data-label="Tên"><b>' +
      esc(r.p.name) +
      '</b><div class="sub">' +
      [
        codeOf(r.p),
        pathOf(r.p.id)
          .slice(0, -1)
          .map((x) => esc(x.name))
          .join(' › '),
      ]
        .filter(Boolean)
        .join(' · ') +
      '</div></td><td data-label="Lưu trữ lúc">' +
      showDate(r.at) +
      '</td>' +
      (hasSamples ? count('Số mẫu', r.samples) : '') +
      (hasSubs ? count('Dự án con', r.subs) : '') +
      '<td class="ra"><div class="ract"><button ' +
      btnClass(['sm']) +
      ' data-act="archOpen" data-pid="' +
      id +
      '">Mở xem</button><button ' +
      btnClass(['sm']) +
      ' data-act="unarchive" data-pid="' +
      id +
      '">' +
      iconSvg('unarchive') +
      'Khôi phục</button></div></td></tr>'
    );
  };
  // Group names only help when there are two groups.
  var recent = rows.filter((r) => r.days <= 30),
    older = rows.filter((r) => r.days > 30);
  var group = (title: string, g: typeof rows) =>
    (g.length && g.length < rows.length
      ? '<tr><td class="agh" colspan="' + span + '">' + title + '</td></tr>'
      : '') + g.map(row).join('');
  var table =
    '<div class="ovtw"><table class="ovt rowtbl"><thead><tr><th>Tên</th><th>Lưu trữ lúc</th>' +
    (hasSamples ? '<th>Số mẫu</th>' : '') +
    (hasSubs ? '<th>Dự án con</th>' : '') +
    '<th aria-label="Thao tác"></th></tr></thead><tbody>' +
    group('Trong 30 ngày qua', recent) +
    group('Cũ hơn', older) +
    '</tbody></table></div>';
  return (
    '<div class="view rowpage lst">' +
    pageHead(
      'Lưu trữ',
      'Dự án đã hoàn thành. Dữ liệu vẫn xem và xuất được, và có thể khôi phục.',
      ar.length
        ? '<div class="ptools"><input ' +
            iptClass() +
            ' type="search" data-archq placeholder="Tìm dự án đã lưu trữ" value="' +
            esc(S.open.archQ || '') +
            '" aria-label="Tìm dự án đã lưu trữ"></div>'
        : '',
    ) +
    (list.length
      ? '<div class="card">' + table + '</div>'
      : '<div class="card">' +
        (ar.length
          ? emptyBlock('search', 'Không có dự án khớp', 'Thử từ khóa khác.', '')
          : emptyBlock(
              'archive',
              'Chưa có dự án nào được lưu trữ',
              'Dự án đã lưu trữ sẽ xuất hiện ở đây. Lưu trữ từ màn hình dự án.',
              '',
            )) +
        '</div>') +
    '</div>'
  );
}
/* Open tasks (a task is one process step, status derived). Used by "Việc của tôi" and "Sắp đến hạn". */
function openTasks(ps: any[]) {
  var today = todayLocal(),
    a: any[] = [];
  ps.forEach(function (p) {
    if (p.status === 'done') return;
    p.processes.forEach(function (pr: any) {
      pr.steps.forEach(function (st: any, i: number) {
        var s = taskStatus(p.samples, pr.id, i, st.due, today);
        if (s.state === 'xong') return; // a step without samples is still work to do
        var days = st.due
          ? Math.round(
              (new Date(st.due + 'T00:00').getTime() - new Date(today + 'T00:00').getTime()) /
                864e5,
            )
          : null;
        a.push({
          p: p,
          title: st.title || 'Bước ' + (i + 1),
          due: st.due || null,
          days: days,
          x: s.x,
          y: s.y,
          who: assigneesOf(st),
        });
      });
    });
  });
  return a;
}
function dueChip(days: number | null) {
  if (days == null) return ''; // no column header here, so an empty deadline says nothing
  return days < 0
    ? '<span class="dchip late">Quá hạn ' + -days + ' ngày</span>'
    : days === 0
      ? '<span class="dchip soon">Hôm nay</span>'
      : days === 1
        ? '<span class="dchip soon">Ngày mai</span>'
        : '<span class="dchip">Còn ' + days + ' ngày</span>';
}
function taskRow(t: any, showWho: boolean) {
  var names = showWho
    ? t.who
        .map(function (id: string) {
          var q = PEOPLE.people.filter(function (x) {
            return x.id === id;
          })[0];
          return q ? q.name : '';
        })
        .filter(Boolean)
        .join(', ')
    : '';
  return (
    '<button type="button" class="trow" data-gotab="work" data-pp="' +
    esc(t.p.id) +
    '"><span class="code">' +
    codeOf(t.p) +
    '</span><span class="tt"><b>' +
    esc(t.title) +
    '</b><small>' +
    esc(t.p.name) +
    (names ? ' · ' + esc(names) : '') +
    '</small></span><span class="rs">' +
    (t.y ? t.x + '/' + t.y + ' lần thử xong' : 'Chưa có mẫu') +
    '</span>' +
    dueChip(t.days) +
    '</button>'
  );
}
function taskCard(title: string, sub: string, rows: any[], showWho: boolean, empty: string) {
  var MAX = 5;
  if (!rows.length)
    return (
      '<div class="card mmtask">' +
      cardHead({ title: title, note: sub }) +
      '<p class="mt">' +
      empty +
      '</p></div>'
    );
  return (
    '<div class="card mmtask">' +
    cardHead({ title: title, note: sub, end: '<span class="tagm">' + rows.length + '</span>' }) +
    '<div class="trows">' +
    rows
      .slice(0, MAX)
      .map(function (t) {
        return taskRow(t, showWho);
      })
      .join('') +
    '</div>' +
    (rows.length > MAX ? '<p class="tmore">+ ' + (rows.length - MAX) + ' việc nữa</p>' : '') +
    '</div>'
  );
}
function vMenu() {
  crumb([spaceName(), 'Tổng quan']);
  var ps = active();
  /* 80/20: the one thing a user does here is continue the latest unfinished trial. */
  var running = ps
    .filter(function (p) {
      return p.status !== 'done';
    })
    .sort(function (x, y) {
      return String(y.updated || '').localeCompare(String(x.updated || ''));
    });
  /* The sample recorded last, in any running project, not the first one in the newest project. */
  var pick: any = null,
    latest = latestOpenSample(
      running.reduce(function (all: any[], p) {
        return all.concat(p.samples);
      }, []),
    );
  if (latest) {
    var s: any = latest.sample,
      p = running.filter(function (x) {
        return x.samples.indexOf(s) > -1;
      })[0],
      steps: any[] =
        p.processes.filter(function (x) {
          return x.id === s.processId;
        })[0]?.steps || [],
      i = nextOpenStep(s);
    pick = {
      p: p,
      s: s,
      i: i,
      title: (steps[i] && steps[i].title) || 'Bước ' + (i + 1),
      done: trialProgress([s]).done,
      total: trialProgress([s]).total,
    };
  }
  loadPeople();
  var tasksHtml = '';
  if (PEOPLE.me) {
    var lab = PEOPLE.people.length > 1,
      all = openTasks(ps),
      rank = function (x: any, y: any) {
        return (x.days == null ? 1e9 : x.days) - (y.days == null ? 1e9 : y.days);
      };
    var mine = all
      .filter(function (t) {
        return t.who.indexOf(PEOPLE.me) > -1;
      })
      .sort(rank);
    var soon = all
      .filter(function (t) {
        return t.days != null && t.days <= 7 && (!lab || t.who.indexOf(PEOPLE.me) < 0);
      })
      .sort(rank);
    tasksHtml =
      '<div class="mmtasks' +
      (lab ? '' : ' one') +
      '">' +
      (lab
        ? taskCard(
            'Việc của tôi',
            'Bước được giao cho bạn, trễ hạn xếp trước',
            mine,
            false,
            'Bạn chưa được giao bước nào.',
          )
        : '') +
      taskCard(
        'Sắp đến hạn',
        lab ? 'Việc của người khác trong 7 ngày tới' : 'Trong 7 ngày tới, gồm cả việc đã trễ',
        soon,
        lab,
        'Không có bước nào đến hạn trong 7 ngày tới. Đặt hạn ở thẻ Tổng quan.',
      ) +
      '</div>';
    /* One user with nothing due: no empty card, the page stays short. */
    if (!lab && !soon.length) tasksHtml = '';
  }
  var wk = S.weekly.reduce(function (a, b) {
    return a + b;
  }, 0);
  /* Every trial of the project and its sub-projects is done: remind the user to archive it.
     Archiving takes the sub-projects with it, so their open trials count too. */
  var finished = function (p: any) {
    var all: any[] = [];
    walk([p], function (q) {
      all = all.concat(q.samples);
    });
    var g = trialProgress(all);
    return g.total > 0 && g.done === g.total;
  };
  var closable = running.filter(function (p) {
    return finished(p) && paCanEdit(p.id);
  });
  /* The project to resume is the first row; the others keep their order. */
  var ordered = pick
    ? [pick.p].concat(
        running.filter(function (x) {
          return x !== pick.p;
        }),
      )
    : running;
  var plist = ordered
    .filter(function (p, i) {
      return i < 6 || closable.indexOf(p) > -1;
    })
    .map(function (p) {
      var pg = trialProgress(p.samples),
        d = pg.done,
        t = pg.total,
        close = closable.indexOf(p) > -1,
        go = !!pick && p === pick.p;
      var row =
        '<button type="button" class="rrow pr" data-goP="' +
        esc(p.id) +
        '"><span class="code">' +
        codeOf(p) +
        '</span><b>' +
        esc(p.name) +
        '</b><span class="rs">' +
        (go
          ? '<span>Mẫu ' +
            esc(pick.s.code) +
            '</span> · <span translate="no">' +
            esc(pick.title) +
            '</span> · <span>' +
            pick.done +
            '/' +
            pick.total +
            ' lần thử xong</span>'
          : close
            ? 'Đã xong hết lần thử'
            : t
              ? d + '/' + t + ' lần thử xong'
              : 'Chưa có mẫu') +
        '</span>' +
        (go ? '' : iconSvg('right')) +
        '</button>';
      if (go)
        return (
          '<div class="rdone rgo">' +
          row +
          '<button type="button" ' +
          btnClass(['pri', 'sm']) +
          ' data-gosample="' +
          esc(pick.s.id) +
          '" data-pp="' +
          esc(pick.p.id) +
          '">Tiếp tục' +
          iconSvg('right') +
          '</button></div>'
        );
      return close
        ? '<div class="rdone">' +
            row +
            '<button type="button" ' +
            btnClass(['sm']) +
            ' data-act="archive" data-pid="' +
            esc(p.id) +
            '" title="Đánh dấu hoàn thành và cất vào mục Lưu trữ">' +
            iconSvg('archive') +
            'Lưu trữ</button></div>'
        : row;
    })
    .join('');
  var projCard =
    '<div class="card">' +
    (running.length
      ? cardHead({ title: 'Dự án đang thực hiện', note: 'Dự án làm dở xếp đầu' }) +
        '<div class="resume">' +
        plist +
        '</div>'
      : emptyBlock(
          'flask',
          'Chưa có dự án đang thực hiện',
          'Tạo dự án đầu tiên để bắt đầu ghi số liệu.',
          '<button ' +
            btnClass(['pri']) +
            ' data-act="openFirst">' +
            iconSvg('plus') +
            'Tạo dự án</button>',
        )) +
    '</div>';
  var feedCard = S.log.length
    ? '<div class="card">' +
      cardHead({ title: 'Hoạt động gần đây', note: 'Nhật ký thay đổi' }) +
      feedList(S.log.slice(0, 5)) +
      '</div>'
    : '';
  /* The activity chart takes a column only when it has something to draw. */
  var actCard = wk
    ? '<div class="mmR"><div class="card">' +
      cardHead({
        title: 'Hoạt động thí nghiệm',
        note: 'Bước mỗi tuần · 12 tuần',
        end: '<span class="tagm">n = ' + wk + '</span>',
      }) +
      '<div class="chart" id="cAct"><svg id="actSvg" height="230"></svg><div class="tip" id="actTip"></div></div></div></div>'
    : '';
  return (
    '<div class="view"><div class="mm ' +
    (wk ? 'two' : 'one') +
    '"><div class="mmL">' +
    projCard +
    feedCard +
    tasksHtml +
    '</div>' +
    actCard +
    '</div></div>'
  );
}
function drawAct() {
  var svg = $('actSvg');
  if (!svg) return;
  var W = svg.clientWidth || 600,
    H = 230,
    L = 30,
    R = 12,
    T = 14,
    B = 26,
    d = S.weekly.slice();
  d[d.length - 1] = Math.max(d[d.length - 1], 0);
  var mx = Math.ceil(Math.max.apply(null, d) / 4) * 4 + 4,
    x = function (i: number) {
      return L + (i * (W - L - R)) / (d.length - 1);
    },
    y = function (v: number) {
      return T + (H - T - B) * (1 - v / mx);
    };
  var g =
    '<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1FB5BD" stop-opacity=".28"/><stop offset="1" stop-color="#1FB5BD" stop-opacity="0"/></linearGradient></defs>';
  for (var v = 0; v <= mx; v += mx / 4)
    g +=
      '<line class="gl" x1="' +
      L +
      '" x2="' +
      (W - R) +
      '" y1="' +
      y(v) +
      '" y2="' +
      y(v) +
      '"/><text x="' +
      (L - 8) +
      '" y="' +
      (y(v) + 3) +
      '" text-anchor="end">' +
      v +
      '</text>';
  d.forEach(function (v, i) {
    if (i % 2 === 0 || i === d.length - 1)
      g +=
        '<text x="' +
        x(i) +
        '" y="' +
        (H - 6) +
        '" text-anchor="middle">' +
        (i === d.length - 1 ? 'nay' : 'T-' + (d.length - 1 - i)) +
        '</text>';
  });
  var p = 'M' + x(0) + ',' + y(d[0]);
  for (var i = 1; i < d.length; i++) {
    var mxp = (x(i - 1) + x(i)) / 2;
    p += ' C' + mxp + ',' + y(d[i - 1]) + ' ' + mxp + ',' + y(d[i]) + ' ' + x(i) + ',' + y(d[i]);
  }
  g +=
    '<path d="' +
    esc(p) +
    ' L' +
    x(d.length - 1) +
    ',' +
    y(0) +
    ' L' +
    x(0) +
    ',' +
    y(0) +
    'Z" fill="url(#ag)"/><path d="' +
    esc(p) +
    '" fill="none" stroke="var(--gt)" stroke-width="2.5" stroke-dasharray="2000" stroke-dashoffset="2000"><animate attributeName="stroke-dashoffset" to="0" dur="1.4s" fill="freeze" calcMode="spline" keySplines=".4 0 .2 1"/></path>';
  d.forEach(function (v, i) {
    g +=
      '<circle cx="' +
      x(i) +
      '" cy="' +
      y(v) +
      '" r="' +
      (i === d.length - 1 ? 5 : 3) +
      '" fill="' +
      (i === d.length - 1 ? '#1FB5BD' : '#fff') +
      '" stroke="var(--gt)" stroke-width="2"/>';
  });
  g += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent" id="actHit"/>';
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.innerHTML = g;
  svg.onmousemove = function (e: MouseEvent) {
    var r = svg.getBoundingClientRect(),
      px = ((e.clientX - r.left) * W) / r.width,
      i = Math.max(
        0,
        Math.min(d.length - 1, Math.round((px - L) / ((W - L - R) / (d.length - 1)))),
      );
    var t = $('actTip');
    t.innerHTML =
      (i === d.length - 1 ? 'Tuần này' : 'Tuần T-' + (d.length - 1 - i)) + '<br>' + d[i] + ' bước';
    t.style.left = 6 + (x(i) * r.width) / W + 'px';
    t.style.top = 4 + (y(d[i]) * r.height) / H + 'px';
    t.classList.add('on');
  };
  svg.onmouseleave = function () {
    $('actTip').classList.remove('on');
  };
}

export { vArchive, vMenu, drawAct };
