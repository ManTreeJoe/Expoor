# Expoor

A solo-developer React Native setup that keeps everything good about Expo —
the libraries, the `prebuild` workflow, Metro — while replacing Expo's **paid**
cloud layer (EAS Build / Submit / Update) with **free, self-hosted**
equivalents. iOS-first, Android supported.

The only unavoidable cost is the **Apple Developer Program ($99/yr)** for iOS
device installs and App Store distribution. Everything else here is free.

> **macOS is required for iOS builds. There is no workaround.** Android builds
> work on any OS with Android Studio / the Android SDK.

---

## What this replaces in Expo

| Expo / EAS feature (paid)     | This repo's free replacement                          |
| ----------------------------- | ----------------------------------------------------- |
| EAS Build (iOS)               | Xcode + Fastlane `build_local` / `beta`, run locally  |
| EAS Build (Android)           | Gradle + Fastlane (`android build_local`), run locally |
| EAS Submit                    | Fastlane `upload_to_testflight` (App Store Connect API)|
| EAS Update (OTA)              | `expo-updates` → self-hosted custom-expo-updates-server|
| Expo Push Service             | APNs (.p8) and FCM (HTTP v1) called **directly**       |
| EAS credentials management    | Fastlane `match` + a private certs git repo            |
| Expo Application Services CI  | Local builds (optionally GitHub Actions later)         |

Kept from Expo (all free): the SDK libraries, config plugins, `expo prebuild`,
Metro, `expo-status-bar`, etc.

---

## Prerequisites

| Tool                     | Notes                                                      |
| ------------------------ | ---------------------------------------------------------- |
| Node                     | v20+ (this repo developed on v22). `nvm` recommended.      |
| Xcode                    | Latest from the Mac App Store. iOS Simulator + CLI tools.  |
| CocoaPods               | `gem install cocoapods` (or via the bundled `Gemfile`).    |
| Android Studio           | SDK + an emulator (or a USB device).                       |
| Ruby + Bundler           | For Fastlane. `gem install bundler`.                       |
| Apple Developer account  | $99/yr — required for any iOS device/TestFlight/App Store. |

---

## First run

```bash
git clone <this-repo> && cd Expoor
npm install
cp .env.example .env      # fill in as you go; defaults are fine for first launch
```

The native `ios/` and `android/` directories are **committed** (we own our
prebuild output). If you change native config (`app.json`, plugins, SDK
versions), regenerate them with:

```bash
npm run prebuild:clean    # expo prebuild --clean
```

### iOS (simulator)

```bash
npm run run:ios           # expo run:ios — builds & launches on the Simulator
```

This runs `pod install` the first time (creating `ios/Expoor.xcworkspace`),
compiles, and boots the app. No EAS, no cloud.

### Android (emulator/device)

```bash
npm run run:android       # expo run:android
```

> First-launch acceptance: `npm run run:ios` should reach a running app on a
> simulator with **zero manual fixups**.

---

## iOS signing (one-time bootstrap)

We use Fastlane **`match`**, which stores your certificates and provisioning
profiles — encrypted — in a **dedicated private git repo** (NOT this one). Every
machine then fetches them with one command.

### 0. Create the private certs repo first

Create an empty **private** repo, e.g. `github.com/you/expoor-certificates`.
`match` will not work without it.

### 1. Configure env

Fill these in `.env` (see `.env.example`):

```
IOS_BUNDLE_ID=com.expoor.app
APPLE_ID=you@example.com
APPLE_DEVELOPER_TEAM_ID=ABCDE12345
APP_STORE_CONNECT_TEAM_ID=1234567
MATCH_GIT_URL=https://github.com/you/expoor-certificates.git
MATCH_PASSWORD=a-strong-passphrase
# Recommended auth (no 2FA prompts) — App Store Connect API key:
APP_STORE_CONNECT_KEY_ID=XXXXXXXXXX
APP_STORE_CONNECT_ISSUER_ID=xxxxxxxx-...-xxxxxxxxxxxx
APP_STORE_CONNECT_KEY_P8=<full contents of AuthKey_XXXX.p8>
```

Get the App Store Connect API key from App Store Connect → Users and Access →
Integrations → keys. Download the `.p8` **once** and paste its contents.

### 2. Install Fastlane

```bash
bundle install            # uses the Gemfile (fastlane + cocoapods)
```

### 3. Bootstrap the certs (creates them in the private repo)

```bash
bundle exec fastlane ios certs
```

This generates the App Store + development certificates and profiles and pushes
them, encrypted, to your `MATCH_GIT_URL`. Run it **once**. On any *other*
machine afterwards, just fetch them read-only:

```bash
bundle exec fastlane ios sync_certs
```

### Build lanes

```bash
bundle exec fastlane ios build_local   # → ./build/Expoor.ipa  (signed, no upload)
bundle exec fastlane ios beta          # build + upload to TestFlight
```

`build_local` produces a signed `.ipa` given valid signing assets — that's the
acceptance bar.

Android (signing config lives in `android/` Gradle, keystore via env/secret):

```bash
bundle exec fastlane android build_local      # → release APK
bundle exec fastlane android bundle_release   # → release AAB for Play Console
```

---

## Self-hosted OTA updates

OTA = ship JS/asset changes to installed apps without a store round-trip, using
`expo-updates` pointed at **your own** server instead of EAS Update.

### Server: custom-expo-updates-server

The reference server (Expo, MIT) lives **outside** this repo. Clone + install it:

```bash
./updates-server/setup.sh        # clones github.com/expo/custom-expo-updates-server
```

Configure and run it per [`updates-server/README.md`](updates-server/README.md),
then host it anywhere with a stable HTTPS URL (a cheap VPS, Fly.io, Render, your
own box — all have free/near-free tiers).

