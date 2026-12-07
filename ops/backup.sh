#!/usr/bin/env bash
# Nightly backup: pg_dump + uploads snapshot to an S3-compatible restic repo (Cloudflare R2 or any S3).
# Order matters: dump first, then snapshot uploads, so a row never points at a file that is missing.
# Config comes from the environment (see backup.env.example). Does not print secrets.
set -euo pipefail

: "${DATABASE_URL:?}" "${UPLOAD_DIR:?}" "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD_FILE:?}"
STAGING="${BACKUP_STAGING:-/var/backups/memory-staging}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
sha() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

umask 077
mkdir -p "$STAGING"
rm -rf "${STAGING:?}"/*
trap 'rm -rf "${STAGING:?}"/*' EXIT

# 1. Database dump (consistent snapshot while the app runs).
pg_dump -Fc --no-owner "$DATABASE_URL" -f "$STAGING/memory-$STAMP.dump"

# 2. Optional roles and tablespaces. Needs a privileged role, so opt in.
if [ "${BACKUP_GLOBALS:-0}" = "1" ]; then
  pg_dumpall -d "$DATABASE_URL" --globals-only --no-role-passwords > "$STAGING/globals-$STAMP.sql"
fi

# 3. Manifests the restore drill compares against: row count per table, hash per upload.
{
  psql "$DATABASE_URL" -At -c "select tablename from pg_tables where schemaname='public' order by 1" |
  while read -r t; do
    printf '%s\t%s\n' "$t" "$(psql "$DATABASE_URL" -At -c "select count(*) from public.\"$t\"")"
  done
} > "$STAGING/counts.tsv"
( cd "$UPLOAD_DIR" && find . -type f -print0 | sort -z | xargs -0 -r sha ) > "$STAGING/uploads.sha256"

# 4. Snapshot dump, manifests, and uploads together.
restic backup --tag memory --host memory "$STAGING" "$UPLOAD_DIR"

# 5. Heartbeat only after success. A missing ping means the backup failed or did not run.
if [ -n "${HEALTHCHECK_URL:-}" ]; then
  curl -fsS -m 10 --retry 3 "$HEALTHCHECK_URL" >/dev/null
fi
