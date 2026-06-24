import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  applyOtaUpdate,
  checkForOtaUpdate,
  currentBundleInfo,
  UpdateState,
} from './lib/updates';
import { registerForPushNotifications } from './lib/push';

export default function App() {
  const [updateState, setUpdateState] = useState<UpdateState>('idle');
  const [pushToken, setPushToken] = useState<string | null>(null);
  const bundle = currentBundleInfo();

  // Check the self-hosted OTA server once on launch.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setUpdateState('checking');
      const { state } = await checkForOtaUpdate();
      if (!cancelled) setUpdateState(state);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Expoor</Text>
      <Text style={styles.subtitle}>Self-hosted React Native — no EAS.</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>OTA update</Text>
        <Text style={styles.mono}>status: {updateState}</Text>
        <Text style={styles.mono}>runtime: {bundle.runtimeVersion}</Text>
        <Text style={styles.mono}>updateId: {bundle.updateId}</Text>
        {updateState === 'ready' && (
          <Button title="Restart to apply update" onPress={applyOtaUpdate} />
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Push</Text>
        <Text style={styles.mono}>
          token: {pushToken ? `${pushToken.slice(0, 16)}…` : '—'}
        </Text>
        <Button
          title="Register for push"
          onPress={async () => {
            const reg = await registerForPushNotifications();
            setPushToken(reg?.token ?? null);
          }}
        />
      </View>

      <StatusBar style="auto" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  title: { fontSize: 32, fontWeight: '700' },
  subtitle: { fontSize: 14, color: '#555', marginBottom: 8 },
  card: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderColor: '#e3e3e3',
    borderRadius: 12,
    padding: 16,
    gap: 6,
  },
  cardTitle: { fontSize: 18, fontWeight: '600', marginBottom: 4 },
  mono: { fontFamily: 'Courier', fontSize: 13, color: '#333' },
});
