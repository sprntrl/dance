// Runs the listener away from the page, so the dancer and the body tracking stay smooth. Sound comes in, words go out
importScripts('sherpa.js', 'sherpa-api.js', 'engine.js');
const CACHE = 'gogogo-listen-1'; // change the number when a model file changes
const FILES = { 'word-encoder.onnx': 4.8, 'word-decoder.onnx': 0.3, 'word-joiner.onnx': 0.2, 'word-tokens.txt': 0.01, 'speech.onnx': 0.2, 'text-encoder.ort': 13.3, 'text-decoder.ort': 30.4, 'text-tokens.txt': 0.5 }, WASM = 16.6; // MB
const send = (what, text) => postMessage({ what, text });
let engine = null, rate = 48000, taps = null, tail = new Float32Array(0), pos = 0;

// Cloudflare serves files of up to 25 MB, so the biggest one is in two parts
const PARTS = { 'text-decoder.ort': ['text-decoder.ort.1', 'text-decoder.ort.2'] };
async function model(f, got) {
  const bits = []; for (const p of PARTS[f] || [f]) bits.push(await get('models/' + p, got)); if (bits.length === 1) return bits[0];
  const all = new Uint8Array(bits.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of bits) { all.set(b, at); at += b.length; } return all;
}
// kept on the device after the first time, where the browser allows it
async function get(path, got) {
  const url = new URL(path, location.href).href; let box = null, res = null; try { box = await caches.open(CACHE); res = await box.match(url); } catch (e) {}
  const stored = !!res; if (!res) { res = await fetch(url); if (!res.ok) throw new Error(path + ' ' + res.status); }
  const parts = [], reader = res.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; got(value.length); }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
  if (box && !stored) await box.put(url, new Response(all)).catch(() => {});
  return all;
}
async function load() {
  const total = (WASM + Object.values(FILES).reduce((a, b) => a + b)) * 1e6; let have = 0, said = -1;
  const got = n => { have += n; const p = Math.min(99, Math.floor(have / total * 100)); if (p !== said) send('loading', said = p); };
  const m = { wasmBinary: await get('sherpa.wasm', got), print() {}, printErr() {} }, words = await (await fetch('words.json')).json(); await Module(m); delete m.wasmBinary;
  m.FS.mkdir('/m'); for (const f of Object.keys(FILES)) m.FS.writeFile('/m/' + f, await model(f, got));
  engine = new Engine({ module: m, createKws, createVad, OfflineRecognizer, dir: '/m/', words, on: send });
  for (const f of Object.keys(FILES)) m.FS.unlink('/m/' + f);
  send('ready');
}
// the microphone's rate to 16 kHz, leaving out what is too high for it
function to16k(x) {
  const step = rate / 16000, N = 32; if (step === 1) return x;
  if (!taps) { const cut = Math.min(1, 1 / step) * 0.92; taps = f => { const o = new Float32Array(N); let sum = 0; for (let i = 0; i < N; i++) { const t = i - N / 2 + 1 - f, a = Math.PI * t * cut; sum += o[i] = (t ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos(Math.PI * t / (N / 2 + 1))); } return o.map(v => v / sum); }; taps.at = Array.from({ length: 33 }, (_, i) => taps(i / 32)); }
  const all = new Float32Array(tail.length + x.length); all.set(tail); all.set(x, tail.length); const out = [];
  while (Math.floor(pos) + N <= all.length) { const i = Math.floor(pos), k = taps.at[Math.round((pos - i) * 32)]; let v = 0; for (let j = 0; j < N; j++) v += all[i + j] * k[j]; out.push(v); pos += step; }
  const used = Math.min(Math.floor(pos), all.length); tail = all.slice(used); pos -= used; return Float32Array.from(out);
}
onmessage = e => {
  const d = e.data;
  if (d.rate) { rate = d.rate; load().catch(err => send('failed', String(err?.message || err))); }
  else if (engine) try { engine.feed(to16k(d)); } catch (err) { engine = null; send('failed', String(err?.message || err)); }
};
