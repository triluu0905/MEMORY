// Storage for businesses (organizations): slugs, members, invitations, business workspaces, slug-change requests.
// SQL lives here; business.ts keeps the HTTP rules. Unique violations (23505) are rethrown for the caller to map.
import { releaseProjects } from './project-release.js';
import { randomUUID } from 'node:crypto';
import { newWorkspaceSlug } from '../workspace-slug.js';
import type pg from 'pg';
import { recordActivity } from '../activity.js';
import { withTransaction, isUnique } from '../db.js';
import { enqueueMail } from '../outbox.js';

type Db = Pick<pg.Pool, 'query'>;
export type OrgRole = 'admin' | 'member';
export type OrgRow = { date_format: string; id: string; name: string; status: 'active' | 'suspended'; plan_code: string | null; plan_expires_at: Date | null; slug_kind: 'current' | 'redirect'; current_slug: string };
export type AcceptOutcome = { status: 200; slug: string } | { status: 403 } | { status: 404 } | { status: 409 } | { status: 423 };
export type MemberChange = { type: 'role'; role: OrgRole } | { type: 'remove'; self: boolean };
export type MemberOutcome = 'ok' | 'missing' | 'last_admin';

export interface OrganizationRepository {
  slugIsTaken(slug: string): Promise<boolean>;
  resolveSlug(slug: string): Promise<OrgRow | null>;
  roleOf(orgId: string, userId: string): Promise<OrgRole | null>;
  setDateFormat(orgId: string, format: string): Promise<void>;
  listForUser(userId: string): Promise<unknown[]>;
  create(input: { name: string; slug: string; ownerId: string; workspaceName: string }): Promise<{ id: string; workspaceId: string }>;
  acceptInvitation(tokenHash: string, account: { id: string; email: string }): Promise<AcceptOutcome>;
  workspacesFor(orgId: string, viewer: { id: string; isAdmin: boolean }): Promise<unknown[]>;
  members(orgId: string): Promise<unknown[]>;
  activities(orgId: string): Promise<unknown[]>;
  changeMember(orgId: string, targetId: string, actorId: string, change: MemberChange): Promise<MemberOutcome>;
  invitations(orgId: string): Promise<unknown[]>;
  invite(input: { org: { id: string; name: string }; actorId: string; email: string; role: OrgRole; tokenHash: string; link: (id: string) => string; byName: string }): Promise<string>;
  revokeInvitation(orgId: string, invitationId: string): Promise<void>;
  /** The open share link of a business, without its token (the token is only shown when created). */
  shareLink(orgId: string): Promise<{ role: OrgRole; expires_at: string } | null>;
  /** Replaces any open link. */
  createShareLink(orgId: string, role: OrgRole, tokenHash: string, createdBy: string, days: number): Promise<void>;
  revokeShareLink(orgId: string): Promise<void>;
  previewShareLink(tokenHash: string): Promise<{ name: string; slug: string; role: OrgRole } | null>;
  acceptShareLink(tokenHash: string, userId: string): Promise<AcceptOutcome>;
  createWorkspace(orgId: string, actorId: string, name: string): Promise<string>;
  findWorkspace(orgId: string, workspaceId: string): Promise<{ id: string; name: string } | null>;
  renameWorkspace(workspaceId: string, name: string): Promise<void>;
  deleteWorkspace(orgId: string, actorId: string, workspace: { id: string; name: string }): Promise<string[]>;
  workspaceMembers(workspaceId: string): Promise<unknown[]>;
  setWorkspaceMember(workspaceId: string, userId: string, role: string): Promise<void>;
  removeWorkspaceMember(workspaceId: string, userId: string): Promise<void>;
  slugRequests(orgId: string): Promise<unknown[]>;
  requestSlugChange(input: { org: { id: string; name: string; currentSlug: string }; actor: { id: string; name: string }; newSlug: string; link: string }): Promise<string>;
  cancelSlugRequest(orgId: string, requestId: string): Promise<boolean>;
}

