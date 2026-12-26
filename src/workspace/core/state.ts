import type { ChemicalUse, Project, WorkspaceData } from '../../lib/workspace-types';
import { $, today, uid } from './util';
import { walk } from './tree';
import { fileIds, purgeExpired } from '../../lib/trash';
import { assigneesOf as taskIds } from '../../lib/task-status';
import { pruneAnalysisLinks } from '../analysis/analysis-prune';
var SESS = window.MemoryAuth.session()!;
var STORE = window.MemoryWorkspace;
var beforeSave: () => void = function () {};
function onBeforeSave(fn: () => void): void {
  beforeSave = fn;
}
(function () {
  var saveNow = STORE.save.bind(STORE);
  STORE.save = function (data) {
    var d = data as { projects?: any[] } | null;
    if (d && Array.isArray(d.projects)) pruneAnalysisLinks(d.projects);
    beforeSave();
    saveNow(data);
  };
})();

/* ---------- workspace state ---------- */
function step(o: any = {}) {
  return Object.assign(
    { id: uid(), procText: '', procFile: null, chems: [], cond: {}, res: {}, images: [], note: '' },
    o,
  );
}
function chem(n: string, a: string, u: string): ChemicalUse {
  return { id: uid(), name: n, amount: a, unit: u };
}
var S: WorkspaceData = (STORE.initial as WorkspaceData) || {
  user: {
    name: SESS.name,
    email: SESS.email,
    lab: SESS.lab || '',
    language: SESS.language || 'vi',
  },
  projects: [],
  charts: [],
  open: {},
  log: [],
  weekly: Array(12).fill(0),
};
S.user = S.user || {
  name: SESS.name,
  email: SESS.email,
  lab: SESS.lab || '',
  language: SESS.language || 'vi',
};
S.projects = Array.isArray(S.projects) ? S.projects : [];
S.charts = Array.isArray(S.charts) ? S.charts : [];
S.open = S.open && typeof S.open === 'object' ? S.open : {};
S.open.wsTools = false;
S.log = Array.isArray(S.log) ? S.log : [];
S.weekly = Array.isArray(S.weekly) && S.weekly.length === 12 ? S.weekly : Array(12).fill(0);
// Fills defaults on stored data, which may be old or partial; the checks below do not trust the type.
function normalizeProject(p: Project): void {
  p.name = typeof p.name === 'string' ? p.name : 'Dự án';
  p.status = p.status || 'running';
  p.purpose = typeof p.purpose === 'string' ? p.purpose.slice(0, 2000) : '';
  p.updated = p.updated || today();
  p.children = Array.isArray(p.children) ? p.children : [];
  p.samples = Array.isArray(p.samples) ? p.samples : [];
  p.samples.forEach(function (sm) {
    sm.code = sm.code || 'Mẫu';
    sm.steps = Array.isArray(sm.steps) ? sm.steps : [];
    sm.steps.forEach(function (st) {
      st.chems = Array.isArray(st.chems) ? st.chems : [];
      st.images = Array.isArray(st.images) ? st.images : [];
      st.cond = st.cond || {};
      st.res = st.res || {};
      st.procText = st.procText || '';
      st.note = st.note || '';
    });
  });
  p.flows = (Array.isArray(p.flows) ? p.flows : []).filter(function (x) {
    return x && typeof x === 'object';
  });
  p.flows.forEach(function (f) {
    f.id = f.id || uid();
    f.name = typeof f.name === 'string' && f.name ? f.name : 'Sơ đồ';
  });
  if (!Array.isArray(p.processes)) p.processes = [];
  p.processes = p.processes.filter(function (x) {
    return x && typeof x === 'object';
  });
  if (!p.processes.length) {
    var mx = p.samples.reduce(function (a, sm) {
        return Math.max(a, sm.steps.length);
      }, 1),
      dps = [];
    for (var di = 0; di < mx; di++)
      dps.push({ id: uid(), title: '', assigneeIds: [], due: null, taskNote: '' });
    p.processes.push({ id: uid(), name: 'Quy trình chung', steps: dps });
  }
  p.processes.forEach(function (pr) {
    pr.id = pr.id || uid();
    pr.name = typeof pr.name === 'string' && pr.name ? pr.name : 'Quy trình';
    pr.steps = Array.isArray(pr.steps) ? pr.steps : [];
    pr.steps.forEach(function (x) {
      x.id = x.id || uid();
      x.title = typeof x.title === 'string' ? x.title : '';
      x.detail = typeof x.detail === 'string' ? x.detail : '';
      x.assigneeIds = taskIds(x);
      delete x.ownerId;
      x.due = typeof x.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.due) ? x.due : null;
      x.taskNote = typeof x.taskNote === 'string' ? x.taskNote.slice(0, 1000) : '';
      x.color = typeof x.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : '';
    });
  });
  p.samples.forEach(function (sm) {
    var pr = p.processes.filter(function (x) {
      return x.id === sm.processId;
    })[0];
    if (!pr) {
      pr = p.processes[0];
      sm.processId = pr.id;
    }
    while (sm.steps.length < pr.steps.length)
      sm.steps.push(sm.steps.length ? step({ skip: true }) : step());
  });
  p.children.forEach(normalizeProject);
}
S.projects = S.projects.filter(function (p) {
  return p && typeof p === 'object';
});
S.projects.forEach(normalizeProject);
S.user.name = SESS.name || S.user.name;
S.user.email = SESS.email;
S.user.username = (SESS as { username?: string | null }).username || '';
S.user.language = SESS.language || 'vi';
walk(S.projects, function (p) {
  p.samples.forEach(function (s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date || '')) {
      var ds = s.steps
        .map(function (x) {
          return x.date;
        })
        .filter(function (d) {
          return /^\d{4}-\d{2}-\d{2}$/.test(d || '');
        })
        .sort();
      s.date = ds[0] || p.updated || today();
    }
    s.steps.forEach(function (st, i) {
      if (!st.upd && p.updated)
        st.upd = new Date(p.updated + 'T00:00').getTime() + (9 + i * 3) * 36e5;
    });
  });
});
var saveT: ReturnType<typeof setTimeout> | null | undefined;
var saveState = { msg: 'Đã lưu', failed: false };
function saveLabel() {
  return saveState.msg;
}
function saveCls() {
  return (
    (saveState.failed ? ' err' : '') +
    (!saveState.failed && /^Đang lưu/.test(saveState.msg) ? ' busy' : '')
  );
}
function saveReload() {
  return /Có thay đổi mới|đã thay đổi ở nơi khác/.test(saveState.msg)
    ? '<button type="button" class="svr" data-act="reloadPage">Tải lại</button>'
    : '';
}
function saveInner() {
  var l = saveLabel();
  return '<i></i><span class="savedText">' + l + '</span>' + saveReload();
}
function saveBadge() {
  return (
    '<span class="saved sv-p' +
    saveCls() +
    '" role="status" title="' +
    saveLabel() +
    '">' +
    saveInner() +
    '</span>'
  );
}
STORE.onStatus = function (message, failed) {
  saveState.msg = message;
  saveState.failed = !!failed;
  document.querySelectorAll<HTMLElement>('.saved').forEach(function (el) {
    el.title = saveLabel();
    el.className = 'saved' + (el.classList.contains('sv-p') ? ' sv-p' : '') + saveCls();
    el.innerHTML = saveInner();
  });
};
document.addEventListener('click', function (e) {
  var t = e.target as Element;
  if (t.closest('.svr')) {
    location.reload();
    return;
  }
  if (t.closest('.saved.err')) void STORE.flush();
});
function save() {
  beforeSave(); // records this action now, not after the delay, so two quick clicks stay two steps
  if (saveT) clearTimeout(saveT);
  saveT = setTimeout(function () {
    saveT = null;
    STORE.save(S);
  }, 350);
}
function flushPendingSave() {
  if (saveT) {
    clearTimeout(saveT);
    saveT = null;
    STORE.save(S);
  }
}
function logA(m: string, p?: string | null): void {
  S.log.unshift({ t: Date.now(), m: m, p: p });
  S.log = S.log.slice(0, 30);
}

export {
  saveBadge,
  SESS,
  STORE,
  step,
  chem,
  S,
  normalizeProject,
  saveT,
  save,
  flushPendingSave,
  logA,
  onBeforeSave,
};

/* Auto purge (specs/trash): entries older than 30 days by SERVER time go on load, at most 50 per load. Files are removed after the save. */
(function purgeTrashOnLoad() {
  var off = STORE.serverOffset;
  if (off === null || off === undefined) return;
  var now = Date.now() + off,
    room = 50,
    files: string[] = [];
  walk(S.projects, function (p: any) {
    if (room <= 0 || !Array.isArray(p.trash) || !p.trash.length) return;
    var gone = purgeExpired(p, now, room);
    room -= gone.length;
    gone.forEach(function (g) {
      files.push.apply(files, fileIds(g));
    });
  });
  if (room === 50) return;
  save();
  setTimeout(function () {
    STORE.flush().then(function (ok) {
      if (ok)
        files.forEach(function (id) {
          STORE.remove(id).catch(function () {});
        });
    });
  }, 700);
})();
