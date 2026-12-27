import {
  FIELD_VALUE_MAX,
  activeFields,
  fieldColumns,
  fieldNumber,
  fieldValue,
  type FieldColumn,
} from '../../lib/step-fields';
import type { ProcessStep, Project, TrialStep } from '../../lib/workspace-types';
import { esc } from '../core/util';
import { FIELD_COL } from './table-columns';

/** Columns of the user's own fields in the experiment table (specs/step-fields, screen 1). */

/** One column per field of the open steps; none when "Trường riêng" is off (R2, R14). */
export function tableFieldColumns(
  openSteps: (ProcessStep | undefined)[],
  hidden: string[],
): FieldColumn[] {
  return hidden.includes(FIELD_COL) ? [] : fieldColumns(openSteps.filter((step) => !!step));
}

/** Name and unit are the user's text: translate="no" keeps them as typed, whatever interface word they equal. */
export function fieldHeads(columns: FieldColumn[]): string {
  return columns
    .map(
      (c, n) =>
        '<th class="fc" translate="no"><span id="fh-' +
        n +
        '" title="' +
        esc(c.name) +
        '"><b>' +
        esc(c.name) +
        '</b>' +
        (c.unit ? '<em>' + esc(c.unit) + '</em>' : '') +
        '</span></th>',
    )
    .join('');
}

const notNumber = (text: string) => !!text && fieldNumber(text) === null;

/** Drawn only when needed: a big table has thousands of cells. */
const note = (text: string) => (notNumber(text) ? '<small class="fcn">Không phải số</small>' : '');

/** `edit` false draws text, for "Tóm tắt" and for people who can only view (R15, F47). */
export function fieldCells(
  columns: FieldColumn[],
  step: ProcessStep | undefined,
  trial: TrialStep,
  edit: boolean,
): string {
  const lock = trial.done ? ' lk' : '';
  return columns
    .map((c, n) => {
      const id = step && c.fields.get(step.id);
      if (!id) return '<td class="fc fcx"></td>';
      const text = fieldValue(trial, id);
      if (!edit)
        return (
          '<td class="fc' +
          lock +
          '">' +
          (text
            ? '<span class="fct" translate="no">' + esc(text) + '</span>' + note(text)
            : '<span class="mut">–</span>') +
          '</td>'
        );
      // Labelled by the header and the sample code: no text is repeated in 3000 cells for the language switch to read.
      return (
        '<td class="fc' +
        lock +
        '"' +
        (lock ? ' inert' : '') +
        '><input class="fci" translate="no" value="' +
        esc(text) +
        '" maxlength="' +
        FIELD_VALUE_MAX +
        '" autocomplete="off" data-step="' +
        esc(trial.id) +
        '" data-field="' +
        esc(id) +
        '" aria-labelledby="fh-' +
        n +
        ' sc-' +
        esc(trial.id) +
        '">' +
        note(text) +
        '</td>'
      );
    })
    .join('');
}

/**
 * Show or remove "Không phải số" while typing, without drawing the table again: the cursor stays (F18).
 * The text is kept either way: the user may type `<0,5` (R4).
 */
export function markFieldInput(input: HTMLInputElement) {
  const line = input.parentElement?.querySelector('.fcn');
  if (!notNumber(input.value.trim())) line?.remove();
  else if (!line) input.insertAdjacentHTML('afterend', note(input.value));
}