### App: point it at your server (env-driven)

`app.config.ts` reads `EXPO_UPDATES_URL` and injects it into `expo.updates.url`
at build time. **The URL is never hardcoded.** In `.env`:

```
EXPO_UPDATES_URL=https://updates.yourdomain.com/api/manifest
```

On launch the app checks the server, downloads any newer bundle, and (here) lets
you tap **Restart to apply** — see `lib/updates.ts` and `App.tsx`.

### Publishing an update

```bash
npm run publish-update
```

This runs `expo export` and stages the bundle under
`UPDATES_OUTPUT_DIR/<runtimeVersion>/<timestamp>/` (or syncs to S3 if
`UPDATES_S3_BUCKET` is set) — the layout custom-expo-updates-server serves from.

### Code signing (recommended)

Generate a keypair once, give the **public** cert to the app
(`EXPO_UPDATES_CODE_SIGNING_CERT`) and the **private** key to the server only.
Steps in [`updates-server/README.md`](updates-server/README.md). Keys are
gitignored.

### ⚠️ The native-vs-OTA boundary (read this)

**OTA updates ship JS and assets ONLY.** Anything that touches native code
requires a **fresh build submitted to the store / TestFlight**:

- Adding/removing/upgrading a native module or config plugin
- New permissions, entitlements, URL schemes, app icons/splash
- Bumping the Expo SDK or React Native version
- Anything that changes `runtimeVersion`

The `runtimeVersion` (policy: `appVersion`) is the guardrail: the server only
serves an OTA bundle to apps whose runtime matches. Bump the native version →
new runtime → those installs must update via the store, not OTA.

---

## Push notifications (scaffold)

This wires the **native registration flow** and gives you **direct** senders —
no Expo push service. It's deliberately a scaffold: it gets you the device token
and a working test send; persisting tokens to a backend is left to you.

- App side: `lib/push.ts` requests permission and returns the **native** token
  (APNs token on iOS, FCM token on Android) via
  `Notifications.getDevicePushTokenAsync()`. The "Register for push" button in
  `App.tsx` exercises it.
- The iOS push entitlement (`aps-environment`) is generated into
  `ios/Expoor/Expoor.entitlements` by the `expo-notifications` config plugin.

### iOS — APNs key (.p8)

1. Apple Developer → Certificates, IDs & Profiles → Keys → **+** → enable
   **Apple Push Notifications service (APNs)**. Download the `.p8` **once**.
2. Note the **Key ID** and your **Team ID**.
3. Put the file somewhere gitignored (e.g. `secrets/AuthKey_APNS.p8`) and set in
   `.env`: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_KEY_PATH`, `APNS_BUNDLE_ID`,
   `APNS_ENV` (`development` for debug builds, `production` for TestFlight/App
   Store). **Never commit the key.**

### Android — FCM

1. Create a Firebase project, add an Android app with package `com.expoor.app`.
2. Download `google-services.json`. **Don't commit it** — provide it via a
   secret / env at build time (it's gitignored). Place it at
   `android/app/google-services.json` locally.
3. Create a **service account** (Firebase → Project settings → Service
   accounts → generate key). Save the JSON to a gitignored path and set
   `FCM_SERVICE_ACCOUNT_PATH` + `FCM_PROJECT_ID` in `.env`.

### Send a test push

Get a device token (run the app on a real device, tap "Register for push", read
it from the logs), set `APNS_DEVICE_TOKEN` / `FCM_DEVICE_TOKEN` in `.env`, then:

```bash
npm run push:test -- ios       # → APNs directly
npm run push:test -- android   # → FCM HTTP v1 directly
npm run push:test              # both, whichever tokens are set
```

See `scripts/send-test-push.js` — it mints the APNs ES256 JWT and the FCM
service-account OAuth token itself, no SDKs.

---

## Project layout

```
App.tsx                 Demo screen: OTA status + push registration
app.json                Static Expo config (identity, icons, plugins)
app.config.ts           Layers env-driven OTA config on top of app.json
lib/updates.ts          expo-updates helpers (check / fetch / apply)
lib/push.ts             Native push registration (APNs/FCM device token)
ios/  android/          Committed prebuild output (we own it)
fastlane/               Appfile, Matchfile, Fastfile (build/sign/ship lanes)
Gemfile                 Pins fastlane + cocoapods
scripts/publish-update.js   Build + stage an OTA bundle for the server
scripts/send-test-push.js   Direct APNs/FCM test sender
updates-server/         How to clone/configure custom-expo-updates-server
.env.example            Every knob; copy to .env (gitignored)
```

---

## Secrets policy

Nothing secret is committed. All keys, tokens, and URLs come from `.env`
(gitignored) or your CI's secret store. The `.gitignore` blocks `.env`, `*.p8`,
`*.p12`, keystores, `google-services.json`, `GoogleService-Info.plist`, and
private signing keys. `match` keeps iOS certs encrypted in a separate private
repo. Keep it that way.

---

## Notes / gotchas

- **macOS required for iOS builds** — no workaround. Android is cross-platform.
- **GitHub Actions macOS runners burn free minutes ~10× faster.** Keep iOS
  builds local unless automation is genuinely worth it; the Fastlane lanes work
  the same locally or in CI.
- **`match` needs a dedicated private git repo** — create it *before*
  `fastlane ios certs`.
- **Never commit keys or the update URL.** Env vars / secrets only.
- **OTA ≠ native.** Re-read the boundary section before assuming an update will
  reach users without a store build.
- The committed `ios/`/`android/` dirs were generated by `expo prebuild`. If you
  ever see drift, `npm run prebuild:clean` regenerates them from `app.json` +
  `app.config.ts`.
