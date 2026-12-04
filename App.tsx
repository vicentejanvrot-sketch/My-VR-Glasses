import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { initLibrary, rescan } from './src/library';
import { restorePairing } from './src/remote/client';
import LibraryScreen from './src/screens/LibraryScreen';
import RemoteScreen from './src/screens/RemoteScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { C } from './src/theme';

type Tab = 'library' | 'remote' | 'settings';
const TABS: [Tab, string, string][] = [['library', 'Library', '▶'], ['remote', 'PC remote', '🖥'], ['settings', 'Glasses', '🕶']];
const TITLES: Record<Tab, string> = { library: 'Library', remote: 'PC remote', settings: 'Glasses & settings' };

export default function App() {
  const [tab, setTab] = useState<Tab>('library');

  useEffect(() => {
    void initLibrary();
    void restorePairing();
    // Files copied in from Finder or the Files app appear when the app comes back to the front.
    const sub = AppState.addEventListener('change', st => { if (st === 'active') void rescan(); });
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={st.root} edges={['top']}>
        <Text style={st.title}>{TITLES[tab]}</Text>
        <View style={{ flex: 1 }}>
          {tab === 'library' && <LibraryScreen />}
          {tab === 'remote' && <RemoteScreen />}
          {tab === 'settings' && <SettingsScreen />}
        </View>
        <SafeAreaView edges={['bottom']} style={st.bar}>
          {TABS.map(([k, label, icon]) => (
            <Pressable key={k} onPress={() => setTab(k)} style={st.tab} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}>
              <Text style={[st.icon, tab === k && { opacity: 1 }]}>{icon}</Text>
              <Text style={[st.tabText, tab === k && { color: C.accent }]}>{label}</Text>
            </Pressable>
          ))}
        </SafeAreaView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  title: { color: C.text, fontSize: 30, fontWeight: '700', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 6 },
  bar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#0f121a' },
  tab: { flex: 1, alignItems: 'center', paddingTop: 8, paddingBottom: 4 },
  icon: { fontSize: 20, opacity: 0.6 },
  tabText: { color: C.dim, fontSize: 11, marginTop: 2 },
});
