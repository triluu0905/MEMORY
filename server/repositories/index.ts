import type pg from 'pg';
import { PgAdminRepository, type AdminRepository } from './admin.js';
import { PgAttachmentRepository, type AttachmentRepository } from './attachments.js';
import { PgChemicalRepository, type ChemicalRepository } from './chemicals.js';
import { PgLabCatalogRepository, type LabCatalogRepository } from './lab-catalog.js';
import { PgMemberRepository, type MemberRepository } from './members.js';
import { PgOrganizationRepository, type OrganizationRepository } from './organizations.js';
import { ProjectAccessRepository } from './project-access.js';
import { PgUserRepository, type UserRepository } from './users.js';
import { PgWorkspaceRepository, type WorkspaceRepository } from './workspaces.js';

export type Repositories = { users: UserRepository; workspaces: WorkspaceRepository; members: MemberRepository; attachments: AttachmentRepository; orgs: OrganizationRepository; admin: AdminRepository; projects: ProjectAccessRepository; chemicals: ChemicalRepository; labCatalog: LabCatalogRepository };

export function createRepositories(pool: pg.Pool): Repositories {
  return { users: new PgUserRepository(pool), workspaces: new PgWorkspaceRepository(pool), members: new PgMemberRepository(pool), attachments: new PgAttachmentRepository(pool), orgs: new PgOrganizationRepository(pool), admin: new PgAdminRepository(pool), projects: new ProjectAccessRepository(pool), chemicals: new PgChemicalRepository(pool), labCatalog: new PgLabCatalogRepository(pool) };
}
