import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { DropGrid, Grip, GRIP_H, GRIP_W, useSideDrag } from '../components/SideDrag';
import SidePicker from '../components/SidePicker';
import { Chip, Round, Stepper } from '../components/ui';
import { setStatusHidden } from '../overlay';
import { CANVAS, onRightEdge, positionName, Prefs, scaledFrame, setPrefs, SIDE, usePrefs } from '../scenes';
import { C } from '../theme';
import { addSite, hostOf, removeSite, setPageScale, setWebOrientation, usePageScale, useSites, useWebOrientation } from '../web';
import { EXIT_FULLSCREEN_JS, FULLSCREEN_JS } from '../webFullscreen';

// Toolbar height: one row in landscape, two rows in portrait where the screen is narrow.
const BAR_LANDSCAPE = 52;
const BAR_PORTRAIT = 100;
// Gap from the screen edges in Side View, the same as for videos.
const EDGE_X = 0.05;
const EDGE_Y = 0.07;

// Addresses this browser opens itself. Anything else (nflx://, spotify:, the App Store) would open
// another app, so it's stopped instead.
const WEB_ADDRESS = /^(https?|about|data|blob):/i;

const onLeftEdge = (pos: Prefs['sidePosition']) => pos === 'topLeft' || pos === 'left' || pos === 'bottomLeft';

/**
 * Side View for a video the page put in full screen: the small window is 16:9 like the video, so
 * the video fills all of it instead of sitting inside a page-shaped window. The page is laid out
 * at a 16:9 size (w x h) and scaled down into the window at x, y.
 */
