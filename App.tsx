import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import NowPlayingBar from './src/components/NowPlayingBar';
import { initLibrary, rescan } from './src/library';
import { closePlayer, usePlaying } from './src/playback';
import { restorePairing } from './src/remote/client';
import { checkForUpdate } from './src/updates';
import { initPrefs, usePrefs } from './src/scenes';
import GlassesScreen from './src/screens/GlassesScreen';
import LibraryScreen from './src/screens/LibraryScreen';
import PlayerScreen from './src/screens/PlayerScreen';
import RemoteScreen from './src/screens/RemoteScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import WebScreen from './src/screens/WebScreen';
import WebViewer from './src/screens/WebViewer';
import { C } from './src/theme';
import { closePage, initWeb, useOpenPage } from './src/web';

export type Tab = 'video' | 'web' | 'pc' | 'glasses' | 'settings';
const TABS: [Tab, string, string][] = [['video', 'Video', '▶︎'], ['web', 'Web', '🌐'], ['glasses', 'Glasses', '◎'], ['pc', 'PC remote', '⌘'], ['settings', 'Settings', '⚙︎']];

export default function App() {
  useEffect(() => {
    void initPrefs();
    void initLibrary();
    void initWeb();
    void restorePairing();
    // Pick up a new update right away instead of on a later restart.
    void checkForUpdate(true);
    // Files copied in from Finder or the Files app appear when the app comes back to the front;
    // an update published meanwhile gets picked up too.
    const sub = AppState.addEventListener('change', st => { if (st === 'active') { void rescan(); void checkForUpdate(true); } });
    return () => sub.remove();
  }, []);

  return (
    <Canvas>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Shell />
      </SafeAreaProvider>
    </Canvas>
  );
}

/**
 * Canvas size: the whole app, players included, sits in a smaller centred area with black
 * around it, so nothing is at the glasses' blurry outer edge. The app lays itself out in that
 * area, so text keeps its size. The safe area is measured inside it.
 */
function Canvas({ children }: { children: React.ReactNode }) {
  const c = usePrefs().canvasScale ?? 1;
  const inset = `${Math.round((1 - c) * 500) / 10}%` as const;
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ position: 'absolute', left: inset, right: inset, top: inset, bottom: inset, overflow: 'hidden', borderRadius: c < 1 ? 14 : 0 }}>
        {children}
      </View>
    </View>
  );
}

function Shell() {
  const [tab, setTab] = useState<Tab>('video');
  const playing = usePlaying();
  const page = useOpenPage();
  const insets = useSafeAreaInsets();
  return (
    <View style={st.root}>
    <SafeAreaView style={st.root} edges={['top']}>
      <View style={{ flex: 1 }}>
        {tab === 'video' && <LibraryScreen />}
        {tab === 'web' && <WebScreen />}
        {tab === 'pc' && <RemoteScreen />}
        {tab === 'glasses' && <GlassesScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </View>

      {/* Floating mini player and tab bar, like the PC app. */}
      <View pointerEvents="box-none" style={[st.float, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <NowPlayingBar onOpenRemote={() => setTab('pc')} hidden={tab === 'pc'} />
        <View style={st.bar}>
          {TABS.map(([k, label, icon]) => {
            const on = tab === k;
            return (
              <Pressable key={k} onPress={() => setTab(k)} style={[st.tab, on && { backgroundColor: C.raised }]}
                accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}>
                <Text style={[st.icon, { color: on ? C.accent : C.dim }]}>{icon}</Text>
                <Text style={[st.tabText, { color: on ? C.text : C.dim }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

    </SafeAreaView>

    {/* The player covers the whole app, tab bar included, while a video plays. */}
    {playing && <PlayerScreen key={playing.id} video={playing} onClose={closePlayer} />}
    {page && !playing && <WebViewer key={page} url={page} onClose={closePage} />}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  float: { position: 'absolute', left: 12, right: 12, bottom: 0, gap: 8 },
  bar: { flexDirection: 'row', backgroundColor: 'rgba(28,28,30,0.97)', borderRadius: 30, padding: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: '#3A3A3C' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 24 },
  icon: { fontSize: 18 },
  tabText: { fontSize: 11, marginTop: 2, fontWeight: '500' },
});
