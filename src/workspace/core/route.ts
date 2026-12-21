/* ---------- routing ----------
 * The view lives in the path after the workspace base: /me/projects/<id>-<name>/experiments, /<biz>/<ws>/calc/bal, /w/<uuid>/chart.
 * A project segment is its id, a dash, and its name without accents. Only the id finds the project, so a rename never breaks a link;
 * the address is rewritten to the current name when the project opens. The `work` tab is `experiments` in the address.
 * Old #/view/id/tab addresses and old /projects/<id>/work paths are moved to the new form, so saved links keep working.
 * Every change of view fires `routechange` on window (push, back, forward, old hash). */
import type { Project } from '../../lib/workspace-types';
var route: { v: string; id: string | null; tab?: string } = { v: 'menu', id: null };
var ptabMem: Record<string, string> = {};
var VIEWS = [
  'menu',
  'project',
  'calc',
  'chart',
  'export',
  'archive',
  'members',
  'workspace',
  'analysis',
  'trash',
];
var toPath = function (v: string) {
  return v === 'project' ? 'projects' : v;
};
var fromPath = function (v: string) {
  return v === 'projects' ? 'project' : v;
};
var toTab = function (t: string) {
  return t === 'work' ? 'experiments' : t;
};
var fromTab = function (t: string) {
  return t === 'experiments' ? 'work' : t;
};
/** Project name for an id; undefined when no such project is loaded. Set by boot, which owns the tree. */
var nameOf: (id: string) => string | null | undefined = function () {
  return undefined;
};
function setNamer(fn: (id: string) => string | null | undefined) {
  nameOf = fn;
}
/** "Mẫu bê tông Đà Nẵng" becomes "mau-be-tong-da-nang"; at most 40 characters, may be empty. */
function slugify(name: string) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}
/** Path segment for a view id: a project gets its name after the id. */
function idPart(v: string, id: string) {
  var slug = v === 'project' ? slugify(nameOf(id) || '') : '';
  return encodeURIComponent(id) + (slug ? '-' + slug : '');
}
/** Project id from a path segment: the whole segment when it is a known id, else the part before the first dash. */
function idFrom(v: string, seg: string) {
  if (v !== 'project' || nameOf(seg) !== undefined) return seg;
  return seg.split('-')[0];
}

/** Workspace address the views hang under: /me, /w/<uuid>, /<biz>/<ws>, or the old /app.html. */
function base() {
  var parts = location.pathname.split('/').filter(Boolean);
  if (!parts.length || /\.html$/.test(parts[0])) return '/' + (parts[0] || 'app.html');
  return '/' + parts.slice(0, parts[0] === 'me' ? 1 : 2).join('/');
}
function viewParts() {
  var parts = location.pathname.split('/').filter(Boolean);
  var n = base().split('/').filter(Boolean).length;
  return parts.slice(n).map(decodeURIComponent);
}
/** Path for a view. `menu` is the workspace address itself. */
function href(v: string, id: string | null = null, tab: string | null = null) {
  var b = base();
  if (legacy())
    return b + location.search + '#/' + v + (id ? '/' + id : '') + (id && tab ? '/' + tab : '');
  if (v === 'menu' || VIEWS.indexOf(v) < 0) return b + location.search;
  return (
    b +
    '/' +
    toPath(v) +
    (id ? '/' + idPart(v, id) : '') +
    (id && tab ? '/' + encodeURIComponent(v === 'project' ? toTab(tab) : tab) : '') +
    location.search
  );
}
/** Still on an old /app.html?workspace= address that the page has not replaced yet. Views stay in the hash there. */
function legacy() {
  return /\.html$/.test(base());
}
function fire() {
  dispatchEvent(new Event('routechange'));
}
/** Move an old #/view/id/tab address into the path. Returns true when it did. */
function fromHash() {
  var h = location.hash;
  if (legacy() || !/^#\/./.test(h)) return false;
  var p = h.slice(2).split('/');
  history.replaceState(null, '', href(p[0], p[1] || null, p[2] || null));
  return true;
}
function parse() {
  fromHash();
  var p = legacy() ? location.hash.replace(/^#\/?/, '').split('/') : viewParts();
  var v = p[0] ? fromPath(p[0]) : 'menu';
  route = {
    v: v,
    id: p[1] ? idFrom(v, p[1]) : null,
    tab: p[2] ? (v === 'project' ? fromTab(p[2]) : p[2]) : '',
  };
  if (VIEWS.indexOf(route.v) < 0) route.v = 'menu';
}
function go(v: string, id: string | null = null, tab: string | null = null) {
  var next = href(v, id, tab);
  if (next === location.pathname + location.search + location.hash) return;
  history.pushState(null, '', next);
  fire();
}
function ptab(p: Project): string {
  var t = route.tab;
  if (t !== 'overview' && t !== 'work' && t !== 'process' && t !== 'output')
    t = ptabMem[p.id] || 'overview';
  ptabMem[p.id] = t;
  route.tab = t;
  /* old /work links, a bare id, or a renamed project: show the current address without a new history entry */
  var now = href('project', p.id, t);
  if (!legacy() && now !== location.pathname + location.search + location.hash)
    history.replaceState(null, '', now);
  return t;
}
function setTab(p: Project, t: string): void {
  ptabMem[p.id] = t;
  route.tab = t;
  history.replaceState(null, '', href('project', p.id, t));
}

addEventListener('popstate', fire);
addEventListener('hashchange', function () {
  if (legacy() || fromHash()) fire();
});
/** Links to a view of this workspace open in place, without reloading the page. */
document.addEventListener('click', function (e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  var a =
    (e.target as Element).closest &&
    ((e.target as Element).closest('a[href]') as HTMLAnchorElement | null);
  if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return;
  var b = base();
  if (legacy()) return;
  if (a.pathname !== b && a.pathname.indexOf(b + '/') !== 0) return;
  var rest = a.pathname.slice(b.length).split('/').filter(Boolean);
  if (rest.length && VIEWS.indexOf(fromPath(decodeURIComponent(rest[0]))) < 0) return;
  e.preventDefault();
  if (a.pathname + a.search !== location.pathname + location.search) {
    history.pushState(null, '', a.pathname + a.search);
    fire();
  }
});

export { route, parse, go, ptab, setTab, href, setNamer, slugify };
