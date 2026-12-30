# GoGoGo on a Samsung TV

A small app that puts a GoGoGo button on the TV and opens the live page full screen. Because it opens the live page, changes to the page show up without reinstalling. It needs a 2020 or newer Samsung TV.

The app itself only closes on Back, holds off the screen saver while someone is dancing, and says so when there is no internet. The page talks to it through `appSays` in `index.html`.

## Put it on your own TV (free)

You need a computer on the same Wi-Fi as the TV, and a free Samsung account.

1. **TV:** open **Apps**, then **App Settings**, and enter `12345`. Turn **Developer mode** on, type the computer's IP address, and restart the TV.
2. **Computer:** install VS Code, then the **Tizen TV** extension from publisher `samsungtvsdk`. If it asks for packages, install the latest **TV Extensions** and **Samsung Certificate Extension**.
3. Open this folder in VS Code. Under **Actions**, choose **Connect Device** and add the TV's IP address.
4. Choose **Create Certificate**, then **Create Samsung Certificate**. Tick your TV and sign in to Samsung. Keep a backup of the certificate: updates need the same one.
5. Choose **Run Project**. GoGoGo opens on the TV and appears in **Apps**. If the TV offers **Add to Home** for it, choose that.

**It may not stay.** Samsung [says](https://developer.samsung.com/smarttv/develop/faq/application-testing.html) test apps are removed when the TV is switched off. Some people report that theirs stay, so check yours. Only the store version is sure to stay.

`package.sh` makes an unsigned `GoGoGo.wgt` for other install tools, which must sign it.

## Samsung's app store

What Samsung's pages said in December 2026:

- Anyone with a Samsung account can [register as a seller](https://developer.samsung.com/tv-seller-office/guides/membership/becoming-seller-office-member.html) and publish **in the US only**. Other countries need a signed partner contract. The pages list no fee.
- **This app can't go in as it is.** Samsung [generally doesn't accept](https://developer.samsung.com/smarttv/develop/faq/hosted-applications.html) apps that open a web page. The store version must carry the page and its libraries inside it. Its scripts must also move out of `index.html` if a content security policy is set, because Samsung rejects `unsafe-inline`. The room server must then accept the app's origin.
- It needs a privacy policy address, [icons at 1920×1080 and 512×423, and at least four 1920×1080 screenshots](https://developer.samsung.com/smarttv/design/app-icons-and-screenshots.html). Samsung tests it before release.
