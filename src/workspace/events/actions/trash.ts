import { register } from '.';
import { ask, confirmAction } from '../../../ui/dialog';
import { translateText as t } from '../../../lib/i18n';
import { findP, touch } from '../../core/tree';
import { S, STORE, logA, save } from '../../core/state';
import { removeEntry, fileIds } from '../../../lib/trash';
import { render } from '../../core/render';
import { forgetHistory, toast } from '../../core/feedback';
import { esc } from '../../core/util';
import { restoreFromTrash } from '../../trash/trash-ops';
import { blockedText, trashRows } from '../../trash/trash-view';

/** Delete the uploaded files of purged entries, after the workspace saved without them. */
export function dropFiles(ids: string[]): void {
  ids.forEach((id) => {
    STORE.remove(id).catch(() => toast('Đã xóa mục nhưng chưa xóa tệp khỏi máy chủ'));
  });
}

register('trashKind', (ctx) => {
  S.open.trashKind = ctx.b.dataset.kind || '';
  render();
});

register('trashRestore', async (ctx) => {
  const { b } = ctx;
  let r = restoreFromTrash(b.dataset.pid || '', b.dataset.eid || '');
  if (r.ok === false && r.reason === 'code-taken') {
    const entry = (findP(b.dataset.pid || '')?.trash || []).find(
      (x: any) => x.id === b.dataset.eid,
    );
    const got = await ask({
      title: t('Mã mẫu đã được dùng'),
      message:
        '“' +
        (entry?.label || '') +
        '” ' +
        t('trùng mã với một mẫu đang có. Nhập mã mới để khôi phục.'),
      submit: t('Khôi phục'),
      cancel: t('Hủy'),
      fields: [{ name: 'code', label: t('Mã mẫu mới'), value: '', maxLength: 40 }],
    });
    if (!got) return;
    r = restoreFromTrash(b.dataset.pid || '', b.dataset.eid || '', got.code);
  }
  if (r.ok === false) {
    toast(blockedText(r.reason));
    return;
  }
  save();
  render();
  // A sample restored under a new code is named by that code, not the one it was deleted with.
  const name = r.entry.kind === 'sample' && r.entry.item?.code ? r.entry.item.code : r.entry.label;
  toast(t('Đã khôi phục') + ' “' + name + '”');
});

register('trashPurge', async (ctx) => {
  const { b } = ctx;
  const p = findP(b.dataset.pid || '');
  const e = p && (p.trash || []).find((x: any) => x.id === b.dataset.eid);
  if (!p || !e) return;
  const ok = await confirmAction({
    title: t('Xóa vĩnh viễn'),
    message: '“' + e.label + '” ' + t('sẽ bị xóa vĩnh viễn và không hoàn tác được.'),
    submit: t('Xóa vĩnh viễn'),
    cancel: t('Giữ lại'),
    danger: true,
  });
  if (!ok) return;
  const gone = removeEntry(p, e.id);
  if (!gone) return;
  touch(p);
  logA('Xóa vĩnh viễn <b>' + esc(gone.label) + '</b>', p.id);
  save();
  forgetHistory();
  render();
  dropFiles(fileIds(gone));
});

register('trashEmpty', async () => {
  const rows = trashRows();
  if (!rows.length) return;
  const ok = await confirmAction({
    title: t('Dọn sạch thùng rác'),
    message: rows.length + ' ' + t('mục sẽ bị xóa vĩnh viễn và không hoàn tác được.'),
    submit: t('Dọn sạch'),
    cancel: t('Giữ lại'),
    danger: true,
  });
  if (!ok) return;
  const files: string[] = [];
  rows.forEach((r) => {
    const g = removeEntry(r.project as any, r.entry.id);
    if (g) {
      files.push(...fileIds(g));
      touch(r.project as any);
    }
  });
  logA('Dọn sạch thùng rác (' + rows.length + ' mục)', null);
  save();
  forgetHistory();
  render();
  dropFiles(files);
});

document.addEventListener('change', (ev) => {
  const el = ev.target as HTMLSelectElement;
  if (el && el.dataset && el.dataset.trashproj !== undefined) {
    S.open.trashProj = el.value;
    render();
  }
});
