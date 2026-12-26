import { locale } from '../../lib/i18n';
/* ---------- utils ---------- */
var $ = function (id: string): any {
  return document.getElementById(id);
};
var uid = function () {
  return Math.random().toString(36).slice(2, 9);
};
function esc(s: unknown): string {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<
        string,
        string
      >
    )[c];
  });
}
function num(v: unknown): number | null {
  var n = parseFloat(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}
function fmt(n: number | null | undefined, d = 2): string {
  if (n == null || !isFinite(n)) return '—';
  d = d == null ? 2 : d;
  var s = (+n).toFixed(d).replace(/\.?0+$/, '') || '0';
  // A tiny negative rounds to "-0"; show it as 0.
  return s === '-0' ? '0' : s;
}
function today(o = 0) {
  var t = new Date();
  t.setDate(t.getDate() - o);
  return t.toISOString().slice(0, 10);
}
function fdate(s: string | null | undefined): string {
  if (!s) return '';
  var t = new Date(s + 'T00:00');
  return t.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function setPath(o: Record<string, any>, p: string, v: unknown): void {
  var k = p.split('.');
  for (var i = 0; i < k.length - 1; i++) {
    if (o[k[i]] == null || typeof o[k[i]] !== 'object') o[k[i]] = {};
    o = o[k[i]];
  }
  o[k[k.length - 1]] = v;
}
function getPath(o: unknown, p: string): any {
  return p.split('.').reduce(function (a: any, k: string) {
    return a == null ? a : a[k];
  }, o);
}
function opts(list: string[], sel: string | null | undefined): string {
  return list
    .map(function (u: string) {
      return '<option' + (u === sel ? ' selected' : '') + '>' + esc(u) + '</option>';
    })
    .join('');
}
function ext(n: string | null | undefined): string {
  var m = /\.([a-z0-9]+)$/i.exec(n || '');
  return m ? m[1].slice(0, 4) : 'file';
}
function toC(v: number | null, u: string | undefined): number | null {
  if (v == null) return null;
  return u === 'K' ? v - 273.15 : u === '°F' ? ((v - 32) * 5) / 9 : v;
}
function toMin(v: number | null, u: string | undefined): number | null {
  if (v == null) return null;
  return u === 's' ? v / 60 : u === 'h' ? v * 60 : u === 'ngày' ? v * 1440 : v;
}
function toAtm(v: number | null, u: string | undefined): number | null {
  if (v == null) return null;
  return u === 'bar'
    ? v / 1.01325
    : u === 'kPa'
      ? v / 101.325
      : u === 'Pa'
        ? v / 101325
        : u === 'mmHg'
          ? v / 760
          : v;
}
var MASSF: Record<string, number> = {
  kg: 1000,
  g: 1,
  mg: 1e-3,
  µg: 1e-6,
  L: 1000,
  mL: 1,
  µL: 1e-3,
};
var isVol = function (u: string): boolean {
  return /L$/.test(u);
};

/* Page or section level empty state: icon, title, one line, optional action. Widget level uses a plain <p class="mt">. */
var EMPTY_ICON: Record<string, string> = {
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>',
  archive:
    '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4-4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
};
function emptyBlock(icon: string, title: string, desc: string, action?: string, small?: boolean) {
  return (
    '<div class="empty' +
    (small ? ' sm' : '') +
    '"><div class="ei"><svg viewBox="0 0 24 24" aria-hidden="true">' +
    (EMPTY_ICON[icon] || EMPTY_ICON.folder) +
    '</svg></div><h3>' +
    title +
    '</h3><p>' +
    desc +
    '</p>' +
    (action || '') +
    '</div>'
  );
}
/** Brings a sample row into view without motion and puts the cursor in its first field, like a spreadsheet. */
function showRow(sid: string) {
  var rows = document.querySelectorAll<HTMLElement>('tr[data-sid="' + esc(sid) + '"]');
  var r = (Array.prototype.find.call(rows, function (x) {
    return !x.closest('[inert]') && !x.hasAttribute('inert');
  }) || rows[0]) as HTMLElement | undefined;
  if (!r) return;
  r.scrollIntoView({ block: 'nearest' });
  var f = r.querySelector<HTMLElement>(
    'td:not(.no) textarea:not([disabled]),td:not(.no) input:not([type=checkbox]):not([type=file]):not([disabled])',
  );
  if (f) f.focus({ preventScroll: true });
}
export {
  showRow,
  emptyBlock,
  $,
  uid,
  esc,
  num,
  fmt,
  today,
  fdate,
  setPath,
  getPath,
  opts,
  ext,
  toC,
  toMin,
  toAtm,
  MASSF,
  isVol,
};
