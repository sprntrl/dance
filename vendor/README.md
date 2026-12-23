# vendor

`three-0.186.1-old-browsers.js` is three.js 0.186.1 (MIT licence, plus OrbitControls and GLTFLoader) rewritten for browsers from about 2020, such as the ones in 2022 Samsung TVs (Chromium 85). Only browsers without import maps load it; every other browser gets three.js from jsDelivr through the import map in `index.html`.

When you change the three.js version in `index.html`, rebuild this file, rename it, and update `OLD_THREE` in `index.html`:

```
npm i three@0.186.1 esbuild
npx esbuild vendor/three-entry.js --bundle --minify --format=esm --target=chrome80 --legal-comments=eof --outfile=vendor/three-0.186.1-old-browsers.js
```
