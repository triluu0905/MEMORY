import { activeFields } from '../../lib/step-fields';
import type { Project } from '../../lib/workspace-types';
import { S } from '../core/state';

/** Columns of the experiment table that "Tùy chỉnh" can hide. Keys are saved in S.open.wsHide: do not renumber them. */

export const FIELD_COL = 'f';

export const hasFields = (p: Project) =>
  p.processes.some((pr) => pr.steps.some((step) => activeFields(step).length > 0));

var WCOLS = [
  ['3', 'Cách làm'],
  ['4', 'Hóa chất & định lượng'],
  ['5', 'Nồng độ'],
  ['6', 'Điều kiện'],
  ['7', 'Kết quả'],
  [FIELD_COL, 'Trường riêng'],
  ['8', 'Hình ảnh'],
  ['9', 'Ghi chú'],
];
/** "Trường riêng" is offered only when a step has a field: without one there is no column to hide. */
function wsCols(p: Project) {
  return hasFields(p)
    ? WCOLS
    : WCOLS.filter(function (c) {
        return c[0] !== FIELD_COL;
      });
}
function wsHidden(p: Project): string[] {
  const h = S.open.wsHide;
  return Array.isArray(h)
    ? wsCols(p)
        .map(function (c) {
          return c[0];
        })
        .filter(function (k) {
          return h.indexOf(k) > -1;
        })
    : [];
}
export { wsCols, wsHidden };
