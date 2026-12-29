import { fieldsOf, sameName } from './step-fields.js';
import type { StepField } from './workspace-types.js';

export type CatalogField = { id: string; name: string; unit: string };

/** Catalog fields the step does not have yet. A hidden field still holds its name. */
export function suggestFields(
  step: { fields?: StepField[] },
  catalog: CatalogField[],
): CatalogField[] {
  return catalog.filter((item) => !fieldsOf(step).some((f) => sameName(f.name, item.name)));
}
