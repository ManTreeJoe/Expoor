#!/usr/bin/env node
/**
 * send-test-push.js — fire ONE test push straight at APNs and/or FCM.
 * No Expo push service involved; this talks to Apple/Google directly.
 *
 *   npm run push:test -- ios       # APNs only
 *   npm run push:test -- android   # FCM only
 *   npm run push:test              # whichever device tokens are configured
 *
 * Reads everything from env (.env). Keys are referenced by PATH and never
 * printed or committed. Requires Node 18+ (global fetch, node:crypto).
 */
const crypto = require('node:crypto');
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

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

// ─── APNs (HTTP/2 via apns2-style JWT) ───────────────────────────────────────
async function sendApns() {
  const { APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY_PATH, APNS_BUNDLE_ID } =
    process.env;
  const token = process.env.APNS_DEVICE_TOKEN;
  const apnsEnv = process.env.APNS_ENV || 'development';

  if (!token) {
    console.log('[apns] APNS_DEVICE_TOKEN not set — skipping.');
    return;
  }
  for (const [k, v] of Object.entries({
    APNS_KEY_ID,
    APNS_TEAM_ID,
    APNS_KEY_PATH,
    APNS_BUNDLE_ID,
  })) {
    if (!v) throw new Error(`[apns] missing ${k}`);
  }

  const key = fs.readFileSync(path.resolve(APNS_KEY_PATH), 'utf8');
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: APNS_KEY_ID }));
  const claims = base64url(
    JSON.stringify({ iss: APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) })
  );
  const signer = crypto.createSign('SHA256');
  signer.update(`${header}.${claims}`);
  const signature = signer.sign({ key, dsaEncoding: 'ieee-p1363' });
  const jwt = `${header}.${claims}.${base64url(signature)}`;

  const host =
    apnsEnv === 'production'
      ? 'https://api.push.apple.com'
      : 'https://api.sandbox.push.apple.com';

  const res = await fetch(`${host}/3/device/${token}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${jwt}`,
      'apns-topic': APNS_BUNDLE_ID,
      'apns-push-type': 'alert',
      'apns-priority': '10',
    },
    body: JSON.stringify({
      aps: {
        alert: { title: 'Expoor', body: 'Direct APNs test push 👋' },
        sound: 'default',
      },
    }),
  });

  console.log(`[apns] ${res.status} ${res.statusText}`);
  const text = await res.text();
  if (text) console.log(`[apns] ${text}`);
}

// ─── FCM (HTTP v1, service-account OAuth2) ───────────────────────────────────
async function fcmAccessToken(svc) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({
      iss: svc.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  const jwt = `${header}.${claims}.${base64url(signer.sign(svc.private_key))}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!res.ok) throw new Error(`[fcm] token exchange failed: ${res.status}`);
  return (await res.json()).access_token;
}

async function sendFcm() {
  const token = process.env.FCM_DEVICE_TOKEN;
  const svcPath = process.env.FCM_SERVICE_ACCOUNT_PATH;
  if (!token) {
    console.log('[fcm] FCM_DEVICE_TOKEN not set — skipping.');
    return;
  }
  if (!svcPath || !fs.existsSync(path.resolve(svcPath))) {
    throw new Error('[fcm] FCM_SERVICE_ACCOUNT_PATH missing or not found');
  }

  const svc = JSON.parse(fs.readFileSync(path.resolve(svcPath), 'utf8'));
  const projectId = process.env.FCM_PROJECT_ID || svc.project_id;
  const accessToken = await fcmAccessToken(svc);

  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: 'Expoor', body: 'Direct FCM test push 👋' },
        },
      }),
    }
  );
  console.log(`[fcm] ${res.status} ${res.statusText}`);
  const text = await res.text();
  if (text) console.log(`[fcm] ${text}`);
}

async function main() {
  loadDotEnv();
  const target = process.argv[2]; // 'ios' | 'android' | undefined
  try {
    if (!target || target === 'ios') await sendApns();
    if (!target || target === 'android') await sendFcm();
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}

main();
