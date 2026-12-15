import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewNavigation } from 'react-native-webview';
import SidePicker from '../components/SidePicker';
import { Chip, Round, Stepper } from '../components/ui';
import { onRightEdge, positionName, scaledFrame, setPrefs, SIDE, usePrefs } from '../scenes';
import { C } from '../theme';
import { addSite, hostOf, useSites } from '../web';

const BAR = 52; // height of the toolbar strip at the top

/**
 * A web page shown sideways on the glasses, like the video player. The page is laid out at full
 * size and then scaled, so in Side View it keeps its normal layout and just gets smaller.
 * It shares the screen size and Side View settings with videos.
 */
export default function WebViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const side = prefs.sideView;
  const sites = useSites();
  // WebView<{}>: with no type argument its props come out empty under React 19's types.
  const web = useRef<WebView<{}>>(null);
  const source = useMemo(() => ({ uri: url }), [url]);
  const [nav, setNav] = useState({ url, title: '', canGoBack: false, canGoForward: false, loading: true });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [bar, setBar] = useState(true);
  const [panel, setPanel] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const saved = sites.some(s => s.url === nav.url);

  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    return () => { void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP); };
  }, []);

  // Android back button: close the panel, then go back a page, then close the browser.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (panel) setPanel(false);
      else if (nav.canGoBack) web.current?.goBack();
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [panel, nav.canGoBack]);

  function flash(t: string) { setNotice(t); setTimeout(() => setNotice(n => (n === t ? null : n)), 3000); }

  const toggleSide = () => {
    setPrefs({ sideView: !side });
    flash(side ? 'Main view' : `Side View, ${positionName(prefs.sidePosition).toLowerCase()}`);
  };
  const save = () => {
    if (saved) return;
    addSite(nav.url, nav.title);
    flash(`Saved ${nav.title || hostOf(nav.url)}`);
  };

  // The page sits below the toolbar while it shows, so the toolbar never covers it.
  const top = bar ? BAR : 0;
  const area = { w: size.w, h: Math.max(0, size.h - top) };
  const f = size.w ? scaledFrame(area.w, area.h, prefs) : null;
  const panelOnLeft = side && onRightEdge(prefs.sidePosition);

  return (
    <View style={st.root} onLayout={e => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <StatusBar hidden />
      {f && (
        <View style={[{
          position: 'absolute', left: 0, top, width: area.w, height: area.h, transformOrigin: 'top left',
          transform: [{ translateX: f.x }, { translateY: f.y }, { scale: f.scale }],
        }, side && st.sideFrame]}>
          <WebView<{}> ref={web} source={source} style={{ flex: 1, backgroundColor: '#000' }}
            onNavigationStateChange={(n: WebViewNavigation) => setNav({ url: n.url, title: n.title, canGoBack: n.canGoBack, canGoForward: n.canGoForward, loading: n.loading })}
            allowsBackForwardNavigationGestures allowsInlineMediaPlayback setSupportMultipleWindows={false}
            // Some sign-in pages refuse browsers that don't say they're Safari.
            applicationNameForUserAgent="Version/18.0 Mobile/15E148 Safari/604.1"
            automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" />
        </View>
      )}

      {bar ? (
        <View style={[st.bar, { paddingLeft: insets.left + 10, paddingRight: insets.right + 10 }]}>
          <Round glyph="✕" size={36} onPress={onClose} label="Close" />
          <Round glyph="‹" size={36} onPress={() => web.current?.goBack()} disabled={!nav.canGoBack} label="Back" />
          <Round glyph="›" size={36} onPress={() => web.current?.goForward()} disabled={!nav.canGoForward} label="Forward" />
          <Round glyph={nav.loading ? '…' : '↻'} size={36} onPress={() => web.current?.reload()} label="Reload" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.title} numberOfLines={1}>{nav.title || hostOf(nav.url)}</Text>
            <Text style={st.sub} numberOfLines={1}>{hostOf(nav.url)}{side ? ` · Side View, ${positionName(prefs.sidePosition).toLowerCase()}` : ''}</Text>
          </View>
          <Chip label={saved ? '★ Saved' : '☆ Save'} on={saved} onPress={save} />
          <Chip label="Side View" on={side} onPress={toggleSide} />
          <Chip label="Screen" on={panel} onPress={() => setPanel(p => !p)} />
          <Round glyph="⌃" size={36} onPress={() => { setBar(false); setPanel(false); }} label="Hide toolbar" />
        </View>
      ) : (
        <Pressable onPress={() => setBar(true)} accessibilityLabel="Show toolbar" style={[st.handle, { left: insets.left + 10 }]}>
          <Text style={{ color: C.text, fontSize: 13, fontWeight: '600' }}>⌄ Menu</Text>
        </Pressable>
      )}

      {panel && (
        <View style={[st.panel, { top: top + 6 }, panelOnLeft ? { left: insets.left + 12 } : { right: insets.right + 12 }]}>
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            <Stepper label="Screen size" value={prefs.screenScale} display={`${Math.round(prefs.screenScale * 100)}%`} step={0.05} min={0.5} max={1}
              onChange={v => setPrefs({ screenScale: v, sideView: false })} />
            <Text style={st.panelTitle}>Side View</Text>
            <Text style={st.panelNote}>Tap where you want the page. Main puts it back in the centre.</Text>
            <SidePicker value={prefs.sidePosition} on={side}
              onPick={k => setPrefs({ sideView: true, sidePosition: k })} onMain={() => setPrefs({ sideView: false })} />
            <Stepper label="Side View size" value={prefs.sideScale} display={`${Math.round(prefs.sideScale * 100)}%`} step={SIDE.step} min={SIDE.min} max={SIDE.max}
              onChange={v => setPrefs({ sideScale: v, sideView: true })} />
          </ScrollView>
        </View>
      )}

      {notice && <View pointerEvents="none" style={st.notice}><Text style={{ color: C.text }}>{notice}</Text></View>}
    </View>
  );
}

const st = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000', zIndex: 100, elevation: 100 },
  sideFrame: { borderRadius: 10, overflow: 'hidden' },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, height: BAR, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#111' },
  title: { color: C.text, fontSize: 15, fontWeight: '700' },
  sub: { color: C.dim, fontSize: 11, marginTop: 1 },
  handle: { position: 'absolute', top: 6, backgroundColor: 'rgba(44,44,46,0.9)', borderRadius: 14, paddingHorizontal: 12, height: 28, justifyContent: 'center' },
  panel: { position: 'absolute', bottom: 10, width: '40%', backgroundColor: 'rgba(28,28,30,0.97)', borderRadius: 18, padding: 14 },
  panelTitle: { color: C.text, fontSize: 17, fontWeight: '700', marginTop: 6 },
  panelNote: { color: C.dim, fontSize: 13, marginTop: -4 },
  notice: { position: 'absolute', top: 70, alignSelf: 'center', backgroundColor: 'rgba(28,28,30,0.92)', padding: 10, borderRadius: 12 },
});
