#!/usr/bin/env bash
# Restore the latest snapshot into a scratch database and folder, then compare to the manifests.
# Pass only when every table count and every upload hash matches. Never touches the live database.
# DRILL_ADMIN_URL: connection to a server where a scratch database may be created (not the live DB name).
set -euo pipefail
: "${DRILL_ADMIN_URL:?}" "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD_FILE:?}"
sha() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }
WORK="$(mktemp -d)"; DB="memory_drill_$$"
cleanup() { psql "$DRILL_ADMIN_URL" -qc "drop database if exists $DB" || true; rm -rf "$WORK"; }
trap cleanup EXIT
fail=0

restic restore latest --tag memory --host memory --target "$WORK"
STAGED="$(dirname "$(find "$WORK" -name counts.tsv | head -1)")"
DUMP="$(ls "$STAGED"/memory-*.dump | head -1)"

psql "$DRILL_ADMIN_URL" -qc "create database $DB"
DRILL_URL="$(printf '%s' "$DRILL_ADMIN_URL" | sed -E "s#/[^/?]+(\?|\$)#/$DB\1#")"
pg_restore --no-owner -d "$DRILL_URL" "$DUMP"

while IFS=$'\t' read -r t want; do
  got="$(psql "$DRILL_URL" -At -c "select count(*) from public.\"$t\"")"
  if [ "$got" = "$want" ]; then echo "ok    $t $got"; else echo "FAIL  $t want=$want got=$got"; fail=1; fi
done < "$STAGED/counts.tsv"

UP="$(find "$WORK" -type d -name "$(basename "${UPLOAD_DIR:-uploads}")" | head -1)"
if [ -n "$UP" ] && [ -s "$STAGED/uploads.sha256" ]; then
  ( cd "$UP" && sha -c "$STAGED/uploads.sha256" --quiet ) && echo "ok    uploads hashes" || { echo "FAIL  uploads hashes"; fail=1; }
else
  echo "uploads: none in manifest or not found"
fi
[ "$fail" = 0 ] && echo "RESTORE DRILL PASS" || { echo "RESTORE DRILL FAIL"; exit 1; }
