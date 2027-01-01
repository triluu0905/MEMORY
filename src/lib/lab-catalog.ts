import { fieldsOf, sameName } from './step-fields.js';
import { esc } from './text.js';
import type { StepField } from './workspace-types.js';

export type CatalogField = { id: string; name: string; unit: string };

/** Catalog fields the step does not have yet. A hidden field still holds its name. */
export function suggestFields(
  step: { fields?: StepField[] },
  catalog: CatalogField[],
): CatalogField[] {
  return catalog.filter((item) => !fieldsOf(step).some((f) => sameName(f.name, item.name)));
}

export const OTHER_TYPE = 'Khác';
/** Analysis types every lab starts with. "Khác" stays last and cannot be hidden. */
export const BUILT_IN_TYPES: readonly string[] = [
  'XRD',
  'FTIR',
  'SEM',
  'TEM',
  'EDX',
  'Raman',
  'UV-Vis',
  'TGA',
  'BET',
  OTHER_TYPE,
];
export const TYPE_NAME_MAX = 30;

export type TypeCatalog = { types: { id: string; name: string }[]; hiddenBuiltIns: string[] };

/** The form of a type name, all the server checks (TECH.md T1). */
export function isTypeName(value: unknown): value is string {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f-\u009f]/.test(value)) return false;
  const length = value.trim().length;
  return length > 0 && length <= TYPE_NAME_MAX;
}

/** Types offered for a result: shown built-ins, lab types, then "Khác". `current` is the type it already has. */
export function selectableTypes(catalog: TypeCatalog, current?: string): string[] {
  const list = BUILT_IN_TYPES.filter(
    (t) => t !== OTHER_TYPE && !catalog.hiddenBuiltIns.includes(t),
  );
  list.push(...catalog.types.map((t) => t.name));
  if (current && current !== OTHER_TYPE && !list.includes(current)) list.push(current);
  return [...list, OTHER_TYPE];
}

/** Types of the filter bar, from the types the results carry: built-ins in their order, then the others by name, then "Khác". */
export function filterTypes(present: string[]): string[] {
  const have = new Set(present);
  const extra = [...have]
    .filter((t) => !BUILT_IN_TYPES.includes(t))
    .sort((a, b) => a.localeCompare(b, 'vi'));
  const builtIn = BUILT_IN_TYPES.filter((t) => t !== OTHER_TYPE && have.has(t));
  return [...builtIn, ...extra, ...(have.has(OTHER_TYPE) ? [OTHER_TYPE] : [])];
}

/** Attribute for an element that shows a type: a name typed by a person is never translated. */
export function typeAttr(type: string, other?: string): string {
  return !BUILT_IN_TYPES.includes(type) || (type === OTHER_TYPE && other) ? ' translate="no"' : '';
}

export type ReportHeader = { name: string; parent: string; address: string };

/** What the report says about the lab (R6, T2): the lab's three texts once its name is filled in,
 * otherwise the exporter's "Mã phòng lab" alone. `own` marks the lab's texts. */
export function reportHeader(
  lab: ReportHeader | null | undefined,
  userLab: string | undefined,
): ReportHeader & { own: boolean } {
  if (lab?.name.trim()) return { ...lab, own: true };
  return { name: userLab || '', parent: '', address: '', own: false };
}

/** The left side of the report header. `show` is the "Phòng thí nghiệm" tick. */
export function reportHeadBlock(head: ReportHeader & { own: boolean }, show: boolean): string {
  const name = show ? head.name.trim() : '';
  const title = '<small>Báo cáo dự án</small>';
  if (!name) return '<b>Báo cáo dự án</b>';
  if (!head.own) return '<b>' + esc(name) + '</b>' + title;
  const line = (tag: string, text: string) =>
    text ? '<' + tag + ' translate="no">' + esc(text) + '</' + tag + '>' : '';
  return line('small', head.parent) + line('b', name) + line('small', head.address) + title;
}
