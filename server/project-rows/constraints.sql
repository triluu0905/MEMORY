-- Applied after the rows are copied (server/split-projects.ts). server/project-rows/undo.sql is the way back.
-- An old server writes the whole document with projects inside; the CHECK makes that save fail instead of forking the data.
ALTER TABLE workspaces ALTER COLUMN schema_version SET DEFAULT 2;
ALTER TABLE workspaces ADD CONSTRAINT workspaces_split_check CHECK (schema_version = 2 AND NOT data ?| ARRAY['projects', 'charts']);
ALTER TABLE project_members ADD CONSTRAINT project_members_project_fkey
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) ON DELETE CASCADE;
ALTER TABLE project_follows ADD CONSTRAINT project_follows_project_fkey
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) ON DELETE CASCADE;
ALTER TABLE project_access_requests ADD CONSTRAINT project_access_requests_project_fkey
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) ON DELETE CASCADE;
