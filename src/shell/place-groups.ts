import { request } from '../lib/api';
import { translateText } from '../lib/i18n';
import { groupedTree, type Place } from './place-groups-html';

/** The places of the signed-in person for the sidebar, and which groups they folded. */
const KEY = 'memory.sidebar.closed';

function closed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}

export async function loadPlaces(): Promise<Place[]> {
  return (await request<{ places: Place[] }>('/sidebar-projects')).places;
}

/** The rows of the open place, framed by the other places. */
export const withPlaces = (places: Place[] | null, currentBase: string, rows: string): string =>
  groupedTree({ places, currentBase, rows, closed: closed(), t: translateText });

export function rememberFolds(tree: HTMLElement): void {
  // `toggle` does not bubble, so it is caught on the way down.
  tree.addEventListener(
    'toggle',
    (event) => {
      const group = event.target as HTMLDetailsElement;
      const key = group.dataset.group;
      if (!key) return;
      const set = closed();
      if (group.open) set.delete(key);
      else set.add(key);
      try {
        localStorage.setItem(KEY, JSON.stringify([...set]));
      } catch {
        /* private mode: the fold lasts until the next draw */
      }
    },
    true,
  );
}
