/** Analysis results screens: the global list (#/analysis) and one result (#/analysis/<id>). */
import { iconSvg } from '../../ui/icon';
import { iptClass, selClass, taClass } from '../../ui/field';
import { btnClass, xClass } from '../../ui/button';
import { pageHead } from '../../ui/page-head';
import { route } from '../core/route';
import { crumb } from '../shell/topbar';
import { emptyBlock, esc, fdate } from '../core/util';
import { all as allProjects } from '../core/tree';
import {
  firstSample,
  sampleOptionsHtml,
  stepOptionsHtml,
  canEditAnalysis,
  entries,
  findAnalysis,
  fileUrl,
  isImage,
  linkText,
  projectPath,
  sizeText,
  typeLabel,
  type Entry,
} from './analysis';
import { SPECTRUM_FILE } from './analysis-spectrum';
import { typeOptions } from './analysis-types';
import { filterTypes, typeAttr } from '../../lib/lab-catalog';

/** Filters of the list. Kept in memory only. */
export const AF = { type: '', pid: '', q: '' };

const KEEP = ' data-an-keep'; // stays usable for viewers, who may search and compare but not edit
function matches(e: Entry): boolean {
  if (AF.type && e.a.type !== AF.type) return false;
  if (AF.pid && e.p.id !== AF.pid) return false;
  const q = AF.q.trim().toLowerCase();
  if (!q) return true;
  const hay = [e.a.title, e.a.by, e.a.inst, e.a.type, e.a.other, e.p.name]
    .concat((e.a.links || []).map((l) => linkText(e.p, l)))
    .concat((e.a.files || []).map((f) => f.name));
  return hay.join(' ').toLowerCase().includes(q);
}
function card(e: Entry): string {
  const links = (e.a.links || []).map((l) => linkText(e.p, l)).filter(Boolean);
  return (
    '<button type="button" class="an-card" data-an="open" data-aid="' +
    esc(e.a.id) +
    '"' +
    KEEP +
    '><span class="an-type"' +
    typeAttr(e.a.type, e.a.other) +
    '>' +
    esc(typeLabel(e.a)) +
    '</span><b>' +
    esc(e.a.title || 'Chưa đặt tên') +
    '</b>' +
    '<span class="an-meta">' +
    esc(projectPath(e.p)) +
    '</span>' +
    '<span class="an-meta">' +
    (links.length
      ? esc(links.slice(0, 3).join(', ')) + (links.length > 3 ? ' +' + (links.length - 3) : '')
      : 'Không thuộc thí nghiệm nào') +
    '</span>' +
    '<span class="an-foot">' +
    (e.a.date ? fdate(e.a.date) : '') +
    (e.a.inst ? ' · ' + esc(e.a.inst) : '') +
    '<em>' +
    (e.a.files || []).length +
    ' tệp</em></span></button>'
  );
}
export function gridHtml(): string {
  const list = entries().filter(matches);
  if (list.length) return list.map(card).join('');
  return entries().length
    ? emptyBlock(
        'search',
        'Không có kết quả phù hợp',
        'Thử bỏ bớt bộ lọc hoặc đổi từ khóa tìm kiếm.',
      )
    : emptyBlock(
        'chart',
        'Chưa có kết quả phân tích',
        'Tải tệp do máy đo hoặc bên thứ ba trả về để lưu cùng thí nghiệm.',
      );
}
function chips(): string {
  const all = entries(),
    count = (t: string) => all.filter((e) => e.a.type === t).length;
  return (
    '<button type="button" class="an-chip' +
    (!AF.type ? ' on' : '') +
    '" data-an="type" data-type=""' +
    KEEP +
    '>Tất cả <b>' +
    all.length +
    '</b></button>' +
    filterTypes(all.map((e) => e.a.type).concat(AF.type || []))
      .map(
        (t) =>
          '<button type="button" class="an-chip' +
          (AF.type === t ? ' on' : '') +
          '" data-an="type" data-type="' +
          esc(t) +
          '"' +
          typeAttr(t) +
          KEEP +
          '>' +
          esc(t) +
          ' <b>' +
          count(t) +
          '</b></button>',
      )
      .join('')
  );
}
function list(): string {
  crumb(['Kết quả phân tích']);
  const all = entries(),
    pids = Array.from(new Set(all.map((e) => e.p.id)));
  const projects = pids.map((id) => all.find((e) => e.p.id === id)!.p);
  const canAdd = allProjects().some(canEditAnalysis);
  return (
    '<div class="view an">' +
    pageHead(
      'Kết quả phân tích',
      'Phép đo từ bên thứ ba hoặc máy đo',
      canAdd
        ? '<div class="pact"><button type="button" ' +
            btnClass(['pri']) +
            ' data-an="new">' +
            iconSvg('upload') +
            'Tải kết quả lên</button></div>'
        : '',
    ) +
    '<div class="an-bar"><div class="an-chips" id="anChips">' +
    chips() +
    '</div><select data-menu="1" ' +
    selClass() +
    ' id="anProj" data-an-keep aria-label="Lọc theo dự án"><option value="">Tất cả dự án</option>' +
    projects
      .map(
        (p) =>
          '<option value="' +
          esc(p.id) +
          '"' +
          (AF.pid === p.id ? ' selected' : '') +
          '>' +
          esc(p.name) +
          '</option>',
      )
      .join('') +
    '</select>' +
    '<input ' +
    iptClass() +
    ' id="anQ" data-an-keep type="search" placeholder="Tìm theo tên, mẫu, thiết bị, người đo" value="' +
    esc(AF.q) +
    '" aria-label="Tìm kết quả phân tích"></div>' +
    '<div class="an-grid" id="anGrid">' +
    gridHtml() +
    '</div></div>'
  );
}

