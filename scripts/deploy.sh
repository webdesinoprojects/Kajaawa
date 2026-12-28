#!/usr/bin/env bash
# Puts a new version live on the VPS without building in the folder visitors are served from.
#
#   bash scripts/deploy.sh              deploy the newest commit of the branch checked out in REPO
#   bash scripts/deploy.sh rollback     go back to the version that was live before
#
# REPO is only read (git fetch, .env.local). Each version is built in its own folder in RELEASES
# and tried on a spare port; then the CURRENT link, which pm2 runs from, is pointed at it.
# See README.md, "Updating the live site".
set -euo pipefail

REPO=${REPO:-/var/www/kajaawa}
RELEASES=${RELEASES:-/var/www/kajaawa-releases}
CURRENT=${CURRENT:-/var/www/kajaawa-current}
BACKUP=${BACKUP:-/root/backup-db.sh}
PORT=3120
TRY_PORT=3121
KEEP=3
MIN_FREE_GB=5

PREVIOUS="$RELEASES/previous"
ECOSYSTEM="$RELEASES/ecosystem.config.cjs"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }

# Without the lock (9), which a pm2 started here would otherwise hold for ever.
pm2() { command pm2 "$@" 9>&-; }

point() { ln -sfn "$2" "$1.new" && mv -T "$1.new" "$1"; }

# Up when the database answers and the home page opens; waits up to a minute.
answers() {
  local base="http://127.0.0.1:$1"
  for _ in $(seq 30); do
    if curl -fsS -m 10 -o /dev/null "$base/api/health/" 2>/dev/null && curl -fsS -m 20 -o /dev/null "$base/" 2>/dev/null; then return 0; fi
    sleep 2
  done
  return 1
}

restart() {
  local cwd
  cwd=$(pm2 jlist 2>/dev/null | node -e '
    const out = require("node:fs").readFileSync(0, "utf8");
    const app = JSON.parse(out.slice(out.lastIndexOf("\n[") + 1)).find((a) => a.name === "kajaawa-web");
    console.log(app ? app.pm2_env.pm_cwd : "");')
  # pm2 keeps the folder an app was first started from, so the first time it is added anew.
  if [ -n "$cwd" ] && [ "$cwd" != "$CURRENT" ]; then pm2 delete kajaawa-web kajaawa-worker; fi
  APP_DIR="$CURRENT" pm2 startOrReload "$ECOSYSTEM" --update-env
}

go_live() {
  point "$CURRENT" "$1"
  restart
  answers "$PORT"
}

# Until the switch, a failure only throws the new folder away; the live site is not touched.
release=""
try=""
abandon() {
  if [ -n "$try" ]; then kill "$try" 2>/dev/null || true; fi
  if [ -n "$release" ]; then rm -rf "$release"; fi
  printf '\nSTOPPED before the switch: the live site is still on the old version.\n' >&2
}

deploy() {
  local branch commit free
  [ -f "$REPO/.env.local" ] || die "$REPO/.env.local is missing."
  grep -q '^UPLOADS_DIR=.' "$REPO/.env.local" || die "UPLOADS_DIR is not set in $REPO/.env.local: photos would be saved in a version's folder and deleted with it."
  [ -n "${SKIP_BACKUP:-}" ] || [ -x "$BACKUP" ] || die "No backup script at $BACKUP. Set BACKUP=/path/to/script, or SKIP_BACKUP=1 if you have just made one."
  mkdir -p "$RELEASES"
  free=$(df -BG --output=avail "$RELEASES" | tail -1 | tr -dc 0-9)
  [ "$free" -ge "$MIN_FREE_GB" ] || die "Only $free GB free on the disk; $MIN_FREE_GB GB needed."

  branch=$(git -C "$REPO" symbolic-ref --short HEAD)
  say "Getting the newest $branch"
  git -C "$REPO" fetch origin "$branch"
  commit=$(git -C "$REPO" rev-parse --short FETCH_HEAD)
  git -C "$REPO" log -1 --format='%h %s (%cr)' FETCH_HEAD
  release="$RELEASES/$(date +%Y%m%d-%H%M%S)-$commit"

  trap abandon EXIT
  mkdir "$release"
  git -C "$REPO" archive FETCH_HEAD | tar -x -C "$release"
  ln -s "$REPO/.env.local" "$release/.env.local"
  if [ -f "$REPO/.env" ]; then ln -s "$REPO/.env" "$release/.env"; fi
  cd "$release"

  # Lowest priority: visitors come first on the one CPU.
  local gently="nice -n 19 ionice -c 3"
  unset NODE_ENV
  say "Installing packages"
  $gently npm ci --include=dev --no-audit --no-fund
  if [ -z "${SKIP_BACKUP:-}" ]; then say "Backing up the database"; "$BACKUP"; fi
  say "Updating the database"
  npm run db:deploy
  say "Building"
  $gently npm run build

  say "Trying the new version on port $TRY_PORT"
  NODE_ENV=production node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$TRY_PORT" >"$release/try.log" 2>&1 9>&- &
  try=$!
  if ! answers "$TRY_PORT" || ! kill -0 "$try" 2>/dev/null; then
    tail -30 "$release/try.log"
    die "The new version does not answer."
  fi
  kill "$try"
  wait "$try" 2>/dev/null || true

  say "Switching"
  trap - EXIT
  local before=$REPO
  if [ -L "$CURRENT" ]; then before=$(readlink -f "$CURRENT"); fi
  cp "$release/ecosystem.config.cjs" "$ECOSYSTEM"
  if ! go_live "$release"; then
    say "The new version does not answer after the switch: going back"
    pm2 logs kajaawa-web --lines 30 --nostream || true
    go_live "$before" || die "The old version does not answer either. Look at: pm2 logs kajaawa-web"
    die "Back on the old version ($before). The new one is kept in $release."
  fi
  point "$PREVIOUS" "$before"
  pm2 save
  clean_up
  say "Live: $commit. To go back: bash $CURRENT/scripts/deploy.sh rollback"
}

rollback() {
  [ -L "$PREVIOUS" ] || die "There is no earlier version to go back to."
  local target before
  target=$(readlink -f "$PREVIOUS")
  before=$(readlink -f "$CURRENT")
  [ -d "$target/.next" ] || die "$target has no build."
  say "Going back to $target"
  point "$PREVIOUS" "$before"
  go_live "$target" || die "It does not answer. Look at: pm2 logs kajaawa-web"
  pm2 save
  say "Live: $target. The database was not changed back. Run rollback again to return to $before"
}

# Keeps the newest KEEP versions, and always the live and the previous one.
clean_up() {
  local dir live previous
  live=$(readlink -f "$CURRENT")
  previous=$(readlink -f "$PREVIOUS")
  find "$RELEASES" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +$((KEEP + 1)) | while read -r dir; do
    if [ "$dir" != "$live" ] && [ "$dir" != "$previous" ]; then rm -rf "$dir"; fi
  done
}

main() {
  mkdir -p "$RELEASES"
  exec 9>"$RELEASES/.lock"
  flock -n 9 || die "Another deploy is running."
  case "${1:-}" in
    "") deploy ;;
    rollback) rollback ;;
    *) die "Unknown command: $1" ;;
  esac
}

main "$@"
exit
