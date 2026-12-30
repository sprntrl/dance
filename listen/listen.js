/* Spoken comments: "Goji go, I love this song".
   Everything runs on this device. The sound is never recorded, stored or sent; only the words after the code word go to the class,
   and only after they have been on the screen for WAIT ms, so "Goji stop" (or a tap) can still take them back.

   on(event) tells the page what is happening: { s: 'off' | 'loading' | 'ready' | 'paused' | 'failed' | 'hear' | 'text' | 'none' | 'stop' | 'sent' | 'lost', text }
   say(text) sends a comment, and says whether it went out */
export const WAIT = 4000;
export const canListen = () => !!(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode && window.WebAssembly && window.Worker && window.isSecureContext);
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(4096); this.n = 0; }
  process(i) { const x = i[0][0]; if (x) for (let k = 0; k < x.length; k++) { this.b[this.n++] = x[k]; if (this.n === 4096) { this.port.postMessage(this.b); this.b = new Float32Array(4096); this.n = 0; } } return true; }
});`;

export function makeEars({ on, say }) {
  let run = 0, live = null, waiting = null, state = 'off';
  const tell = (s, text) => { if (!['hear', 'text', 'none', 'stop', 'sent', 'lost'].includes(s)) state = s; on({ s, text }); };
  const cancel = () => { if (!waiting) return false; clearTimeout(waiting); waiting = null; return true; };
  let ready = ''; const sendNow = () => { if (!cancel()) return; const ok = say(ready); tell(ok ? 'sent' : 'lost', ready); };
  function heard({ what, text }) {
    if (what === 'loading') { if (state !== 'ready') tell('loading', text); }
    else if (what === 'ready') tell(live?.track.muted ? 'paused' : 'ready');
    else if (what === 'failed') { console.warn('[listen]', text); stop(); tell('failed', 'Spoken comments did not start. You can still type.'); }
    else if (what === 'heard') { sendNow(); tell('hear'); } // starting another comment means the last one was fine
    else if (what === 'nothing') tell('none');
    else if (what === 'stop') { cancel(); tell('stop'); }
    else if (what === 'text') { tell('text', ready = text); waiting = setTimeout(sendNow, WAIT); }
  }
  async function start() { // from a tap: phones only open the microphone then
    if (live || state === 'loading') return; const me = ++run; tell('loading', 0);
    let stream = null, ctx = null, worker = null;
    // the page's sound is set to "playback" (heard even with the silent switch on), and Safari ends a microphone in that mode
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    const undo = () => { stream?.getTracks().forEach(t => t.stop()); worker?.terminate(); ctx?.close().catch(() => {}); };
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
      stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (ctx.state !== 'running') ctx.resume();
      const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      if (me !== run) return undo();
      worker = new Worker(new URL('./worker.js?v=2', import.meta.url)); worker.onmessage = e => { if (me === run) heard(e.data); }; worker.onerror = e => { if (me === run) heard({ what: 'failed', text: e.message }); };
      worker.postMessage({ rate: ctx.sampleRate });
      const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 1 }), mute = ctx.createGain(); mute.gain.value = 0; // Safari only runs what leads to the speaker
      tap.port.onmessage = e => worker.postMessage(e.data, [e.data.buffer]); ctx.createMediaStreamSource(stream).connect(tap); tap.connect(mute).connect(ctx.destination);
      const track = stream.getAudioTracks()[0]; live = { undo, track, ctx };
      track.onmute = () => { if (state === 'ready') tell('paused'); }; track.onunmute = () => { if (state === 'paused') tell('ready'); };
      track.onended = () => { if (me === run) { stop(); tell('failed', 'The microphone was turned off. Tap to try again.'); } };
    } catch (e) {
      undo(); if (me !== run) return; stop(); console.warn('[listen]', e);
      tell('failed', e?.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this page in the browser settings, or type instead.' : e?.name === 'NotFoundError' ? 'No microphone found. You can still type.' : 'Spoken comments did not start. You can still type.');
    }
  }
  function stop() {
    run++; cancel(); live?.undo(); live = null; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (state !== 'off') tell('off');
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && live) live.ctx.resume(); });
  return { start, stop, get on() { return state !== 'off' && state !== 'failed'; }, get state() { return state; }, undo() { if (cancel()) tell('stop'); } };
}