const opt = (v: string, label: string, sel: boolean) =>
  '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(label) + '</option>';
function linkAdder(e: Entry): string {
  const samples = e.p.samples || [];
  return (
    '<div class="an-add"><select data-menu="1" ' +
    selClass() +
    ' id="anLs" aria-label="Mẫu">' +
    sampleOptionsHtml(e.p) +
    '</select>' +
    '<select data-menu="1" ' +
    selClass() +
    ' id="anLst" aria-label="Bước">' +
    stepOptionsHtml(e.p, firstSample(e.p)) +
    '</select><button type="button" ' +
    btnClass(['sm']) +
    ' data-an="link">' +
    iconSvg('plus') +
    'Gắn</button></div>'
  );
}
function fileRow(e: Entry, f: any, i: number, can: boolean): string {
  const spec = SPECTRUM_FILE.test(f.name);
  return (
    '<div class="an-file">' +
    (isImage(f.name)
      ? '<img src="' + esc(fileUrl(f.id, true)) + '" alt="' + esc(f.name) + '" loading="lazy">'
      : '<span class="ex">' +
        esc((/\.([a-z0-9]+)$/i.exec(f.name) || [, 'file'])[1]!.slice(0, 5)) +
        '</span>') +
    '<a href="' +
    esc(fileUrl(f.id)) +
    '" title="Tải tệp">' +
    esc(f.name) +
    '</a><small>' +
    sizeText(f.size || 0) +
    '</small>' +
    (spec
      ? '<button type="button" ' +
        btnClass(['sm'], AS.file === i ? 'on' : '') +
        ' data-an="spec" data-k="' +
        i +
        '"' +
        KEEP +
        '>' +
        iconSvg('chart') +
        'Xem phổ</button>'
      : '') +
    (can
      ? '<button type="button" ' +
        xClass() +
        ' data-an="rmFile" data-k="' +
        i +
        '" aria-label="Gỡ tệp">×</button>'
      : '') +
    '</div>'
  );
}

/** Spectrum viewer state: which file is open, the compared results and display switches. Not stored. */
export const AS = { file: -1, overlay: [] as string[], normalize: false, peaks: true };

