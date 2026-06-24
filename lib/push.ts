import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * Minimal native push-registration flow.
 *
 * NOTE: This is intentionally a *scaffold*. It registers with the OS and
 * obtains the **native device token** (APNs token on iOS, FCM token on
 * Android) — the raw token you feed into your own APNs/FCM sender. We do NOT
 * use Expo's hosted push service (expo.dev/push), because the whole point of
 * this project is to talk to APNs/FCM directly with no paid middleman.
 *
 * Wire-up still TODO for a real app:
 *   - POST the returned token to your backend, keyed by user/device.
 *   - Handle token rotation (`addPushTokenListener`).
 *   - Decide foreground presentation per-notification.
 */

// Show alerts even when the app is foregrounded (tweak to taste).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PushRegistration = {
  /** Native token: APNs hex token (iOS) or FCM registration token (Android). */
  token: string;
  type: 'ios' | 'android';
};

export async function registerForPushNotifications(): Promise<PushRegistration | null> {
  if (!Device.isDevice) {
    console.warn('[push] Push notifications require a physical device.');
    return null;
  }

  // Android needs at least one channel before notifications display.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') {
    console.warn('[push] Permission not granted; aborting registration.');
    return null;
  }

  // `getDevicePushTokenAsync` returns the *native* token (APNs / FCM) — not an
  // ExpoPushToken — which is exactly what our self-hosted senders need.
  const devicePushToken = await Notifications.getDevicePushTokenAsync();

  return {
    token: String(devicePushToken.data),
    type: Platform.OS === 'ios' ? 'ios' : 'android',
  };
}

/** The APNs/FCM app identifier, surfaced for debugging the sender scripts. */
export function pushAppId() {
  return {
    iosBundleId: Constants.expoConfig?.ios?.bundleIdentifier ?? null,
    androidPackage: Constants.expoConfig?.android?.package ?? null,
  };
}