function sideVideoFrame(W: number, H: number, p: Pick<Prefs, 'sidePosition' | 'sideScale'>) {
  const w = Math.min(W, (H * 16) / 9), h = (w * 9) / 16;
  let boxH = p.sideScale * H, boxW = (boxH * 16) / 9;
  const maxW = W * (1 - 2 * EDGE_X);
  if (boxW > maxW) { boxW = maxW; boxH = (boxW * 9) / 16; }
  const pos = p.sidePosition, ex = EDGE_X * W, ey = EDGE_Y * H;
  const x = onLeftEdge(pos) ? ex : onRightEdge(pos) ? W - ex - boxW : (W - boxW) / 2;
  const y = pos.startsWith('top') ? ey : pos.startsWith('bottom') ? H - ey - boxH : (H - boxH) / 2;
  return { w, h, x, y, scale: boxW / w };
}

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
  const [clean, setClean] = useState(false); // over a full-screen video, only the eye button shows
  const savedSite = sites.find(s => s.url === nav.url);
  const saved = !!savedSite;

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
  // The eye button also hides the time, Wi-Fi and battery row, but only while the video is full screen.
  useEffect(() => { setStatusHidden(pageFull && clean); }, [pageFull, clean]);
  useEffect(() => () => setStatusHidden(false), []);
  const toggleClean = () => { setClean(c => !c); setPanel(false); };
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
  // Tap to save the page; tap again to take it off the saved sites.
  const save = () => {
    const name = nav.title || hostOf(nav.url);
    if (savedSite) {
      removeSite(savedSite.id);
      flash(`Removed ${savedSite.title || name} from saved sites`);
    } else {
      addSite(nav.url, nav.title);
      flash(`Saved ${name}`);
    }
  };
  const turn = () => setWebOrientation(orientation === 'portrait' ? 'landscape' : 'portrait');

  // Everything stays in this browser, never in the site's own app. A page that tries to open its
  // app is stopped. A tapped link to another site could also open that site's app (iOS universal
  // links), so the browser loads that link itself instead, which iOS never hands to an app.
  const onRequest = (req: ShouldStartLoadRequest) => {
    if (!WEB_ADDRESS.test(req.url)) {
      if (req.isTopFrame) flash('Stayed in the browser instead of opening an app');
      return false;
    }
    if (Platform.OS === 'ios' && req.isTopFrame && req.navigationType === 'click' && hostOf(req.url) !== hostOf(nav.url)) {
      web.current?.injectJavaScript(`window.location.assign(${JSON.stringify(req.url)}); true;`);
      return false;
    }
    return true;
  };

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
  // A full-screen video in Side View gets a video-shaped window; otherwise the page keeps the
  // shape of the page area and is scaled by the page size.
  const f = !size.w ? null
    : pageFull && side ? sideVideoFrame(area.w, area.h, prefs)
      : { ...scaledFrame(area.w, area.h, { ...prefs, screenScale: pageScale }), w: area.w, h: area.h };
  // The small window's size on screen, and dragging it by its tab to another spot.
  const boxW = f ? f.w * f.scale : 0, boxH = f ? f.h * f.scale : 0;
  const sideDrag = useSideDrag(
    () => (f ? { cx: f.x + boxW / 2, cy: f.y + boxH / 2, W: area.w, H: area.h } : null),
    prefs.sidePosition, `${side}-${prefs.sidePosition}-${prefs.sideScale}-${pageFull}`,
  );
  const panelOnLeft = side && onRightEdge(prefs.sidePosition);
  // While a video is in full screen its few buttons sit away from the Side View window.
  const picTop = side && prefs.sidePosition.startsWith('top');
  const picLeft = side && onLeftEdge(prefs.sidePosition);
  const controlsAt = [picTop ? { bottom: insets.bottom + 8 } : { top: insets.top + 6 }, picLeft ? { right: insets.right + 10 } : { left: insets.left + 10 }];
  // The panel leaves room for those buttons so they stay reachable.
  const panelSpan = pageFull ? (picTop ? { top: insets.top + 10, bottom: insets.bottom + 48 } : { top: insets.top + 44, bottom: 10 }) : { top: top + 6, bottom: 10 };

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
        // Follows the finger while the small window is dragged.
        <Animated.View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top, width: area.w, height: area.h, transform: sideDrag.drag.getTranslateTransform() }}>
        <View style={[{
          position: 'absolute', left: 0, top: 0, width: f.w, height: f.h, transformOrigin: 'top left',
          transform: [{ translateX: f.x }, { translateY: f.y }, { scale: f.scale }],
        }, side && st.sideFrame]}>
          <WebView<{}> ref={web} source={source} style={{ flex: 1, backgroundColor: '#000' }}
            onNavigationStateChange={(n: WebViewNavigation) => setNav({ url: n.url, title: n.title, canGoBack: n.canGoBack, canGoForward: n.canGoForward, loading: n.loading })}
            allowsBackForwardNavigationGestures allowsInlineMediaPlayback setSupportMultipleWindows={false}
            // Some sign-in pages refuse browsers that don't say they're Safari.
            applicationNameForUserAgent="Version/18.0 Mobile/15E148 Safari/604.1"
            automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
            // Every address passes here, so none is handed to another app; onRequest decides instead.
            originWhitelist={['*']} onShouldStartLoadWithRequest={onRequest}
            injectedJavaScriptBeforeContentLoaded={FULLSCREEN_JS}
            onMessage={e => { try { const m = JSON.parse(e.nativeEvent.data); if (m?.type === 'fullscreen') { setPageFull(!!m.on); setPanel(false); } } catch { /* not ours */ } }}
            onLoadStart={() => setPageFull(false)} />
        </View>
        {side && !(pageFull && clean) && (
          <Grip handlers={sideDrag.handlers} style={{ left: f.x + boxW / 2 - GRIP_W / 2, top: Math.max(0, f.y - GRIP_H / 2) }} />
        )}
        </Animated.View>
      )}
      <DropGrid target={sideDrag.target} style={{ top, bottom: 'auto', height: area.h }} />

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
        // Anchored on the right, the row runs the other way so the eye stays in the corner.
        <View style={[st.fullControls, ...controlsAt, picLeft && { flexDirection: 'row-reverse' }]}>
          <EyeButton crossed={clean} onPress={toggleClean} />
          {!clean && (
            <>
              <Pill label="✕ Exit full screen" onPress={exitFullscreen} />
              <Pill label="Side View" on={side} onPress={toggleSide} />
              <Pill label="Screen" on={panel} onPress={() => setPanel(p => !p)} />
            </>
          )}
        </View>
      ) : (
        <Pressable onPress={() => setBar(true)} accessibilityLabel="Show toolbar" style={[st.handle, { top: insets.top + 6, left: insets.left + 10 }]}>
          <Text style={{ color: C.text, fontSize: 11, fontWeight: '600' }}>⌄ Menu</Text>
        </Pressable>
      )}

      {panel && !(pageFull && clean) && (
        <View style={portrait
          ? [st.panel, { left: 12, right: 12, bottom: insets.bottom + (pageFull && picTop ? 48 : 10), maxHeight: '60%' }]
          : [st.panel, panelSpan, { width: '40%' }, panelOnLeft ? { left: insets.left + 12 } : { right: insets.right + 12 }]}>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
            <Stepper label="Page size" value={pageScale} display={`${Math.round(pageScale * 100)}%`} step={0.05} min={0.5} max={1}
              onChange={v => { setPageScale(v); setPrefs({ sideView: false }); }} />
            <Text style={st.panelTitle}>Side View</Text>
            <Text style={st.panelNote}>Tap where you want the page, or drag the small window by its tab. Main puts it back in the centre.</Text>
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
          <Text style={{ color: C.onAccent, fontSize: 12, fontWeight: '700' }}>⌨︎ Hide keyboard</Text>
        </Pressable>
      )}

      {notice && <View pointerEvents="none" style={[st.notice, { top: pageFull && !picTop ? insets.top + 48 : top + 12 }]}><Text style={{ color: C.text, fontSize: 12 }}>{notice}</Text></View>}
    </View>
  );
}

