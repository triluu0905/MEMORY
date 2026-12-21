import type { Process, ProcessStep, Project, Sample, TrialStep } from '../../lib/workspace-types';
import { STORE } from '../core/state';
import { render } from '../core/render';
import { esc, uid } from '../core/util';
import { stepLbl } from './output';
import { findP, touch } from '../core/tree';
/* ---------- PROJECT ---------- */
/* ---------- processes ---------- */
var PEOPLE: {
  loaded: boolean;
  people: { id: string; name: string }[];
  canAssign: boolean;
  me: string;
} = { loaded: false, people: [], canAssign: false, me: '' };
var procSelMem: Record<string, string> = {};
var procAsk: { proc: string; ps: string } | null = null;
function loadPeople() {
  if (PEOPLE.loaded) return;
  PEOPLE.loaded = true;
  STORE.people()
    .then(function (r) {
      PEOPLE.people = r.people;
      PEOPLE.canAssign = r.canAssign;
      PEOPLE.me = r.me;
      render();
    })
    .catch(function () {});
}
function ownerName(id: string | null | undefined) {
  if (!id) return '';
  var q = PEOPLE.people.filter(function (x) {
    return x.id === id;
  })[0];
  return q ? q.name : '';
}
function procById(p: Project, id: string | undefined) {
  return (
    p.processes.filter(function (x) {
      return x.id === id;
    })[0] || null
  );
}
var STPAL = [
  '#FFFFFF',
  '#2F7F74',
  '#B7791F',
  '#4C5FD5',
  '#B5446E',
  '#7A5BA8',
  '#C1654E',
  '#3DBE8B',
  '#5F78BE',
];
function stTint(c: string) {
  return 'color-mix(in srgb,' + c + ' 12%,var(--card))';
}
function stColorOf(pr: Process | null, i: number) {
  var x = pr && pr.steps[i],
    c = x && x.color;
  return c && /^#[0-9a-f]{6}$/i.test(c) ? c : STPAL[1 + (i % 4)];
}
function stStyle(pr: Process | null, i: number) {
  var c = stColorOf(pr, i);
  if (c.toLowerCase() === '#ffffff') return '--sc:#8A9694;--st:var(--card)';
  return '--sc:' + c + ';--st:' + stTint(c);
}
function stChip(o: { p: Project; s: Sample; i: number }) {
  var pr = procById(o.p, o.s.processId);
  return '<i class="stc" style="' + stStyle(pr, o.i) + '">' + esc(stepLbl(o.s, o.i)) + '</i>';
}
var stCtx: any = null;
function setProcAsk(v: { proc: string; ps: string } | null) {
  procAsk = v;
}
function setStCtx(v: any) {
  stCtx = v;
}
function stColClose() {
  var e = document.getElementById('stpop');
  if (e) e.remove();
  stCtx = null;
}
function procSel(p: Project) {
  return procById(p, procSelMem[p.id]) || p.processes[0];
}
function procSamples(p: Project, pr: Process) {
  return p.samples.filter(function (s) {
    return s.processId === pr.id;
  });
}
function newProc(name: string, steps: ProcessStep[]) {
  return { id: uid(), name: name, steps: steps } as any;
}
function stepHasData(st: TrialStep) {
  var has = function (o: Record<string, unknown> | undefined) {
    return (
      o &&
      Object.keys(o).some(function (k) {
        var v = o[k];
        return v !== '' && v != null && v !== false;
      })
    );
  };
  return !!(
    st.procText ||
    st.note ||
    st.images.length ||
    st.chems.some(function (c) {
      return c.name || c.amount;
    }) ||
    has(st.cond) ||
    has(st.res)
  );
}
function procSnap(p: Project, pr: Process) {
  var st: Record<string, TrialStep[]> = {};
  procSamples(p, pr).forEach(function (s) {
    st[s.id] = s.steps;
  });
  return JSON.parse(JSON.stringify({ def: pr.steps, steps: st }));
}
function procRestore(
  px: string,
  prid: string,
  snap: { def: ProcessStep[]; steps: Record<string, TrialStep[]> },
) {
  var q = findP(px);
  if (!q) return false;
  var pr = procById(q, prid);
  if (!pr) return false;
  pr.steps = snap.def;
  q.samples.forEach(function (s) {
    if (snap.steps[s.id]) s.steps = snap.steps[s.id];
  });
  touch(q);
  return true;
}
function bkHead(l: string): string | null {
  var m;
  if ((m = /^#{1,4}\s*(.+)$/.exec(l))) return m[1];
  if (
    (m =
      /^(?:bước|step|giai\s*đoạn|stage|công\s*đoạn|phần|part)\s*\d+(?:\.\d+)*\s*[:.)\-–—]?\s*(.*)$/i.exec(
        l,
      ))
  )
    return m[1] || ' ';
  if ((m = /^(?:[IVX]+|\d{1,2}(?:\.\d{1,2}){0,2})\s*[.)]?\s*([A-Za-zÀ-ỹĐđ(].*)$/.exec(l))) {
    var t = m[1].trim(),
      c = t.indexOf(':');
    if (l.length <= 80 && !/[.;,]$/.test(t)) return t;
    if (/^(?:[IVX]+|\d{1,2})\s*[.)]\s+/.test(l) && c > 2 && c < 70) return t;
  }
  if ((m = /^§\s*(.+)$/.exec(l))) {
    if (m[1].length <= 80 && !/[.;,]$/.test(m[1])) return m[1];
  }
  return null;
}
function breakdown(text: any): any {
  var lines = String(text || '')
    .replace(/\r/g, '')
    .split('\n');
  var out: any[] = [],
    cur: any = null,
    pend = false,
    pre: string[] = [];
  lines.forEach(function (raw) {
    var l = raw.trim();
    if (!l) return;
    var h = bkHead(l);
    if (h != null) {
      var t = h.trim(),
        d = '';
      var c = t.indexOf(':');
      if (c > 2 && c < 70) {
        d = t.slice(c + 1).trim();
        t = t.slice(0, c).trim();
      }
      cur = { t: t, d: d };
      out.push(cur);
      pend = !t;
      return;
    }
    l = l.replace(/^§\s*/, '');
    if (cur) {
      if (pend) {
        cur.t = l;
        pend = false;
      } else cur.d += (cur.d ? '\n' : '') + l;
    } else pre.push(l);
  });
  if (
    out.filter(function (x) {
      return x.t;
    }).length < 2
  ) {
    out = [];
    pre = [];
    String(text || '')
      .replace(/\r/g, '')
      .replace(/^§\s*/gm, '')
      .split(/\n\s*\n/)
      .map(function (x) {
        return x.trim();
      })
      .filter(Boolean)
      .forEach(function (par) {
        var ls = par.split('\n'),
          f = ls[0].trim(),
          t = f,
          d = ls.slice(1).join('\n').trim();
        var c = f.indexOf(':');
        if (c > 2 && c < 70) {
          t = f.slice(0, c).trim();
          d = (f.slice(c + 1).trim() + (d ? '\n' + d : '')).trim();
        } else if (f.length > 70) {
          var dot = f.search(/[.;]\s/);
          t = dot > 5 && dot < 70 ? f.slice(0, dot) : f.slice(0, 60) + '…';
          d = par;
        }
        out.push({ t: t, d: d });
      });
  }
  var r: any = out
    .filter(function (x) {
      return x.t || x.d;
    })
    .map(function (x) {
      if (!x.t) x.t = x.d.split('\n')[0].slice(0, 60);
      return x;
    });
  r.pre = pre.join('\n');
  return r;
}

export {
  PEOPLE,
  procSelMem,
  procAsk,
  setProcAsk,
  setStCtx,
  loadPeople,
  ownerName,
  procById,
  STPAL,
  stColorOf,
  stStyle,
  stChip,
  stCtx,
  stColClose,
  procSel,
  procSamples,
  newProc,
  stepHasData,
  procSnap,
  procRestore,
  breakdown,
};
