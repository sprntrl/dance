/* Hears the code word, then turns the words after it into text. Runs in listen/worker.js, and in Node for the tests.
   feed() takes sound at 16 kHz and calls back:
     heard      the code word was said; the comment is being listened to
     text       what was said after it
     nothing    the code word came, but no comment that could be understood
     stop       "Goji stop" was said */
(root => {
  const RATE = 16000, PAUSE = 1.3, NO_WORDS = 5, LONGEST = 12, KEEP = 20 * RATE;
  // the text model can turn noise into words nobody said, so a spoken comment with one of these is dropped, never sent
  const RUDE = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|dick|cock|pussy|bastard|asshole|slut|whore|nigg\w*|fag\w*|retard\w*)\b/i;
  const letters = s => s.toLowerCase().replace(/[^a-z]/g, '');
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
    return row[b.length];
  }
  // take the code word off the front, however it was spelled: "Hey, go, G. I love this" and "Goads you go, I love this" are "I love this"
  const FRONT = [/^(?:(?:hey|hi|okay|ok|oh)\W+)?go\w*(?:\W+\w+){0,2}?\W+go\b\W*/i, /^(?:oh\W+)?(?:hey|hi|okay|ok|k)\W+g[ou]\w*(?:\W+(?:g|gee|ji|zi|chi|jake)\b)?\W*/i], LEFT = /^(?:go|g|ji|gee|to|go[cdgjst]\w*)\b\W+/i;
  function comment(text) {
    text = text.replace(/^[\s"“]+|["”]+$/g, ''); let out = text;
    for (const f of FRONT) if (f.test(text)) { out = text.replace(f, ''); break; }
    if (out === text) {
      const words = text.split(/\s+/); let cut = 0, best = 0.45;
      for (let n = 1; n <= Math.min(3, words.length); n++) for (const code of ['gojigo', 'heygoji', 'okaygoji', 'goji']) { const d = distance(letters(words.slice(0, n).join('')), code) / code.length; if (d < best) { best = d; cut = n; } }
      out = words.slice(cut).join(' ').replace(/^\W+/, ''); if (!cut) out = out.replace(LEFT, '');
    }
    out = out.trim(); if (letters(out).length < 2 || RUDE.test(out)) return '';
    return out[0].toUpperCase() + out.slice(1);
  }

  class Engine {
    // sherpa: { createKws, createVad, OfflineRecognizer } with their module. dir: where the model files are
    constructor({ module, createKws, createVad, OfflineRecognizer, dir, words, on, score = 4, threshold = 0.03 }) {
      const f = n => dir + n; this.on = on;
      this.kws = createKws(module, { featConfig: { samplingRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: f('word-encoder.onnx'), decoder: f('word-decoder.onnx'), joiner: f('word-joiner.onnx') }, tokens: f('word-tokens.txt'), provider: 'cpu', modelType: '', numThreads: 1, debug: 0, modelingUnit: 'bpe', bpeVocab: '' },
        maxActivePaths: 4, numTrailingBlanks: 1, keywordsScore: score, keywordsThreshold: threshold, keywords: words.map(([k, tag]) => `${k} :${score} #${threshold} @${tag}`).join('\n') });
      this.vad = createVad(module, { sileroVad: { model: f('speech.onnx'), threshold: 0.4, minSilenceDuration: 0.3, minSpeechDuration: 0.1, maxSpeechDuration: 30, windowSize: 512 }, tenVad: { model: '', threshold: 0.5, minSilenceDuration: 0.5, minSpeechDuration: 0.25, maxSpeechDuration: 20, windowSize: 256 }, sampleRate: RATE, numThreads: 1, provider: 'cpu', debug: 0, bufferSizeInSeconds: 40 });
      this.text = new OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { moonshine: { encoder: f('text-encoder.ort'), mergedDecoder: f('text-decoder.ort') }, tokens: f('text-tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0 }, decodingMethod: 'greedy_search' }, module);
      this.streams = []; this.renewed = -1e9; this.turn = 0;
      this.sound = new Float32Array(KEEP); this.n = 0; this.from = -1;
    }
    // the last seconds of sound, from sample a to b
    slice(a, b) { a = Math.max(a, this.n - KEEP, 0); const o = new Float32Array(Math.max(0, b - a)); for (let i = 0; i < o.length; i++) o[i] = this.sound[(a + i) % KEEP]; return o; }
    feed(x) {
      for (let i = 0; i < x.length; i++) this.sound[(this.n + i) % KEEP] = x[i]; this.n += x.length;
      // The model misses more the longer it has been listening. So two of them take turns: each starts fresh every 5 seconds,
      // 2.5 seconds after the other, and the code word always falls wholly inside one of them
      if (this.n - this.renewed >= 2.5 * RATE) { this.renewed = this.n; this.streams[this.turn]?.free(); this.streams[this.turn] = this.kws.createStream(); this.turn = 1 - this.turn; }
      let hit = null;
      for (const st of this.streams) {
        st.acceptWaveform(RATE, x);
        while (!hit && this.kws.isReady(st)) { this.kws.decode(st); const r = this.kws.getResult(st); if (r.keyword) hit = r; }
        if (hit) break;
      }
      if (hit) {
        this.streams.forEach(st => st.free()); this.streams = []; this.renewed = -1e9; this.turn = 0; const ts = hit.timestamps || [];
        if (hit.keyword === 'stop') { this.from = -1; this.on('stop'); }
        else if (this.from < 0) this.begin(this.n - ((ts.length ? ts[ts.length - 1] - ts[0] : 0.6) + 0.8) * RATE); // it is noticed a little after it is said
      }
      if (this.from >= 0) this.listen(x);
    }
    begin(said) {
      this.from = Math.max(0, said - 0.4 * RATE); this.at = this.n; this.spoke = 0; this.last = this.n; this.rest = new Float32Array(0); this.vad.reset(); this.on('heard');
    }
    // the comment is over after a pause, or when it gets too long
    listen(x) {
      const all = new Float32Array(this.rest.length + x.length); all.set(this.rest); all.set(x, this.rest.length); let i = 0;
      for (; i + 512 <= all.length; i += 512) { this.vad.acceptWaveform(all.subarray(i, i + 512)); if (this.vad.isDetected()) { this.last = this.n; this.spoke += 512; } while (!this.vad.isEmpty()) this.vad.pop(); }
      this.rest = all.slice(i); const quiet = (this.n - this.last) / RATE, whole = (this.n - this.at) / RATE;
      if (whole > LONGEST || quiet > (this.spoke > 0.3 * RATE ? PAUSE : NO_WORDS)) this.finish();
    }
    finish() {
      const a = this.slice(this.from, this.n), st = this.text.createStream(); this.from = -1;
      st.acceptWaveform(RATE, a); this.text.decode(st); const raw = this.text.getResult(st).text || ''; st.free();
      const text = comment(raw); this.raw = raw; if (text) this.on('text', text); else this.on('nothing');
    }
  }
  root.Engine = Engine; root.spokenComment = comment;
  if (typeof module === 'object' && module.exports) module.exports = { Engine, comment };
})(globalThis);
