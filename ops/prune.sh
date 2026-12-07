#!/usr/bin/env bash
# Weekly retention. Prune locks the repo, so run it away from the nightly backup.
set -euo pipefail
: "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD_FILE:?}"
restic forget --tag memory --host memory \
  --keep-daily "${KEEP_DAILY:-7}" --keep-weekly "${KEEP_WEEKLY:-4}" --keep-monthly "${KEEP_MONTHLY:-3}" --prune
restic check
