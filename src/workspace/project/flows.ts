import type { Process, Project } from '../../lib/workspace-types';
import { language } from '../../lib/i18n';
import { $, esc } from '../core/util';
import { closeFlowView, openFlowView } from '../../flowchart/view';
import { toast } from '../core/feedback';
import { STORE, save } from '../core/state';
import { paCanEdit } from '../../access/project-access-ui';
import { findP, touch } from '../core/tree';
import { route } from '../core/route';
import { procSel, stColorOf } from './process';
import { syncSteps } from '../../flowchart/model';
import { closeHistory, openHistory } from './history';
function flowText() {
  var en = language() === 'en';
  return {
    title: 'Flowchart',
    sample: en ? 'Sample' : 'Mẫu',
    close: en ? 'Close flowchart' : 'Đóng flowchart',
    fit: en ? 'Fit' : 'Vừa khung',
    zoomIn: en ? 'Zoom in' : 'Phóng to',
    zoomOut: en ? 'Zoom out' : 'Thu nhỏ',
    png: en ? 'Export PNG' : 'Xuất PNG',
    pdf: en ? 'Export PDF' : 'Xuất PDF',
    empty: en ? 'This process has no flowchart yet.' : 'Quy trình này chưa có sơ đồ.',
    damaged: en
      ? 'The flowchart data cannot be read. The rest of the process is not affected.'
      : 'Không đọc được dữ liệu sơ đồ. Phần còn lại của quy trình không bị ảnh hưởng.',
    emptyExport: en ? 'Nothing to export yet.' : 'Chưa có gì để xuất.',
    desktopOnly: en ? 'Open on a computer to edit.' : 'Mở trên máy tính để chỉnh sửa.',
    exportFailed: en ? 'Could not create the file.' : 'Không tạo được tệp.',
    canvas: en ? 'Flowchart canvas' : 'Vùng flowchart',
    edit: {
      addStep: en ? 'Add step' : 'Thêm bước',
      addStart: en ? 'Add input material (oval)' : 'Thêm nguyên liệu đầu vào (bầu dục)',
      addProduct: en ? 'Add result (oval)' : 'Thêm kết quả (bầu dục)',
      undo: en ? 'Undo' : 'Hoàn tác',
      autoLayout: en ? 'Auto layout (L)' : 'Sắp xếp tự động (L)',
      alignColumn: en ? 'Align in one column (C)' : 'Căn cùng cột (C)',
      redo: en ? 'Redo' : 'Làm lại',
      emptyHint: en
        ? 'Empty flowchart. Use the shape buttons above to add the first step.'
        : 'Flowchart trống. Dùng các nút phía trên để thêm bước đầu tiên.',
      selectHint: en
        ? 'Select a box to edit it. Click the blue dot to add or reach the box below; drag it onto a box to draw an arrow, or into empty space to add a new box there.'
        : 'Chọn một ô để sửa. Bấm chấm xanh để thêm hoặc tới ô bên dưới; kéo sang ô khác để nối mũi tên, kéo ra khoảng trống để tạo ô mới tại đó.',
      nodeTitle: en ? 'Title' : 'Tên',
      params: en ? 'Parameters (left of the box)' : 'Thông số (bên trái ô)',
      equip: en ? 'Equipment (right of the box)' : 'Thiết bị (bên phải ô)',
      connectTo: en ? 'Connect to' : 'Nối tới',
      connectNone: en ? 'Choose a box' : 'Chọn một ô',
      size: en ? 'Box width' : 'Độ rộng ô',
      textSize: en ? 'Text size' : 'Cỡ chữ',
      textSmaller: en ? 'Smaller text' : 'Chữ nhỏ hơn',
      textLarger: en ? 'Larger text' : 'Chữ lớn hơn',
      smaller: en ? 'Narrower' : 'Hẹp hơn',
      larger: en ? 'Wider' : 'Rộng hơn',
      groupSelected: en
        ? '{n} boxes selected. Drag to move, Cmd/Ctrl+C copy, Delete remove.'
        : 'Đã chọn {n} ô. Kéo để di chuyển, Cmd/Ctrl+C sao chép, Delete xóa.',
      shortcutsTitle: en ? 'Shortcuts' : 'Phím tắt',
      shortcuts: (en
        ? [
            ['Double-click / Enter', 'Type the title in the box (Enter finishes, Esc cancels)'],
            ['Tab', 'New linked step'],
            ['Shift+Tab', 'New linked result (box selected)'],
            ['Cmd/Ctrl+C / Cmd/Ctrl+V', 'Copy and paste'],
            ['Cmd/Ctrl+A', 'Select all'],
            ['L', 'Auto layout'],
            ['C', 'Align in one column'],
            ['Shift+drag / Shift+click', 'Pick several boxes'],
            ['[ / ]', 'Box width'],
            ['Arrow keys', 'Move'],
            ['Del', 'Remove'],
            ['Cmd/Ctrl+Z', 'Undo'],
          ]
        : [
            ['Bấm đúp / Enter', 'Gõ tên ngay trong ô (Enter xong, Esc hủy)'],
            ['Tab', 'Tạo bước mới nối sẵn'],
            ['Shift+Tab', 'Tạo kết quả mới nối sẵn (khi đang chọn ô)'],
            ['Cmd/Ctrl+C / Cmd/Ctrl+V', 'Sao chép và dán'],
            ['Cmd/Ctrl+A', 'Chọn hết'],
            ['L', 'Sắp xếp tự động'],
            ['C', 'Căn cùng cột'],
            ['Shift+kéo / Shift+bấm', 'Chọn nhiều ô'],
            ['[ / ]', 'Đổi độ rộng ô'],
            ['Phím mũi tên', 'Di chuyển'],
            ['Del', 'Xóa'],
            ['Cmd/Ctrl+Z', 'Hoàn tác'],
          ]) as ReadonlyArray<readonly [string, string]>,
      outgoing: en ? 'Arrows out' : 'Mũi tên đi ra',
      noExits: en ? 'No arrows yet.' : 'Chưa có mũi tên.',
      deleteNode: en ? 'Delete box' : 'Xóa ô',
      deleteEdge: en ? 'Delete arrow' : 'Xóa mũi tên',
      swap: en ? 'Swap Yes/No' : 'Đổi Có/Không',
      resetRoute: en ? 'Reset route' : 'Đặt lại đường đi',
      routeHint: en
        ? 'Drag the square to move the arrow run, drag a round end onto another box to reconnect, arrow keys nudge. Double-click the square to reset.'
        : 'Kéo ô vuông để dời đoạn đường, kéo đầu tròn sang ô khác để nối lại, phím mũi tên để nhích. Bấm đúp ô vuông để đặt lại.',
      side: en ? 'Edit the selected box' : 'Sửa ô đang chọn',
      errors: {
        'node-limit': en ? 'A flowchart can have at most 60 boxes.' : 'Một flowchart tối đa 60 ô.',
        'edge-limit': en
          ? 'A flowchart can have at most 120 arrows.'
          : 'Một flowchart tối đa 120 mũi tên.',
        self: en ? 'A box cannot connect to itself.' : 'Một ô không thể nối với chính nó.',
        duplicate: en ? 'These two boxes are already connected.' : 'Hai ô này đã được nối.',
        'decision-full': en
          ? 'A decision has only two exits: Yes and No.'
          : 'Ô quyết định chỉ có hai lối ra: Có và Không.',
        'product-exit': en
          ? 'A product is the end. It has no arrow out.'
          : 'Sản phẩm là điểm kết thúc, không có mũi tên đi ra.',
        missing: en ? 'That box no longer exists.' : 'Ô này không còn nữa.',
      },
    },
    labels: {
      yes: en ? 'Yes' : 'Có',
      no: en ? 'No' : 'Không',
      step: en ? 'Step' : 'Bước',
      decision: en ? 'Decision' : 'Quyết định',
      product: en ? 'Result' : 'Kết quả',
      start: en ? 'Input material' : 'Nguyên liệu đầu vào',
      to: en ? 'connects to' : 'nối tới',
      empty: en ? '(empty)' : '(trống)',
    },
  };
}
var procView: any = {},
  wsFlowOpen = false,
  flowSelMem: Record<string, string> = {};
