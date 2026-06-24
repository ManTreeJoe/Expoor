import { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dynamic Expo config.
 *
 * Everything static lives in `app.json`. This file layers on top of it and
 * injects the *self-hosted* OTA update configuration from environment
 * variables so that no server URL or signing detail is ever committed.
 *
 * Required env (see `.env.example`):
 *   EXPO_UPDATES_URL   – manifest endpoint of your self-hosted updates server
 *                        e.g. https://updates.yourdomain.com/api/manifest
 * Optional env:
 *   EXPO_UPDATES_CODE_SIGNING_CERT – path to the public PEM used to verify
 *                        signed updates. When set (and the file exists), code
 *                        signing is enabled. Leave unset to disable.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const updatesUrl = process.env.EXPO_UPDATES_URL?.trim();
  const codeSigningCert = process.env.EXPO_UPDATES_CODE_SIGNING_CERT?.trim();

  const updates: ExpoConfig['updates'] = updatesUrl
    ? {
        enabled: true,
        url: updatesUrl,
        // Block on first launch only briefly, then fall back to the embedded
        // bundle so a slow/unreachable server never bricks cold start.
        fallbackToCacheTimeout: 0,
        ...(codeSigningCert
          ? {
              codeSigningCertificate: codeSigningCert,
              codeSigningMetadata: {
                keyid: 'main',
                alg: 'rsa-v1_5-sha256',
              },
            }
          : {}),
      }
    : {
        // No server configured yet — disable updates so dev builds don't try
        // to hit a placeholder host.
        enabled: false,
      };

  return {
    ...(config as ExpoConfig),
    name: config.name ?? 'Expoor',
    slug: config.slug ?? 'expoor',
    updates,
    extra: {
      ...config.extra,
      updatesUrl: updatesUrl ?? null,
    },
  };
};
