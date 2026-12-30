// Plays recordings to the listener. usage: node test.js FILE.f32 ... (16 kHz mono, 32-bit float). Prints what it heard and when
const fs = require('fs'), path = require('path'), module_ = {};
module_.wasmBinary = fs.readFileSync(path.join(__dirname, 'sherpa.wasm')); require('./sherpa.js')(module_);
require('./sherpa-api.js'); const { Engine } = require('./engine.js');
const big = path.join(__dirname, 'models/text-decoder.ort'); // kept in two parts for Cloudflare's 25 MB limit: joined here, and ignored by git
if (!fs.existsSync(big)) fs.writeFileSync(big, Buffer.concat([1, 2].map(n => fs.readFileSync(big + '.' + n))));
let t = 0, out = [];
const engine = new Engine({ module: module_, createKws, createVad, OfflineRecognizer, dir: path.join(__dirname, 'models/'), words: JSON.parse(fs.readFileSync(path.join(__dirname, 'words.json'))), on: (what, text) => out.push([+t.toFixed(1), what, text]) });
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); out = []; const began = Date.now();
  for (let i = 0; i < x.length; i += 1600) { t = i / 16000; engine.feed(x.subarray(i, i + 1600)); }
  console.log(path.basename(f), (x.length / 16000).toFixed(0) + ' s of sound in', ((Date.now() - began) / 1000).toFixed(1) + ' s'); for (const o of out) console.log('  ', ...o);
}
process.exit(0);
