import type pg from 'pg';

/**
 * A person leaves a workspace (removed, or left the business). Their project ownership moves to the heir
 * (personal: the workspace owner; business: the earliest other admin) and their editor grants end. D-27 FR-PA-07.
 * Returns false when a business has no heir and the person is no longer an admin, so the caller must refuse the removal.
 * Call it inside the transaction that removes the membership.
 */
export async function releaseProjects(db: pg.Pool | pg.PoolClient, workspaceIds: string[], userId: string): Promise<boolean> {
  for (const workspaceId of workspaceIds) {
    const owned = await db.query<{ project_id: string }>("SELECT project_id FROM project_members WHERE workspace_id=$1 AND user_id=$2 AND role='owner'", [workspaceId, userId]);
    // R6: a project with other owners keeps them as they are; only a project left without an owner goes to the heir.
    const sole = owned.rows.length ? await db.query<{ project_id: string }>("SELECT project_id FROM project_members WHERE workspace_id=$1 AND user_id=$2 AND role='owner' AND NOT EXISTS (SELECT 1 FROM project_members o WHERE o.workspace_id=project_members.workspace_id AND o.project_id=project_members.project_id AND o.role='owner' AND o.user_id<>$2)", [workspaceId, userId]) : { rows: [] };
    if (sole.rows.length) {
      const heir = await db.query<{ id: string }>(`SELECT CASE WHEN r.kind='personal' THEN r.id ELSE
          (SELECT om.user_id FROM organization_members om WHERE om.organization_id=r.organization_id AND om.role='admin' AND om.user_id<>$2 ORDER BY om.joined_at, om.user_id LIMIT 1) END AS id
        FROM workspace_registry r WHERE r.id=$1`, [workspaceId, userId]);
      const heirId = heir.rows[0]?.id;
      if (!heirId) {
        const stillAdmin = await db.query("SELECT 1 FROM workspace_registry r JOIN organization_members om ON om.organization_id=r.organization_id AND om.user_id=$2 AND om.role='admin' WHERE r.id=$1", [workspaceId, userId]);
        if (!stillAdmin.rows.length) return false;
        await db.query("DELETE FROM project_members WHERE workspace_id=$1 AND user_id=$2 AND role='editor'", [workspaceId, userId]);
        continue;
      }
      const ids = sole.rows.map(row => row.project_id);
      await db.query("DELETE FROM project_members WHERE workspace_id=$1 AND user_id=$2 AND project_id = ANY($3)", [workspaceId, heirId, ids]);
      await db.query("UPDATE project_members SET user_id=$3, granted_by=NULL WHERE workspace_id=$1 AND user_id=$2 AND role='owner' AND project_id = ANY($4)", [workspaceId, userId, heirId, ids]);
    }
    await db.query("DELETE FROM project_members WHERE workspace_id=$1 AND user_id=$2", [workspaceId, userId]);
    await db.query('DELETE FROM project_follows WHERE workspace_id=$1 AND user_id=$2', [workspaceId, userId]);
  }
  return true;
}
