import { translateText } from '../../../lib/i18n';
import { btnClass } from '../../../ui/button';
import { register } from '.';
import { paAdopt } from '../../../access/project-access-ui';
import { go, route } from '../../core/route';
import { findP, parentOf, setStatus, touch } from '../../core/tree';
import { renderTree, showTreeMenu, siblingsOf, startRename } from '../../shell/sidebar';
import { pushUndo, toast } from '../../core/feedback';
import { chooseProjectPlace } from '../../../shell/new-project';
import { workspaceBase } from '../../../lib/urls';
import { S, flushPendingSave, logA, normalizeProject, save } from '../../core/state';
import { esc, today, uid } from '../../core/util';
import { render } from '../../core/render';
import { unarchiveProject } from '../../trash/archive-guard';
import { closeDlg, dhead, openDlg } from '../../dialogs/dialogs';

register('treeMenu', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var trow = b.closest<HTMLElement>('.tn');
  if (trow) {
    var rc = b.getBoundingClientRect();
    showTreeMenu(trow, rc.left, rc.bottom + 4, b as HTMLElement);
  }
});

register('archive', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    if (!p || p.archived) return;

    p.archived = Date.now();
    setStatus(p, 'done');
    touch(p);
    logA('Lưu trữ <b>' + esc(p.name) + '</b>', p.id);
    save();
    renderTree();
    go('archive');
    pushUndo('Đã chuyển “' + p.name + '” vào Lưu trữ');
    return;
  }
});

register('unarchive', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  unarchiveProject((b.dataset.pid || route.id) as string);
});

register('archOpen', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  go('project', b.dataset.pid, 'overview');
});

register('toggleDone', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (!p) return;
  setStatus(p, p.status === 'done' ? 'running' : 'done');
  touch(p);
  logA(
    (p.status === 'done' ? 'Đánh dấu hoàn thành ' : 'Mở lại ') + '<b>' + esc(p.name) + '</b>',
    p.id,
  );
  save();
  renderTree();
  if (route.v === 'project') render();
});

register(['moveUp', 'moveDown'], (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (!p) return;
  var ml = siblingsOf(p.id),
    mi = ml.indexOf(p),
    mj = a === 'moveUp' ? mi - 1 : mi + 1;
  if (mj < 0 || mj >= ml.length) return;
  ml.splice(mi, 1);
  ml.splice(mj, 0, p);
  save();
  renderTree();
  if (route.v === 'project') render();
});

register('toggleTree', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  S.open.tree = !(S.open.tree !== false);
  save();
  renderTree();
  if (route.v !== 'project' && S.open.tree && S.projects[0]) {
  }
});

register('openFirst', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (S.projects.length) go('project', S.lastP && findP(S.lastP) ? S.lastP : S.projects[0].id);
  else {
    var create = document.querySelector<any>('[data-act="addRoot"]');
    if (create) create.click();
  }
});

register('addRoot', (ctx) => {
  void chooseProjectPlace({
    opener: ctx.b,
    current: workspaceBase(),
    create: createRoot,
    save: async () => {
      flushPendingSave();
      return window.MemoryWorkspace.flush();
    },
    fail: toast,
  });
});
/** Also the last step of choosing this place from another one. */
register('createRoot', () => createRoot());

function createRoot() {
  var np = {
    id: uid(),
    name: 'Dự án mới ' + (S.projects.length + 1),
    status: 'running',
    purpose: '',
    updated: today(0),
    children: [],
    samples: [],
    processes: [],
    flows: [],
  };
  normalizeProject(np);
  paAdopt(np.id);
  S.projects.push(np);
  S.open.tree = true;
  logA('Tạo dự án <b>' + esc(np.name) + '</b>', np.id);
  save();
  go('project', np.id);
  setTimeout(function () {
    var el = document.querySelector<any>('.tn[data-pid="' + esc(np.id) + '"]');
    if (el) startRename(np.id, el);
  }, 60);
}

register('addChild', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var par = findP(b.dataset.pid);
  if (!par) return;
  var c = {
    id: uid(),
    name: par.name + ' – ' + String.fromCharCode(97 + par.children.length),
    status: 'running',
    purpose: '',
    updated: today(0),
    children: [],
    samples: [],
    processes: [],
    flows: [],
  };
  normalizeProject(c);
  paAdopt(c.id);
  par.children.push(c);
  S.open.tree = true;
  logA('Tạo dự án con <b>' + esc(c.name) + '</b>', c.id);
  save();
  go('project', c.id);
  setTimeout(function () {
    var el = document.querySelector<any>('.tn[data-pid="' + esc(c.id) + '"]');
    if (el) startRename(c.id, el);
  }, 60);
});

register('renameTree', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  // The menu sits outside the tree, so the row is found by its project, not from the button.
  const row = document.querySelector(`#tree .tn[data-pid="${CSS.escape(b.dataset.pid || '')}"]`);
  if (row) startRename(b.dataset.pid, row);
});

register('delProject', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (!p) return;
  openDlg(
    dhead('Xác nhận', 'Xóa “' + esc(p.name) + '”?') +
      '<div class="db"><div class="hint">' +
      (p.children.length
        ? 'Toàn bộ mẫu và ' +
          p.children.length +
          ' dự án con trong dự án này sẽ bị xóa. Không thể hoàn tác.'
        : 'Toàn bộ mẫu trong dự án này sẽ bị xóa. Không thể hoàn tác.') +
      '</div></div><div class="df"><button ' +
      btnClass() +
      ' data-act="close">Hủy</button><button ' +
      btnClass(['dg']) +
      ' data-act="confirmDel" data-pid="' +
      esc(p.id) +
      '">Xóa dự án</button></div>',
  );
});

register('confirmDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var par2 = parentOf(p.id),
    list = par2 ? par2.children : S.projects,
    pix = list.indexOf(p),
    // Before the delete: afterwards a typed name is no longer known as typed, and would be translated.
    shown = translateText(p.name);
  list.splice(pix, 1);
  save();
  closeDlg();
  pushUndo('Đã xóa dự án “' + shown + '”');
  if (route.v === 'project' && route.id && !findP(route.id))
    go(par2 ? 'project' : 'menu', par2 ? par2.id : null);
  else {
    renderTree();
    render();
  }
});
