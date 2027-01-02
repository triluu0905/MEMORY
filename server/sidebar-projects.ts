/** Project names for the sidebar, across every place of one person. Pure: the route reads the rows. */
export type SidebarRow = {
  id: string;
  parentId: string | null;
  position: number;
  name: string;
  status: string | null;
  archived: boolean;
};
export type SidebarProject = { id: string; name: string; status: string | null; edit: boolean; children: SidebarProject[] };
/** A viewer edits nothing; the owner of a personal space and an organization admin edit everything. */
export type SidebarRight = { viewer: boolean; privileged: boolean };

/** Same rule as the sidebar of the open place: my projects and everything under them, followed projects,
 *  and the parents that hold them. An archived project hides what is inside it. */
export function sidebarTree(rows: SidebarRow[], mine: Set<string>, followed: Set<string>, right: SidebarRight): SidebarProject[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const chain = (id: string) => {
    const out: string[] = [];
    for (let at: string | null = id; at && byId.has(at) && !out.includes(at); at = byId.get(at)!.parentId) out.push(at);
    return out;
  };
  const show = new Set<string>();
  for (const row of rows) {
    const up = chain(row.id);
    if (followed.has(row.id) || up.some((id) => mine.has(id))) for (const id of up) show.add(id);
  }
  const under = (parentId: string | null): SidebarProject[] =>
    rows
      .filter((row) => row.parentId === parentId && show.has(row.id) && !row.archived)
      .sort((a, b) => a.position - b.position)
      .map((row) => {
        const edit = !right.viewer && (right.privileged || chain(row.id).some((id) => mine.has(id)));
        return { id: row.id, name: row.name, status: row.status, edit, children: under(row.id) };
      });
  return under(null);
}
