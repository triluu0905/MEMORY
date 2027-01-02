import { esc } from '../lib/text.js';
import { businessWorkspacePath } from '../lib/urls.js';
import type { TreeProject } from './tree-rows.js';

export type PlaceProject = TreeProject & { edit?: boolean; children?: PlaceProject[] };

/** The project tree split by who owns the projects, without the DOM. */
export type Place = {
  id: string;
  kind: 'me' | 'shared' | 'lab';
  /** Owner's name for a shared place, team name for a lab. */
  name: string;
  org_name?: string;
  org_slug?: string;
  slug?: string | null;
  projects: PlaceProject[];
};

export const placeBase = (place: Place): string =>
  place.kind === 'me'
    ? '/me'
    : place.kind === 'shared'
      ? '/w/' + encodeURIComponent(place.id)
      : businessWorkspacePath({ id: place.id, slug: place.slug, org_slug: place.org_slug! });

/** Whose rows the open place shows, when they belong to another person. */
export const sharedOwner = (places: Place[] | null, currentBase: string): string =>
  places?.find((p) => p.kind === 'shared' && placeBase(p) === currentBase)?.name ?? '';

export const ownerSuffix = (owner: string): string =>
  owner ? `<span class="own" translate="no"> · ${esc(owner)}</span>` : '';

/** Rows of a place that is not open: plain links, so the open place's rename, menu and drag leave them alone. */
function linkRows(
  list: PlaceProject[],
  base: string,
  owner: string,
  t: (text: string) => string,
): string {
  return list
    .map((p) => {
      const children = linkRows(p.children ?? [], base, owner, t);
      return (
        `<a class="tn-link" href="${esc(base + '/projects/' + encodeURIComponent(p.id))}">` +
        `<i class="dot${p.status === 'done' ? ' done' : ''}"></i>` +
        `<span class="nm" translate="no" title="${esc(owner ? p.name + ' · ' + owner : p.name)}"><span>${esc(p.name)}</span>${ownerSuffix(owner)}</span>` +
        (p.edit === false ? `<span class="pa-ro" title="${t('Chỉ xem')}">👁</span>` : '') +
        `</a>` +
        (children ? `<div class="tree">${children}</div>` : '')
      );
    })
    .join('');
}

export function groupedTree(options: {
  places: Place[] | null;
  currentBase: string;
  /** The drawn rows of the open place. */
  rows: string;
  closed: Set<string>;
  t: (text: string) => string;
}): string {
  const { places, currentBase, rows, closed, t } = options;
  const open = (place: Place) => placeBase(place) === currentBase;
  // Until the list arrives, and when the open place is not in it, keep the plain list.
  if (!places?.some(open)) return rows;
  const rowsOf = (place: Place, owner = '') =>
    open(place) ? rows : linkRows(place.projects, placeBase(place), owner, t);
  const group = (key: string, label: string, body: string) =>
    `<details class="tgroup" data-group="${esc(key)}"${closed.has(key) ? '' : ' open'}><summary>${label}</summary>${body}</details>`;

  const own = places
    .filter((p) => p.kind === 'me')
    .map((p) => group('me', t('Cá nhân'), rowsOf(p)));
  const labs = places.filter((p) => p.kind === 'lab');
  const teams = labs
    .filter((p) => open(p) || p.projects.length)
    .map((p) => {
      const single = labs.filter((other) => other.org_slug === p.org_slug).length === 1;
      const label = single || p.name === p.org_name ? p.org_name! : `${p.org_name} / ${p.name}`;
      return group(p.id, `<span translate="no">${esc(label)}</span>`, rowsOf(p));
    });
  const shared = places.filter((p) => p.kind === 'shared' && (open(p) || p.projects.length));
  const sharedGroup = shared.length
    ? group('shared', t('Được chia sẻ với tôi'), shared.map((p) => rowsOf(p, p.name)).join(''))
    : '';
  return own.join('') + teams.join('') + sharedGroup;
}
