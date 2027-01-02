import { request } from '../lib/api';
import { esc } from '../lib/text';
import { workspaceBase } from '../lib/urls';
import type { Listing } from './place-choices';

/** Where the open screen's data lives: "Cá nhân", "Được chia sẻ", or the lab and team names.
 *  It is the first breadcrumb on every screen of one place. */

let names: string | null = null;

export function placeHtml(): string {
  // Names people typed show as written; the app's own words follow the language.
  if (names !== null) return `<span class="place" translate="no">${esc(names)}</span>`;
  const base = workspaceBase();
  const word = base === '/me' ? 'Cá nhân' : base.startsWith('/w/') ? 'Được chia sẻ' : 'Team';
  return `<span class="place">${word}</span>`;
}

/** Every place the signed-in person belongs to. */
export const fetchPlaces = () => request<Listing>('/workspaces');

/** Read the lab and team names once and fill any breadcrumb already on screen. Failure keeps the general word. */
export async function loadPlace(): Promise<void> {
  const [first, second] = workspaceBase().split('/').slice(1).map(decodeURIComponent);
  if (first === 'me') return;
  try {
    const { businessWorkspaces } = await fetchPlaces();
    const team = businessWorkspaces.find((w) =>
      first === 'w' ? w.id === second : w.org_slug === first && w.slug === second,
    );
    if (!team) return;
    names = team.name === team.org_name ? team.org_name : `${team.org_name} · ${team.name}`;
    document.querySelectorAll('.crumb .place').forEach((el) => (el.outerHTML = placeHtml()));
  } catch {
    /* offline: the general word stays */
  }
}
