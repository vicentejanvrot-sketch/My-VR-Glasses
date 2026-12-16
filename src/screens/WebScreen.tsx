import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Btn, Group, Header, Section, Segmented, Stepper, s as ui, T } from '../components/ui';
import { usePrefs, positionName } from '../scenes';
import { BOTTOM, C } from '../theme';
import { hostOf, openPage, removeSite, setPageScale, setWebOrientation, Site, toUrl, usePageScale, useSites, useWebOrientation } from '../web';

/**
 * Web apps inside My VR Glasses. iOS doesn't let one app shrink or move another app's picture,
 * so web apps open here instead, where Side View and screen size work like they do for videos.
 */
export default function WebScreen() {
  const sites = useSites();
  const prefs = usePrefs();
  const orientation = useWebOrientation();
  const pageScale = usePageScale();
  const [text, setText] = useState('');

  const go = () => {
    const url = toUrl(text);
    if (url) { openPage(url); setText(''); }
  };

  function remove(site: Site) {
    Alert.alert(`Remove “${site.title}”?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeSite(site.id) },
    ]);
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: BOTTOM }}>
      <Header title="Web" />
      <View style={st.bar}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={go} placeholder="Search or type a web address"
          placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} keyboardType="web-search" returnKeyType="go"
          clearButtonMode="while-editing" style={st.input} />
        <Btn label="Go" on onPress={go} disabled={!text.trim()} />
      </View>

      <Section title="Pages open in" />
      <Segmented labels={['Portrait (easier to type)', 'Landscape (wider)']} value={orientation === 'portrait' ? 0 : 1}
        onChange={i => setWebOrientation(i === 0 ? 'portrait' : 'landscape')} />
      <Group>
        <Stepper label="Page size" value={pageScale} display={`${Math.round(pageScale * 100)}%`} step={0.05} min={0.5} max={1}
          onChange={setPageScale} />
      </Group>
      <T dim style={{ fontSize: 12, marginTop: 8, lineHeight: 17 }}>
        You can also switch while a page is open. Pages follow Side View
        {prefs.sideView ? ` (now ${positionName(prefs.sidePosition).toLowerCase()})` : ''}. Sign-ins are kept for next time.
      </T>

      <Section title="Saved sites" />
      {sites.length > 0 ? (
        <Group>
          {sites.map(site => (
            <Pressable key={site.id} onPress={() => openPage(site.url)} onLongPress={() => remove(site)}
              style={({ pressed }) => [ui.listRow, pressed && { backgroundColor: C.raised }]}>
              <Text style={ui.listGlyph}>🌐</Text>
              <Text style={ui.listLabel} numberOfLines={1}>{site.title}</Text>
              <Text style={ui.listValue} numberOfLines={1}>{hostOf(site.url)}</Text>
              <Text style={ui.chevron}>›</Text>
            </Pressable>
          ))}
        </Group>
      ) : (
        <T dim style={{ marginTop: 10 }}>No saved sites yet.</T>
      )}
      <T dim style={{ fontSize: 12, marginTop: 6, marginLeft: 4, lineHeight: 17 }}>
        Touch and hold a site to remove it. To add one, open it and tap ☆ Save at the top.
      </T>

      <Section title="What works here" />
      <Group>
        {[
          'Web apps and websites, like Travel One, Gmail on the web and news or feed sites.',
          'Not the apps installed on your iPhone, like Apple Mail: iOS only lets each app draw itself.',
          'If a site refuses to sign you in here, tell me which one.',
        ].map(t => <View key={t} style={{ padding: 14 }}><T dim style={{ lineHeight: 20 }}>{t}</T></View>)}
      </Group>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 10 },
  input: { flex: 1, backgroundColor: C.card, borderRadius: 12, color: C.text, paddingHorizontal: 14, height: 44, fontSize: 16 },
});
