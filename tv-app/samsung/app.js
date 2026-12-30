/* GoGoGo on a Samsung TV: a Home Screen button that opens the live page, so the app is always up to date.
   The page runs in a frame. This shell does what only an installed app can: close on Back, and hold off the screen saver.
   The page tells it { gogogo: 'ready' }, { gogogo: 'exit' } and { gogogo: 'awake', on: true|false } (see appSays in index.html) */
var PAGE = 'https://gogogo-rooms.paisleymedia-9b4.workers.dev/';
var page = document.getElementById('page'), cover = document.getElementById('cover'), say = document.getElementById('say'), again = document.getElementById('again');
var giveUp = null, isOpen = false;

function open() {
  isOpen = false; clearTimeout(giveUp); cover.hidden = false; again.hidden = true; say.textContent = 'Opening your studio…';
  page.src = PAGE + '?t=' + Date.now(); // skip an old copy kept by the TV
  giveUp = setTimeout(trouble, 30000);
}
function trouble() {
  if (isOpen) return;
  // if the site itself answers, show it: the page puts its own error on the screen
  fetch(PAGE, { mode: 'no-cors', cache: 'no-store' }).then(shown, function () {
    say.textContent = 'GoGoGo can’t reach the internet. Check the TV’s Wi-Fi, then press OK.'; again.hidden = false; again.focus();
  });
}
function shown() { isOpen = true; clearTimeout(giveUp); cover.hidden = true; page.focus(); }
function screenSaver(on) {
  try { var c = webapis.appcommon, s = c.AppCommonScreenSaverState; c.setScreenSaver(on ? s.SCREEN_SAVER_ON : s.SCREEN_SAVER_OFF, function () {}, function () {}); } catch (e) { /* not on a TV */ }
}
function leave() { screenSaver(true); try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); } }

addEventListener('message', function (e) {
  if (e.source !== page.contentWindow || e.origin !== new URL(PAGE).origin || !e.data) return;
  if (e.data.gogogo === 'ready') { screenSaver(true); shown(); }
  else if (e.data.gogogo === 'awake') screenSaver(!e.data.on);
  else if (e.data.gogogo === 'exit') leave();
});
// keys land here only while the cover is up, or if the TV left the focus outside the page: then pass them in
addEventListener('keydown', function (e) {
  if (!isOpen) { if (e.keyCode === 10009) { e.preventDefault(); leave(); } return; }
  e.preventDefault(); page.contentWindow.postMessage({ gogogo: 'key', key: e.key, keyCode: e.keyCode }, new URL(PAGE).origin); page.focus();
});
addEventListener('offline', function () { if (!isOpen) trouble(); });
document.addEventListener('visibilitychange', function () { if (!document.hidden && isOpen) page.focus(); });
again.onclick = open;
open();
