import { S } from './state';
import type { Project, Sample, TrialStep } from '../../lib/workspace-types';
import { trialProgress } from '../../lib/trial-progress';
import { paMine } from '../../access/project-access-ui';
import { num, toAtm, toC, toMin, today } from './util';
function findSample(id: string): { p: Project; s: Sample } | null {
  var r = null;
  walk(S.projects, function (p) {
    p.samples.forEach(function (sm) {
      if (sm.id === id) r = { p: p, s: sm };
    });
  });
  return r;
}

/* ---------- tree helpers ---------- */
function walk(
  list: Project[],
  fn: (p: Project, depth: number, parent?: Project) => void,
  depth = 0,
  parent?: Project,
) {
  (list || []).forEach(function (p) {
    fn(p, depth, parent);
    walk(p.children, fn, depth + 1, p);
  });
}
function all(): Project[] {
  var a: Project[] = [];
  walk(S.projects, function (p) {
    a.push(p);
  });
  return a;
}
function active(): Project[] {
  var a: Project[] = [];
  (function w(l) {
    (l || []).forEach(function (p) {
      if (p.archived) return;
      if (paMine(p.id)) a.push(p);
      w(p.children);
    });
  })(S.projects);
  return a;
}
function archived(): Project[] {
  var a: Project[] = [];
  (function w(l) {
    (l || []).forEach(function (p) {
      if (p.archived) {
        a.push(p);
        return;
      }
      w(p.children);
    });
  })(S.projects);
  return a.sort(function (x, y) {
    return (y.archived || 0) - (x.archived || 0);
  });
}
function inArchive(p: Project | null | undefined): boolean {
  return (
    !!p &&
    pathOf(p.id).some(function (x) {
      return x.archived;
    })
  );
}
function findP(id: string | null | undefined): Project | null {
  var r = null;
  walk(S.projects, function (p) {
    if (p.id === id) r = p;
  });
  return r;
}
function parentOf(id: string): Project | null {
  var r = null;
  walk(S.projects, function (p, d, par) {
    if (p.id === id) r = par;
  });
  return r;
}
function pathOf(id: string): Project[] {
  var r: Project[] = [];
  (function f(list: Project[], acc: Project[]) {
    (list || []).forEach(function (p) {
      var a = acc.concat(p);
      if (p.id === id) r = a;
      f(p.children, a);
    });
  })(S.projects, []);
  return r;
}
function codeOf(p: Project): string {
  var path = pathOf(p.id),
    s = 'P';
  path.forEach(function (x, i) {
    var sib = i === 0 ? S.projects : path[i - 1].children;
    var k = sib.indexOf(x);
    s += i === 0 ? k + 1 : String.fromCharCode(97 + k);
  });
  return s;
}
function findStep(id: string): { p: Project; s: Sample; st: TrialStep } | null {
  var r = null;
  walk(S.projects, function (p) {
    p.samples.forEach(function (s) {
      s.steps.forEach(function (st) {
        if (st.id === id) r = { p: p, s: s, st: st };
      });
    });
  });
  return r;
}
function finalYield(s: Sample): number | null {
  for (var i = s.steps.length - 1; i >= 0; i--) {
    var y = num(s.steps[i].res && s.steps[i].res.yield);
    if (y != null) return y;
  }
  return null;
}
function condVal(s: Sample, k: string): number | null {
  for (var i = 0; i < s.steps.length; i++) {
    var c = s.steps[i].cond || {};
    if (k === 'pH') {
      var v = num(c.pH);
      if (v != null) return v;
    } else if (c[k] && num(c[k].v) != null) {
      var n = num(c[k].v);
      return k === 'temp'
        ? toC(n, c[k].u)
        : k === 'time'
          ? toMin(n, c[k].u)
          : k === 'pres'
            ? toAtm(n, c[k].u)
            : n;
    }
  }
  return null;
}
/** Mark a project done or running, with the day it was finished. */
function setStatus(p: Project, status: string): void {
  if (status !== 'done') delete p.finished;
  else if (p.status !== 'done') p.finished = Date.now();
  p.status = status;
}
function touch(p: Project): void {
  p.updated = today(0);
}

export {
  findSample,
  setStatus,
  walk,
  all,
  active,
  archived,
  inArchive,
  findP,
  parentOf,
  pathOf,
  codeOf,
  findStep,
  finalYield,
  condVal,
  touch,
};
