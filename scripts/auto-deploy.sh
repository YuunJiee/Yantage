#!/bin/bash
# Pull-based auto deploy: run from cron on the NAS. When origin/main has new
# commits, back up the DB and run update.sh. Nothing reaches into the NAS.
#
#   crontab -e
#   */5 * * * * /path/to/Yantage/scripts/auto-deploy.sh >> /path/to/Yantage/auto-deploy.log 2>&1
set -euo pipefail

# cron starts with a minimal PATH; Synology/QNAP keep docker in /usr/local/bin
export PATH="/usr/local/bin:/usr/bin:/bin:${PATH:-}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_ROOT"

KEEP_BACKUPS=20
log() { echo "[$(date '+%F %T')] $*"; }

# One run at a time; a run that finds the lock held just exits.
exec 9>"$PROJECT_ROOT/.auto-deploy.lock"
flock -n 9 || exit 0

# update.sh builds in the background; don't start a second build on top of it.
if pgrep -f "docker compose build" >/dev/null; then
    exit 0
fi

BRANCH=$(git rev-parse --abbrev-ref HEAD)
if [ "$BRANCH" != "main" ]; then
    log "skip: checkout is on '$BRANCH', not main"
    exit 0
fi

git fetch -q origin main
LOCAL=$(git rev-parse HEAD)
REMOTE=$(git rev-parse origin/main)
[ "$LOCAL" = "$REMOTE" ] && exit 0

# Local commits or edits on the NAS would make the pull merge or fail: leave it to a human.
if ! git merge-base --is-ancestor "$LOCAL" "$REMOTE"; then
    log "skip: local main has diverged from origin/main — fix by hand"
    exit 1
fi
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    log "skip: uncommitted changes in the NAS checkout — fix by hand"
    exit 1
fi

log "deploying ${LOCAL:0:7} → ${REMOTE:0:7}"
# No deploy without a backup: migrations run at container start.
"$SCRIPT_DIR/backup.sh"
ls -1t backups/yantage_*.db 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --
"$SCRIPT_DIR/update.sh"
log "update started; build progress in update.log"
