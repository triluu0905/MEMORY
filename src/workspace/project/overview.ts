import { cardHead } from '../../ui/card-head';
import { showDate } from '../../ui/date';
import { iconSvg } from '../../ui/icon';
import { btnClass } from '../../ui/button';
import type { Project } from '../../lib/workspace-types';
import { codeOf, condVal, finalYield, walk } from '../core/tree';
import { emptyBlock, esc, fmt } from '../core/util';
import { outRows } from './output';
import { S } from '../core/state';
import { href } from '../core/route';
import { trialProgress } from '../../lib/trial-progress';
import { purposeBlock, ownersBlock, tasksBlock } from './task-ui';
/* ---------- project tabs and overview ---------- */
/* Overview blocks the user can hide. The choice is per browser and applies to every project. */
var OVKEY = 'memory.overview.hidden';
var OVBLOCKS: string[][] = [
  ['kpiSamples', 'Thẻ Mẫu (lần thử)'],
  ['kpiDone', 'Thẻ Lần thử đã hoàn thành'],
  ['kpiYield', 'Thẻ Hiệu suất trung bình'],
  ['kpiSub', 'Thẻ Dự án con'],
  ['samples', 'Bảng Mẫu thí nghiệm'],
  ['subs', 'Danh sách Dự án con'],
  ['feed', 'Hoạt động gần đây'],
  ['purpose', 'Mục đích dự án'],
  ['owners', 'Chủ dự án'],
  ['tasks', 'Phụ trách bước'],
];
function ovHidden(): string[] {
  try {
    var v = JSON.parse(localStorage.getItem(OVKEY) || '[]');
    return Array.isArray(v)
      ? v.filter(function (x) {
          return typeof x === 'string';
        })
      : [];
  } catch (e) {
    return [];
  }
}
function ovSave(list: string[]) {
  try {
    if (list.length) localStorage.setItem(OVKEY, JSON.stringify(list));
    else localStorage.removeItem(OVKEY);
  } catch (e) {
    /* storage unavailable */
  }
}
function ovToggle(id: string) {
  var h = ovHidden(),
    i = h.indexOf(id);
  if (i > -1) h.splice(i, 1);
  else h.push(id);
  ovSave(h);
}
function ovReset() {
  ovSave([]);
}
function ovApply() {
  var off: string[] = [];
  document.querySelectorAll('.ctxmenu [data-block]').forEach(function (el) {
    if (el.getAttribute('aria-checked') !== 'true')
      off.push((el as HTMLElement).dataset.block || '');
  });
  ovSave(off);
}
function ovMenuItems() {
  var h = ovHidden();
  return [{ heading: 'Chọn khối hiện trên Tổng quan' } as any]
    .concat(
      OVBLOCKS.map(function (b) {
        return {
          label: b[1],
          checked: h.indexOf(b[0]) === -1,
          keepOpen: true,
          data: { block: b[0] },
        };
      }),
    )
    .concat([
      { separator: true } as any,
      { label: 'Chọn tất cả', keepOpen: true, selectAll: true } as any,
      { label: 'Áp dụng', act: 'ovApply', primary: true } as any,
    ]);
}
var PTABS = [
  ['overview', 'Tổng quan', 'i-home', 'Tổng quan dự án'],
  ['work', 'Thí nghiệm', 'i-flask', 'Ghi số liệu từng lần thử'],
  ['output', 'Output', 'i-pin', 'Kết quả đã ghim để so sánh'],
  ['process', 'Quy trình', 'i-sub', 'Bước và người phụ trách'],
];
function projTree(p: Project): Project[] {
  var a: Project[] = [];
  walk([p], function (x) {
    a.push(x);
  });
  return a;
}
function ovBtn() {
  var hid = ovHidden();
  return (
    '<button type="button" ' +
    btnClass(['sm'], 'ovbtn') +
    ' data-act="ovMenu" aria-haspopup="menu" title="Chọn khối hiện trên màn hình Tổng quan">' +
    iconSvg('gear') +
    'Tùy chỉnh' +
    (hid.length ? ' <small>(' + hid.length + ' ẩn)</small>' : '') +
    '</button>'
  );
}
function ptabsBar(p: Project, tab: string) {
  return (
    '<div class="ptabrow"><nav class="ptabs" role="tablist" aria-label="Các phần của dự án">' +
    PTABS.map(function (t) {
      var on = t[0] === tab;
      return (
        '<a role="tab" aria-selected="' +
        on +
        '" class="ptab' +
        (on ? ' on' : '') +
        '" title="' +
        t[3] +
        '" href="' +
        esc(href('project', p.id, t[0])) +
        '">' +
        iconSvg(t[2]) +
        '<span class="pl"><b>' +
        t[1] +
        '</b><small>' +
        t[3] +
        '</small></span>' +
        (t[0] === 'process'
          ? '<span class="cnt">' + p.processes.length + '</span>'
          : t[0] === 'flows'
            ? '<span class="cnt">' + p.flows.length + '</span>'
            : t[0] === 'output'
              ? '<span class="cnt">' + outRows(p).length + '</span>'
              : '') +
        '</a>'
      );
    }).join('') +
    '</nav>' +
    (tab === 'overview' ? ovBtn() : '') +
    '</div>'
  );
}
function feedBlock(p: Project, tr: Project[], max: number) {
  var ids = tr.map(function (x) {
      return x.id;
    }),
    lg = S.log
      .filter(function (l) {
        return !!l.p && ids.indexOf(l.p) > -1;
      })
      .slice(0, max);
  return (
    '<section class="card ovc tk-blk" aria-labelledby="ovh-feed">' +
    cardHead({ title: 'Hoạt động gần đây', note: 'Trong dự án này', tag: 'h2', id: 'ovh-feed' }) +
    (lg.length
      ? '<ul class="feed">' +
        lg
          .map(function (l) {
            return (
              '<li>' +
              esc(
                String(l.m || '')
                  .replace(/<\/?b>/g, '')
                  .replace(/&lt;/g, '<')
                  .replace(/&gt;/g, '>'),
              ) +
              '<span class="t">' +
              showDate(l.t || null) +
              '</span></li>'
            );
          })
          .join('') +
        '</ul>'
      : '<p class="mt" style="margin:0 14.4px 14.4px">Chưa có hoạt động.</p>') +
    '</section>'
  );
}
function vOverview(p: Project) {
  var hid = ovHidden(),
    show = function (id: string) {
      return hid.indexOf(id) < 0;
    };
  var tr = projTree(p),
    list: any[] = [],
    steps = 0,
    done = 0,
    yl: number[] = [],
    best: any = null;
  tr.forEach(function (x) {
    x.samples.forEach(function (s) {
      list.push({ p: x, s: s });
      var sp = trialProgress([s]);
      steps += sp.total;
      done += sp.done;
      var y = finalYield(s);
      if (y != null) {
        yl.push(y);
        if (!best || y > best.y) best = { y: y, s: s };
      }
    });
  });
  var avg = yl.length
      ? yl.reduce(function (a, b) {
          return a + b;
        }, 0) / yl.length
      : null,
    pct = steps ? Math.round((done / steps) * 100) : 0;
  var k = function (
    ic: string,
    v: string | number,
    lb: string,
    ft: string,
    bar: number,
    act?: string,
  ) {
    return (
      '<div class="ovk"' +
      (act ? ' data-ptab="' + act + '"' : '') +
      '><span class="sym">' +
      iconSvg(ic) +
      '</span><div class="v">' +
      v +
      '</div><div class="lb">' +
      lb +
      '</div><div class="pb"><i style="width:' +
      bar +
      '%"></i></div><div class="ft">' +
      ft +
      '</div></div>'
    );
  };
  var kp =
    (show('kpiSamples')
      ? k('i-flask', list.length, 'Mẫu (lần thử)', 'Trong ' + tr.length + ' dự án', 100, 'work')
      : '') +
    (show('kpiDone')
      ? k(
          'i-ok',
          done + '<small>/' + steps + '</small>',
          'Lần thử đã hoàn thành',
          'Tiến độ ' + pct + ' %',
          pct,
        )
      : '') +
    (show('kpiYield')
      ? k(
          'i-chart',
          avg == null ? '—' : fmt(avg, 1) + '<small>%</small>',
          'Hiệu suất trung bình',
          best
            ? 'Cao nhất: ' + esc(best.s.code) + ' · ' + fmt(best.y, 1) + ' %'
            : 'Chưa có hiệu suất',
          avg == null ? 0 : Math.min(100, avg),
        )
      : '') +
    (show('kpiSub')
      ? k(
          'i-sub',
          p.children.length,
          'Dự án con',
          p.children.length ? 'Bấm tên bên phải để mở' : 'Chưa có dự án con',
          p.children.length ? 100 : 0,
        )
      : '');
  var nk = ['kpiSamples', 'kpiDone', 'kpiYield', 'kpiSub'].filter(show).length;
  var top = (show('purpose') ? purposeBlock(p) : '') + (show('owners') ? ownersBlock(p) : '');
  /* Recent activity sits beside the tasks card, so the row has no empty right side. */
  var beside = show('tasks') && show('feed');
  var tkh =
    (show('purpose') && show('owners') ? '<div class="tk-pair">' + top + '</div>' : top) +
    (beside
      ? '<div class="tk-pair">' + tasksBlock(p) + feedBlock(p, tr, 12) + '</div>'
      : show('tasks')
        ? tasksBlock(p)
        : '');
  var h = '' + tkh + (nk ? '<div class="ovgrid" style="--ovn:' + nk + '">' + kp + '</div>' : '');
  var mx = Math.max.apply(null, yl.concat([1]));
  var multi = tr.length > 1;
  var rows = list
    .map(function (o) {
      var s = o.s,
        y = finalYield(s),
        T = condVal(s, 'temp'),
        t = condVal(s, 'time'),
        sp = trialProgress([s]),
        dn = sp.done,
        tn = sp.total;
      return (
        '<tr data-gosample="' +
        esc(s.id) +
        '" data-pp="' +
        esc(o.p.id) +
        '" tabindex="0"><td><b class="mono scode">' +
        esc(s.code) +
        '</b></td>' +
        (multi ? '<td><span class="pnm">' + esc(o.p.name) + '</span></td>' : '') +
        '<td class="c' +
        (tn && dn === tn ? ' full' : '') +
        '">' +
        dn +
        '/' +
        tn +
        '</td><td>' +
        (T != null ? '<span class="chp"><i>T</i>' + fmt(T, 1) + ' °C</span>' : '') +
        (t != null ? '<span class="chp"><i>t</i>' + fmt(t, 1) + ' min</span>' : '') +
        (T == null && t == null ? '<span class="onone">—</span>' : '') +
        '</td><td><div class="ybar">' +
        (y == null
          ? '<span class="onone">Chưa có</span>'
          : '<div class="tr"><i style="width:' +
            (y / mx) * 100 +
            '%"></i></div><b>' +
            fmt(y, 1) +
            ' %</b>') +
        '</div></td></tr>'
      );
    })
    .join('');
  var left =
    '<section class="card ovc" aria-labelledby="ovh-samples">' +
    cardHead({
      title: 'Mẫu thí nghiệm',
      note: 'Bấm một mẫu để mở trong tab Thí nghiệm',
      end:
        '<a ' +
        btnClass(['sm']) +
        ' href="' +
        esc(href('project', p.id, 'work')) +
        '">' +
        iconSvg('flask') +
        'Thí nghiệm</a>',
      tag: 'h2',
      id: 'ovh-samples',
    }) +
    (list.length
      ? '<div class="ovtw"><table class="ovt"><thead><tr><th>Mẫu</th>' +
        (multi ? '<th>Dự án</th>' : '') +
        '<th class="c">Lần thử xong</th><th>Điều kiện chính</th><th>Hiệu suất</th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div>'
      : emptyBlock(
          'flask',
          'Chưa có mẫu',
          'Thêm mẫu đầu tiên để bắt đầu ghi số liệu.',
          '<button ' +
            btnClass(['pri']) +
            ' data-act="addSample">' +
            iconSvg('plus') +
            'Thêm mẫu</button>',
        )) +
    '</section>';
  var right = '';
  if (show('subs') && p.children.length)
    right +=
      '<section class="card ovc" aria-labelledby="ovh-subs">' +
      cardHead({
        title: 'Dự án con',
        note: p.children.length + ' nhánh thí nghiệm',
        tag: 'h2',
        id: 'ovh-subs',
      }) +
      '<div class="ovsub">' +
      p.children
        .map(function (c) {
          var n = 0;
          walk([c], function (x) {
            n += x.samples.length;
          });
          return (
            '<button data-goP="' +
            esc(c.id) +
            '"><i class="' +
            (c.status === 'done' ? 'done' : '') +
            '"></i><span class="mono pcode">' +
            codeOf(c) +
            '</span><span class="nm">' +
            esc(c.name) +
            '</span><span class="mt">' +
            n +
            ' mẫu</span></button>'
          );
        })
        .join('') +
      '</div></section>';
  if (show('feed') && !beside) right += feedBlock(p, tr, 6).replace(' tk-blk', '');
  var L = show('samples') ? '<div class="ovL">' + left + '</div>' : '',
    R = right ? '<div class="ovR">' + right + '</div>' : '';
  if (!nk && !L && !R && !tkh)
    return (
      h +
      emptyBlock(
        'gear',
        'Đã ẩn mọi khối',
        'Bấm Tùy chỉnh để hiện lại các khối của màn hình Tổng quan.',
        '<button ' + btnClass(['pri']) + ' data-act="ovReset">Hiện tất cả</button>',
      )
    );
  return (
    h + (L || R ? '<div class="ovmain' + (L && R ? '' : ' one') + '">' + L + R + '</div>' : '')
  );
}

export { projTree, ptabsBar, vOverview, ovToggle, ovReset, ovApply, ovMenuItems };