/** A small button for the few controls shown over a full-screen video. */
function Pill({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label.replace(/^✕ /, '')} accessibilityState={{ selected: !!on }}
      style={[st.pill, on && { backgroundColor: C.accent }]}>
      <Text style={{ color: on ? C.onAccent : C.text, fontSize: 11, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/**
 * The eye over a full-screen video: open, everything shows; crossed out, only this button shows,
 * so nothing but the video is in view.
 */
function EyeButton({ crossed, onPress }: { crossed: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button"
      accessibilityLabel={crossed ? 'Show time, battery and buttons' : 'Hide time, battery and buttons'}
      style={[st.eyeBtn, crossed && { opacity: 0.75 }]}>
      <View style={st.eye}><View style={st.pupil} /></View>
      {crossed && <View style={st.slash} />}
    </Pressable>
  );
}

const st = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000', zIndex: 100, elevation: 100 },
  sideFrame: { borderRadius: 10, overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, right: 0, justifyContent: 'center', gap: 6, backgroundColor: '#111' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: C.text, fontSize: 13, fontWeight: '700' },
  sub: { color: C.dim, fontSize: 9, marginTop: 1 },
  handle: { position: 'absolute', backgroundColor: 'rgba(44,44,46,0.9)', borderRadius: 14, paddingHorizontal: 12, height: 28, justifyContent: 'center' },
  fullControls: { position: 'absolute', flexDirection: 'row', gap: 8 },
  pill: { backgroundColor: 'rgba(44,44,46,0.9)', borderRadius: 14, paddingHorizontal: 12, height: 28, justifyContent: 'center' },
  eyeBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(44,44,46,0.9)', alignItems: 'center', justifyContent: 'center' },
  eye: { width: 18, height: 11, borderRadius: 9, borderWidth: 1.8, borderColor: C.text, alignItems: 'center', justifyContent: 'center' },
  pupil: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.text },
  slash: { position: 'absolute', width: 4, height: 22, borderRadius: 2, backgroundColor: C.text, borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgb(44,44,46)', transform: [{ rotate: '45deg' }] },
  panel: { position: 'absolute', backgroundColor: 'rgba(28,28,30,0.97)', borderRadius: 18, padding: 14 },
  panelTitle: { color: C.text, fontSize: 15, fontWeight: '700', marginTop: 6 },
  panelNote: { color: C.dim, fontSize: 11, marginTop: -4 },
  keyboardBtn: { position: 'absolute', backgroundColor: C.accent, borderRadius: 18, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  notice: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(28,28,30,0.92)', padding: 10, borderRadius: 12 },
});
