/**
 * Full screen for web pages inside the app. iOS's in-app browser has no real element full screen
 * but tells pages it does, so their full-screen buttons broke the layout (My Feeds' video vanished).
 * This script, run in each page before it loads, takes over the standard full-screen calls: the
 * element fills the page, and the page tells the app so it can hide its toolbar.
 */
export const FULLSCREEN_JS = `
(function () {
  if (window.__mvgFullscreen) return;
  window.__mvgFullscreen = true;
  var current = null;
  var saved = [];
  function post(on) {
    try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'fullscreen', on: on })); } catch (e) {}
  }
  function fire(el) {
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (n) {
      document.dispatchEvent(new Event(n));
      if (el) el.dispatchEvent(new Event(n, { bubbles: true }));
    });
  }
  function force(el, css) {
    saved.push([el, el.getAttribute('style')]);
    for (var k in css) el.style.setProperty(k, css[k], 'important');
  }
  function restore() {
    for (var i = saved.length - 1; i >= 0; i--) {
      var el = saved[i][0], s = saved[i][1];
      if (s === null) el.removeAttribute('style'); else el.setAttribute('style', s);
    }
    saved = [];
  }
  function enter(el) {
    if (current) { restore(); current = null; }
    current = el;
    force(el, {
      position: 'fixed', left: '0', top: '0', right: '0', bottom: '0', width: '100vw', height: '100vh',
      'max-width': 'none', 'max-height': 'none', margin: '0', 'z-index': '2147483647',
      background: '#000', transform: 'none', 'border-radius': '0'
    });
    // A parent with a transform, filter or containment would keep the element inside it.
    for (var p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.transform !== 'none' || cs.filter !== 'none' || cs.perspective !== 'none' ||
          (cs.contain && cs.contain !== 'none') || (cs.willChange || '').indexOf('transform') >= 0 ||
          (cs.backdropFilter && cs.backdropFilter !== 'none') || (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none')) {
        force(p, { transform: 'none', filter: 'none', perspective: 'none', contain: 'none', 'will-change': 'auto',
          'backdrop-filter': 'none', '-webkit-backdrop-filter': 'none' });
      }
    }
    force(document.documentElement, { overflow: 'hidden' });
    post(true);
    fire(el);
  }
  function exit() {
    if (!current) return;
    var el = current;
    restore();
    current = null;
    post(false);
    fire(el);
  }
  var request = function () { enter(this); return Promise.resolve(); };
  var leave = function () { exit(); return Promise.resolve(); };
  Element.prototype.requestFullscreen = request;
  Element.prototype.webkitRequestFullscreen = request;
  Element.prototype.webkitRequestFullScreen = request;
  document.exitFullscreen = leave;
  document.webkitExitFullscreen = leave;
  document.webkitCancelFullScreen = leave;
  function getter(name, fn) {
    try { Object.defineProperty(Document.prototype, name, { configurable: true, get: fn }); } catch (e) {}
  }
  getter('fullscreenElement', function () { return current; });
  getter('webkitFullscreenElement', function () { return current; });
  getter('webkitCurrentFullScreenElement', function () { return current; });
  getter('webkitIsFullScreen', function () { return !!current; });
  getter('fullscreenEnabled', function () { return true; });
  getter('webkitFullscreenEnabled', function () { return true; });
  window.__mvgExitFullscreen = exit;
})();
true;
`;

/** Leaves full screen from the app's own button. */
export const EXIT_FULLSCREEN_JS = 'window.__mvgExitFullscreen && window.__mvgExitFullscreen(); true;';
