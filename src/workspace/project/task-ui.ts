import { cardHead } from '../../ui/card-head';
import { iconSvg } from '../../ui/icon';
import { iptClass, taClass } from '../../ui/field';
import { btnClass } from '../../ui/button';
import { trialProgress } from '../../lib/trial-progress';
import { paEditors, paMembers, paOwns } from '../../access/project-access-ui';
import {
  STATE_LABEL,
  assigneesOf,
  namesLabel,
  taskStatus,
  todayLocal,
} from '../../lib/task-status';
import { PEOPLE, procById, procSamples } from './process';
import { findStepIn, mayAssign, nameOf, outsiders, soloP, whoSelect } from './task-assign';
import { openDlg, closeDlg, dhead } from '../dialogs/dialogs';
import { logA, save } from '../core/state';
import { findP, touch } from '../core/tree';
import { render } from '../core/render';
import {
  inlineEditHtml,
  inlineDraft,
  clearInlineDraft,
  focusInlineEdit,
} from '../../ui/inline-edit';
import { $, esc, fdate } from '../core/util';
/* ---------- project tasks: a task is one process step (specs/project-tasks) ---------- */
var NOTE_MAX = 1000,
  PURPOSE_MAX = 2000;
function namesOfStep(st: any) {
  return assigneesOf(st).map(nameOf);
}
/* Working alone (nobody else can be given a task) and nothing assigned: show no assignee text and no pick list. */
function solo(p: any, st: any) {
  return paEditors(p.id).length < 2 && !assigneesOf(st).length;
}
function who(p: any, st: any) {
  return solo(p, st) ? '' : esc(namesLabel(namesOfStep(st)));
}
function statusOf(p: any, pr: any, i: number) {
  return taskStatus(p.samples, pr.id, i, pr.steps[i].due, todayLocal());
}
function badge(s: any) {
  return (
    '<span class="tk-st tk-' +
    s.state +
    '">' +
    STATE_LABEL[s.state as 'chua'] +
    ' ' +
    s.x +
    '/' +
    s.y +
    '</span>' +
    (s.overdue ? '<span class="tk-st tk-late">Quá hạn</span>' : '')
  );
}
function dueText(due: string | null) {
  return due ? 'hạn ' + esc(fdate ? fdate(due) : due) : 'Chưa có hạn';
}
/* Quy trình tab: the task cell of one step row. Owners pick the person here; the deadline is set from the Overview block. */
function taskCell(p: any, pr: any, i: number) {
  var st = pr.steps[i],
    s = statusOf(p, pr, i),
    one = soloP(p),
    has = assigneesOf(st).length > 0;
  var due = st.due
    ? '<span class="tk-due">' + esc(fdate ? fdate(st.due) : st.due) + '</span>'
    : '<span class="tk-due tk-none">Chưa có hạn</span>';
  return (
    '<td class="tkc">' +
    (one
      ? ''
      : mayAssign(p)
        ? whoSelect(
            p,
            assigneesOf(st),
            'id="tkw-' +
              esc(st.id) +
              '" data-tkstepwho="' +
              esc(st.id) +
              '" data-proc="' +
              esc(pr.id) +
              '"',
            'Người phụ trách bước ' + (i + 1),
            true,
          )
        : '<div class="tk-who' +
          (has ? '' : ' tk-none') +
          '">' +
          (has ? who(p, st) : 'Chưa giao') +
          '</div>') +
    '<div class="tk-row">' +
    due +
    (s.overdue ? '<span class="tk-st tk-late">Quá hạn</span>' : '') +
    '</div>' +
    (st.taskNote ? '<div class="tk-note">' + esc(st.taskNote) + '</div>' : '') +
    '</td>'
  );
}
/* Thí nghiệm tab: assignees and status next to the step group title. */
function groupTask(p: any, pr: any, i: number) {
  var st = pr.steps[i];
  if (!st) return '';
  return solo(p, st) ? '' : '<span class="gown">' + who(p, st) + '</span>';
}
function counter(len: number, max: number) {
  return (
    '<span class="tk-cnt' +
    (len > max ? ' bad' : '') +
    '" id="tkCnt" aria-live="polite">' +
    len +
    '/' +
    max +
    '</span>'
  );
}
/* Task dialog. Read-only unless the person owns the project (server checks again). */
function taskDlg(p: any, procId: string, stepId: string) {
  var f = findStepIn(p, procId, stepId);
  if (!f) return;
  var owns = paOwns(p.id),
    st = f.st,
    cur = assigneesOf(st),
    ed = paEditors(p.id);
  var ids = ed.map(function (x) {
      return x.id;
    }),
    extra = cur
      .filter(function (id) {
        return ids.indexOf(id) < 0;
      })
      .map(function (id) {
        return { id: id, name: nameOf(id) };
      }),
    pool = ed.concat(extra);
  var dis = owns ? '' : ' disabled';
  var whoList = pool.length
    ? pool
        .map(function (q) {
          return (
            '<label class="tk-opt"><input type="checkbox" data-tkwho value="' +
            esc(q.id) +
            '"' +
            (cur.indexOf(q.id) > -1 ? ' checked' : '') +
            dis +
            '><span>' +
            esc(q.name) +
            '</span></label>'
          );
        })
        .join('') +
      outsiders(p, cur)
        .map(function (q) {
          return (
            '<label class="tk-opt tk-off"><input type="checkbox" disabled><span>' +
            esc(q.name) +
            ' (cần cấp quyền sửa trước)</span></label>'
          );
        })
        .join('')
    : '<p class="mt">Chưa có ai sửa được dự án này. Cấp quyền sửa trước, rồi giao task.</p>';
  openDlg(
    dhead(
      (solo(p, st) ? 'Hạn chót · bước ' : 'Phụ trách · bước ') + (f.i + 1),
      esc(st.title || 'Bước ' + (f.i + 1)),
    ) +
      '<div class="db" data-tkproc="' +
      esc(procId) +
      '" data-tkstep="' +
      esc(stepId) +
      '">' +
      (owns
        ? ''
        : '<p class="tk-ro" role="status">Chỉ chủ dự án hoặc quản trị được đổi người phụ trách. Bạn chỉ xem.</p>') +
      (solo(p, st)
        ? ''
        : '<fieldset class="tk-fs"><legend>Người nhận</legend>' + whoList + '</fieldset>') +
      '<div class="fr"><label for="tkDue">Hạn chót</label><input type="date" ' +
      iptClass() +
      ' id="tkDue" value="' +
      esc(st.due || '') +
      '"' +
      dis +
      '></div>' +
      '<div class="fr"><label for="tkNote">Ghi chú</label><textarea ' +
      taClass() +
      ' id="tkNote" rows="4" data-tkcount="' +
      NOTE_MAX +
      '"' +
      dis +
      '>' +
      esc(st.taskNote || '') +
      '</textarea>' +
      counter((st.taskNote || '').length, NOTE_MAX) +
      '</div>' +
      '<div class="df"><button type="button" ' +
      btnClass() +
      ' data-act="close">' +
      (owns ? 'Hủy' : 'Đóng') +
      '</button>' +
      (owns
        ? '<button type="button" ' +
          btnClass(['pri']) +
          ' data-act="taskSave" id="tkSave">Lưu</button>'
        : '') +
      '</div></div>',
  );
}
function taskCount(el: HTMLTextAreaElement) {
  var c = $('tkCnt'),
    max = +(el.dataset.tkcount || NOTE_MAX);
  if (c) {
    c.textContent = el.value.length + '/' + max;
    c.classList.toggle('bad', el.value.length > max);
  }
  var b = $('tkSave') as HTMLButtonElement | null;
  if (b) b.disabled = el.value.length > max;
}
function taskSave(p: any) {
  var box = document.querySelector('[data-tkproc]') as HTMLElement | null;
  if (!box) return;
  var f = findStepIn(p, box.dataset.tkproc || '', box.dataset.tkstep || '');
  if (!f) return;
  var note = ($('tkNote') as HTMLTextAreaElement).value,
    due = ($('tkDue') as HTMLInputElement).value;
  if (note.length > NOTE_MAX) return;
  var ids: string[] = [];
  document.querySelectorAll('[data-tkwho]:checked').forEach(function (el) {
    ids.push((el as HTMLInputElement).value);
  });
  f.st.assigneeIds = ids;
  delete f.st.ownerId;
  f.st.due = due || null;
  f.st.taskNote = note;
  touch(p);
  logA(
    'Giao bước <b>' +
      esc(f.st.title || String(f.i + 1)) +
      '</b> cho ' +
      esc(ids.length ? ids.map(nameOf).join(', ') : 'chưa ai') +
      (due ? ', hạn ' + esc(due) : ''),
    p.id,
  );
  save();
  closeDlg();
  render();
}
/* Overview blocks. */
var purposeEditing: string | null = null;
function purposeKeyOf(p: any) {
  return 'purpose:' + p.id;
}
function purposeBlock(p: any) {
  var owns = paOwns(p.id),
    t = (p.purpose || '').trim(),
    ed = owns && purposeEditing === p.id;
  return (
    '<section class="card ovc tk-blk" aria-labelledby="ovh-purpose">' +
    cardHead({
      title: 'Mục đích',
      end:
        owns && !ed
          ? '<button type="button" ' +
            btnClass(['sm']) +
            ' data-act="purposeEdit">' +
            iconSvg('edit') +
            (t ? 'Sửa' : 'Ghi mục đích') +
            '</button>'
          : '',
      tag: 'h2',
      id: 'ovh-purpose',
    }) +
    (ed
      ? '<div class="tk-pedit">' +
        inlineEditHtml({
          key: purposeKeyOf(p),
          value: p.purpose || '',
          max: PURPOSE_MAX,
          saveAct: 'purposeSave',
          cancelAct: 'purposeCancel',
          labelledBy: 'ovh-purpose',
          placeholder: 'Dự án này làm để làm gì?',
        }) +
        '</div>'
      : '<p class="tk-purpose' +
        (t ? '' : ' mt') +
        '">' +
        (t ? esc(t) : 'Chưa ghi mục đích') +
        '</p>') +
    '</section>'
  );
}
function ownersBlock(p: any) {
  var n = paMembers(p.id);
  return (
    '<section class="card ovc tk-blk" aria-labelledby="ovh-owners">' +
    cardHead({ title: 'Thành viên dự án', tag: 'h2', id: 'ovh-owners' }) +
    (n.length
      ? '<ul class="tk-members">' +
        n
          .map(function (m) {
            return (
              '<li class="pa-mrow"><span class="pa-name" translate="no">' +
              esc(m.name) +
              '</span><small>' +
              (m.role === 'owner' ? 'Chủ dự án' : 'Được sửa') +
              '</small></li>'
            );
          })
          .join('') +
        '</ul>'
      : '<p class="tk-purpose mt">Chưa có chủ</p>') +
    '</section>'
  );
}
var taskFilterMine = false;
function setTaskMine(v: boolean) {
  taskFilterMine = v;
}
function tasksOf(p: any) {
  var out: any[] = [];
  p.processes.forEach(function (pr: any) {
    pr.steps.forEach(function (st: any, i: number) {
      out.push({ pr: pr, st: st, i: i, s: statusOf(p, pr, i) });
    });
  });
  return out;
}
/* A row states only what differs from the default: no "not started" badge, no "no deadline". */
function taskRow(t: any, one: boolean, owns: boolean) {
  var who = one
    ? t.st.due
      ? esc(fdate ? fdate(t.st.due) : t.st.due)
      : ''
    : esc(namesLabel(namesOfStep(t.st)));
  var state =
    t.s.state === 'chua'
      ? (t.s.y ? '<span class="tk-n">' + t.s.x + '/' + t.s.y + '</span>' : '') +
        (t.s.overdue ? '<span class="tk-st tk-late">Quá hạn</span>' : '')
      : badge(t.s);
  return (
    '<li><button type="button" class="tk-it" data-act="' +
    (owns ? 'taskEdit' : 'taskGo') +
    '" data-proc="' +
    esc(t.pr.id) +
    '" data-ps="' +
    esc(t.st.id) +
    '"><b>' +
    (t.i + 1) +
    '</b><span class="tk-t">' +
    esc(t.st.title || 'Bước ' + (t.i + 1)) +
    '</span><span class="tk-w">' +
    who +
    '</span><span class="tk-bg">' +
    state +
    '</span></button></li>'
  );
}
/* A zero count says nothing. Each part is its own element so it translates alone. */
function countLine(counts: [string, number][]) {
  var parts = counts
    .filter(function (x) {
      return x[1] > 0;
    })
    .map(function (x) {
      return '<span>' + x[0] + ' ' + x[1] + '</span>';
    });
  return parts.length ? '<p>' + parts.join(' · ') + '</p>' : '';
}
function tasksBlock(p: any) {
  var all = tasksOf(p),
    c = { chua: 0, dang: 0, xong: 0, late: 0 };
  all.forEach(function (t) {
    c[t.s.state as 'chua']++;
    if (t.s.overdue) c.late++;
  });
  var one = soloP(p),
    owns = paOwns(p.id),
    list =
      taskFilterMine && !one
        ? all.filter(function (t) {
            return assigneesOf(t.st).indexOf(PEOPLE.me) > -1;
          })
        : all,
    multi = p.processes.length > 1;
  return (
    '<section class="card ovc tk-blk" aria-labelledby="ovh-tasks">' +
    cardHead({
      title: one ? 'Hạn chót và tiến độ' : 'Phụ trách bước',
      below: countLine([
        ['Chưa bắt đầu', c.chua],
        ['Đang làm', c.dang],
        ['Hoàn thành', c.xong],
        ['Quá hạn', c.late],
      ]),
      end: one
        ? ''
        : '<div class="tk-flt" role="group" aria-label="Lọc theo người phụ trách"><button type="button" ' +
          btnClass(['sm']) +
          ' data-act="taskMine" data-v="0" aria-pressed="' +
          !taskFilterMine +
          '">Tất cả</button><button type="button" ' +
          btnClass(['sm']) +
          ' data-act="taskMine" data-v="1" aria-pressed="' +
          taskFilterMine +
          '">Của tôi</button></div>',
      tag: 'h2',
      id: 'ovh-tasks',
    }) +
    (list.length
      ? p.processes
          .map(function (pr: any) {
            var rows = list.filter(function (t) {
              return t.pr === pr;
            });
            if (!rows.length) return '';
            var n = trialProgress(p.samples, { processId: pr.id });
            return (
              (multi
                ? '<h3 class="tk-gh"><span>' +
                  esc(pr.name) +
                  '</span>' +
                  (n.total ? '<span class="tk-n">' + n.done + '/' + n.total + '</span>' : '') +
                  '</h3>'
                : '') +
              '<ul class="tk-list">' +
              rows
                .map(function (t) {
                  return taskRow(t, one, owns);
                })
                .join('') +
              '</ul>'
            );
          })
          .join('')
      : '<p class="mt tk-purpose">' +
        (all.length && !one ? 'Bạn chưa phụ trách bước nào.' : 'Chưa có bước nào.') +
        '</p>') +
    '</section>'
  );
}
function purposeBack() {
  var b = document.querySelector('[data-act="purposeEdit"]') as HTMLElement | null;
  if (b) b.focus();
}
function purposeDlg(p: any) {
  purposeEditing = p.id;
  clearInlineDraft(purposeKeyOf(p));
  render();
  focusInlineEdit(purposeKeyOf(p));
}
function purposeCancel(p: any) {
  purposeEditing = null;
  clearInlineDraft(purposeKeyOf(p));
  render();
  purposeBack();
}
function purposeSave(p: any) {
  var v = inlineDraft(purposeKeyOf(p), p.purpose || '');
  if (v.length > PURPOSE_MAX) return;
  p.purpose = v.trim();
  purposeEditing = null;
  clearInlineDraft(purposeKeyOf(p));
  touch(p);
  logA('Sửa mục đích dự án <b>' + esc(p.name) + '</b>', p.id);
  save();
  render();
  purposeBack();
}
export {
  taskCell,
  groupTask,
  taskDlg,
  taskSave,
  taskCount,
  purposeBlock,
  ownersBlock,
  tasksBlock,
  purposeDlg,
  purposeSave,
  purposeCancel,
  setTaskMine,
  findP,
};
