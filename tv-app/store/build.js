/* Makes the store app from the live page's own files, so there is only one page to look after:  npm i && npm run build
   out/app is the app's folder (open it in Samsung's tools to sign it), out/GoGoGo.wgt the same thing unsigned */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), esbuild = require('esbuild');
const ROOT = path.join(__dirname, '../..'), OUT = path.join(__dirname, 'out/app'), NM = path.join(__dirname, 'node_modules');
const SITE = process.env.SITE || 'https://gogogo-rooms.paisleymedia-9b4.workers.dev/'; // the address phones open
const TARGET = 'chrome85'; // 2022 Samsung TVs
const put = (name, text) => { const f = path.join(OUT, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const copy = (from, to, keep = () => true) => fs.cpSync(from, path.join(OUT, to), { recursive: true, filter: f => fs.statSync(f).isDirectory() ? path.basename(f) !== 'source' && path.basename(f) !== 'build' : keep(f) });
const old = code => esbuild.transformSync(code, { target: TARGET, minify: true }).code;

(async () => {
  fs.rmSync(path.join(__dirname, 'out'), { recursive: true, force: true });
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  // every change to the page must find what it expects, so a change there can't quietly break the app
  const swap = (re, to, n = 1) => { const hits = html.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []; if (hits.length !== n) throw new Error(`expected ${n} of ${re}, found ${hits.length}. Update build.js`); html = html.replace(re, to); };

  // the main script and everything it imports become one plain script: installed apps can't load modules from file:// addresses
  const main = html.match(/<script type="module" id="app">([\s\S]*?)<\/script>/)[1];
  await esbuild.build({
    stdin: { contents: main, resolveDir: ROOT, sourcefile: 'index.html.js', loader: 'js' },
    bundle: true, format: 'iife', target: TARGET, minify: true, legalComments: 'eof', outfile: path.join(OUT, 'app.js'), logLevel: 'warning',
    define: { 'import.meta.url': 'document.baseURI' },
    plugins: [{ name: 'tv', setup(b) {
      b.onResolve({ filter: /^three$/ }, a => a.importer === path.join(__dirname, 'three.js') || a.importer.startsWith(NM) && a.importer.includes('/three/build/') ? { path: path.join(NM, 'three/build/three.module.js') } : { path: path.join(__dirname, 'three.js') });
      b.onResolve({ filter: /^three\/addons\// }, a => ({ path: path.join(NM, 'three/examples/jsm', a.path.slice(13)) }));
      b.onResolve({ filter: /^@mediapipe\/|listen\/listen\.js|\/teach\.js/ }, () => ({ path: path.join(__dirname, 'none.js') }));
    } }],
  });
  // no scripts inside the page: Samsung's rules are against "unsafe-inline"
  let n = 0; const inline = [];
  swap(/<script type="importmap">[\s\S]*?<\/script>/, '');
  swap(/<script type="module" id="app">[\s\S]*?<\/script>/, '<script src="app.js"></script>');
  swap(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/peerjs@[^"]*"><\/script>/, '<script src="peerjs.js"></script>');
  swap(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/qrcode-generator@[^"]*"><\/script>/, '<script src="qrcode.js"></script>');
  swap(/<script>\n\/\/ Import maps arrived[\s\S]*?<\/script>/, ''); // the way round for browsers without import maps
  swap(/<script>\n\/\/ The page moved from GitHub[\s\S]*?<\/script>/, '');
  swap(/<script>([\s\S]*?)<\/script>/g, (_, code) => { inline.push(code); return `<script src="page${++n}.js"></script>`; }, 2);
  inline.forEach((code, i) => put(`page${i + 1}.js`, old(code)));
  swap(/<link rel="preconnect"[^>]*>\n/, '');
  swap(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link href="fonts.css" rel="stylesheet">');
  swap(/<meta property="og:[^>]*>\n|<meta name="twitter:[^>]*>\n/g, '', 5);
  swap(/<style>([\s\S]*?)<\/style>/, (_, css) => { put('page.css', css + fs.readFileSync(path.join(__dirname, 'tv.css'), 'utf8')); return '<link href="page.css" rel="stylesheet">'; });
  swap(/<meta charset="utf-8">\n/, `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="script-src 'self' file:; object-src 'none'; base-uri 'none'">\n<script src="$WEBAPIS/webapis/webapis.js"></script>\n<script src="tv.js"></script>\n`.replace(/\$/g, '$$$$'));
  swap(/<body>\n/, '<body>\n<div id="tvCover"><b>GoGoGo</b>Opening your studio…</div>\n');
  put('index.html', html);
  put('tv.js', old(fs.readFileSync(path.join(__dirname, 'tv.js'), 'utf8').replace('__SITE__', SITE)));
  put('peerjs.js', fs.readFileSync(path.join(NM, 'peerjs/dist/peerjs.min.js'), 'utf8').replace(/\n?\/\/# sourceMappingURL.*/, ''));
  put('qrcode.js', old(fs.readFileSync(path.join(NM, 'qrcode-generator/dist/qrcode.js'), 'utf8')));

  // fonts, the same ones the page gets from Google
  let css = '';
  for (const [family, dir, weights] of [['Barlow', 'barlow', [600]], ['Barlow Condensed', 'barlow-condensed', [600]], ['Barlow Semi Condensed', 'barlow-semi-condensed', [400, 500, 600]]]) for (const w of weights) for (const set of ['latin-ext', 'latin']) {
    const f = `${dir}-${set}-${w}-normal.woff2`; copy(path.join(NM, '@fontsource', dir, 'files', f), 'fonts/' + f);
    css += `@font-face{font-family:'${family}';font-weight:${w};src:url(fonts/${f}) format('woff2');unicode-range:${set === 'latin' ? 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' : 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2C60-2C7F,U+A720-A7FF'}}\n`;
  }
  put('fonts.css', css);
  for (const d of ['barlow', 'barlow-condensed', 'barlow-semi-condensed']) copy(path.join(NM, '@fontsource', d, 'LICENSE'), `fonts/LICENSE-${d}`);

  copy(path.join(ROOT, 'people'), 'people', f => /\.(glb|webp|jpg|png|json)$|LICENSE/.test(f));
  copy(path.join(ROOT, 'studio'), 'studio', f => /\.(glb|webp)$/.test(f));
  copy(path.join(ROOT, 'voice'), 'voice', f => /\.(mp3|json)$|LICENSE/.test(f));
  copy(path.join(__dirname, 'config.xml'), 'config.xml'); copy(path.join(__dirname, 'icon.png'), 'icon.png');
  execFileSync('zip', ['-qr', '-X', '../GoGoGo.wgt', '.'], { cwd: OUT });
  const left = html.match(/(src|href)="https?:[^"]*"/g); if (left) throw new Error('still loaded from the internet: ' + left);
  console.log('GoGoGo.wgt', (fs.statSync(path.join(__dirname, 'out/GoGoGo.wgt')).size / 1e6).toFixed(1) + ' MB');
})().catch(e => { console.error(e.message); process.exit(1); });
