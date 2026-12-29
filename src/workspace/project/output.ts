import { wsCols, wsHidden } from './table-columns';
import { zoomCtl } from './zoom';
import { ownLayout } from './table-layout-store';
import { hiddenCount, layoutButtons } from './table-layout-bar';
import { auth } from '../../lib/auth';
import { VIEW_MODES, viewMode } from './sample-view';
import type { OutputConfig, Project, Sample, TrialStep } from '../../lib/workspace-types';
import {
  csvText,
  fieldExport,
  fieldLines,
  fieldLinesHtml,
  trialStepOf,
} from '../../lib/field-export';
import { condTxt, resTxt } from '../export/report';
import { S } from '../core/state';
import { projTree } from './overview';
import { codeOf, findP, findStep } from '../core/tree';
import { emptyBlock, esc, fdate } from '../core/util';
import { concSum, condSum, imgCell, resSum } from './cells';
import { procSel, stChip } from './process';
import { isPresent, trialProgress } from '../../lib/trial-progress';
import { dhead, openDlg } from '../dialogs/dialogs';
import { grpCollapsed, grpSet } from './project';
/* ---------- output ---------- */
var OCOLS = [
  ['res', 'Kết quả'],
  ['cond', 'Điều kiện'],
  ['chems', 'Hóa chất & định lượng'],
  ['img', 'Hình ảnh'],
  ['note', 'Ghi chú'],
];
function isPin(st: TrialStep) {
  return !!(st.out && st.out.on);
}
type OutRow = { p: Project; s: Sample; st: TrialStep; i: number; pin?: boolean };
/** Results, then the active fields of the step that have a value. */
function outRes(o: OutRow) {
  return resTxt(o.st).concat(fieldLines(trialStepOf(o.p, o.s, o.i), o.st));
}
function outCfg(p: Project) {
  // A copy, never a write: a write while showing a screen would become an undo step.
  const c: Partial<OutputConfig> = p.outCfg && typeof p.outCfg === 'object' ? p.outCfg : {};
  const cols = { ...(c.cols || { res: 1, cond: 1, chems: 1, img: 1, note: 0 }) };
  return { ...c, mode: c.mode === 'pin' ? 'pin' : 'all', cols } as OutputConfig;
}
function outSel(p: Project) {
  var m = S.open.outSel || {},
    v = m[p.id];
  if (
    !v ||
    v === 'all' ||
    !p.children.some(function (c) {
      return c.id === v;
    })
  )
    return 'all';
  return v;
}
function outScope(p: Project) {
  var v = outSel(p);
  return projTree((v !== 'all' && findP(v)) || p);
}
function outRows(p: Project) {
  var c = outCfg(p),
    rows: any[] = [];
  outScope(p).forEach(function (x) {
    x.samples.forEach(function (sm) {
      sm.steps.forEach(function (st, i) {
        if (!isPresent(st)) return;
        var o = { p: x, s: sm, st: st, i: i, pin: isPin(st) };
        if (o.pin || (c.mode === 'all' && outRes(o).length)) rows.push(o);
      });
    });
  });
  return rows;
}
function pinRows(p: Project) {
  var rows: any[] = [];
  outScope(p).forEach(function (x) {
    x.samples.forEach(function (sm) {
      sm.steps.forEach(function (st, i) {
        if (isPresent(st) && isPin(st)) rows.push({ p: x, s: sm, st: st, i: i });
      });
    });
  });
  return rows.sort(function (a, b) {
    return (b.st.out.t || 0) - (a.st.out.t || 0);
  });
}
/** `own` holds chips that are already HTML: the custom fields, which English must not change. */
function ochips(a: string[], own: string[] = []) {
  return a.length + own.length
    ? '<div class="ochips">' +
        a
          .map(function (x) {
            return '<span>' + esc(x) + '</span>';
          })
          .concat(own)
          .join('') +
        '</div>'
    : '';
}
function chemTxt(st: TrialStep) {
  return st.chems
    .filter(function (c) {
      return c.name;
    })
    .map(function (c) {
      return c.name + (c.amount ? ' ' + c.amount + ' ' + (c.unit || '') : '');
    });
}
function stepLbl(sm: Sample, i: number) {
  return sm.code + ' · bước ' + (i + 1);
}
function outCell(k: string, o: OutRow) {
  var st = o.st;
  return k === 'res'
    ? ochips(resTxt(st), fieldLinesHtml(trialStepOf(o.p, o.s, o.i), st, esc))
    : k === 'cond'
      ? ochips(condTxt(st))
      : k === 'chems'
        ? ochips(chemTxt(st))
        : k === 'img'
          ? st.images.length
            ? imgCell(st)
            : ''
          : st.note
            ? '<span class="otx">' + esc(st.note) + '</span>'
            : '';
}
function outScopeBar(p: Project) {
  if (!p.children.length) return '';
  var v = outSel(p),
    cnt = function (list: Project[]) {
      var n = 0;
      list.forEach(function (x) {
        n += x.samples.length;
      });
      return n + ' mẫu';
    };
  return (
    '<div class="card oscope"><span class="wtl">Xem kết quả của</span><div class="pchips">' +
    ['all']
      .concat(
        p.children.map(function (c) {
          return c.id;
        }),
      )
      .map(function (id) {
        var on = v === id,
          c = (id === 'all' ? p : findP(id)) || p;
        return (
          '<button type="button" class="pchip' +
          (on ? ' on' : '') +
          '" data-act="outSel" data-k="' +
          esc(id) +
          '"><span class="pn">' +
          (id === 'all' ? 'Toàn bộ dự án' : esc(codeOf(c) + ' · ' + c.name)) +
          '</span><small>' +
          cnt(projTree(c)) +
          '</small></button>'
        );
      })
      .join('') +
    '</div></div>'
  );
}
function vOutput(p: Project) {
  var cfg = outCfg(p),
    rows = outRows(p),
    pins = pinRows(p),
    C = cfg.cols;
  var h =
    outScopeBar(p) +
    '<div class="card wtool"><div class="seg" role="group" aria-label="Hiển thị"><button type="button" data-act="outMode" data-k="all" aria-pressed="' +
    (cfg.mode === 'all') +
    '" class="' +
    (cfg.mode === 'all' ? 'on' : '') +
    '">Kết quả và mục ghim</button><button type="button" data-act="outMode" data-k="pin" aria-pressed="' +
    (cfg.mode === 'pin') +
    '" class="' +
    (cfg.mode === 'pin' ? 'on' : '') +
    '">Chỉ mục đã ghim</button></div><span class="wtl">Dữ liệu hiển thị</span><div class="ocols">' +
    OCOLS.map(function (c) {
      return (
        '<button type="button" data-act="outCol" data-k="' +
        c[0] +
        '" class="' +
        (C[c[0]] ? 'on' : '') +
        '" aria-pressed="' +
        !!C[c[0]] +
        '">' +
        (C[c[0]] ? '✓ ' : '') +
        c[1] +
        '</button>'
      );
    }).join('') +
    '</div><span class="sp"></span><button type="button" class="btn sm" data-act="outCsv"><svg class="i"><use href="#i-down"/></svg>Xuất CSV</button></div>';
  if (!pins.length && !rows.length)
    return (
      h +
      emptyBlock(
        'chart',
        'Chưa có kết quả hay mục ghim',
        'Nhập kết quả hoặc bấm biểu tượng ghim ở cột Bước trong tab Thí nghiệm.',
      )
    );
  h +=
    '<section class="osec"><div class="osh"><h3>Mục được nhắc tới</h3></div>' +
    (pins.length
      ? '<div class="opins">' +
        pins
          .map(function (o) {
            var st = o.st,
              f = st.out.f || {},
              body = '',
              nm: any = {
                res: 'Kết quả',
                cond: 'Điều kiện',
                chems: 'Hóa chất',
                img: 'Hình ảnh',
                note: 'Ghi chú',
                proc: 'Quy trình',
              };
            ['res', 'cond', 'chems', 'proc', 'note', 'img'].forEach(function (k) {
              if (!f[k]) return;
              var v =
                k === 'proc'
                  ? st.procText
                    ? '<span class="otx">' + esc(st.procText) + '</span>'
                    : ''
                  : outCell(k, o);
              if (v)
                body += '<div class="orw"><span>' + nm[k] + '</span><div>' + v + '</div></div>';
            });
            return (
              '<article class="opin"><header><b>' +
              stChip(o) +
              '</b><span class="pcode mono">' +
              esc(codeOf(o.p)) +
              '</span><span class="mut">' +
              (st.date ? fdate(st.date) : '') +
              '</span><span class="sp"></span><button type="button" class="x" data-act="pin" data-step="' +
              esc(st.id) +
              '" title="Sửa mục ghim" aria-label="Sửa mục ghim"><svg class="i"><use href="#i-edit"/></svg></button></header>' +
              (st.out.memo ? '<p class="omemo">' + esc(st.out.memo) + '</p>' : '') +
              (body || '<p class="mt">Chưa có dữ liệu ở các mục đã chọn.</p>') +
              '<footer><button type="button" class="lnk" data-gosample="' +
              esc(o.s.id) +
              '" data-pp="' +
              esc(o.p.id) +
              '">Mở trong tab Thí nghiệm →</button></footer></article>'
            );
          })
          .join('') +
        '</div>'
      : '<p class="mt">Chưa ghim mục nào. Bấm biểu tượng ghim ở cột Bước trong tab Thí nghiệm.</p>') +
    '</section>';
  if (cfg.mode === 'all') {
    var cols = OCOLS.filter(function (c) {
      return C[c[0]];
    });
    h +=
      '<section class="osec"><div class="osh"><h3>Output theo bước</h3>' +
      (rows.length ? '<span>' + rows.length + ' lần thử</span>' : '') +
      '</div>' +
      (rows.length
        ? '<div class="card" style="overflow:hidden"><div class="tblwrap"><table class="lab otb"><thead><tr><th class="nar"></th><th>Mẫu · bước</th><th>Ngày</th>' +
          cols
            .map(function (c) {
              return '<th>' + c[1] + '</th>';
            })
            .join('') +
          '</tr></thead><tbody>' +
          rows
            .map(function (o) {
              var st = o.st;
              return (
                '<tr' +
                (o.pin ? ' class="pinned"' : '') +
                '><td><button type="button" class="x pinb' +
                (o.pin ? ' on' : '') +
                '" data-act="' +
                (o.pin ? 'pin' : 'pinQuick') +
                '" data-step="' +
                esc(st.id) +
                '" title="' +
                (o.pin ? 'Đã ghim, bấm để sửa' : 'Ghim mục này') +
                '" aria-label="Ghim"><svg class="i"><use href="#i-pin"/></svg></button></td><td><span class="lnk" data-gosample="' +
                esc(o.s.id) +
                '" data-pp="' +
                esc(o.p.id) +
                '" tabindex="0">' +
                stChip(o) +
                '</span><div class="pcode mono">' +
                esc(codeOf(o.p)) +
                '</div></td><td class="mut">' +
                (st.date ? fdate(st.date) : '–') +
                '</td>' +
                cols
                  .map(function (c) {
                    return '<td>' + (outCell(c[0], o) || '<span class="mut">–</span>') + '</td>';
                  })
                  .join('') +
                '</tr>'
              );
            })
            .join('') +
          '</tbody></table></div></div>'
        : '<p class="mt">Chưa có kết quả.</p>') +
      '</section>';
  }
  return h;
}
function outCsv(p: Project) {
  var C = outCfg(p).cols,
    fields = fieldExport(C.res ? outScope(p) : []),
    hd = ['Dự án', 'Mẫu', 'Bước', 'Ngày', 'Ghim', 'Ghi chú nhắc'];
  if (C.res) hd.push('Kết quả');
  if (C.cond) hd.push('Điều kiện');
  if (C.chems) hd.push('Hóa chất');
  if (C.img) hd.push('Số tệp');
  if (C.note) hd.push('Ghi chú');
  var out = [hd.concat(fields.heads)];
  outRows(p).forEach(function (o) {
    var st = o.st,
      r: any[] = [
        codeOf(o.p) + ' ' + o.p.name,
        o.s.code,
        o.i + 1,
        st.date || '',
        o.pin ? 'x' : '',
        o.pin ? st.out.memo || '' : '',
      ];
    if (C.res) r.push(resTxt(st).join('; '));
    if (C.cond) r.push(condTxt(st).join('; '));
    if (C.chems) r.push(chemTxt(st).join('; '));
    if (C.img) r.push(st.images.length);
    if (C.note) r.push(st.note || '');
    out.push(r.concat(fields.texts(trialStepOf(o.p, o.s, o.i), st)));
  });
  return csvText(out);
}
function pinDlg(id: string) {
  var f = findStep(id);
  if (!f) return;
  var o: Partial<NonNullable<typeof f.st.out>> = f.st.out || {},
    fd = o.f || { res: 1, cond: 1, chems: 1, img: 1, note: 1, proc: 0 },
    idx = f.s.steps.indexOf(f.st) + 1;
  var F = [
    ['res', 'Kết quả'],
    ['cond', 'Điều kiện'],
    ['chems', 'Hóa chất & định lượng'],
    ['proc', 'Cách làm'],
    ['note', 'Ghi chú'],
    ['img', 'Hình ảnh'],
  ];
  openDlg(
    dhead('Output', 'Ghim ' + esc(f.s.code) + ' · bước ' + idx + ' sang Output') +
      '<div class="db"><div class="fs"><small>Dữ liệu hiển thị ở Output</small><div class="pinf">' +
      F.map(function (x) {
        return (
          '<label class="ock"><input type="checkbox" data-pinf="' +
          x[0] +
          '"' +
          (fd[x[0]] ? ' checked' : '') +
          '>' +
          x[1] +
          '</label>'
        );
      }).join('') +
      '</div></div><div class="fs"><small>Ghi chú nhắc tới</small><textarea class="ta" id="pinMemo" placeholder="Vì sao cần nhắc tới kết quả này? Ví dụ: điều kiện tốt nhất, dùng làm chuẩn cho mẻ sau.">' +
      esc(o.memo || '') +
      '</textarea></div></div><div class="df">' +
      (o.on
        ? '<button class="btn dg" data-act="pinOff" data-step="' +
          esc(id) +
          '" style="margin-right:auto">Bỏ ghim</button>'
        : '') +
      '<button class="btn" data-act="close">Hủy</button><button class="btn pri" data-act="pinSave" data-step="' +
      esc(id) +
      '"><svg class="i"><use href="#i-pin"/></svg>' +
      (o.on ? 'Lưu' : 'Ghim sang Output') +
      '</button></div>',
  );
}
function wsTray(p: Project, columns: boolean): string {
  if (!S.open.wsTools) return '';
  var h = wsHidden(p),
    dense = !!S.open.wsDense,
    dk = S.open.wspPos,
    dock = dk === 'left' || dk === 'top' || dk === 'right' ? (dk as string) : 'hide';
  var seg = function (act: string, key: string, items: string[][], cur: string, label: string) {
    return (
      '<div class="seg" role="group" aria-label="' +
      label +
      '">' +
      items
        .map(function (i) {
          return (
            '<button type="button" data-act="' +
            act +
            '" data-' +
            key +
            '="' +
            i[0] +
            '" aria-pressed="' +
            (cur === i[0]) +
            '" class="icn' +
            (cur === i[0] ? ' on' : '') +
            '" title="' +
            i[1] +
            '" aria-label="' +
            i[1] +
            '"><svg class="i"><use href="#' +
            i[2] +
            '"/></svg></button>'
          );
        })
        .join('') +
      '</div>'
    );
  };
  var cols = wsCols(p)
    .map(function (c) {
      var on = h.indexOf(c[0]) === -1;
      return (
        '<button type="button" class="chipt' +
        (on ? ' on' : '') +
        '" data-act="wsCol" data-col="' +
        c[0] +
        '" aria-pressed="' +
        on +
        '">' +
        c[1] +
        '</button>'
      );
    })
    .join('');
  // An own layout replaces the column chooser and the row density (R9).
  const layouts = auth.features().tableLayout && viewMode(p) === 'full';
  const own = layouts && !!ownLayout(p.id);
  return (
    '<div class="wtray" id="wsTray" role="group" aria-label="Tùy chỉnh bảng thí nghiệm">' +
    (layouts ? layoutButtons(own) : '') +
    (columns && !own
      ? '<div class="tcols"><div class="chips" role="group" aria-label="Cột hiển thị">' +
        cols +
        '</div></div>'
      : '') +
    (own
      ? ''
      : '<div class="tg"><span class="wtl">Mật độ hàng</span>' +
        seg(
          'wsDense',
          'v',
          [
            ['0', 'Thoải mái', 'i-rows'],
            ['1', 'Gọn', 'i-rows-dense'],
          ],
          dense ? '1' : '0',
          'Mật độ hàng',
        ) +
        '</div>') +
    '<div class="tg"><span class="wtl">Thu phóng</span>' +
    zoomCtl() +
    '</div><div class="tg"><span class="wtl">Vị trí quy trình</span>' +
    seg(
      'wsDockSet',
      'dock',
      [
        ['left', 'Trái', 'i-panel-left'],
        ['top', 'Trên', 'i-panel-top'],
        ['right', 'Phải', 'i-panel-right'],
        ['hide', 'Ẩn', 'i-eye-off'],
      ],
      dock,
      'Vị trí quy trình',
    ) +
    '</div></div>'
  );
}
function wsToolbar(p: Project) {
  var wm = viewMode(p),
    prog = trialProgress(p.samples, { processId: procSel(p).id }),
    tot = prog.total,
    dn = prog.done;
  var gall = grpAllKeys(p),
    gcn = grpCollapsed(p.id).filter(function (k) {
      return gall.indexOf(k) > -1;
    }).length;
  // An own layout draws the full view, so there the count is the columns it hides.
  const layout = wm === 'full' ? ownLayout(p.id) : null;
  const hidden = layout ? hiddenCount(p, layout) : wsHidden(p).length;
  return (
    '<div class="wtool">' +
    (p.processes.length > 1
      ? '<button type="button" class="btn sm wproc" data-act="procMenu" aria-haspopup="menu" aria-label="Chọn quy trình" title="Chọn quy trình"><span>' +
        esc(procSel(p).name) +
        '</span><svg class="i" style="transform:rotate(90deg)"><use href="#i-right"/></svg></button>'
      : '') +
    '<span class="wtl">Hiển thị</span><div class="seg" role="group" aria-label="Chế độ hiển thị">' +
    VIEW_MODES.map(function (m) {
      return (
        '<button type="button" data-act="wsMode" data-k="' +
        m[0] +
        '" aria-pressed="' +
        (wm === m[0]) +
        '" class="' +
        (wm === m[0] ? 'on' : '') +
        '" title="' +
        m[2] +
        '">' +
        m[1] +
        '</button>'
      );
    }).join('') +
    '</div>' +
    // A viewer may arrange their own view, so this button stays usable for them (Q4).
    '<span class="wtanc"><button type="button" class="btn sm" data-act="wsTools"' +
    (auth.features().tableLayout ? ' data-tlay="tools"' : '') +
    ' aria-expanded="' +
    !!S.open.wsTools +
    '" aria-controls="wsTray" aria-haspopup="true" title="Chọn cột, mật độ hàng, thu phóng, vị trí quy trình"><svg class="i"><use href="#i-gear"/></svg>Tùy chỉnh' +
    (wm !== 'sample' && hidden ? ' <small>(' + hidden + ' cột ẩn)</small>' : '') +
    '</button>' +
    wsTray(p, wm !== 'sample') +
    '</span>' +
    '<span class="sp"></span><span class="stprog' +
    (tot && dn === tot ? ' all' : '') +
    '" title="Số mẫu thử đã hoàn thành"><i style="--w:' +
    (tot ? (dn / tot) * 100 : 0) +
    '%"></i><b>' +
    dn +
    '/' +
    tot +
    '</b><span class="sr"> mẫu thử hoàn thành</span></span><button type="button" class="btn sm" data-act="wsMore" aria-haspopup="menu" title="Mở rộng, thu nhỏ, xuất dữ liệu"><svg class="i"><use href="#i-dots"/></svg>Thêm</button></div>'
  );
}
function sumRow(s: Sample, st: TrialStep, i: number, sty: string, fields: string) {
  var ch = st.chems
      .filter(function (c) {
        return c.name || c.amount;
      })
      .map(function (c) {
        return esc(c.name) + (c.amount ? ' ' + esc(c.amount) + ' ' + esc(c.unit || '') : '');
      })
      .join(', '),
    pt = String(st.procText || '').split('\n')[0],
    no = '<span class="mut">–</span>';
  return (
    '<tr class="sumr' +
    (st.done ? ' done' : '') +
    '" data-sid="' +
    esc(s.id) +
    '"' +
    (sty ? ' style="' + sty + '"' : '') +
    '><td class="no"><b class="mono">' +
    esc(s.code) +
    '</b></td><td><div class="otx">' +
    (pt ? esc(pt) : no) +
    '</div></td><td><div class="otx">' +
    (ch || no) +
    '</div></td><td>' +
    concSum(st) +
    '</td><td>' +
    condSum(st) +
    '</td><td>' +
    resSum(st) +
    '</td>' +
    fields +
    '<td>' +
    imgCell(st) +
    '</td><td>' +
    (st.note ? '<span class="otx">' + esc(st.note) + '</span>' : no) +
    '</td></tr>'
  );
}
function grpExpandAll(pid: string) {
  grpSet(pid, []);
}
function grpAllKeys(p: Project): number[] {
  var out: number[] = [];
  p.processes.forEach(function (pr, pi) {
    var mx = 0;
    p.samples.forEach(function (x) {
      if (x.processId === pr.id) mx = Math.max(mx, x.steps.length);
    });
    for (var g = 0; g < mx; g++) out.push(pi * 1000 + g);
  });
  return out;
}
function grpCollapseAll(p: Project) {
  grpSet(p.id, grpAllKeys(p));
}
function ago(t: number | undefined) {
  if (!t) return '';
  var d = (Date.now() - t) / 6e4;
  if (d < 1) return 'vừa xong';
  if (d < 60) return Math.round(d) + ' phút trước';
  if (d < 1440) return Math.round(d / 60) + ' giờ trước';
  var x = new Date(t);
  return (
    String(x.getDate()).padStart(2, '0') +
    '/' +
    String(x.getMonth() + 1).padStart(2, '0') +
    ' ' +
    String(x.getHours()).padStart(2, '0') +
    ':' +
    String(x.getMinutes()).padStart(2, '0')
  );
}

export {
  grpAllKeys,
  isPin,
  outCfg,
  outRows,
  stepLbl,
  vOutput,
  outCsv,
  pinDlg,
  wsToolbar,
  sumRow,
  grpExpandAll,
  grpCollapseAll,
  ago,
};