function detail(e: Entry): string {
  const a = e.a,
    can = canEditAnalysis(e.p),
    d = can ? '' : ' disabled';
  crumb(['Kết quả phân tích', a.title || 'Chưa đặt tên']);
  const fld = (label: string, key: string, tag = 'input', type = '') =>
    '<label class="an-f"><span>' +
    label +
    '</span>' +
    (tag === 'textarea'
      ? '<textarea ' +
        taClass() +
        ' data-an-f="' +
        key +
        '"' +
        d +
        ' maxlength="4000">' +
        esc((a as any)[key]) +
        '</textarea>'
      : '<input ' +
        iptClass() +
        ' data-an-f="' +
        key +
        '"' +
        (type ? ' type="' + type + '"' : '') +
        ' value="' +
        esc((a as any)[key]) +
        '"' +
        d +
        ' maxlength="300">') +
    '</label>';
  const links = (a.links || [])
    .map(
      (l, i) =>
        '<span class="an-link">' +
        esc(linkText(e.p, l)) +
        (can
          ? '<button type="button" data-an="unlink" data-k="' +
            i +
            '" aria-label="Gỡ liên kết">×</button>'
          : '') +
        '</span>',
    )
    .join('');
  return (
    '<div class="view an"><button type="button" ' +
    btnClass(['sm'], 'an-back') +
    ' data-an="back" data-an-keep>' +
    iconSvg('left') +
    'Danh sách</button><div class="phead"><div class="phmain"><div class="tagm">' +
    esc(projectPath(e.p)) +
    '</div>' +
    '<h1 class="pjh1"><input class="ptitle" data-an-f="title" value="' +
    esc(a.title) +
    '" aria-label="Tên kết quả"' +
    d +
    ' maxlength="300"></h1></div>' +
    (can
      ? '<div class="pact"><button type="button" ' +
        btnClass(['dg']) +
        ' data-an="del">' +
        iconSvg('trash') +
        'Xóa kết quả</button></div>'
      : '') +
    '</div>' +
    (can ? '' : '<div class="hint">Bạn chỉ có quyền xem và tải xuống kết quả này.</div>') +
    '<div class="card an-form"><label class="an-f"><span>Loại phép đo</span><select data-menu="1" ' +
    selClass() +
    ' data-an-f="type"' +
    d +
    '>' +
    typeOptions(a.type, a.type) +
    '</select></label>' +
    (a.type === 'Khác' ? fld('Tên phép đo', 'other') : '') +
    fld('Ngày đo', 'date', 'input', 'date') +
    fld('Người đo hoặc nơi đo', 'by') +
    fld('Thiết bị', 'inst') +
    fld('Thông số đo', 'params', 'textarea') +
    fld('Ghi chú, nhận xét', 'note', 'textarea') +
    '</div>' +
    '<div class="card an-sec"><h3>Thuộc thí nghiệm</h3><div class="an-links">' +
    (links || '<span class="hint">Không thuộc thí nghiệm nào. Có thể là thí nghiệm cũ.</span>') +
    '</div>' +
    (can && (e.p.samples || []).length ? linkAdder(e) : '') +
    '</div>' +
    '<div class="card an-sec"><h3>Tệp gốc</h3><div class="an-files">' +
    ((a.files || []).map((f, i) => fileRow(e, f, i, can)).join('') ||
      '<span class="hint">Chưa có tệp.</span>') +
    '</div>' +
    (can
      ? '<button type="button" ' +
        btnClass() +
        ' data-an="addFile">' +
        iconSvg('upload') +
        'Thêm tệp</button>'
      : '') +
    '</div>' +
    '<div class="card an-sec" id="anSpec"' +
    (AS.file < 0 ? ' hidden' : '') +
    '><h3>Phổ từ tệp gốc</h3><div id="anSpecBody"></div></div></div>'
  );
}

export function vAnalysis(): string {
  if (!route.id) return list();
  const e = findAnalysis(route.id);
  return e
    ? detail(e)
    : '<div class="view an">' +
        emptyBlock(
          'search',
          'Không tìm thấy kết quả',
          'Kết quả có thể đã bị xóa hoặc bạn không có quyền xem.',
          '<button type="button" ' +
            btnClass(['pri']) +
            ' data-an="back" data-an-keep>Về danh sách</button>',
        ) +
        '</div>';
}
