#!/bin/bash
# Full, consistent SQLite backup from the running backend container.
# The file contains exchange API keys — keep it private.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
umask 077
mkdir -p backups
OUT="backups/yantage_$(date +%Y%m%d_%H%M%S).db"
trap 'docker compose exec -T backend rm -f /tmp/yantage_backup.db' EXIT
docker compose exec -T backend python -c "
import sqlite3
src, dst = sqlite3.connect('/data/sql_app.db'), sqlite3.connect('/tmp/yantage_backup.db')
src.backup(dst)
dst.close()"
docker compose cp backend:/tmp/yantage_backup.db "$OUT"
chmod 600 "$OUT"
echo "✅ $OUT"
