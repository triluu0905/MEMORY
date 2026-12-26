#!/bin/bash
# Disposable PostgreSQL 14 for tests: same version as the app's Homebrew server, but its own data folder and port.
# Usage: scripts/test-pg14.sh start | stop | status
set -euo pipefail

BIN="${PG14_BIN:-/opt/homebrew/opt/postgresql@14/bin}"
DATA="${TEST_PG14_DATA:-$HOME/.local/share/memory-test-pg14}"
PORT=55433
URL="postgres://memory@127.0.0.1:$PORT/memory_test"

case "${1:-}" in
  start)
    if [ ! -f "$DATA/PG_VERSION" ]; then
      mkdir -p "$DATA"
      # Loopback only, no password: this server holds test data only.
      "$BIN/initdb" -D "$DATA" -U memory --auth=trust -E UTF8 --locale=C >/dev/null
      printf "port = %s\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\n" "$PORT" >> "$DATA/postgresql.conf"
    fi
    "$BIN/pg_ctl" -D "$DATA" status >/dev/null || "$BIN/pg_ctl" -D "$DATA" -l "$DATA/server.log" -w start >/dev/null
    if [ -z "$("$BIN/psql" "${URL%/*}/postgres" -Atc "select 1 from pg_database where datname='memory_test'")" ]; then
      "$BIN/createdb" -h 127.0.0.1 -p "$PORT" -U memory memory_test
    fi
    echo "TEST_DATABASE_URL=$URL"
    ;;
  stop) "$BIN/pg_ctl" -D "$DATA" -m fast -w stop ;;
  status) "$BIN/pg_ctl" -D "$DATA" status ;;
  *) echo "Usage: $0 start | stop | status" >&2; exit 2 ;;
esac
