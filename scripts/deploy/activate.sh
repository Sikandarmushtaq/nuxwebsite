#!/usr/bin/env bash
# Activate a shipped release of the PRODUCTION nuxcall.com frontend:
# unpack -> swap the `current` symlink -> zero-downtime PM2 reload of the
# standalone server -> health-check -> roll back on failure. CI calls this after
# uploading the artifact. The prod box NEVER builds or installs anything.
set -euo pipefail

SHA="${1:?usage: activate.sh <git-sha>}"
APP="/opt/nuxcall-prod"
PM2_APP="nuxcall-frontend"
HEALTH="http://127.0.0.1:3000/"
KEEP=5

# ---- WRONG-SERVER GUARD ------------------------------------------------------
# This is the PRODUCTION nuxcall frontend pipeline. It must ONLY ever deploy to
# Frontend-A (147.182.231.230). The box is stamped with a marker that must say
# "prod"; if it's missing or says anything else (e.g. the reskin box, which is
# stamped "reskin"), we refuse — so a misconfigured host secret can never push
# the prod build onto the wrong server, and the reskin build can never land here.
EXPECT_TARGET="prod"
MARKER="$APP/.deploy-target"
if [ ! -f "$MARKER" ] || [ "$(cat "$MARKER" 2>/dev/null)" != "$EXPECT_TARGET" ]; then
  echo "[deploy] ABORT: $MARKER is not '$EXPECT_TARGET' — refusing to deploy the PROD frontend build to a non-prod server."
  exit 2
fi
# -----------------------------------------------------------------------------

REL="$APP/releases/$SHA"
mkdir -p "$REL" "$APP/shared"

echo "[deploy] unpacking $SHA -> $REL"
tar xzf "/tmp/nuxcall-prod-$SHA.tgz" -C "$REL"

install -m 644 /tmp/ecosystem.config.js "$APP/shared/ecosystem.config.js"

# Remember the current release for rollback, then atomically swap.
PREV=""
[ -L "$APP/current" ] && PREV="$(readlink "$APP/current" || true)"
ln -sfn "$REL" "$APP/current"
echo "[deploy] current -> $REL (prev: ${PREV:-none})"

reload_pm2() {
  # Zero-downtime rolling reload once the app runs the standalone server.
  # First migration (still on `next start`) starts it fresh from the ecosystem.
  if pm2 describe "$PM2_APP" 2>/dev/null | grep -q "server.js"; then
    pm2 reload "$PM2_APP" --update-env
  else
    pm2 delete "$PM2_APP" 2>/dev/null || true
    pm2 start "$APP/shared/ecosystem.config.js" --update-env
  fi
  pm2 save >/dev/null 2>&1 || true
}

reload_pm2
sleep 6

if curl -fsS --max-time 10 "$HEALTH" >/dev/null 2>&1; then
  echo "[deploy] healthcheck OK — $SHA is live"
  ls -1dt "$APP"/releases/*/ 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -rf
  rm -f "/tmp/nuxcall-prod-$SHA.tgz"
  exit 0
fi

echo "[deploy] HEALTHCHECK FAILED — rolling back"
if [ -n "$PREV" ] && [ -d "$PREV" ]; then
  ln -sfn "$PREV" "$APP/current"
  reload_pm2
  sleep 5
  if curl -fsS --max-time 10 "$HEALTH" >/dev/null 2>&1; then
    echo "[deploy] rolled back to $PREV"
  else
    echo "[deploy] ROLLBACK ALSO UNHEALTHY — investigate"
  fi
fi
rm -f "/tmp/nuxcall-prod-$SHA.tgz"
exit 1
