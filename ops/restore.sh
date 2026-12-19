#!/usr/bin/env bash
# Real restore of the latest (or a chosen) snapshot into the live database and uploads folder.
# Destructive: replaces data. Stop the app first. Refuses to run without CONFIRM=yes.
# Usage: CONFIRM=yes ops/restore.sh [snapshot-id]      (default: latest)
# Config comes from the environment (see backup.env.example): DATABASE_URL, UPLOAD_DIR, RESTIC_*.
#
# Safety: before anything is replaced, the current database and uploads are saved as a restic
# snapshot tagged pre-restore (not touched by prune.sh). To undo: restic snapshots --tag pre-restore.
set -euo pipefail

: "${DATABASE_URL:?}" "${UPLOAD_DIR:?}" "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD_FILE:?}"
UPLOAD_DIR="${UPLOAD_DIR%/}"
if [ "${CONFIRM:-}" != "yes" ]; then
  echo "Refusing: this replaces the live database and uploads. Stop the app, then run with CONFIRM=yes." >&2
  exit 1
fi
for c in restic pg_dump pg_restore psql rsync; do
  command -v "$c" >/dev/null || { echo "missing tool: $c" >&2; exit 1; }
done

# 1. The app must be stopped: a running app would write between the restore and the check.
others="$(psql "$DATABASE_URL" -At -c "select count(*) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()")"
if [ "$others" != "0" ]; then
  echo "Refusing: $others other connection(s) to the database. Stop the app first." >&2
  exit 1
fi

SNAP="${1:-latest}"
WORK="$(mktemp -d)"; SAFE="$(mktemp -d)"
trap 'rm -rf "$WORK" "$SAFE"' EXIT
umask 077

# 2. Fetch the snapshot and check it holds a dump before touching anything.
restic restore "$SNAP" --tag memory --host memory --target "$WORK"
COUNTS="$(find "$WORK" -name counts.tsv | head -1)"
[ -n "$COUNTS" ] || { echo "snapshot has no counts.tsv: not a backup.sh snapshot" >&2; exit 1; }
STAGED="$(dirname "$COUNTS")"
DUMP="$(find "$STAGED" -maxdepth 1 -name 'memory-*.dump' | head -1)"
[ -n "$DUMP" ] || { echo "snapshot has no database dump" >&2; exit 1; }
pg_restore --list "$DUMP" >/dev/null   # fails here if the dump is damaged

# 3. Safety snapshot of what is live now, stored off the machine with the other backups.
pg_dump -Fc --no-owner "$DATABASE_URL" -f "$SAFE/pre-restore.dump"
if [ -d "$UPLOAD_DIR" ]; then
  restic backup --tag pre-restore --host memory "$SAFE" "$UPLOAD_DIR"
else
  restic backup --tag pre-restore --host memory "$SAFE"
fi
echo "safety snapshot saved (restic snapshots --tag pre-restore)"

# 4. Database: all or nothing. On any error the transaction rolls back and the live data stays.
pg_restore --clean --if-exists --no-owner --single-transaction --exit-on-error -d "$DATABASE_URL" "$DUMP"

# 5. Uploads: restic keeps the absolute path, so the folder sits at $WORK$UPLOAD_DIR.
if [ -d "$WORK$UPLOAD_DIR" ]; then
  mkdir -p "$UPLOAD_DIR"
  rsync -a --delete "$WORK$UPLOAD_DIR"/ "$UPLOAD_DIR"/
  echo "uploads restored to $UPLOAD_DIR"
else
  echo "uploads: not in snapshot, left unchanged"
fi

# 6. Check: every table count must match the manifest written at backup time.
fail=0
while IFS=$'\t' read -r t want; do
  got="$(psql "$DATABASE_URL" -At -c "select count(*) from public.\"$t\"")"
  if [ "$got" = "$want" ]; then echo "ok    $t $got"; else echo "FAIL  $t want=$want got=$got"; fail=1; fi
done < "$COUNTS"
if [ -s "$STAGED/uploads.sha256" ] && [ -d "$UPLOAD_DIR" ]; then
  if command -v sha256sum >/dev/null; then SHA=(sha256sum); else SHA=(shasum -a 256); fi
  ( cd "$UPLOAD_DIR" && "${SHA[@]}" -c "$STAGED/uploads.sha256" --quiet ) && echo "ok    uploads hashes" || { echo "FAIL  uploads hashes"; fail=1; }
fi
[ "$fail" = 0 ] && echo "RESTORE DONE. Start the app." || { echo "RESTORE CHECK FAILED. Undo with the pre-restore snapshot." >&2; exit 1; }