/** D-93: in a lab with exactly one team, a plain member works in that team. With several teams the admin assigns people. */
async function joinOnlyTeam(client: pg.PoolClient, orgId: string, userId: string): Promise<void> {
  await client.query(`INSERT INTO workspace_members(workspace_owner_id,user_id,role)
    SELECT min(id::text)::uuid,$2,'editor' FROM workspace_registry WHERE organization_id=$1 AND kind='business' HAVING count(*)=1
    ON CONFLICT (workspace_owner_id,user_id) DO NOTHING`, [orgId, userId]);
}

/** Adds the person unless already a member (an existing role is never changed). */
async function joinOrganization(client: pg.PoolClient, orgId: string, userId: string, role: OrgRole): Promise<AcceptOutcome> {
  const org = await client.query('SELECT status FROM organizations WHERE id=$1', [orgId]);
  if (org.rows[0]?.status === 'suspended') return { status: 423 };
  let added = 0;
  try {
    await client.query('SAVEPOINT sp_join');
    added = (await client.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT (organization_id,user_id) DO NOTHING", [orgId, userId, role])).rowCount ?? 0;
  } catch (error) {
    if (!isUnique(error)) throw error;
    await client.query('ROLLBACK TO SAVEPOINT sp_join');
    return { status: 409 };
  }
  if (added) {
    if (role === 'member') await joinOnlyTeam(client, orgId, userId);
    await recordActivity(client, orgId, userId, 'member_joined', { role });
  }
  const slug = await client.query("SELECT slug FROM organization_slugs WHERE organization_id=$1 AND kind='current'", [orgId]);
  return { status: 200, slug: slug.rows[0].slug as string };
}

export class PgOrganizationRepository implements OrganizationRepository {
  constructor(private readonly pool: pg.Pool) {}

  async slugIsTaken(slug: string): Promise<boolean> {
    const { rowCount } = await this.pool.query('SELECT 1 FROM organization_slugs WHERE slug=$1 AND (expires_at IS NULL OR expires_at>now())', [slug]);
    return !!rowCount;
  }

  async resolveSlug(slug: string): Promise<OrgRow | null> {
    const { rows } = await this.pool.query(`SELECT o.id,o.name,o.status,o.plan_code,o.plan_expires_at,o.date_format,s.kind AS slug_kind,cur.slug AS current_slug
      FROM organization_slugs s JOIN organizations o ON o.id=s.organization_id
      JOIN organization_slugs cur ON cur.organization_id=o.id AND cur.kind='current'
      WHERE s.slug=$1 AND s.kind IN ('current','redirect') AND (s.expires_at IS NULL OR s.expires_at>now())`, [slug]);
    return rows[0] || null;
  }

  async roleOf(orgId: string, userId: string): Promise<OrgRole | null> {
    const { rows } = await this.pool.query('SELECT role FROM organization_members WHERE organization_id=$1 AND user_id=$2', [orgId, userId]);
    return rows[0]?.role || null;
  }

  async setDateFormat(orgId: string, format: string): Promise<void> {
    await this.pool.query('UPDATE organizations SET date_format=$2 WHERE id=$1', [orgId, format]);
  }

  async listForUser(userId: string): Promise<unknown[]> {
    const { rows } = await this.pool.query(`SELECT o.id,o.name,o.status,m.role,s.slug FROM organization_members m
      JOIN organizations o ON o.id=m.organization_id JOIN organization_slugs s ON s.organization_id=o.id AND s.kind='current'
      WHERE m.user_id=$1 ORDER BY o.name`, [userId]);
    return rows;
  }

  create(input: { name: string; slug: string; ownerId: string; workspaceName: string }): Promise<{ id: string; workspaceId: string }> {
    return withTransaction(this.pool, async client => {
      await client.query("DELETE FROM organization_slugs WHERE slug=$1 AND expires_at IS NOT NULL AND expires_at<=now()", [input.slug]);
      const orgId = randomUUID(), workspaceId = randomUUID();
      await client.query('INSERT INTO organizations(id,name,created_by) VALUES($1,$2,$3)', [orgId, input.name, input.ownerId]);
      await client.query("INSERT INTO organization_slugs(slug,organization_id,kind) VALUES($1,$2,'current')", [input.slug, orgId]);
      await client.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'admin')", [orgId, input.ownerId]);
      await client.query("INSERT INTO workspace_registry(id,kind,name,organization_id,slug) VALUES($1,'business',$2,$3,$4)", [workspaceId, input.workspaceName, orgId, await newWorkspaceSlug(client, orgId, input.workspaceName)]);
      await recordActivity(client, orgId, input.ownerId, 'org_created', { slug: input.slug });
      return { id: orgId, workspaceId };
    });
  }

  acceptInvitation(tokenHash: string, account: { id: string; email: string }): Promise<AcceptOutcome> {
    return withTransaction(this.pool, async (client): Promise<AcceptOutcome> => {
      const found = await client.query('SELECT * FROM organization_invitations WHERE token_hash=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() FOR UPDATE', [tokenHash]);
      const invite = found.rows[0];
      if (!invite) return { status: 404 };
      if (invite.email !== account.email) return { status: 403 };
      const outcome = await joinOrganization(client, invite.organization_id, account.id, invite.role);
      if (outcome.status === 200) await client.query('UPDATE organization_invitations SET accepted_at=now() WHERE id=$1', [invite.id]);
      return outcome;
    });
  }

  async shareLink(orgId: string): Promise<{ role: OrgRole; expires_at: string } | null> {
    const { rows } = await this.pool.query('SELECT role,expires_at FROM organization_share_links WHERE organization_id=$1 AND revoked_at IS NULL AND expires_at>now()', [orgId]);
    return rows[0] || null;
  }

  async createShareLink(orgId: string, role: OrgRole, tokenHash: string, createdBy: string, days: number): Promise<void> {
    await withTransaction(this.pool, async client => {
      await client.query('UPDATE organization_share_links SET revoked_at=now() WHERE organization_id=$1 AND revoked_at IS NULL', [orgId]);
      await client.query("INSERT INTO organization_share_links(id,organization_id,role,token_hash,created_by,expires_at) VALUES($1,$2,$3,$4,$5,now()+($6 * interval '1 day'))", [randomUUID(), orgId, role, tokenHash, createdBy, days]);
    });
  }

  async revokeShareLink(orgId: string): Promise<void> {
    await this.pool.query('UPDATE organization_share_links SET revoked_at=now() WHERE organization_id=$1 AND revoked_at IS NULL', [orgId]);
  }

  async previewShareLink(tokenHash: string): Promise<{ name: string; slug: string; role: OrgRole } | null> {
    const { rows } = await this.pool.query(`SELECT o.name,s.slug,l.role FROM organization_share_links l JOIN organizations o ON o.id=l.organization_id
      JOIN organization_slugs s ON s.organization_id=o.id AND s.kind='current'
      WHERE l.token_hash=$1 AND l.revoked_at IS NULL AND l.expires_at>now()`, [tokenHash]);
    return rows[0] || null;
  }

  acceptShareLink(tokenHash: string, userId: string): Promise<AcceptOutcome> {
    return withTransaction(this.pool, async (client): Promise<AcceptOutcome> => {
      const { rows } = await client.query('SELECT organization_id,role FROM organization_share_links WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now() FOR UPDATE', [tokenHash]);
      if (!rows[0]) return { status: 404 };
      return joinOrganization(client, rows[0].organization_id, userId, rows[0].role);
    });
  }

  async workspacesFor(orgId: string, viewer: { id: string; isAdmin: boolean }): Promise<unknown[]> {
    const { rows } = await this.pool.query(viewer.isAdmin
      ? 'SELECT r.id,r.name,r.slug,\'editor\' AS role FROM workspace_registry r WHERE r.organization_id=$1 ORDER BY r.created_at'
      : 'SELECT r.id,r.name,r.slug,wm.role FROM workspace_registry r JOIN workspace_members wm ON wm.workspace_owner_id=r.id AND wm.user_id=$2 WHERE r.organization_id=$1 ORDER BY r.created_at',
      viewer.isAdmin ? [orgId] : [orgId, viewer.id]);
    return rows;
  }

  async members(orgId: string): Promise<unknown[]> {
    const { rows } = await this.pool.query('SELECT m.user_id,m.role,m.joined_at,u.name,u.email FROM organization_members m JOIN users u ON u.id=m.user_id WHERE m.organization_id=$1 ORDER BY m.joined_at', [orgId]);
    return rows;
  }

  async activities(orgId: string): Promise<unknown[]> {
    const { rows } = await this.pool.query(`SELECT a.type,a.detail,a.created_at,u.name,u.email FROM organization_activities a LEFT JOIN users u ON u.id=a.actor_id
      WHERE a.organization_id=$1 ORDER BY a.created_at DESC LIMIT 50`, [orgId]);
    return rows;
  }

  changeMember(orgId: string, targetId: string, actorId: string, change: MemberChange): Promise<MemberOutcome> {
    return withTransaction(this.pool, async (client): Promise<MemberOutcome> => {
      // Lock the admin rows so two concurrent demotions cannot both pass the last-admin check.
      const admins = await client.query("SELECT user_id FROM organization_members WHERE organization_id=$1 AND role='admin' FOR UPDATE", [orgId]);
      const target = await client.query('SELECT role FROM organization_members WHERE organization_id=$1 AND user_id=$2 FOR UPDATE', [orgId, targetId]);
      if (!target.rows[0]) return 'missing';
      const losesAdmin = target.rows[0].role === 'admin' && (change.type === 'remove' || change.role !== 'admin');
      if (losesAdmin && admins.rowCount === 1) return 'last_admin';
      // A removed or demoted person may still hold the shared link; it must not give the role back.
      if (change.type === 'remove' || losesAdmin) await client.query('UPDATE organization_share_links SET revoked_at=now() WHERE organization_id=$1 AND revoked_at IS NULL', [orgId]);
      if (change.type === 'role') {
        await client.query('UPDATE organization_members SET role=$3 WHERE organization_id=$1 AND user_id=$2', [orgId, targetId, change.role]);
        if (losesAdmin) await joinOnlyTeam(client, orgId, targetId);
        await recordActivity(client, orgId, actorId, 'role_changed', { userId: targetId, role: change.role });
      } else {
        await client.query('DELETE FROM organization_members WHERE organization_id=$1 AND user_id=$2', [orgId, targetId]);
        await client.query('DELETE FROM workspace_members WHERE user_id=$2 AND workspace_owner_id IN (SELECT id FROM workspace_registry WHERE organization_id=$1)', [orgId, targetId]);
        const spaces = await client.query<{ id: string }>('SELECT id FROM workspace_registry WHERE organization_id=$1', [orgId]);
        if (!await releaseProjects(client, spaces.rows.map(row => row.id), targetId)) return 'last_admin';
        await recordActivity(client, orgId, actorId, change.self ? 'member_left' : 'member_removed', { userId: targetId });
      }
      return 'ok';
    });
  }

  async invitations(orgId: string): Promise<unknown[]> {
    const { rows } = await this.pool.query('SELECT id,email,role,expires_at,created_at FROM organization_invitations WHERE organization_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC', [orgId]);
    return rows;
  }

  async invite(input: { org: { id: string; name: string }; actorId: string; email: string; role: OrgRole; tokenHash: string; link: (id: string) => string; byName: string }): Promise<string> {
    const id = randomUUID();
    await withTransaction(this.pool, async client => {
      await client.query('UPDATE organization_invitations SET revoked_at=now() WHERE organization_id=$1 AND email=$2 AND accepted_at IS NULL AND revoked_at IS NULL', [input.org.id, input.email]);
      await client.query("INSERT INTO organization_invitations(id,organization_id,email,role,token_hash,invited_by,expires_at) VALUES($1,$2,$3,$4,$5,$6,now()+interval '7 days')", [id, input.org.id, input.email, input.role, input.tokenHash, input.actorId]);
      const invitee = await client.query('SELECT language FROM users WHERE email=$1', [input.email]);
      await enqueueMail(client, `org-invite:${id}`, { email: input.email, language: invitee.rows[0]?.language }, 'org_invitation',
        { org: input.org.name, by: input.byName, link: input.link(id) });
    });
    return id;
  }

  async revokeInvitation(orgId: string, invitationId: string): Promise<void> {
    await this.pool.query('UPDATE organization_invitations SET revoked_at=now() WHERE id=$1 AND organization_id=$2 AND accepted_at IS NULL AND revoked_at IS NULL', [invitationId, orgId]);
  }

  async createWorkspace(orgId: string, actorId: string, name: string): Promise<string> {
    const id = randomUUID();
    await withTransaction(this.pool, async client => {
      await client.query("INSERT INTO workspace_registry(id,kind,name,organization_id,slug) VALUES($1,'business',$2,$3,$4)", [id, name, orgId, await newWorkspaceSlug(client, orgId, name)]);
      await recordActivity(client, orgId, actorId, 'workspace_created', { workspaceId: id, name });
    });
    return id;
  }

  async findWorkspace(orgId: string, workspaceId: string): Promise<{ id: string; name: string } | null> {
    const { rows } = await this.pool.query("SELECT id,name FROM workspace_registry WHERE id=$1 AND organization_id=$2 AND kind='business'", [workspaceId, orgId]);
    return rows[0] || null;
  }

  async renameWorkspace(workspaceId: string, name: string): Promise<void> {
    await this.pool.query('UPDATE workspace_registry SET name=$2 WHERE id=$1', [workspaceId, name]);
  }

  deleteWorkspace(orgId: string, actorId: string, workspace: { id: string; name: string }): Promise<string[]> {
    return withTransaction(this.pool, async client => {
      const stored = await client.query('SELECT stored_name FROM attachments WHERE user_id=$1', [workspace.id]);
      await client.query('DELETE FROM workspace_registry WHERE id=$1', [workspace.id]);
      await recordActivity(client, orgId, actorId, 'workspace_deleted', { name: workspace.name });
      return (stored.rows as Array<{ stored_name: string }>).map(row => row.stored_name);
    });
  }

  async workspaceMembers(workspaceId: string): Promise<unknown[]> {
    const { rows } = await this.pool.query('SELECT wm.user_id,wm.role,u.name,u.email FROM workspace_members wm JOIN users u ON u.id=wm.user_id WHERE wm.workspace_owner_id=$1 ORDER BY u.name', [workspaceId]);
    return rows;
  }

  async setWorkspaceMember(workspaceId: string, userId: string, role: string): Promise<void> {
    await this.pool.query('INSERT INTO workspace_members(workspace_owner_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT (workspace_owner_id,user_id) DO UPDATE SET role=EXCLUDED.role', [workspaceId, userId, role]);
  }

  async removeWorkspaceMember(workspaceId: string, userId: string): Promise<void> {
    await withTransaction(this.pool, async client => {
      await client.query('DELETE FROM workspace_members WHERE workspace_owner_id=$1 AND user_id=$2', [workspaceId, userId]);
      if (!await releaseProjects(client, [workspaceId], userId)) throw new Error('No admin can take over the projects');
    });
  }

  async slugRequests(orgId: string): Promise<unknown[]> {
    const { rows } = await this.pool.query("SELECT id,old_slug,new_slug,status,reason,apply_at,created_at FROM slug_change_requests WHERE organization_id=$1 ORDER BY created_at DESC LIMIT 5", [orgId]);
    return rows;
  }

  async requestSlugChange(input: { org: { id: string; name: string; currentSlug: string }; actor: { id: string; name: string }; newSlug: string; link: string }): Promise<string> {
    const requestId = randomUUID();
    await withTransaction(this.pool, async client => {
      await client.query("INSERT INTO slug_change_requests(id,organization_id,requested_by,old_slug,new_slug) VALUES($1,$2,$3,$4,$5)", [requestId, input.org.id, input.actor.id, input.org.currentSlug, input.newSlug]);
      const admins = await client.query('SELECT email,language FROM users WHERE is_system_admin');
      for (const admin of admins.rows) {
        await enqueueMail(client, `slug-request:${requestId}:${admin.email}`, admin, 'slug_requested',
          { org: input.org.name, by: input.actor.name, oldSlug: input.org.currentSlug, newSlug: input.newSlug, link: input.link });
      }
    });
    return requestId;
  }

  async cancelSlugRequest(orgId: string, requestId: string): Promise<boolean> {
    const done = await this.pool.query("UPDATE slug_change_requests SET status='cancelled' WHERE id=$1 AND organization_id=$2 AND status='pending'", [requestId, orgId]);
    return !!done.rowCount;
  }
}
