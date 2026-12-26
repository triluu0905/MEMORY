-- Reverses constraints.sql. The rows themselves are dropped by server/split-projects.ts after the documents are verified.
ALTER TABLE project_access_requests DROP CONSTRAINT project_access_requests_project_fkey;
ALTER TABLE project_follows DROP CONSTRAINT project_follows_project_fkey;
ALTER TABLE project_members DROP CONSTRAINT project_members_project_fkey;
ALTER TABLE workspaces DROP CONSTRAINT workspaces_split_check;
ALTER TABLE workspaces ALTER COLUMN schema_version SET DEFAULT 1;
