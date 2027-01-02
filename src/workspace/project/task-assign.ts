/* Who does a step or a whole procedure: the pick list, the two ways to assign, and what a new step starts with. */
import { selClass } from '../../ui/field';
import { confirmAction } from '../../ui/dialog';
import { translateText } from '../../lib/i18n';
import { paEditors, paOwns } from '../../access/project-access-ui';
import {
  assigneesOf,
  dropsStepAssignees,
  namesLabel,
  sharedAssignees,
} from '../../lib/task-status';
import { PEOPLE, procById } from './process';
import { archivedRoot } from '../trash/archive-guard';
import { pushUndo } from '../core/feedback';
import { logA, save } from '../core/state';
import { findP, touch } from '../core/tree';
import { render } from '../core/render';
import { esc } from '../core/util';
function nameOf(id: string) {
  var q = PEOPLE.people.filter(function (x) {
    return x.id === id;
  })[0];
  return q ? q.name : '(đã rời)';
}
/* Whole project: nobody else can be given a task and no step has an assignee. The Overview block then shows deadlines and progress only. */
function soloP(p: any) {
  return (
    paEditors(p.id).length < 2 &&
    !p.processes.some(function (pr: any) {
      return pr.steps.some(function (st: any) {
        return assigneesOf(st).length;
      });
    })
  );
}
function findStepIn(p: any, procId: string, stepId: string) {
  var pr = procById(p, procId);
  if (!pr) return null;
  var i = pr.steps.findIndex(function (x: any) {
    return x.id === stepId;
  });
  return i < 0 ? null : { pr: pr, i: i, st: pr.steps[i] };
}
/* Lab members who cannot edit this project: shown in every pick list but not selectable, so nobody looks for a missing name. */
function outsiders(p: any, cur: string[]) {
  var inside = paEditors(p.id)
    .map(function (x) {
      return x.id;
    })
    .concat(cur);
  return PEOPLE.people.filter(function (x) {
    return inside.indexOf(x.id) < 0;
  });
}
function mayAssign(p: any) {
  return paOwns(p.id) && !soloP(p) && !archivedRoot(p.id);
}
/* The one pick list for "who does it", for a whole procedure or one step. `cur` is null when the steps differ.
   Value "=" keeps what is there; "+" opens the dialog that takes several people. */
function whoSelect(p: any, cur: string[] | null, attrs: string, label: string, several: boolean) {
  var ids = cur || [],
    one = cur && cur.length < 2,
    known = paEditors(p.id),
    gone = ids.filter(function (id) {
      return !known.some(function (x) {
        return x.id === id;
      });
    });
  var name = function (id: string, text: string) {
    return (
      '<option translate="no" value="' +
      esc(id) +
      '"' +
      (one && ids[0] === id ? ' selected' : '') +
      '>' +
      esc(text) +
      '</option>'
    );
  };
  return (
    '<select data-menu="1" ' +
    selClass('tk-sel') +
    ' ' +
    attrs +
    ' aria-label="' +
    label +
    '">' +
    (one
      ? ''
      : cur
        ? '<option translate="no" value="=" selected>' +
          esc(namesLabel(ids.map(nameOf))) +
          '</option>'
        : '<option value="=" selected>Nhiều người</option>') +
    '<option value=""' +
    (one && !ids.length ? ' selected' : '') +
    '>Chưa giao</option>' +
    known
      .map(function (x) {
        return name(x.id, x.name);
      })
      .join('') +
    (one
      ? gone
          .map(function (id) {
            return name(id, nameOf(id));
          })
          .join('')
      : '') +
    (several ? '<option value="+">Chọn nhiều người…</option>' : '') +
    outsiders(p, ids)
      .map(function (x) {
        return '<option disabled>' + esc(x.name) + ' (cần cấp quyền sửa trước)</option>';
      })
      .join('') +
    '</select>'
  );
}
/* Quy trình tab: one person for the whole procedure. Others read the name; each step can still be changed in its row. */
function procWho(p: any, pr: any) {
  if (soloP(p) || !pr.steps.length) return '';
  var cur = sharedAssignees(pr.steps);
  return (
    '<div class="tk-all"><span class="tk-lb">Người phụ trách</span>' +
    (mayAssign(p)
      ? whoSelect(
          p,
          cur,
          'id="tkAll" data-tkall="' + esc(pr.id) + '"',
          'Người phụ trách cả quy trình',
          false,
        )
      : '<b>' + (cur ? esc(namesLabel(cur.map(nameOf))) : 'Nhiều người') + '</b>') +
    '</div>'
  );
}
function toWhom(ids: string[]) {
  return ids.length ? ids.map(nameOf).join(', ') : 'chưa ai';
}
function setWho(st: any, ids: string[]) {
  st.assigneeIds = ids.slice();
  delete st.ownerId;
}
async function assignAll(p: any, procId: string, value: string) {
  var pr = procById(p, procId);
  if (!pr || value === '=' || !mayAssign(p)) return;
  var ids = value ? [value] : [];
  if (dropsStepAssignees(pr.steps, ids)) {
    var ok = await confirmAction({
      title: translateText('Giao lại cả quy trình?'),
      message: translateText(
        'Các bước đang giao cho nhiều người khác nhau. Mọi bước sẽ đổi theo lựa chọn mới. Hạn và ghi chú giữ nguyên.',
      ),
      submit: translateText('Giao lại'),
      cancel: translateText('Hủy'),
    });
    /* The data may have been reloaded while the question was open. */
    p = findP(p.id);
    pr = p && procById(p, procId);
    if (!ok || !pr) {
      render();
      return;
    }
  }
  pr.steps.forEach(function (st: any) {
    setWho(st, ids);
  });
  touch(p);
  logA('Giao cả quy trình <b>' + esc(pr.name) + '</b> cho ' + esc(toWhom(ids)), p.id);
  pushUndo(
    ids.length ? 'Đã giao cả quy trình cho ' + toWhom(ids) : 'Đã gỡ người phụ trách cả quy trình',
  );
  save();
  render();
}
function assignStep(p: any, procId: string, stepId: string, value: string) {
  var f = findStepIn(p, procId, stepId);
  if (!f || value === '=' || !mayAssign(p)) return;
  var ids = value ? [value] : [];
  setWho(f.st, ids);
  touch(p);
  logA('Giao bước <b>' + esc(f.st.title || String(f.i + 1)) + '</b> cho ' + esc(toWhom(ids)), p.id);
  pushUndo(
    ids.length
      ? 'Đã giao bước ' + (f.i + 1) + ' cho ' + toWhom(ids)
      : 'Đã gỡ người phụ trách bước ' + (f.i + 1),
  );
  save();
  render();
}
/* A new step follows the procedure when one choice covers every step. Only an owner may create an assigned step (server rule). */
function newStepWho(p: any, pr: any): string[] {
  return paOwns(p.id) ? sharedAssignees(pr.steps) || [] : [];
}
export {
  nameOf,
  soloP,
  findStepIn,
  outsiders,
  mayAssign,
  whoSelect,
  procWho,
  assignAll,
  assignStep,
  newStepWho,
};
