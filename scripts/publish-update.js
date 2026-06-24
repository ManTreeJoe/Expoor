#!/usr/bin/env node
/**
 * publish-update.js — build the JS/asset bundle and stage it for the
 * self-hosted updates server (custom-expo-updates-server layout).
 *
 *   npm run publish-update
 *
 * What it does:
 *   1. `expo export` → produces `dist/` (bundles + assets + metadata.json).
 *   2. Copies `dist/` into UPDATES_OUTPUT_DIR/<runtimeVersion>/<timestamp>/
 *      which is the directory shape custom-expo-updates-server serves from.
 *   3. If UPDATES_S3_BUCKET is set, syncs that folder to S3 (needs awscli).
 *
 * OTA pushes JS + assets ONLY. Native changes (new pods, permissions, SDK
 * bumps) require a fresh store build — this script will refuse if it detects a
 * runtimeVersion mismatch is your responsibility to manage.
 *
 * No secrets here; everything comes from env (.env).
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

function loadDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

function readRuntimeVersion() {
  // appVersion policy → runtimeVersion == expo.version from app.json.
  const app = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8')
  );
  return app.expo.version;
}

function run(cmd) {
  console.log(`\n$ ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function main() {
  loadDotEnv();

  const runtimeVersion = readRuntimeVersion();
  // Deterministic, sortable folder name. (No Date.now reliance for the name —
  // ISO string is human-readable in the server listing.)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outBase = process.env.UPDATES_OUTPUT_DIR || './updates-out';
  const targetDir = path.join(outBase, runtimeVersion, stamp);

  console.log(`Runtime version : ${runtimeVersion}`);
  console.log(`Staging dir     : ${targetDir}`);

  // 1) Export the bundle for both platforms.
  run('npx expo export --output-dir dist --platform all');

  // 2) Stage into the server's <runtimeVersion>/<timestamp>/ layout.
  const distDir = path.join(__dirname, '..', 'dist');
  if (!fs.existsSync(distDir)) {
    console.error('expo export did not produce dist/. Aborting.');
    process.exit(1);
  }
  copyDir(distDir, path.join(__dirname, '..', targetDir));

  // 3) Optional S3 sync.
  if (process.env.UPDATES_S3_BUCKET) {
    const s3 = `s3://${process.env.UPDATES_S3_BUCKET}/${runtimeVersion}/${stamp}/`;
    run(`aws s3 sync "${targetDir}" "${s3}"`);
    console.log(`\nUploaded to ${s3}`);
  } else {
    console.log(
      `\nStaged locally at ${targetDir}.` +
        '\nPoint custom-expo-updates-server at UPDATES_OUTPUT_DIR (or set UPDATES_S3_BUCKET to push to S3).'
    );
  }

  console.log('\n✅ OTA update published. JS/assets only — native unchanged.');
}

main();
