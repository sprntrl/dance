# GoGoGo for TV app stores

The whole page packed inside an app, because Samsung [generally doesn't accept](https://developer.samsung.com/smarttv/develop/faq/hosted-applications.html) apps that open a website. It is made from the live page's own files, so there is still only one page to look after.

```
cd tv-app/store && npm i && npm run build
```

- `out/app` is the app. Open it in Samsung's tools to sign and upload it. `out/GoGoGo.wgt` is the same, unsigned (about 20 MB).
- `SITE=https://… npm run build` changes the address that the phone opens.
- The build stops with an error if `index.html` changed in a way it doesn't know. Fix `build.js` then.

**How it differs from the page:** one plain script instead of modules, no scripts inside the HTML, fonts and three.js carried along, and no camera or microphone code. `tv.js` closes the app on Back, holds off the screen saver, reads the app's own files and says when the internet is gone. The TV still needs the internet to reach the phone through the room server, which accepts `file://` for this.

**Keep phone and TV compatible.** The phone always has the newest page, but a TV keeps its version until Samsung approves an update. So messages between phone and TV can gain new parts, but the old ones must keep working.

**Before each upload:** raise `version` in `config.xml`, build, and test on a real TV.

**TVs:** built for 2022 and newer (Chromium 85). 2021 models have Chromium 76 and would need changes to the layout.

## What Samsung's store needs

Read on Samsung's pages in December 2026.

| Needed | State |
| --- | --- |
| [Seller account](https://developer.samsung.com/tv-seller-office/guides/membership/becoming-seller-office-member.html): free sign-up, US only. Other countries need a contract with Samsung | Owner |
| Privacy policy at a web address | Owner to approve |
| Test on a real TV, and a signing certificate | Owner's TV and Samsung account |
| [Pictures](https://developer.samsung.com/tv-seller-office/guides/applications/entering-application-information.html): icons, background, 4 screenshots | Made |
| Title, description, tags | Draft in [listing.md](listing.md) |
| [App description file](https://developer.samsung.com/tv/distribute/launch-checklist/application-ui-description) on Samsung's own template | To do after sign-up |
| Captions and Voice Guide, needed for US TVs | The coach's words are on screen. Buttons and the code can be read out. Not tried with Samsung's Voice Guide |
| [Must-haves](https://developer.samsung.com/smarttv/develop/development-checklist/mandatory-features.html): opens within 10 seconds, no-internet message, screen saver off, survives switching apps | Built, tested on a computer only |

Samsung gives no review time or fee on these pages. A [closed beta](https://developer.samsung.com/tv-seller-office/faq/beta-test.html) for 2021 and newer TVs skips Samsung's testing, but its content manager must approve it.

## Other TVs

| TV | Reuse | What it takes |
| --- | --- | --- |
| LG | Most. Also a web app | Its own package and seller account, a [filled-in checklist](https://webostv.developer.lge.com/distribute/app-self-checklist) and a guide for LG's testers. Individuals can register |
| Fire TV | The page in a [web view](https://www.developer.amazon.com/docs/vega/0.22/develop-your-app-with-webview) | Two apps: Android for most Fire TVs, and another for the new Vega ones |
| Google TV (Sony, TCL, Hisense and others) | The page in a web view | An Android app with a [TV banner](https://developer.android.com/docs/quality-guidelines/tv-app-quality). New personal accounts must first test with [12 people for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465) |
| Vizio | Probably most | Apply through its [partner form](https://vizio.com/content-partners) |
| Roku | None | Roku doesn't run web pages as apps, so it would be a new app |
