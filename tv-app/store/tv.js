/* The store app for TVs: runs before the page (see README.md). It does what the page can't do by itself in an installed app:
   read its own files, close on Back, hold off the screen saver, and say when the internet is gone */
(function () {
  var SITE = '__SITE__';
  // fetch() doesn't read file:// addresses; XMLHttpRequest does in an installed app
  var netFetch = window.fetch.bind(window);
  window.fetch = function (what, opts) {
    var url = new URL(typeof what === 'string' || what instanceof URL ? what : what.url, document.baseURI);
    if (url.protocol !== 'file:') return netFetch(what, opts);
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest(); x.open('GET', url.href); x.responseType = 'arraybuffer';
      x.onload = function () { if (x.response && x.response.byteLength) ok(new Response(x.response, { status: 200 })); else ok(new Response(null, { status: 404 })); };
      x.onerror = function () { ok(new Response(null, { status: 404 })); };
      x.send();
    });
  };

  function screenSaver(on) {
    try { var c = webapis.appcommon, s = c.AppCommonScreenSaverState; c.setScreenSaver(on ? s.SCREEN_SAVER_ON : s.SCREEN_SAVER_OFF, function () {}, function () {}); } catch (e) { /* not on a Samsung TV */ }
  }
  function leave() { screenSaver(true); try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); } }
  function box(id, text) {
    var d = document.getElementById(id); if (d) return d;
    d = document.createElement('div'); d.id = id; d.setAttribute('role', 'alert'); d.textContent = text; document.body.appendChild(d); return d;
  }
  window.__tvApp = { site: SITE, hear: function (m) {
    if (m.gogogo === 'ready') { screenSaver(true); var c = document.getElementById('tvCover'); if (c) c.remove(); }
    else if (m.gogogo === 'awake') screenSaver(!m.on);
    else if (m.gogogo === 'exit') leave();
  } };

  function net(on) { box('tvNet', 'No internet. Check the TV’s Wi-Fi. GoGoGo carries on when it is back.').hidden = on; }
  addEventListener('DOMContentLoaded', function () {
    if (!navigator.onLine) net(false);
    addEventListener('offline', function () { net(false); }); addEventListener('online', function () { net(true); });
    try { // Samsung's own word on it: the browser's can miss a router that has lost its line
      var n = webapis.network; if (!n.isConnectedToGateway()) net(false);
      n.addNetworkStateChangeListener(function (v) { if (v === n.NetworkState.GATEWAY_DISCONNECTED) net(false); else if (v === n.NetworkState.GATEWAY_CONNECTED) net(true); });
    } catch (e) { /* not on a Samsung TV */ }
  });
  // Back must close the app even if the page never got going
  addEventListener('keydown', function (e) { if (e.keyCode === 10009 && !window.__ready) { e.preventDefault(); leave(); } });
})();
