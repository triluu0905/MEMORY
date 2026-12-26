-- One row per project and per chart (D-70, specs/project-rows/TECH.md).
-- Applied only by server/split-projects.ts, never by server start: schema.sql reaches the real database on every start.
CREATE TABLE projects (
  workspace_id uuid NOT NULL REFERENCES workspace_registry(id) ON DELETE CASCADE,
  id text NOT NULL,
  parent_id text,
  position integer NOT NULL,
  data jsonb NOT NULL,
  hash text NOT NULL,
  rev bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id),
  -- Checked at commit: one save may create, move and delete several projects.
  CONSTRAINT projects_parent_fkey FOREIGN KEY (workspace_id, parent_id) REFERENCES projects(workspace_id, id) DEFERRABLE INITIALLY DEFERRED,
  CHECK (parent_id <> id),
  CHECK (NOT data ? 'children')
);
CREATE INDEX projects_parent_idx ON projects(workspace_id, parent_id);

CREATE TABLE charts (
  workspace_id uuid NOT NULL REFERENCES workspace_registry(id) ON DELETE CASCADE,
  id text NOT NULL,
  -- NULL when unattached, or when the project named in data->>'project' no longer exists.
  project_id text,
  position integer NOT NULL,
  data jsonb NOT NULL,
  hash text NOT NULL,
  rev bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id),
  CONSTRAINT charts_project_fkey FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX charts_project_idx ON charts(workspace_id, project_id);
