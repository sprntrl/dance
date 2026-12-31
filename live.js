/* A real teacher's voice and picture, sent through the room server (room-server/worker.js), so it works wherever the class works and
   needs no video service. Nothing is recorded.

   Voice: 16,000 samples a second, one byte each (mu-law, as in telephone networks), in pieces of 0.1 seconds. Nothing is sent in silence.
   Picture: real video (H.264, 720 by 720, 30 a second), made and opened by the browser itself (WebCodecs). It gets smaller when the
   teacher's line is slow, so that the voice stays on time. Screens that can't open it, such as TVs from 2022 and before, get up to FPS
   JPEGs a second instead. */
const RATE = 16000, PIECE = 1600, FPS = 12, SIDE = 540;
const CODEC = { h: 'avc1.42E01F', v: 'vp8' }, STEPS = [[720, 2.5e6], [720, 1.5e6], [540, 8e5], [360, 4e5]]; // how wide, bits a second: from good to very slow internet
// which film this browser can play: 'h' (H.264), 'v' (VP8), both or none
export let canPlay = '';
if (typeof VideoDecoder === 'function') for (const k of 'hv') VideoDecoder.isConfigSupported({ codec: CODEC[k] }).then(r => { if (r.supported) canPlay += k; }).catch(() => {});

/* ---- mu-law: 16-bit sound in 8 bits, finer for quiet sounds ---- */
export function squeeze(x) { // -1..1 to a byte
  let v = Math.min(32635, Math.round(Math.abs(x) * 32767)) + 132, e = 7; for (let m = 0x4000; e > 0 && !(v & m); m >>= 1) e--;
  return ~((x < 0 ? 0x80 : 0) | e << 4 | v >> e + 3 & 15) & 255;
}
const BACK = Float32Array.from({ length: 256 }, (_, i) => { i = ~i & 255; const v = ((i & 15) * 8 + 132 << (i >> 4 & 7)) - 132; return (i & 128 ? -v : v) / 32768; });
export const unsqueeze = b => BACK[b];

/* ---- the student's side ---- */
// ctx(): the page's sound. talking(on, onlyYou): the teacher starts or stops speaking
export function makeEar({ ctx, talking }) {
  let at = 0, pos = 0, last = 0, timer = null, on = false;
  const stop = () => { on = false; talking(false, false); };
  return {
    played: 0,
    hear(bytes) { // [1, only you, sound…]
      const x = ctx(); if (!x || x.state !== 'running' || bytes.length < 3) return false;
      const n = bytes.length - 2, step = RATE / x.sampleRate, now = x.currentTime;
      if (at < now + 0.02 || at > now + 1.5) { at = now + 0.18; pos = 0; last = 0; } // starting, or it fell behind: leave a little room for a wobbly connection
      const out = []; for (; pos < n; pos += step) { const i = Math.floor(pos), a = i ? BACK[bytes[i + 1]] : last, b = BACK[bytes[i + 2]]; out.push(a + (b - a) * (pos - i)); } // joined up exactly, so there is no click between pieces
      pos -= n; last = BACK[bytes[bytes.length - 1]]; if (!out.length) return true;
      const buf = x.createBuffer(1, out.length, x.sampleRate), src = x.createBufferSource(); buf.copyToChannel(Float32Array.from(out), 0);
      src.buffer = buf; src.connect(x.destination); src.start(at); at += out.length / x.sampleRate; this.played++;
      on = true; talking(true, !!bytes[1]); clearTimeout(timer); timer = setTimeout(stop, (at - now) * 1000 + 450); return true;
    },
    stop() { clearTimeout(timer); if (on) stop(); at = 0; },
  };
}
// draws the pictures as they come. Only the newest matters, so while one is being opened the ones in between are skipped
export function makeView(canvas) {
  let busy = false, next = null, dec = null, kind = '', bad = 0; const c = canvas.getContext('2d');
  const open = async blob => { if (window.createImageBitmap) return createImageBitmap(blob); const i = new Image(), u = URL.createObjectURL(blob); try { i.src = u; await i.decode(); return i; } finally { URL.revokeObjectURL(u); } };
  return {
    seq: null, at: -1e9, count: 0, film: false, broken: false,
    // [3, flags, 4 bytes number, video…]. Flags: 1 a whole picture, 2 VP8
    play(bytes) {
      const whole = !!(bytes[1] & 1), k = bytes[1] & 2 ? 'v' : 'h', n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(2); this.seq = n; this.at = performance.now(); if (this.broken) return;
      const failed = d => { if (d !== dec) return; dec = null; if (++bad > 3) this.broken = true; }; // three tries, then the simple pictures
      if (dec && (k !== kind || dec.decodeQueueSize > 40)) { try { dec.close(); } catch (e) {} dec = null; }
      if (!dec) {
        if (!whole) return; kind = k;
        const d = dec = new VideoDecoder({ output: f => { if (canvas.width !== f.displayWidth) { canvas.width = f.displayWidth; canvas.height = f.displayHeight; } c.drawImage(f, 0, 0); f.close(); this.count++; this.film = true; bad = 0; }, error: () => failed(d) });
        try { d.configure({ codec: CODEC[k], optimizeForLatency: true }); } catch (e) { return failed(d); }
      }
      const d = dec; try { d.decode(new EncodedVideoChunk({ type: whole ? 'key' : 'delta', timestamp: n * 1e4, data: bytes.subarray(6) })); } catch (e) { failed(d); }
    },
    async show(bytes) { // [2, 4 bytes number, JPEG…]
      this.film = false; this.seq = new DataView(bytes.buffer, bytes.byteOffset).getUint32(1); this.at = performance.now(); next = bytes.subarray(5); if (busy) return; busy = true;
      while (next) { const b = next; next = null; try { const pic = await open(new Blob([b], { type: 'image/jpeg' })); if (canvas.width !== pic.width) { canvas.width = pic.width; canvas.height = pic.height; } c.drawImage(pic, 0, 0); pic.close?.(); this.count++; } catch (e) { /* a broken picture: the next one is on its way */ } }
      busy = false;
    },
  };
}

