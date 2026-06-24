# Self-hosted OTA updates server

This app talks to the **custom-expo-updates-server** reference implementation
(MIT, by Expo) instead of EAS Update. We don't vendor it into this repo — it's a
separate service you deploy once. This folder documents the wiring.

## 1. Clone the reference server

```bash
git clone https://github.com/expo/custom-expo-updates-server.git
cd custom-expo-updates-server/expo-updates-server
npm install
```

(`./setup.sh` in this folder does the clone for you.)

## 2. Configure it

The server serves updates from an `updates/<runtimeVersion>/<timestamp>/`
directory tree and exposes:

- `GET /api/manifest` — the manifest endpoint the app polls
- `GET /api/assets`   — individual asset bytes

Set its env (per that repo's README):

```
PRIVATE_KEY_PATH=./code-signing/private-key.pem   # optional, enables signing
HOSTNAME=https://updates.yourdomain.com
```

Then run it (`npm run dev` locally, or deploy to any host that gives you a
stable HTTPS URL — a $5 VPS, Fly.io free tier, Render, your own box, etc.).

## 3. Point the app at it

In this app's `.env`:

```
EXPO_UPDATES_URL=https://updates.yourdomain.com/api/manifest
```

`app.config.ts` injects that into `expo.updates.url` at build time — the URL is
never hardcoded.

## 4. Publish updates into it

From the app repo root:

```bash
npm run publish-update
```

That runs `expo export` and stages the bundle under `UPDATES_OUTPUT_DIR` (or
syncs to S3) in the `<runtimeVersion>/<timestamp>/` shape the server expects.
Copy/sync that output to wherever the server reads its `updates/` directory.

## Code signing (optional but recommended)

```bash
# Generate a keypair once:
npx expo-updates codesigning:generate \
  --key-output-directory code-signing \
  --certificate-output-directory code-signing \
  --certificate-validity-duration-years 10 \
  --certificate-common-name "Expoor"
```

- Give the **public** `certificate.pem` to the app via
  `EXPO_UPDATES_CODE_SIGNING_CERT=./code-signing/certificate.pem`.
- Give the **private** key to the server only. It stays out of git
  (`code-signing/private-key.pem` is gitignored).
