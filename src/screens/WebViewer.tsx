import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewNavigation } from 'react-native-webview';
import SidePicker from '../components/SidePicker';
import { Chip, Round, Stepper } from '../components/ui';
import { CANVAS, onRightEdge, positionName, scaledFrame, setPrefs, SIDE, usePrefs } from '../scenes';
import { C } from '../theme';
import { addSite, hostOf, setPageScale, setWebOrientation, usePageScale, useSites, useWebOrientation } from '../web';
import { EXIT_FULLSCREEN_JS, FULLSCREEN_JS } from '../webFullscreen';

// Toolbar height: one row in landscape, two rows in portrait where the screen is narrow.
const BAR_LANDSCAPE = 52;
const BAR_PORTRAIT = 100;

/**
 * A web page on the glasses, in portrait or landscape (the user's choice). The page is laid out
 * at full size and then scaled, so in Side View it keeps its normal layout and just gets smaller.
 * It shares Side View with videos but has its own page size.
 */
export default function WebViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const side = prefs.sideView;
  const sites = useSites();
  const orientation = useWebOrientation();
  const pageScale = usePageScale();
  // WebView<{}>: with no type argument its props come out empty under React 19's types.
  const web = useRef<WebView<{}>>(null);
  const source = useMemo(() => ({ uri: url }), [url]);
  const [nav, setNav] = useState({ url, title: '', canGoBack: false, canGoForward: false, loading: true });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [toolbar, setBar] = useState(true);
  const [panel, setPanel] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [keyboard, setKeyboard] = useState(0); // keyboard height while it shows
  const [pageFull, setPageFull] = useState(false); // the page has something in full screen
  const saved = sites.some(s => s.url === nav.url);

  // Track the keyboard so the page can sit above it and the Hide keyboard button can show.
  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(show, e => setKeyboard(e.endCoordinates.height));
    const b = Keyboard.addListener(hide, () => setKeyboard(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  // The keyboard belongs to the page's text box, so blur that box to put the keyboard away.
  const hideKeyboard = () => {
    web.current?.injectJavaScript('if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); true;');
    Keyboard.dismiss();
  };

  // A video in full screen turns the view sideways; leaving full screen goes back to the chosen way.
  useEffect(() => {
    const portraitNow = orientation === 'portrait' && !pageFull;
    void ScreenOrientation.lockAsync(portraitNow ? ScreenOrientation.OrientationLock.PORTRAIT_UP : ScreenOrientation.OrientationLock.LANDSCAPE);
  }, [orientation, pageFull]);
  const exitFullscreen = () => web.current?.injectJavaScript(EXIT_FULLSCREEN_JS);
  useEffect(() => () => { void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP); }, []);

  // Android back button: close the panel, then go back a page, then close the browser.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pageFull) exitFullscreen();
      else if (panel) setPanel(false);
      else if (nav.canGoBack) web.current?.goBack();
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [panel, nav.canGoBack, pageFull]);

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
  const turn = () => setWebOrientation(orientation === 'portrait' ? 'landscape' : 'portrait');

  // Lay out by the real screen shape, which follows the lock a moment after a switch.
  const portrait = size.h > size.w;
  // The toolbar steps aside while the page has a video in full screen.
  const bar = toolbar && !pageFull;
  const barH = portrait ? BAR_PORTRAIT : BAR_LANDSCAPE;
  // The page sits below the toolbar while it shows, so the toolbar never covers it.
  const top = insets.top + (bar ? barH : 0);
  // While the keyboard shows, the page ends above it, so what you type stays in view.
  const bottom = keyboard > 0 ? keyboard : portrait ? insets.bottom : 0;
  const area = { w: size.w, h: Math.max(0, size.h - top - bottom) };
  const f = size.w ? scaledFrame(area.w, area.h, { ...prefs, screenScale: pageScale }) : null;
  const panelOnLeft = side && onRightEdge(prefs.sidePosition);

  const chips = (
    <>
      <Chip label={saved ? '★ Saved' : '☆ Save'} on={saved} onPress={save} />
      <Chip label="Side View" on={side} onPress={toggleSide} />
      <Chip label="Screen" on={panel} onPress={() => setPanel(p => !p)} />
      <Chip label={orientation === 'portrait' ? '⟲ Landscape' : '⟲ Portrait'} onPress={turn} />
    </>
  );
  const navRow = (
    <>
      <Round glyph="✕" size={36} onPress={onClose} label="Close" />
      <Round glyph="‹" size={36} onPress={() => web.current?.goBack()} disabled={!nav.canGoBack} label="Back" />
      <Round glyph="›" size={36} onPress={() => web.current?.goForward()} disabled={!nav.canGoForward} label="Forward" />
      <Round glyph={nav.loading ? '…' : '↻'} size={36} onPress={() => web.current?.reload()} label="Reload" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.title} numberOfLines={1}>{nav.title || hostOf(nav.url)}</Text>
        <Text style={st.sub} numberOfLines={1}>{hostOf(nav.url)}{side ? ` · Side View, ${positionName(prefs.sidePosition).toLowerCase()}` : ''}</Text>
      </View>
    </>
  );
  const hide = <Round glyph="⌃" size={36} onPress={() => { setBar(false); setPanel(false); }} label="Hide toolbar" />;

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
            automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
            injectedJavaScriptBeforeContentLoaded={FULLSCREEN_JS}
            onMessage={e => { try { const m = JSON.parse(e.nativeEvent.data); if (m?.type === 'fullscreen') { setPageFull(!!m.on); setPanel(false); } } catch { /* not ours */ } }}
            onLoadStart={() => setPageFull(false)} />
        </View>
      )}

      {bar ? (
        portrait ? (
          <View style={[st.bar, { top: insets.top, height: barH, paddingLeft: insets.left + 10, paddingRight: insets.right + 10 }]}>
            <View style={st.row}>{navRow}{hide}</View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.row}>{chips}</ScrollView>
          </View>
        ) : (
          <View style={[st.bar, st.row, { top: insets.top, height: barH, paddingLeft: insets.left + 10, paddingRight: insets.right + 10 }]}>
            {navRow}{chips}{hide}
          </View>
        )
      ) : pageFull ? (
        <Pressable onPress={exitFullscreen} accessibilityLabel="Exit full screen" style={[st.handle, { top: insets.top + 6, left: insets.left + 10 }]}>
          <Text style={{ color: C.text, fontSize: 13, fontWeight: '600' }}>✕ Exit full screen</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => setBar(true)} accessibilityLabel="Show toolbar" style={[st.handle, { top: insets.top + 6, left: insets.left + 10 }]}>
          <Text style={{ color: C.text, fontSize: 13, fontWeight: '600' }}>⌄ Menu</Text>
        </Pressable>
      )}

      {panel && (
        <View style={portrait
          ? [st.panel, { left: 12, right: 12, bottom: insets.bottom + 10, maxHeight: '60%' }]
          : [st.panel, { top: top + 6, bottom: 10, width: '40%' }, panelOnLeft ? { left: insets.left + 12 } : { right: insets.right + 12 }]}>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
            <Stepper label="Page size" value={pageScale} display={`${Math.round(pageScale * 100)}%`} step={0.05} min={0.5} max={1}
              onChange={v => { setPageScale(v); setPrefs({ sideView: false }); }} />
            <Text style={st.panelTitle}>Side View</Text>
            <Text style={st.panelNote}>Tap where you want the page. Main puts it back in the centre.</Text>
            <SidePicker value={prefs.sidePosition} on={side}
              onPick={k => setPrefs({ sideView: true, sidePosition: k })} onMain={() => setPrefs({ sideView: false })} />
            <Stepper label="Side View size" value={prefs.sideScale} display={`${Math.round(prefs.sideScale * 100)}%`} step={SIDE.step} min={SIDE.min} max={SIDE.max}
              onChange={v => setPrefs({ sideScale: v, sideView: true })} />
            <Stepper label="Canvas size (whole app)" value={prefs.canvasScale} display={`${Math.round(prefs.canvasScale * 100)}%`} step={CANVAS.step} min={CANVAS.min} max={CANVAS.max}
              onChange={v => setPrefs({ canvasScale: v })} />
          </ScrollView>
        </View>
      )}

      {keyboard > 0 && (
        <Pressable onPress={hideKeyboard} accessibilityLabel="Hide keyboard" style={[st.keyboardBtn, { bottom: keyboard + 8, right: insets.right + 12 }]}>
          <Text style={{ color: C.onAccent, fontSize: 14, fontWeight: '700' }}>⌨︎ Hide keyboard</Text>
        </Pressable>
      )}

      {notice && <View pointerEvents="none" style={[st.notice, { top: top + 12 }]}><Text style={{ color: C.text }}>{notice}</Text></View>}
    </View>
  );
}

const st = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000', zIndex: 100, elevation: 100 },
  sideFrame: { borderRadius: 10, overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, right: 0, justifyContent: 'center', gap: 6, backgroundColor: '#111' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: C.text, fontSize: 15, fontWeight: '700' },
  sub: { color: C.dim, fontSize: 11, marginTop: 1 },
  handle: { position: 'absolute', backgroundColor: 'rgba(44,44,46,0.9)', borderRadius: 14, paddingHorizontal: 12, height: 28, justifyContent: 'center' },
  panel: { position: 'absolute', backgroundColor: 'rgba(28,28,30,0.97)', borderRadius: 18, padding: 14 },
  panelTitle: { color: C.text, fontSize: 17, fontWeight: '700', marginTop: 6 },
  panelNote: { color: C.dim, fontSize: 13, marginTop: -4 },
  keyboardBtn: { position: 'absolute', backgroundColor: C.accent, borderRadius: 18, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  notice: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(28,28,30,0.92)', padding: 10, borderRadius: 12 },
});
