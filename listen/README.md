# Spoken comments

In a class with friends: "Goji go, I love this song" puts "I love this song" in the class chat. "Okay Goji" and "Hey Goji" work too, and "Goji stop" takes a comment back before it is sent.

Everything runs on the phone (or on the computer, when it has the camera). No sound is recorded, stored or sent. The first time, it downloads about 65 MB, which the browser then keeps if it has room.

Safari's own speech recognition isn't used. WebKit has an open report that it stops hearing anything after the first use on iOS 27 or once sound has played: https://bugs.webkit.org/show_bug.cgi?id=321436. It can also send the sound to Apple.

- `listen.js`: the page's side. Opens the microphone, shows each comment for 4 seconds, then sends it.
- `worker.js`: loads the models and runs the listener away from the page.
- `engine.js`: hears the code word, finds the end of the comment, turns it into text and takes the code word off.
- `words.json`: the code words in the pieces the model knows, with the ways it tends to mishear them.
- `sherpa.js`, `sherpa-api.js`, `sherpa.wasm`: made by `build.py` from the npm package `sherpa-onnx` 2.0.4.

## How well it hears

Measured with computer-made voices (20 voices, 30 recordings for each code word and sound), with room echo, in the same engine the phone runs:

| Sound in the room | Code word heard |
| --- | --- |
| Quiet | "Okay Goji" 29 of 30, "Goji go" 28 of 30, "Hey Goji" 18 of 30 |
| Music as loud as the voice | 26, 27 and 17 of 30 |
| Coach talking, a bit quieter than the voice | 7, 10 and 5 of 30 |

Played as one long recording with quiet or music, it caught 47 of 60, and the words after the code word were nearly always right. That is why the coach and the music go quiet once the code word is heard. In 23 minutes of the coach's lines and other talk it went off by mistake only on a test sentence that sounds like the code word ("Joe, gee, go get the door").

Not tested: a real iPhone, real voices, quiet or slurred speech, and a phone standing next to a loud TV.

`node test.js FILE.f32` plays a recording (16 kHz, mono, 32-bit float) to it. `node words.test.js` checks how the code word is taken off.

## Where the models come from

All from the sherpa-onnx releases on GitHub:

- `models/word-*`: sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01 (Apache 2.0)
- `models/text-*`: sherpa-onnx-moonshine-tiny-en-quantized-2026-02-27, English (MIT, Copyright (c) 2025 Useful Sensors, Inc. (dba Moonshine AI); see `models/LICENSE-moonshine`)
- `models/speech.onnx`: silero-vad (MIT)
- sherpa-onnx itself: Apache 2.0
