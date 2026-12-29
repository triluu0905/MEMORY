import { showDate } from '../../ui/date';
import { iconSvg } from '../../ui/icon';
import { selClass, taClass } from '../../ui/field';
import { btnClass, xClass } from '../../ui/button';
import { codeOf, finalYield, findP, pathOf } from '../core/tree';
import { go, ptab, route } from '../core/route';
import { archivedRoot } from '../trash/archive-guard';
import { S, saveBadge } from '../core/state';
import { crumb } from '../shell/topbar';
import { paBanner, paManageButton } from '../../access/project-access-ui';
import { emptyBlock, esc, fdate } from '../core/util';
import { loadPeople, ownerName, procSamples, procSel, stStyle } from './process';
import { translateText as tr } from '../../lib/i18n';
import { groupTask } from './task-ui';
import { canEditFields, stepFieldsButton } from '../dialogs/step-fields-button';
import { fieldCells, fieldHeads, tableFieldColumns } from './field-cells';
import { ptabsBar, vOverview } from './overview';
import { wsDock, procPanel, vProcess } from './process-view';
import { vFlows } from './flows';
import { isPin, sumRow, vOutput, wsToolbar } from './output';
import { wsHidden } from './table-columns';
import { wsZoom } from './zoom';
import { editBar, editHead } from './table-layout-bar';
import { editing, ownLayout } from './table-layout-store';
import { ownTable, type OwnColumn } from '../../lib/table-layout-view';
import type { BuiltIn } from '../../lib/table-layout';
import { concSum, condSum, imgCell, procCell, resSum, unitSelect } from './cells';
import { U } from '../core/constants';
import { sampleTable, viewMode } from './sample-view';
import { isPresent, trialProgress } from '../../lib/trial-progress';
import type { Process, Project } from '../../lib/workspace-types';
function vProject() {
  var p = findP(route.id);
  if (!p) {
    var f = S.projects[0];
    if (f) {
      go('project', f.id);
    }
    return (
      '<div class="view"><div class="card">' +
      emptyBlock(
        'folder',
        'Chưa có dự án',
        'Hãy tạo dự án đầu tiên để ghi lại thí nghiệm.',
        '<button ' +
          btnClass(['pri']) +
          ' data-act="addRoot">' +
          iconSvg('plus') +
          'Tạo dự án</button>',
      ) +
      '</div></div>'
    );
  }
  var path = pathOf(p.id);
  crumb(
    ['Dự án'].concat(
      path.map(function (x) {
        return x.name;
      }),
    ),
  );
  var ns = p.samples.length,
    nst = trialProgress(p.samples).total,
    yl = p.samples.map(finalYield).filter(function (v) {
      return v != null;
    });
  var h =
    '<div class="view">' +
    paBanner(p.id) +
    '<div class="phead pjbar"><div class="phmain"><div class="tagm"><span class="code">' +
    codeOf(p) +
    '</span></div>' +
    '<h1 class="pjh1"><input class="ptitle" id="ptitle" value="' +
    esc(p.name) +
    '" aria-label="Tên dự án"></h1>' +
    saveBadge() +
    '</div>' +
    '<div class="pact">' +
    paManageButton(p.id) +
    '<select ' +
    selClass('stsel') +
    ' id="pstatus" data-menu="dot" aria-label="Trạng thái"><option value="running"' +
    (p.status !== 'done' ? ' selected' : '') +
    '>Đang thực hiện</option><option value="done"' +
    (p.status === 'done' ? ' selected' : '') +
    '>Hoàn thành</option></select>' +
    (p.archived
      ? '<button ' +
        btnClass(['pri']) +
        ' data-act="unarchive" data-pid="' +
        esc(p.id) +
        '">' +
        iconSvg('unarchive') +
        'Khôi phục</button>'
      : '<button ' +
        btnClass(['pri']) +
        ' data-act="archive" title="Đánh dấu hoàn thành và cất vào mục Lưu trữ">' +
        iconSvg('archive') +
        'Lưu trữ</button>') +
    '</div></div>';
  if (p.children.length)
    h +=
      '<div class="subs">' +
      p.children
        .map(function (c) {
          return (
            '<button data-goP="' +
            esc(c.id) +
            '"><i class="' +
            (c.status === 'done' ? 'done' : '') +
            '"></i><span class="mono" style="color:var(--g700);font-weight:600">' +
            codeOf(c) +
            '</span>' +
            esc(c.name) +
            '</button>'
          );
        })
        .join('') +
      '</div>';
  loadPeople();
  var tab = ptab(p);
  var arRoot = archivedRoot(p.id);
  if (arRoot && arRoot !== p)
    h +=
      '<div class="parch">' +
      iconSvg('archive') +
      '<span>' +
      tr('Dự án cha') +
      ' <b>' +
      esc(arRoot.name) +
      '</b> ' +
      tr('đã được lưu trữ') +
      '. ' +
      tr('Khi sửa, bạn sẽ được hỏi có khôi phục không.') +
      '</span><button ' +
      btnClass(['sm']) +
      ' data-act="unarchive" data-pid="' +
      esc(arRoot.id) +
      '">' +
      iconSvg('unarchive') +
      'Khôi phục</button></div>';
  if (p.archived)
    h +=
      '<div class="parch">' +
      iconSvg('archive') +
      '<span>Dự án này <b>đã được lưu trữ</b> ' +
      tr('ngày') +
      ' ' +
      showDate(p.archived) +
      '. ' +
      tr('Dữ liệu vẫn xem và xuất được. Khi sửa, bạn sẽ được hỏi có khôi phục không.') +
      '</span><button ' +
      btnClass(['sm']) +
      ' data-act="unarchive" data-pid="' +
      esc(p.id) +
      '">' +
      iconSvg('unarchive') +
      'Khôi phục</button></div>';
  h += ptabsBar(p, tab);
  if (tab === 'overview') return h + vOverview(p) + '</div>';
  if (tab === 'process') return h + vProcess(p) + '</div>';
  if (tab === 'flows') return h + vFlows(p) + '</div>';
  if (tab === 'output') return h + vOutput(p) + '</div>';
  var dock = wsDock();
  if (dock === 'hide' && !ns) dock = 'left';
  h +=
    '<div class="wsg dock-' +
    dock +
    '" style="--wspw:' +
    (S.open.wspW || 216) +
    'px">' +
    (dock === 'hide' ? '' : procPanel(p)) +
    '<div class="wsmain"><div class="card wscard">';
  if (!ns) {
    h +=
      '' +
      emptyBlock(
        'flask',
        'Chưa có mẫu thí nghiệm',
        p.children.length
          ? 'Có ' + p.children.length + ' dự án con. Bạn vẫn có thể thêm mẫu tại đây.'
          : 'Thêm mẫu để ghi quy trình, hóa chất và kết quả.',
        '<button ' +
          btnClass(['pri']) +
          ' data-act="addSample">' +
          iconSvg('plus') +
          'Thêm mẫu</button>',
      ) +
      '</div>';
  } else if (viewMode(p) === 'sample') {
    h += wsToolbar(p) + sampleTable(p, procSel(p), !!S.open.wsDense, wsZoom()) + '</div>';
  } else {
    var wm = S.open.wsView === 'sum' ? 'sum' : 'full',
      gcol = grpCollapsed(p.id),
      procs = p.processes.length > 1 ? [procSel(p)] : p.processes,
      // An own layout draws the full view only; it says itself which columns show and how dense they are.
      layout = wm === 'full' ? ownLayout(p.id) : null,
      off = layout ? [] : wsHidden(p),
      fcols = tableFieldColumns(openSteps(p, procs, gcol), off),
      fedit = wm === 'full' && canEditFields(p),
      css =
        (wsZoom() !== 100 ? 'zoom:' + wsZoom() / 100 + ';' : '') +
        (fcols.length ? '--fcn:' + fcols.length : '');
    // Every column of the table by name, in the default order. The cells of a row come in the same order.
    var builtIn = function (id: BuiltIn, text: string, narrow?: boolean) {
        return {
          id,
          head: '<th' + (narrow ? ' class="nar"' : '') + '><span>' + text + '</span></th>',
        };
      },
      fheads = fieldHeads(fcols),
      columns: OwnColumn[] = [
        builtIn('sample_id', 'Mã mẫu', true),
        builtIn('method', 'Cách làm'),
        builtIn('chemicals', 'Hóa chất & định lượng'),
        builtIn('concentration', 'Nồng độ'),
        builtIn('condition', 'Điều kiện'),
        builtIn('result', 'Kết quả'),
        ...fcols.map(function (c, n) {
          return { key: c.key, name: c.name, unit: c.unit, head: fheads[n]! };
        }),
        builtIn('images', 'Hình ảnh'),
        builtIn('note', 'Ghi chú'),
      ],
      edit = layout && editing(p.id),
      own = layout && ownTable(layout, columns, wsZoom(), edit ? editHead(columns) : undefined),
      span = own ? own.span : columns.length;
    h += edit ? editBar(p, columns, edit) : wsToolbar(p);
    h +=
      '<div class="tblwrap"><table class="lab' +
      (own ? ' ' + own.className : S.open.wsDense ? ' dense' : '') +
      '" data-hide="' +
      off.join(' ') +
      '"' +
      (own ? ' style="' + own.style + '"' : css ? ' style="' + css + '"' : '') +
      '>' +
      (own ? own.colgroup : '') +
      '<thead><tr>' +
      (own
        ? own.head
        : columns
            .map(function (c) {
              return c.head;
            })
            .join('')) +
      // Data cells are locked while the layout is edited (R2).
      (edit ? '</tr></thead><tbody inert>' : '</tr></thead><tbody>');
    for (var pj = 0; pj < procs.length; pj++) {
      var pr = procs[pj],
        pi = p.processes.indexOf(pr),
        ps = procSamples(p, pr);
      if (!ps.length) {
        h +=
          '<tr><td colspan="' +
          span +
          '" class="nosamp">Quy trình này chưa có mẫu. Bấm "Thêm mẫu" để bắt đầu. <button type="button" ' +
          btnClass(['sm']) +
          ' data-act="addSample" data-proc="' +
          esc(pr.id) +
          '">' +
          iconSvg('plus') +
          'Thêm mẫu</button></td></tr>';
        continue;
      }
      var maxN = ps.reduce(function (a, s) {
        return Math.max(a, s.steps.length);
      }, 0);
      for (var gi = 0; gi < maxN; gi++) {
        var here = ps.filter(function (s) {
            return isPresent(s.steps[gi]);
          }),
          gskip = ps.filter(function (s) {
            return s.steps[gi] && !isPresent(s.steps[gi]);
          }),
          gdone = trialProgress(ps, { step: gi }).done,
          gk = pi * 1000 + gi,
          gc = gcol.indexOf(gk) > -1,
          pst = pr.steps[gi],
          gown = groupTask(p, pr, gi);
        h +=
          '<tr class="grp" style="' +
          stStyle(pr, gi) +
          '"><td colspan="' +
          span +
          '"><div class="gwrap"><button type="button" class="gdone' +
          (here.length && gdone === here.length ? ' on' : '') +
          '" data-act="grpDone" data-proc="' +
          esc(pr.id) +
          '" data-k="' +
          gi +
          '" aria-pressed="' +
          (here.length && gdone === here.length ? 'true' : 'false') +
          '" aria-label="Hoàn thành bước ' +
          (gi + 1) +
          '" title="' +
          (here.length && gdone === here.length
            ? 'Bỏ hoàn thành cả bước'
            : 'Đánh dấu cả bước đã hoàn thành') +
          '">' +
          iconSvg('check') +
          '</button><button type="button" class="gt" data-act="grpToggle" data-gi="' +
          gk +
          '" aria-expanded="' +
          (gc ? 'false' : 'true') +
          '">' +
          iconSvg('right', { cls: gc ? 'chev' : 'chev open' }) +
          '<b>Bước ' +
          (gi + 1) +
          (pst && pst.title ? ' · ' + esc(pst.title) : '') +
          '</b>' +
          gown +
          '<span class="gc' +
          (here.length && gdone === here.length ? ' all' : '') +
          '" title="Số mẫu thử đã hoàn thành">' +
          gdone +
          '/' +
          here.length +
          '<span class="sr"> mẫu thử</span></span></button>' +
          '<button type="button" ' +
          btnClass(['sm', 'icon'], 'gadd') +
          ' data-act="addSample" data-proc="' +
          esc(pr.id) +
          '" data-k="' +
          gi +
          '" title="Thêm mẫu vào bước ' +
          (gi + 1) +
          '" aria-label="Thêm mẫu vào bước ' +
          (gi + 1) +
          '">' +
          iconSvg('plus') +
          '</button>' +
          (pst ? stepFieldsButton(p, pr, gi) : '') +
          (gskip.length
            ? '<button type="button" ' +
              btnClass(['sm'], 'gback') +
              ' data-act="stepRestore" data-proc="' +
              esc(pr.id) +
              '" data-k="' +
              gi +
              '" aria-haspopup="menu" title="Đem mẫu đã có ở bước khác vào bước ' +
              (gi + 1) +
              '">' +
              iconSvg('plus') +
              'Đem mẫu sang (' +
              gskip.length +
              ')</button>'
            : '') +
          '</div></td></tr>';
        if (gc) continue;
        here.forEach(function (s) {
          var i = gi,
            st = s.steps[gi],
            fcells = fieldCells(fcols, pst, st, fedit);
          if (wm === 'sum') {
            h += sumRow(s, st, i, stStyle(pr, gi), fcells.join(''));
            return;
          }
          var lk = st.done ? ' inert class="lk"' : '',
            lc = st.done ? 'procd lk' : 'procd';
          h +=
            '<tr data-sid="' +
            esc(s.id) +
            '" style="' +
            stStyle(pr, gi) +
            '"' +
            (st.done ? ' class="done"' : '') +
            '>';
          var cells: string[] = [];
          cells.push(
            '<td class="no"><div class="idl"><button type="button" class="sdone' +
              (st.done ? ' on' : '') +
              '" data-act="stepDone" data-step="' +
              esc(st.id) +
              '" aria-pressed="' +
              (st.done ? 'true' : 'false') +
              '" aria-label="' +
              (st.done ? 'Bỏ hoàn thành để chỉnh sửa lại' : 'Hoàn thành lần thử') +
              '">' +
              iconSvg('check') +
              '</button><input id="sc-' +
              esc(st.id) +
              '" value="' +
              esc(s.code) +
              '" data-sample="' +
              esc(s.id) +
              '" aria-label="Mã mẫu"></div>' +
              '<div class="na">' +
              '<button ' +
              xClass(isPin(st) ? 'pinb on' : 'pinb') +
              ' data-act="pin" data-step="' +
              esc(st.id) +
              '" title="' +
              (isPin(st) ? 'Đã ghim sang Output, bấm để sửa' : 'Ghim sang Output') +
              '" aria-label="Ghim sang Output">' +
              iconSvg('pin', { style: 'width:11.2px;height:11.2px' }) +
              '</button>' +
              '<button ' +
              xClass('pastb') +
              ' data-act="pasteSample" data-sample="' +
              esc(s.id) +
              '" title="Dán mẫu đã sao chép bên dưới" aria-label="Dán mẫu bên dưới">' +
              iconSvg('paste', { style: 'width:11.2px;height:11.2px' }) +
              '</button>' +
              '<button ' +
              btnClass(['sm', 'icon']) +
              ' data-act="sampleMenu" data-sample="' +
              esc(s.id) +
              '" aria-label="Tùy chọn mẫu" title="Tùy chọn mẫu" aria-haspopup="menu">' +
              iconSvg('dots') +
              '</button></div></td>',
          );
          cells.push(
            '<td' +
              (st.done ? ' inert' : '') +
              ' class="' +
              lc +
              '" style="width:176px">' +
              procCell(st, pr.steps[gi]) +
              '</td>',
          );
          cells.push(
            '<td' +
              lk +
              ' style="width:264px"><div class="chm">' +
              st.chems
                .map(function (c, k) {
                  var sa = esc(st.id);
                  return (
                    '<div class="cmr"><input value="' +
                    esc(c.name) +
                    '" placeholder="Hóa chất ' +
                    (k + 1) +
                    '" autocomplete="off" data-chem="1" data-step="' +
                    sa +
                    '" data-path="chems.' +
                    k +
                    '.name" aria-label="Hóa chất ' +
                    (k + 1) +
                    '"><input class="cma" value="' +
                    esc(c.amount) +
                    '" placeholder=" " inputmode="decimal" data-step="' +
                    sa +
                    '" data-path="chems.' +
                    k +
                    '.amount" aria-label="Định lượng">' +
                    unitSelect(sa, 'chems.' + k + '.unit', 'Đơn vị', U.amt, c.unit) +
                    '<button class="rm" data-act="delChem" data-step="' +
                    sa +
                    '" data-k="' +
                    k +
                    '" aria-label="Xóa">' +
                    iconSvg('x') +
                    '</button></div>'
                  );
                })
                .join('') +
              '<button class="addc" data-act="addChem" data-step="' +
              esc(st.id) +
              '" title="Thêm hóa chất" aria-label="Thêm hóa chất">' +
              iconSvg('plus') +
              '</button></div></td>',
          );
          cells.push('<td' + lk + ' style="width:152px">' + concSum(st, true) + '</td>');
          cells.push('<td' + lk + ' style="width:184px">' + condSum(st) + '</td>');
          cells.push('<td' + lk + ' style="width:184px">' + resSum(st) + '</td>');
          cells.push(...fcells);
          cells.push('<td' + lk + ' style="width:136px">' + imgCell(st) + '</td>');
          cells.push(
            '<td' +
              lk +
              ' style="width:160px"><textarea ' +
              taClass() +
              ' placeholder="Ghi chú" data-step="' +
              esc(st.id) +
              '" data-path="note">' +
              esc(st.note) +
              '</textarea></td>',
          );
          h += own ? own.row(cells) : cells.join('');
          h += '</tr>';
        });
      }
    }
    h += '</tbody></table></div></div>';
  }
  return h + '</div></div></div>';
}
/** Steps whose rows are on screen: field columns come from these only (R2). */
function openSteps(p: Project, procs: Process[], collapsed: number[]) {
  return procs.flatMap(function (pr) {
    var pi = p.processes.indexOf(pr),
      ps = procSamples(p, pr);
    return pr.steps.filter(function (_, gi) {
      return (
        collapsed.indexOf(pi * 1000 + gi) < 0 &&
        ps.some(function (s) {
          return s.steps.length > gi;
        })
      );
    });
  });
}
function grpKey(pid: string) {
  return 'memory.grp.' + pid;
}
function grpCollapsed(pid: string): number[] {
  try {
    var v = JSON.parse(localStorage.getItem(grpKey(pid)) || '[]');
    return Array.isArray(v)
      ? v.filter(function (x) {
          return typeof x === 'number';
        })
      : [];
  } catch (e) {
    return [];
  }
}
function grpSet(pid: string, list: number[]) {
  try {
    if (list.length) localStorage.setItem(grpKey(pid), JSON.stringify(list));
    else localStorage.removeItem(grpKey(pid));
  } catch (e) {}
}

export { vProject, grpCollapsed, grpSet };
