CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  lab text NOT NULL DEFAULT '',
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'vi';
ALTER TABLE users ADD COLUMN IF NOT EXISTS username text;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username)) WHERE username IS NOT NULL;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_language_check;
ALTER TABLE users ADD CONSTRAINT users_language_check CHECK (language IN ('vi', 'en'));
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);
-- The device list in Settings. `id` is safe to send to the browser, token_hash is not. Sessions from before these columns have no name and no sign-in time.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS device text NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS sessions_id_idx ON sessions(id);
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_id_idx ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS password_reset_tokens_expires_at_idx ON password_reset_tokens(expires_at);
CREATE TABLE IF NOT EXISTS workspaces (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  schema_version integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  revision bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS attachments (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  mime text NOT NULL,
  size_bytes bigint NOT NULL,
  stored_name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attachments_user_id_idx ON attachments(user_id);

-- A workspace is identified by its owner for backward compatibility with the
-- original one-workspace-per-user schema. Existing rows remain valid.
CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_owner_id, user_id)
);
CREATE INDEX IF NOT EXISTS workspace_members_user_id_idx ON workspace_members(user_id);

INSERT INTO workspace_members(workspace_owner_id, user_id, role)
SELECT id, id, 'owner' FROM users
ON CONFLICT (workspace_owner_id, user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS workspace_invitations (
  id uuid PRIMARY KEY,
  workspace_owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('editor', 'viewer')),
  token_hash text NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workspace_invitations_workspace_idx ON workspace_invitations(workspace_owner_id);
CREATE INDEX IF NOT EXISTS workspace_invitations_email_idx ON workspace_invitations(email);
ALTER TABLE workspace_invitations ADD COLUMN IF NOT EXISTS message text NOT NULL DEFAULT '';
ALTER TABLE workspace_invitations ADD COLUMN IF NOT EXISTS notify boolean NOT NULL DEFAULT false;
ALTER TABLE workspace_invitations ADD COLUMN IF NOT EXISTS resend_count integer NOT NULL DEFAULT 0;
ALTER TABLE workspace_invitations ADD COLUMN IF NOT EXISTS last_mail_at timestamptz;

-- D-56: one open share link per workspace. Anyone signed in who opens it may join with its role. Only the hash is stored.
CREATE TABLE IF NOT EXISTS workspace_share_links (
  id uuid PRIMARY KEY,
  workspace_owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('editor', 'viewer')),
  token_hash text NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS workspace_share_links_open_idx ON workspace_share_links(workspace_owner_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS workspace_activities (
  id uuid PRIMARY KEY,
  workspace_owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('member_joined', 'member_left', 'member_removed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workspace_activities_workspace_idx ON workspace_activities(workspace_owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS sample_history (
  id uuid PRIMARY KEY,
  workspace_owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sample_id text NOT NULL,
  sample_code text NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  type text NOT NULL CHECK (type IN ('created', 'edited', 'deleted')),
  changes jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sample_history_sample_idx ON sample_history(workspace_owner_id, sample_id, created_at DESC);

-- Business workspaces, additive tables (specs/business-workspaces/TECH.md, slice 0 prep).
-- Nothing here changes existing tables except one nullable-safe column on users.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_system_admin boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  plan_code text,
  plan_expires_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- How this lab writes dates on screen. Stored days stay YYYY-MM-DD.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS date_format text NOT NULL DEFAULT 'dd/mm/yyyy'
  CHECK (date_format IN ('dd/mm/yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd'));

-- One row per slug ever used. The primary key makes slugs globally unique, including reserved and redirect ones.
CREATE TABLE IF NOT EXISTS organization_slugs (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$' AND length(slug) BETWEEN 3 AND 40),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('current', 'reserved', 'redirect')),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS organization_slugs_one_current_idx ON organization_slugs(organization_id) WHERE kind = 'current';
CREATE INDEX IF NOT EXISTS organization_slugs_expiry_idx ON organization_slugs(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS organization_members (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS organization_members_user_idx ON organization_members(user_id);

CREATE TABLE IF NOT EXISTS organization_invitations (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'member')),
  token_hash text NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS organization_invitations_org_idx ON organization_invitations(organization_id);
CREATE INDEX IF NOT EXISTS organization_invitations_email_idx ON organization_invitations(email);

-- D-92: one open share link per business, same rule as D-56. Only the hash is stored.
CREATE TABLE IF NOT EXISTS organization_share_links (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'member')),
  token_hash text NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS organization_share_links_open_idx ON organization_share_links(organization_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS organization_activities (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS organization_activities_org_idx ON organization_activities(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS slug_change_requests (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  old_slug text NOT NULL,
  new_slug text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'applied')),
  reason text,
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  apply_at timestamptz,
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS slug_change_requests_one_open_idx ON slug_change_requests(organization_id) WHERE status IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS slug_change_requests_due_idx ON slug_change_requests(apply_at) WHERE status = 'approved';

CREATE TABLE IF NOT EXISTS payment_orders (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  provider text NOT NULL CHECK (provider IN ('mock', 'vnpay', 'momo')),
  provider_ref text,
  plan_code text NOT NULL,
  plan_days integer NOT NULL CHECK (plan_days > 0),
  amount bigint NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'VND',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'cancelled')),
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_ref)
);
CREATE INDEX IF NOT EXISTS payment_orders_org_idx ON payment_orders(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS email_outbox (
  id uuid PRIMARY KEY,
  dedupe_key text NOT NULL UNIQUE,
  recipient text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS email_outbox_due_idx ON email_outbox(next_attempt_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid PRIMARY KEY,
  actor_id uuid, -- no foreign key: a cascade would be an UPDATE or DELETE, which the append-only trigger blocks
  action text NOT NULL,
  organization_id uuid,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON admin_audit_log(created_at DESC);

CREATE OR REPLACE FUNCTION admin_audit_log_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admin_audit_log_no_change ON admin_audit_log;
CREATE TRIGGER admin_audit_log_no_change BEFORE UPDATE OR DELETE ON admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION admin_audit_log_immutable();

-- Slice 0: workspace registry (TECH.md). A personal workspace keeps id = owner user id, so every
-- existing row and query stays valid. A business workspace has its own id and an organization.
CREATE TABLE IF NOT EXISTS workspace_registry (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('personal', 'business')),
  owner_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'personal' AND owner_user_id = id AND organization_id IS NULL)
      OR (kind = 'business' AND owner_user_id IS NULL AND organization_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS workspace_registry_org_idx ON workspace_registry(organization_id) WHERE organization_id IS NOT NULL;

INSERT INTO workspace_registry(id, kind, owner_user_id, name)
SELECT id, 'personal', id, name FROM users
ON CONFLICT (id) DO NOTHING;

-- Every new user gets a personal registry row, whichever code path inserts the user.
CREATE OR REPLACE FUNCTION workspace_registry_for_user() RETURNS trigger AS $$
BEGIN
  INSERT INTO workspace_registry(id, kind, owner_user_id, name) VALUES (NEW.id, 'personal', NEW.id, NEW.name)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_workspace_registry ON users;
CREATE TRIGGER users_workspace_registry AFTER INSERT ON users
  FOR EACH ROW EXECUTE FUNCTION workspace_registry_for_user();

-- Point the workspace-id columns at the registry instead of users. Deleting a user still cascades:
-- users -> workspace_registry -> workspace data. Safe to run again.
DO $$
DECLARE
  target record;
  old_name text;
BEGIN
  FOR target IN SELECT * FROM (VALUES
    ('workspaces', 'user_id'),
    ('attachments', 'user_id'),
    ('workspace_members', 'workspace_owner_id'),
    ('workspace_invitations', 'workspace_owner_id'),
    ('workspace_share_links', 'workspace_owner_id'),
    ('workspace_activities', 'workspace_owner_id'),
    ('sample_history', 'workspace_owner_id')
  ) AS t(table_name, column_name)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = target.table_name || '_' || target.column_name || '_registry_fk') THEN
      FOR old_name IN
        SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        WHERE c.contype = 'f' AND c.conrelid = target.table_name::regclass AND c.confrelid = 'users'::regclass
          AND a.attname = target.column_name AND array_length(c.conkey, 1) = 1
      LOOP
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', target.table_name, old_name);
      END LOOP;
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES workspace_registry(id) ON DELETE CASCADE',
        target.table_name, target.table_name || '_' || target.column_name || '_registry_fk', target.column_name);
    END IF;
  END LOOP;
END $$;

-- One person administers at most one business (PRODUCT.md item 9).
CREATE UNIQUE INDEX IF NOT EXISTS organization_members_one_admin_role_idx ON organization_members(user_id) WHERE role = 'admin';

-- Readable workspace address: /<business-slug>/<workspace-slug>. Additive and nullable; server start fills existing rows
-- (server/workspace-slug.ts). Personal workspaces have no slug and use /me.
ALTER TABLE workspace_registry ADD COLUMN IF NOT EXISTS slug text;
CREATE UNIQUE INDEX IF NOT EXISTS workspace_registry_org_slug_idx ON workspace_registry(organization_id, slug) WHERE slug IS NOT NULL;

-- Per-project edit rights (D-27, specs/project-permissions/TECH.md). Additive only: nothing here changes workspaces.data,
-- so older code keeps working. A project with no row in project_members counts as owned by the workspace owner
-- (personal) or the earliest business admin (business) until server/backfill-projects.ts fills it.
CREATE TABLE IF NOT EXISTS project_members (
  workspace_id uuid NOT NULL REFERENCES workspace_registry(id) ON DELETE CASCADE,
  project_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'editor')),
  granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, project_id, user_id)
);
-- A project may have several owners (project-tasks step 6). Its last owner is protected by setRole, not by an index.
DROP INDEX IF EXISTS project_members_one_owner_idx;
CREATE INDEX IF NOT EXISTS project_members_user_idx ON project_members(user_id);

-- Hash of a project's own fields (children excluded), used for per-project merge on save.
CREATE TABLE IF NOT EXISTS project_state (
  workspace_id uuid NOT NULL REFERENCES workspace_registry(id) ON DELETE CASCADE,
  project_id text NOT NULL,
  parent_id text,
  hash text NOT NULL,
  rev bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, project_id)
);

CREATE TABLE IF NOT EXISTS project_access_requests (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspace_registry(id) ON DELETE CASCADE,
  project_id text NOT NULL,
  requester_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS project_access_requests_pending_idx ON project_access_requests(workspace_id, project_id, requester_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS project_follows (
  workspace_id uuid NOT NULL REFERENCES workspace_registry(id) ON DELETE CASCADE,
  project_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (workspace_id, project_id, user_id)
);

CREATE TABLE IF NOT EXISTS project_changes (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspace_registry(id) ON DELETE CASCADE,
  project_id text NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  parts text[] NOT NULL DEFAULT '{}',
  batch_id uuid
);
CREATE INDEX IF NOT EXISTS project_changes_open_idx ON project_changes(workspace_id, actor_id) WHERE batch_id IS NULL;

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('project_changes_batch', 'access_request')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, created_at DESC);

-- S4: password hash algorithm per account. Old rows are scrypt-v1 (default cost) and are upgraded to scrypt-v2 on the next correct login.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_algo text NOT NULL DEFAULT 'scrypt-v1';

-- S5: email verification. Existing accounts stay unverified (no backfill). A token is bound to the email it was sent to.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
CREATE TABLE IF NOT EXISTS email_verification_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_verification_tokens_user_idx ON email_verification_tokens(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS email_verification_tokens_expires_idx ON email_verification_tokens(expires_at);

-- Chemical master data (specs/chemical-master/TECH.md, tier A). organization_id NULL = shared list, set = one lab's own list.
-- Additive and safe to re-run. Trials keep their own chemical name, so no table points here.
CREATE TABLE IF NOT EXISTS chemicals (
  id uuid PRIMARY KEY,
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  formula text NOT NULL CHECK (length(formula) BETWEEN 1 AND 80),
  name_en text NOT NULL CHECK (length(name_en) BETWEEN 1 AND 160),
  cas text CHECK (cas IS NULL OR cas ~ '^[0-9]{2,7}-[0-9]{2}-[0-9]$'),
  synonyms text[] NOT NULL DEFAULT '{}',
  source text,
  seed_key text,
  hidden boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (seed_key IS NULL OR organization_id IS NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS chemicals_shared_seed_idx ON chemicals(seed_key) WHERE seed_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS chemicals_unique_idx
  ON chemicals(COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(formula), lower(name_en))
  WHERE hidden = false;
CREATE INDEX IF NOT EXISTS chemicals_org_idx ON chemicals(organization_id) WHERE organization_id IS NOT NULL;

-- Lab catalog (specs/lab-catalog/TECH.md, tier A): report header on the lab, plus the lab's own field names and analysis types.
-- Additive and safe to re-run. Trials copy what they pick, so no table points here.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS report_name text NOT NULL DEFAULT '' CHECK (length(report_name) <= 120);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS report_parent text NOT NULL DEFAULT '' CHECK (length(report_parent) <= 120);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS report_address text NOT NULL DEFAULT '' CHECK (length(report_address) <= 200);
-- name_key and unit_key are the duplicate keys from src/lib/step-fields.ts. A hidden row marks a built-in type the lab does not use.
CREATE TABLE IF NOT EXISTS lab_catalog (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('field', 'analysis_type')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  unit text NOT NULL DEFAULT '' CHECK (length(unit) <= 20),
  name_key text NOT NULL,
  unit_key text NOT NULL DEFAULT '',
  hidden boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT hidden OR kind = 'analysis_type')
);
CREATE UNIQUE INDEX IF NOT EXISTS lab_catalog_unique_idx ON lab_catalog(organization_id, kind, name_key, unit_key);
