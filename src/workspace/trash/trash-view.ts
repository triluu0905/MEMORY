import { crumb } from '../shell/topbar';
import { S } from '../core/state';
import { all, pathOf } from '../core/tree';
import { emptyBlock, esc, fdate } from '../core/util';
import { allTrash, daysLeft, TRASH_MAX, type TrashRow } from '../../lib/trash';
import { paCanEdit, paOwns } from '../../access/project-access-ui';
import { serverNow } from './trash-ops';
import { loadPeople } from '../project/process';

export const KIND_LABEL: Record<string, string> = {
  sample: 'Mẫu',
  procedure: 'Quy trình',
  flow: 'Sơ đồ',
  pstep: 'Bước quy trình',
};
const BLOCKED: Record<string, string> = {
  archived: 'Dự án đang ở Lưu trữ. Khôi phục dự án trước',
  exists: 'Mục này đã có lại trong dự án',
  'procedure-missing': 'Quy trình của mục này không còn. Khôi phục quy trình trước',
  'code-taken': 'Mã mẫu này đã được dùng',
  'steps-mismatch': 'Quy trình hiện có ít bước hơn mẫu này',
  missing: 'Không tìm thấy mục trong thùng rác',
};
export const blockedText = (reason: string) => BLOCKED[reason] || BLOCKED.missing;

export function trashRows(): TrashRow[] {
  const pid = S.open.trashProj || '',
    kind = S.open.trashKind || '';
  return allTrash(S.projects, (p: any) => !pid || p.id === pid).filter(
    (r) => !kind || r.entry.kind === kind,
  );
}

function row(r: TrashRow): string {
  const e = r.entry,
    p: any = r.project,
    now = serverNow();
  const left = now === null ? '' : daysLeft(e, now);
  const edit = paCanEdit(p.id),
    own = paOwns(p.id);
  const path = pathOf(p.id)
    .map((x: any) => esc(x.name))
    .join(' › ');
  const lbl = '“' + esc(e.label) + '”';
  return (
    '<tr><td data-label="Loại"><span class="chp">' +
    KIND_LABEL[e.kind] +
    '</span></td>' +
    '<td data-label="Tên"><b>' +
    esc(e.label) +
    '</b><div class="sub">' +
    path +
    '</div></td>' +
    '<td data-label="Xóa lúc">' +
    fdate(new Date(e.deletedAt).toISOString().slice(0, 10)) +
    '<div class="sub">' +
    esc(e.deletedBy.name) +
    '</div></td>' +
    '<td data-label="Còn lại">' +
    (left === '' ? '–' : left + ' ngày') +
    '</td>' +
    '<td class="ra"><div class="ract">' +
    (edit
      ? '<button class="btn sm" data-act="trashRestore" data-pid="' +
        esc(p.id) +
        '" data-eid="' +
        esc(e.id) +
        '" aria-label="Khôi phục ' +
        lbl +
        '"><svg class="i"><use href="#i-out"/></svg>Khôi phục</button>'
      : '') +
    (own
      ? '<button class="btn sm" data-act="trashPurge" data-pid="' +
        esc(p.id) +
        '" data-eid="' +
        esc(e.id) +
        '" aria-label="Xóa vĩnh viễn ' +
        lbl +
        '"><svg class="i"><use href="#i-trash"/></svg>Xóa vĩnh viễn</button>'
      : '') +
    '</div></td></tr>'
  );
}

export function vTrash(): string {
  crumb(['Không gian làm việc', 'Thùng rác']);
  loadPeople();
  const every = allTrash(S.projects),
    rows = trashRows();
  const projects = all().filter((p: any) => Array.isArray(p.trash) && p.trash.length);
  const sel =
    '<select data-menu="1" class="ipt" id="trashProj" data-trashproj aria-label="Lọc theo dự án"><option value="">Mọi dự án</option>' +
    projects
      .map(
        (p: any) =>
          '<option value="' +
          esc(p.id) +
          '"' +
          (S.open.trashProj === p.id ? ' selected' : '') +
          '>' +
          esc(p.name) +
          '</option>',
      )
      .join('') +
    '</select>';
  const chips = ['', 'sample', 'procedure', 'flow', 'pstep']
    .map(
      (k) =>
        '<button class="btn sm' +
        ((S.open.trashKind || '') === k ? ' pri' : '') +
        '" data-act="trashKind" data-kind="' +
        k +
        '" aria-pressed="' +
        ((S.open.trashKind || '') === k) +
        '">' +
        (k ? KIND_LABEL[k] : 'Tất cả') +
        '</button>',
    )
    .join('');
  const canEmpty = rows.length && rows.every((r) => paOwns((r.project as any).id));
  const head =
    '<div class="phead"><div><h1>Thùng rác</h1><p>Mục đã xóa được giữ 30 ngày, sau đó bị xóa vĩnh viễn. Hóa chất trong danh mục chung không nằm ở đây.</p></div>' +
    (every.length
      ? '<div class="ptools">' +
        sel +
        (canEmpty
          ? '<button class="btn sm" data-act="trashEmpty"><svg class="i"><use href="#i-trash"/></svg>Dọn sạch (' +
            rows.length +
            ')</button>'
          : '') +
        '</div>'
      : '') +
    '</div>';
  const body = !every.length
    ? emptyBlock(
        'archive',
        'Thùng rác trống',
        'Mẫu, quy trình, sơ đồ hoặc bước đã xóa sẽ nằm ở đây 30 ngày.',
        '',
      )
    : !rows.length
      ? emptyBlock('search', 'Không có mục khớp', 'Thử đổi bộ lọc dự án hoặc loại.', '')
      : '<div class="ovtw"><table class="ovt rowtbl"><thead><tr><th>Loại</th><th>Tên</th><th>Xóa lúc</th><th>Còn lại</th><th aria-label="Thao tác"></th></tr></thead><tbody>' +
        rows.map(row).join('') +
        '</tbody></table></div>';
  const full = every.some((r) => ((r.project as any).trash || []).length >= TRASH_MAX)
    ? '<div class="notice err" role="status">Thùng rác của một dự án đã đầy (' +
      TRASH_MAX +
      ' mục). Xóa vĩnh viễn bớt mục cũ.</div>'
    : '';
  return (
    '<div class="view">' +
    head +
    (every.length
      ? '<div class="chips" role="group" aria-label="Lọc theo loại">' + chips + '</div>'
      : '') +
    full +
    '<div class="card">' +
    body +
    '</div></div>'
  );
}
