import { iconSvg } from '../../ui/icon';
import { paCanEdit } from '../../access/project-access-ui';
import type { Process, Project } from '../../lib/workspace-types';
import { btnClass, type BtnMod } from '../../ui/button';
import { STORE } from '../core/state';
import { esc } from '../core/util';

/** The "Trường" button and who may see it. The dialog it opens is in step-fields.ts. */

export const canEditFields = (p: Project) => STORE.role !== 'viewer' && paCanEdit(p.id);
/** Opens the dialog for every step of the procedure. Not drawn for people who can only view. */
export function stepFieldsButton(
  p: Project,
  pr: Process,
  mods: BtnMod[] = [],
  text = 'Trường',
): string {
  if (!canEditFields(p) || !pr.steps.length) return '';
  return (
    '<button type="button" ' +
    btnClass(mods) +
    ' data-act="pstepFields" data-proc="' +
    esc(pr.id) +
    '" aria-haspopup="dialog" title="Thêm, sửa, ẩn trường cho mọi bước">' +
    iconSvg('edit') +
    text +
    '</button>'
  );
}
