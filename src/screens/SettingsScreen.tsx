import Constants from 'expo-constants';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { Group, Header, ListRow, Section, T } from '../components/ui';
import { disconnect, useRemote } from '../remote/client';
import { usePrefs } from '../scenes';
import { checkForUpdate, fallbackReason, restartIntoUpdate, runningCode, updateDetail, UpdateStatus, useUpdateStatus } from '../updates';
import { BOTTOM } from '../theme';

/** App info, the library, and the optional link to the PC app. */
export default function SettingsScreen() {
  const version = Constants.expoConfig?.version ?? '?';
  const r = useRemote();
  const prefs = usePrefs();
  const update = useUpdateStatus();
  const fallback = fallbackReason();
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: BOTTOM }}>
      <Header title="Settings" />

      <Section title="Library" />
      <Group>
        <ListRow glyph="★" label="Your own scenes" value={String(prefs.custom.length)} />
        <ListRow glyph="📁" label="Add files from a computer" value="Finder / Files app" />
      </Group>

      <Section title="PC app (optional)" />
      <Group>
        <ListRow glyph="🖥" label={r.pcName ?? r.pairing?.host ?? 'Not paired'} value={r.status === 'connected' ? 'Connected' : r.status === 'off' ? '' : r.status === 'error' ? "Can't reach it" : 'Connecting…'} />
        {r.pairing && <ListRow glyph="⏏︎" label="Forget this PC" onPress={() => disconnect(true)} />}
      </Group>
      <T dim style={{ fontSize: 12, marginTop: 6, marginLeft: 4, lineHeight: 18 }}>
        Only needed to control videos playing on your PC. Open My VR Glasses on the PC, go to Phone, then scan its QR code from the PC remote tab. Both must be on the same Wi-Fi.
      </T>

      <Section title="Only with the PC app" />
      <Group>
        {['Brightness, lens tint and the glasses speaker', 'Anchor and Follow (head tracking)', 'Screen distance and IPD'].map(t => (
          <View key={t} style={{ padding: 14 }}><T dim>{t}</T></View>
        ))}
      </Group>
      <T dim style={{ fontSize: 12, marginTop: 6, marginLeft: 4, lineHeight: 18 }}>
        VITURE's SDK has no iPhone version, so an iPhone app can't send settings to the Luma Ultra. On the iPhone, use the glasses' buttons for these.
      </T>

      <Section title="About" />
      <Group>
        <ListRow label="My VR Glasses" value={version} />
        <ListRow label="Running" value={runningCode()} />
        <ListRow glyph="⟳" label={update === 'ready' ? 'Restart to finish updating' : 'Check for updates'} value={STATUS[update]}
          disabled={update === 'checking' || update === 'downloading' || update === 'off'}
          onPress={() => (update === 'ready' ? restartIntoUpdate() : checkForUpdate())} />
      </Group>
      <T dim style={{ fontSize: 12, marginTop: 6, marginLeft: 4, lineHeight: 18 }}>
        The app looks for updates when it opens and installs them straight away. If one is found while a video or page is open, it finishes the next time the app opens.
      </T>
      {update === 'error' && <T style={{ fontSize: 12, marginTop: 6, marginLeft: 4, color: '#FF6B6B' }}>Couldn't check for updates: {updateDetail()}</T>}
      {fallback && <T style={{ fontSize: 12, marginTop: 6, marginLeft: 4, color: '#FF6B6B' }}>The last update didn't start, so the app is using its built-in code. Reason: {fallback}</T>}
    </ScrollView>
  );
}

const STATUS: Record<UpdateStatus, string> = {
  idle: '', checking: 'Checking…', downloading: 'Downloading…', ready: 'Downloaded',
  current: 'Up to date', error: "Couldn't check", off: 'Off in this build',
};
