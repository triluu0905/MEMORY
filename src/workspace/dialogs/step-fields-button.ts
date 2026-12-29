import { iconSvg } from '../../ui/icon';
import { paCanEdit } from '../../access/project-access-ui';
import type { Process, Project } from '../../lib/workspace-types';
import { btnClass } from '../../ui/button';
import { STORE } from '../core/state';
import { esc } from '../core/util';

/** The "Trường" button and who may see it. The dialog it opens is in step-fields.ts. */

export const canEditFields = (p: Project) => STORE.role !== 'viewer' && paCanEdit(p.id);
/** Opens the dialog from the table and from the procedure tab. Not drawn for people who can only view. */
export function stepFieldsButton(p: Project, pr: Process, i: number): string {
  if (!canEditFields(p)) return '';
  return (
    '<button type="button" ' +
    btnClass(['sm'], 'sfopen') +
    ' data-act="pstepFields" data-proc="' +
    esc(pr.id) +
    '" data-ps="' +
    esc(pr.steps[i].id) +
    '" aria-haspopup="dialog" aria-label="Trường của bước ' +
    (i + 1) +
    '">' +
    iconSvg('edit') +
    'Trường</button>'
  );
}
