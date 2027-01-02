// What goes into an export: the saved report fields of a project and the samples left out of it.
import { codeOf, findP, walk } from '../core/tree';
import { $, esc, fdate } from '../core/util';
import { S } from '../core/state';
import type { Project } from '../../lib/workspace-types';

/** Boxes of the "Thông tin đề tài" group (report-project.ts). */
const TEXTS = ['group', 'team', 'boss', 'start', 'keys', 'equip', 'mats'];
var XO: any = {
  pid: null,
  sub: true,
  info: true,
  chem: true,
  table: true,
  img: true,
  charts: true,
  meas: true,
  yield: true,
  sign: true,
  fmt: 'pdf',
  goal: '',
  concl: '',
  abs: '',
  refs: '',
  tpl: 'art',
  author: '',
  ...Object.fromEntries(TEXTS.map((k) => [k, ''])),
  matimg: [] as string[],
  excluded: [] as string[],
  hide: [] as string[],
  font: 'app',
  size: 'm',
  loaded: null,
};
/** The chosen project tree with every sample, ticked or not. */
function xAll() {
  var p = findP(XO.pid);
  if (!p) return [];
  var a = [p];
  if (XO.sub)
    walk(p.children, function (c) {
      a.push(c);
    });
  return a;
}
/** What goes into the file: the same tree without the unticked samples. */
function xList(): Project[] {
  var off = new Set(XO.excluded);
  return xAll().map(function (p) {
    return { ...p, samples: p.samples.filter((s) => !off.has(s.id)) };
  });
}
function pickCount() {
  var n = (l: Project[]) => l.reduce((a, p) => a + p.samples.length, 0);
  return { on: n(xList()), all: n(xAll()) };
}
function pickHTML() {
  var list = xAll(),
    c = pickCount(),
    off = new Set(XO.excluded);
  if (!c.all) return '';
  return (
    '<label class="xo xpa"><input type="checkbox" data-xs="*"' +
    (c.on === c.all ? ' checked' : '') +
    '><span><b>Mẫu đưa vào báo cáo</b></span><small id="xpn">' +
    c.on +
    '/' +
    c.all +
    '</small></label><div class="xpl" role="group" aria-label="Mẫu đưa vào báo cáo">' +
    list
      .filter((p) => p.samples.length)
      .map(function (p) {
        return (
          (list.length > 1 ? '<p>' + codeOf(p) + ' · ' + esc(p.name) + '</p>' : '') +
          p.samples
            .map(function (s) {
              return (
                '<label class="xo"><input type="checkbox" data-xs="' +
                esc(s.id) +
                '"' +
                (off.has(s.id) ? '' : ' checked') +
                '><span><b>' +
                esc(s.code) +
                '</b></span><small>' +
                fdate(s.date) +
                '</small></label>'
              );
            })
            .join('')
        );
      })
      .join('') +
    '</div>'
  );
}
/** Keep the count and the "all" box in step without redrawing the list (keeps scroll and focus). */
function xSyncPick() {
  var all = document.querySelector<HTMLInputElement>('[data-xs="*"]');
  if (!all) return;
  var c = pickCount();
  all.checked = c.on === c.all;
  all.indeterminate = c.on > 0 && c.on < c.all;
  $('xpn').textContent = c.on + '/' + c.all;
}
/** Tick or untick one sample, or every listed sample with id "*". */
function xPick(id: string, on: boolean) {
  var off = new Set<string>(XO.excluded);
  var ids = id === '*' ? xAll().flatMap((p) => p.samples.map((s) => s.id)) : [id];
  ids.forEach((x) => (on ? off.delete(x) : off.add(x)));
  XO.excluded = [...off];
  xSave();
  if (id === '*')
    document.querySelectorAll<HTMLInputElement>('.xpl [data-xs]').forEach((i) => (i.checked = on));
  xSyncPick();
}
function xKey() {
  return 'memory.xo.' + XO.pid;
}
function xLoad() {
  var o: any = {};
  try {
    o = JSON.parse(localStorage.getItem(xKey()) || '{}') || {};
  } catch (e) {
    o = {};
  }
  XO.goal = o.goal || '';
  XO.concl = o.concl || '';
  XO.abs = o.abs || '';
  XO.refs = o.refs || '';
  TEXTS.forEach((k) => (XO[k] = typeof o[k] === 'string' ? o[k] : ''));
  XO.matimg = Array.isArray(o.matimg) ? o.matimg : [];
  XO.tpl = o.tpl === 'std' ? 'std' : 'art';
  XO.author = typeof o.author === 'string' ? o.author : S.user.name;
  XO.excluded = Array.isArray(o.excluded) ? o.excluded : [];
  XO.hide = Array.isArray(o.hide) ? o.hide : [];
  XO.font = o.font || 'app';
  XO.size = o.size || 'm';
  XO.loaded = XO.pid;
}
function xSave() {
  try {
    localStorage.setItem(
      xKey(),
      JSON.stringify({
        goal: XO.goal,
        concl: XO.concl,
        abs: XO.abs,
        refs: XO.refs,
        ...Object.fromEntries(TEXTS.map((k) => [k, XO[k]])),
        matimg: XO.matimg,
        tpl: XO.tpl,
        author: XO.author,
        excluded: XO.excluded,
        hide: XO.hide,
        font: XO.font,
        size: XO.size,
      }),
    );
  } catch (e) {}
}
export { XO, xAll, xList, pickHTML, xPick, xSyncPick, xLoad, xSave };