/* ---- the teacher's side ---- */
const WORKLET = `registerProcessor('pieces', class extends AudioWorkletProcessor {
  constructor() { super(); this.pos = 0; this.last = 0; this.out = []; }
  process([input]) { const x = input[0]; if (!x) return true; const step = sampleRate / ${RATE};
    for (; this.pos < x.length; this.pos += step) { const i = Math.floor(this.pos), a = i ? x[i - 1] : this.last; this.out.push(a + (x[i] - a) * (this.pos - i)); }
    this.pos -= x.length; this.last = x[x.length - 1];
    if (this.out.length >= ${PIECE}) this.port.postMessage(Float32Array.from(this.out.splice(0, ${PIECE}))); return true; }
});`;
// piece(sound): 0.1 seconds of your voice, not called in silence. level(0..1): how loud it is now
export async function openMic(stream, { piece, level }) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url); if (ctx.state !== 'running') await ctx.resume();
  const src = ctx.createMediaStreamSource(stream), low = [0, 1].map(() => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 7000; return f; }), node = new AudioWorkletNode(ctx, 'pieces', { numberOfOutputs: 1 });
  src.connect(low[0]).connect(low[1]).connect(node).connect(ctx.destination); // the node gives out silence; it only runs when connected
  let floor = 0.004, still = 99;
  node.port.onmessage = ({ data }) => {
    let e = 0; for (const v of data) e += v * v; e = Math.sqrt(e / data.length); level(Math.min(1, e * 6));
    floor += (Math.min(e, 0.02) - floor) * (e < floor ? 0.3 : 0.01); still = e > Math.max(0.006, floor * 2) ? 0 : still + 1; // the room's own noise is not speech
    if (still <= 8) piece(Uint8Array.from(data, squeeze)); // keep going a little after the last sound, so words are not cut
  };
  return { stop() { node.port.onmessage = null; src.disconnect(); ctx.close(); } };
}
// picture(blob): the next small picture of you, cut to a square so your arms fit when they are wide
export function openCam(video, picture, free = () => true) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); let busy = false; cv.width = cv.height = SIDE;
  const t = setInterval(() => {
    const w = video.videoWidth, h = video.videoHeight, s = Math.min(w, h); if (!s || busy || !free()) return; busy = true;
    c.drawImage(video, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIDE, SIDE); cv.toBlob(b => { busy = false; if (b) picture(b); }, 'image/jpeg', 0.65);
  }, 1000 / FPS);
  return { stop() { clearInterval(t); } };
}
// real video of you. piece(bytes, whole, kind): the next bit of film. kind(): 'h' or 'v', or '' when nobody can play it. waiting(): bytes that still have to go out
export function openFilm(video, { piece, kind, waiting }) {
  if (typeof VideoEncoder !== 'function') return null;
  const cv = document.createElement('canvas'), c = cv.getContext('2d', { alpha: false }); let enc = null, now = '', step = 0, off = false, want = true, last = -1e9, t0 = performance.now(), slow = 0, calm = performance.now(), starting = false, bad = 0; const cant = new Set();
  const start = async k => {
    starting = true; const [side, bitrate] = STEPS[step], cfg = { codec: CODEC[k], width: side, height: side, bitrate, framerate: 30, latencyMode: 'realtime', ...(k === 'h' && { avc: { format: 'annexb' } }) };
    try {
      if (!(await VideoEncoder.isConfigSupported(cfg)).supported) { cant.add(k); return; } if (off) return;
      const e = new VideoEncoder({ output: ch => { if (e !== enc) return; const b = new Uint8Array(ch.byteLength); ch.copyTo(b); piece(b, ch.type === 'key', k); }, error: () => { if (e === enc) { enc = null; if (++bad > 3) cant.add(k); } } });
      try { enc?.close(); } catch (x) {} e.configure(cfg); cv.width = cv.height = side; enc = e; now = k + step; want = true;
    } catch (x) { cant.add(k); } finally { starting = false; }
  };
  const tick = () => {
    if (off) return; const k = pick(), w = video.videoWidth, h = video.videoHeight, s = Math.min(w, h), t = performance.now(); if (!k || !s || starting || t - last < 28) return;
    if (!enc || now !== k + step) return void start(k);
    if (waiting() > 120000 || enc.encodeQueueSize > 3) { if (++slow > 20 && step < STEPS.length - 1) { step++; slow = 0; } calm = t; return; } // the line or the computer can't keep up: skip this one, and soon send less
    if (t - calm > 20000) { calm = t; slow = 0; if (step) step--; }
    last = t; c.drawImage(video, (w - s) / 2, (h - s) / 2, s, s, 0, 0, cv.width, cv.width);
    const f = new VideoFrame(cv, { timestamp: Math.round((t - t0) * 1000) }), whole = want || t - key > 5000; if (whole) { key = t; want = false; } enc.encode(f, { keyFrame: whole }); f.close();
  };
  let key = -1e9; const pick = () => { const k = kind(); return cant.has(k) ? '' : k; };
  const each = () => { if (off) return; tick(); video.requestVideoFrameCallback(each); }; let timer = null; if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(each); else timer = setInterval(tick, 33);
  return { cant, get step() { return step; }, whole() { want = true; }, stop() { off = true; clearInterval(timer); try { enc?.close(); } catch (e) {} } };
}
// the messages, as the server expects them
export function filmPacket(seq, film, whole, kind) { const b = new Uint8Array(6 + film.length); b[0] = 3; b[1] = (whole ? 1 : 0) | (kind === 'v' ? 2 : 0); new DataView(b.buffer).setUint32(2, seq); b.set(film, 6); return b; }
export function voicePacket(ids, sound) { const b = new Uint8Array(2 + ids.length * 8 + sound.length); b[0] = 1; b[1] = ids.length; ids.forEach((id, i) => { for (let k = 0; k < 8; k++) b[2 + i * 8 + k] = id.charCodeAt(k); }); b.set(sound, 2 + ids.length * 8); return b; }
export async function picturePacket(seq, blob) { const jpg = new Uint8Array(await blob.arrayBuffer()), b = new Uint8Array(5 + jpg.length); b[0] = 2; new DataView(b.buffer).setUint32(1, seq); b.set(jpg, 5); return b; }