function flowSel(p: Project) {
  return (
    p.flows.filter(function (x) {
      return x.id === flowSelMem[p.id];
    })[0] ||
    p.flows[0] ||
    null
  );
}
function vFlows(p: Project) {
  var f = flowSel(p),
    h =
      '<div class="card pcard"><div class="pchips" role="tablist" aria-label="Sơ đồ của dự án">' +
      p.flows
        .map(function (x) {
          var on = f && x.id === f.id;
          return (
            '<button type="button" role="tab" aria-selected="' +
            on +
            '" class="pchip' +
            (on ? ' on' : '') +
            '" data-act="flowPick" data-fid="' +
            esc(x.id) +
            '">' +
            esc(x.name) +
            '</button>'
          );
        })
        .join('') +
      '<button type="button" class="btn" data-act="flowNew"><svg class="i"><use href="#i-plus"/></svg>Thêm sơ đồ</button></div>';
  if (!f)
    return (
      h +
      '<p class="mt">Chưa có sơ đồ nào. Sơ đồ ở đây là sơ đồ tự do của dự án, không gắn với quy trình nào.</p></div>'
    );
  return (
    h +
    '<div class="prow"><input class="pin pname" value="' +
    esc(f.name) +
    '" data-fname="' +
    esc(f.id) +
    '" aria-label="Tên sơ đồ"><button type="button" class="btn dg" data-act="flowDel" data-fid="' +
    esc(f.id) +
    '"><svg class="i"><use href="#i-trash"/></svg>Xóa sơ đồ</button></div><p class="phint">Sơ đồ tự do. Không gắn với quy trình và không đổi các bước.</p></div><div id="flowMountFree" class="flowmount"></div>'
  );
}
function mountFree(p: Project) {
  var f = flowSel(p),
    m = document.getElementById('flowMountFree');
  if (!f || !m) return;
  openFlowView({
    code: f.name,
    flow: f.flow,
    narrow: window.matchMedia('(max-width:860px)').matches,
    text: flowText(),
    toast: toast,
    mount: m,
    editable:
      STORE.role === 'viewer' || !paCanEdit(p.id)
        ? undefined
        : {
            onChange: function (fl) {
              if (fl) f.flow = fl;
              else delete f.flow;
              touch(p);
              save();
            },
            subscribeStatus: function (fn) {
              var prev = STORE.onStatus;
              STORE.onStatus = function (m2, failed) {
                prev(m2, failed);
                fn(m2, failed);
              };
              return function () {
                STORE.onStatus = prev;
              };
            },
          },
  });
}
function hasFlow(pr: Process) {
  return !!(pr.flow && Array.isArray(pr.flow.nodes) && pr.flow.nodes.length);
}
function mountFlow() {
  if (route.v !== 'project') return;
  const p = findP(route.id);
  if (!p) return;
  if (document.getElementById('flowMountFree')) {
    mountFree(p);
    return;
  }
  var pr = procSel(p),
    m = document.getElementById('flowMount'),
    ro = false;
  if (!m) {
    m = document.getElementById('flowMountRO');
    ro = true;
    if (!wsFlowOpen) return;
  }
  if (!m) return;
  if (hasFlow(pr) && paCanEdit(p.id)) {
    var sy = syncSteps(pr.flow, pr.steps);
    if (sy.changed) {
      pr.flow = sy.flow;
      touch(p);
      save();
    }
  }
  openFlowView({
    code: pr.name,
    flow: pr.flow,
    stepColor: function (id) {
      var k = pr.steps.findIndex(function (x) {
        return x.id === id;
      });
      return k < 0 ? null : stColorOf(pr, k);
    },
    narrow: window.matchMedia('(max-width:860px)').matches,
    text: flowText(),
    toast: toast,
    mount: m,
    editable:
      ro || STORE.role === 'viewer' || !paCanEdit(p.id)
        ? undefined
        : {
            onChange: function (fl) {
              if (fl) {
                pr.flow = fl;
                var sb = syncSteps(fl, pr.steps, true);
                sb.renames.forEach(function (r) {
                  var st = pr.steps.filter(function (x) {
                    return x.id === r.id;
                  })[0];
                  if (st) st.title = r.title;
                });
              } else delete pr.flow;
              touch(p);
              save();
            },
            subscribeStatus: function (fn) {
              var prev = STORE.onStatus;
              STORE.onStatus = function (m2, failed) {
                prev(m2, failed);
                fn(m2, failed);
              };
              return function () {
                STORE.onStatus = prev;
              };
            },
          },
  });
}
document.addEventListener(
  'toggle',
  function (e) {
    var d = e.target as HTMLDetailsElement;
    if (d && d.classList && d.classList.contains('wsflow')) {
      wsFlowOpen = d.open;
      if (d.open) mountFlow();
      else closeFlowView();
    }
  },
  true,
);
function flowBox(pr: Process) {
  var en = language() === 'en';
  return (
    '<div class="prow"><button type="button" class="btn" data-act="flowFromSteps" data-proc="' +
    esc(pr.id) +
    '">Tạo sơ đồ từ các bước</button><button type="button" class="btn" data-act="flowToSteps" data-proc="' +
    esc(pr.id) +
    '"' +
    (hasFlow(pr) ? '' : ' disabled') +
    '>Tạo bước từ sơ đồ</button></div><div id="flowMount" class="flowmount"></div>'
  );
}
document.addEventListener('click', function (e) {
  var target = e.target as HTMLElement;
  var trigger = target.closest<HTMLElement>('[data-history]');
  var trigger = target.closest<HTMLElement>('[data-history]');
  if (trigger) {
    void openHistory(trigger.dataset.history as string, trigger);
    return;
  }
  if (target.closest('[data-close-history]') || target === $('historyShade')) closeHistory();
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && $('historyShade').classList.contains('on')) closeHistory();
});

export { procView, wsFlowOpen, flowSelMem, vFlows, hasFlow, mountFlow, flowBox };
