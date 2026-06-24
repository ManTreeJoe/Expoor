import * as Updates from 'expo-updates';

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'up-to-date'
  | 'disabled'
  | 'error';

/**
 * Manually check the self-hosted updates server for a new OTA bundle, download
 * it if present, and return what happened. Call `Updates.reloadAsync()` after a
 * `'ready'` result to apply it (or just wait for next cold start).
 *
 * In development (`__DEV__` / Expo Go) `expo-updates` is inert, so this short
 * circuits to `'disabled'` instead of throwing.
 */
export async function checkForOtaUpdate(): Promise<{
  state: UpdateState;
  error?: unknown;
}> {
  if (!Updates.isEnabled || __DEV__) {
    return { state: 'disabled' };
  }

  try {
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) {
      return { state: 'up-to-date' };
    }

    await Updates.fetchUpdateAsync();
    return { state: 'ready' };
  } catch (error) {
    return { state: 'error', error };
  }
}

/** Apply a downloaded update by restarting into the new JS bundle. */
export async function applyOtaUpdate(): Promise<void> {
  await Updates.reloadAsync();
}

/** Human-readable description of the currently-running bundle, for debug UI. */
export function currentBundleInfo() {
  return {
    runtimeVersion: Updates.runtimeVersion,
    channel: Updates.channel,
    updateId: Updates.updateId ?? 'embedded',
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
    createdAt: Updates.createdAt?.toISOString() ?? null,
  };
}
