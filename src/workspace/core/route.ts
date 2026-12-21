/* ---------- routing ----------
 * The view lives in the path after the workspace base: /me/projects/<id>/work, /<biz>/<ws>/calc/bal, /w/<uuid>/chart.
 * Old #/view/id/tab addresses are moved to the path on load and on hashchange, so saved links keep working.
 * Every change of view fires `routechange` on window (push, back, forward, old hash). */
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
    (id ? '/' + encodeURIComponent(id) : '') +
    (id && tab ? '/' + encodeURIComponent(tab) : '') +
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
  route = { v: p[0] ? fromPath(p[0]) : 'menu', id: p[1] || null, tab: p[2] || '' };
  if (VIEWS.indexOf(route.v) < 0) route.v = 'menu';
}
function go(v, id: string | null = null, tab: string | null = null) {
  var next = href(v, id, tab);
  if (next === location.pathname + location.search + location.hash) return;
  history.pushState(null, '', next);
  fire();
}
function ptab(p) {
  var t = route.tab;
  if (t !== 'overview' && t !== 'work' && t !== 'process' && t !== 'output')
    t = ptabMem[p.id] || 'overview';
  ptabMem[p.id] = t;
  route.tab = t;
  return t;
}
function setTab(p, t) {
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

export { route, parse, go, ptab, setTab, href };
