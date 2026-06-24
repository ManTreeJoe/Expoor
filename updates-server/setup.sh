#!/usr/bin/env bash
# Clone + install the reference self-hosted updates server next to this repo.
# Run from anywhere: ./updates-server/setup.sh
set -euo pipefail

DEST="${1:-../custom-expo-updates-server}"

if [ -d "$DEST" ]; then
  echo "→ $DEST already exists; pulling latest."
  git -C "$DEST" pull --ff-only
else
  echo "→ Cloning custom-expo-updates-server into $DEST"
  git clone https://github.com/expo/custom-expo-updates-server.git "$DEST"
fi

echo "→ Installing deps"
( cd "$DEST/expo-updates-server" && npm install )

cat <<'EOF'

Done. Next:
  1. cd ../custom-expo-updates-server/expo-updates-server
  2. Configure its env (HOSTNAME, PRIVATE_KEY_PATH) — see updates-server/README.md
  3. npm run dev   (or deploy it somewhere with a stable HTTPS URL)
  4. Set EXPO_UPDATES_URL in this app's .env to <that host>/api/manifest
EOF
