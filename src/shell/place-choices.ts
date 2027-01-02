import { businessWorkspacePath } from '../lib/urls.js';

/** The places a person may create a project in: editable teams by lab, an open shared folder, then their own. Pure. */
export type Team = {
  id: string;
  name: string;
  slug?: string | null;
  org_slug: string;
  org_name: string;
  role?: string | null;
};
export type Listing = {
  workspaces: { id: string; role?: string | null }[];
  businessWorkspaces: Team[];
};
export type PlaceChoice = { base: string; label: string; lab: string | null; current: boolean };

export function placeChoices(listing: Listing, userId: string, current: string): PlaceChoice[] {
  const mayEdit = (role?: string | null) => role !== 'viewer';
  const choice = (base: string, label: string, lab: string | null = null): PlaceChoice => ({
    base,
    label,
    lab,
    current: base === current,
  });
  const teams = listing.businessWorkspaces
    .filter((team) => mayEdit(team.role))
    .map((team) => choice(businessWorkspacePath(team), team.name, team.org_name));
  // Someone else's personal folder is a place only while the person is in it.
  const shared = listing.workspaces
    .filter((w) => w.id !== userId && mayEdit(w.role))
    .map((w) => choice('/w/' + encodeURIComponent(w.id), 'Được chia sẻ'))
    .filter((place) => place.current);
  return [...teams, ...shared, choice('/me', 'Cá nhân')];
}
