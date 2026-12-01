import type { Account, Role } from './http.js';
import { UUID_RE } from './patterns.js';
import type { WorkspaceRepository } from './repositories/workspaces.js';

export type Access = { kind: 'personal' | 'business'; role: Role; canManage: boolean; organizationId: string | null; organizationStatus: 'active' | 'suspended' | null };

/** Single place that decides what an account may do in a workspace. Business admins get access
 *  from their organization role, not from a workspace_members row. The system admin flag is never read here. */
export class AccessPolicy {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  async accessFor(account: Account, workspaceId: string): Promise<Access | null> {
    if (!UUID_RE.test(workspaceId)) return null;
    const row = await this.workspaces.accessRow(workspaceId, account.id);
    if (!row) return null;
    if (row.kind === 'personal') {
      const role = row.workspace_role;
      return role ? { kind: 'personal', role, canManage: role === 'owner', organizationId: null, organizationStatus: null } : null;
    }
    const base = { kind: 'business' as const, organizationId: row.organization_id as string, organizationStatus: row.organization_status as 'active' | 'suspended' };
    if (row.org_role === 'admin') return { ...base, role: 'editor', canManage: false };
    const role: Role | null = row.org_role === 'member' ? row.workspace_role : null;
    return role ? { ...base, role: role === 'owner' ? 'editor' : role, canManage: false } : null;
  }

  /** Workspace-level member and invitation endpoints only apply to personal workspaces. */
  async personalRole(account: Account, workspaceId: string): Promise<Role | null> {
    const access = await this.accessFor(account, workspaceId);
    return access?.kind === 'personal' ? access.role : null;
  }

  /** The workspace named by `?workspace=` (default: the account's own), if the account may use it. */
  async forRequest(account: Account, url: URL, write = false): Promise<{ ownerId: string; role: Role } | null> {
    await this.workspaces.ensurePersonal(account.id);
    const ownerId = url.searchParams.get('workspace') || account.id;
    const access = await this.accessFor(account, ownerId);
    if (!access || (write && (access.role === 'viewer' || access.organizationStatus === 'suspended'))) return null;
    return { ownerId, role: access.role };
  }
}
