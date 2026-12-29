/** Analysis types offered in this workspace (specs/lab-catalog). Read from the lab each time a dialog or a result
 * opens, kept in memory only. A personal workspace and a failed load give the built-in types. */
import { request } from '../../lib/api';
import { selectableTypes, typeAttr, type TypeCatalog } from '../../lib/lab-catalog';
import { STORE } from '../core/state';
import { esc } from '../core/util';

const NONE: TypeCatalog = { types: [], hiddenBuiltIns: [] };
let catalog = NONE;
let from: string | null = null;

export async function loadTypes(): Promise<void> {
  const workspace: string | null = STORE.workspaceId || null;
  if (workspace !== from) catalog = NONE;
  from = workspace;
  if (!workspace) return;
  try {
    const next = await request<TypeCatalog>(
      '/lab-catalog?workspace=' + encodeURIComponent(workspace),
    );
    if (from === workspace) catalog = next;
  } catch {
    /* keep what is there; a type is still picked from it */
  }
}

/** `current` is the type the result already has, which stays offered when hidden or deleted. */
export const offeredTypes = (current?: string) => selectableTypes(catalog, current);

export function typeOptions(selected: string, current?: string): string {
  return offeredTypes(current)
    .map(
      (t) =>
        '<option value="' +
        esc(t) +
        '"' +
        typeAttr(t) +
        (t === selected ? ' selected' : '') +
        '>' +
        esc(t) +
        '</option>',
    )
    .join('');
}

/** Fill a type list already on the page. The select menu follows the new options by itself. */
export function fillTypes(select: HTMLSelectElement, current?: string): void {
  const value = offeredTypes(current).includes(select.value) ? select.value : 'Khác';
  const html = typeOptions(value, current);
  if (select.innerHTML !== html) select.innerHTML = html;
}
