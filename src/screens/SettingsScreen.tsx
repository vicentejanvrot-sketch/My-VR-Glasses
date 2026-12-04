import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, Section, T } from '../components/ui';
import { C } from '../theme';

/** Glasses set-up help and app info. Glasses control (3D switch, brightness, anchor) comes in a later phase. */
export default function SettingsScreen() {
  const version = Constants.expoConfig?.version ?? '?';
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Section title="Watching with your glasses" />
      <Card>
        <Step n={1} text="Plug the glasses into the iPhone's USB-C port (or use an adapter on Lightning phones). The phone's screen is mirrored to the glasses." />
        <Step n={2} text="Open a video from Library. The player turns sideways and fills the screen." />
        <Step n={3} text="For 3D (side-by-side) videos, switch the glasses to 3D mode with their own button. Each eye then sees its half." />
        <Step n={4} text="If the glasses stay in 2D, tap “2D view” in the player so you see one clean picture instead of two side by side." />
      </Card>

      <Section title="Controlling your PC" />
      <Card>
        <T dim style={{ lineHeight: 21 }}>
          Open My VR Glasses on the PC, go to Phone remote, then scan its QR code from the PC remote tab here. Both devices must be on the same Wi-Fi.
          You can also open the address it shows in Safari for a quick remote without the app.
        </T>
      </Card>

      <Section title="Coming later" />
      <Card>
        {['Switch the glasses between 2D and 3D from the app', 'Brightness and dimming', 'Anchor, follow and wide screen modes', 'Scenes that also set the glasses'].map(t => (
          <T key={t} dim style={{ marginVertical: 3 }}>•  {t}</T>
        ))}
        <T dim style={{ fontSize: 12, marginTop: 8 }}>These need the glasses' private control protocol and will be tested on your own glasses first.</T>
      </Card>

      <Section title="About" />
      <Card>
        <T>My VR Glasses {version}</T>
        <T dim style={{ fontSize: 12, marginTop: 4 }}>
          Update channel: {Updates.channel || 'development'}{Updates.updateId ? `  ·  update ${Updates.updateId.slice(0, 8)}` : ''}
        </T>
      </Card>
    </ScrollView>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginVertical: 6 }}>
      <Text style={{ color: C.accent, fontWeight: '700', width: 18 }}>{n}</Text>
      <T style={{ flex: 1, lineHeight: 21 }}>{text}</T>
    </View>
  );
}
