# GoGoGo: proof of concept

One web page (`index.html`). You dance in front of a camera, it tracks 33 body points with Google's MediaPipe pose model, and a 3D avatar copies your moves in a calm, sunlit workout room. No app install and no accounts. It's free to run.

**Where to begin:** on a phone or a TV, either one.
- **A TV** opens straight on a code to scan. It never asks anything.
- **A phone or computer** opens on two buttons, **With friends** and **On my own**, and asks where you'll watch. If that's the TV, it says to turn it on and scan its code, and carries on with what you chose.
- **I have a code** takes any code: 5 letters is a big screen, 6 a friend's class, 7 a two-person room. **More** has everything else.

The ways to use it:

| Mode | Runs on | What it does |
|---|---|---|
| **On my own** | Mac / PC / TV | A coach shows a move, you move along right away, and it corrects and praises you, and awards points and martial-arts belts. Built for people with Parkinson's. |
| **With friends** | Up to 40 homes in a class, then the next class opens | The same coach and class for everyone at once. Join by link or a 6-character code. Tips, grades and points stay on each person's own screen; now and then the coach cheers one person by name for all to see. |
| **Move on this screen** | Mac / PC | Camera and avatar on the same machine. Plug the computer into the TV for the big-screen version. |
| **Move with a friend** | Two computers (or phones) in different homes | Each person's avatar dances side by side on one shared floor, to the same music. Join by link or a 7-letter code. Under **More**. |
| **Use this as the big screen** | TV browser or computer | Shows a 5-letter code and a QR code, and the phone asks what to do. A TV opens on this by itself; on a computer it's under **More**. |
| **A phone as the camera** | Phone | Scan the big screen's code, or type it under **I have a code**. Runs the tracking on the phone and sends only body-point data to the big screen (about 1 KB per frame, never video). |

## Dance class: a coach, critiques, points and belts (built for Parkinson's)

The new first door, **Dance class**, is the start of a product for people with Parkinson's. A **Coach** (a realistic person) stands beside your dancer. For each move it:

1. **Moves with you:** the coach takes the pose and explains it on the card and out loud, and you join in straight away. There is no separate turn: the coach keeps the pose while you do it. E.g. "Open wings: stretch both arms wide to the sides at shoulder height. Open your chest."
2. **Watches you from the start:** a bar shows how close you are. Being a little behind the coach costs nothing, because only your best stretch is graded. If you match it while the coach is still explaining, it counts, and the class moves on when the sentence ends. After that you have about 10 more seconds. The clock pauses while the camera can't see you.
3. **Coaches you like a teacher**, once it has finished explaining, every couple of seconds, about the one thing that's most off: "Raise your left arm up to shoulder height", "Straighten your right elbow", "Keep your left hand up by your chin", "Turn your chest further to the right". When you're close it says "Nearly!" or "Think big!". When it's right: "Yes! Hold it there", "Lovely shape, stay there".
4. **Grades the move:** hold the shape for the hold time and you get **Perfect** (+100). Otherwise your best stretch counts as **Great** (+50), **Good** (+20) or **Nice try** (+5, effort always earns something). Perfects in a row add a streak bonus (+25, +50, up to +100). The result is shown, spoken, and given with one tip for next time.

**Class screen layout:** the dancers stay in full view. Instructions run across the top in a full-width banner: a small label with the move name and "2 of 6" (or the minutes left), then the coach's instruction or tip in large text, always in full (it wraps to a second line instead of being cut off). The bottom strip only has the countdown and progress bar, **Pause** and **Settings**. There are no progress dots or beat dots during a class. The small camera view sits in the bottom-right corner, and the 3D camera frames both dancers in the space that's left: above the camera view on an upright phone, beside it on a sideways phone. On a sideways phone the camera also moves closer so the dancers stay big.

**Look:** warm beige with a soft paper-like grain, teal for buttons and "yes", orange for the coach and highlights (always with dark text on it). The grain is drawn by the page itself. The colours are at the top of the styles in `index.html`.

**The studio:** the dancers move in a realistic therapy studio with an oak floor, tall windows, a barre, wall bars and a piano. Its light is worked out in advance and saved in `studio/`, so phones and TVs draw it easily (about 2 MB, fetched while you are on the home screen). See [studio/README.md](studio/README.md) to change it.

**Type:** Barlow Semi Condensed, a slightly narrow DIN-style font, for nearly everything. The home headline mixes Barlow's wide and condensed cuts.

**Pause:** the **Pause** button (key **P**) sits next to Settings throughout a class. The move, the clock and the coach's voice wait until you tap **Continue**.

**Class length:** 10 minutes unless you pick another: **Quick** (6 moves, 1 to 2 minutes), 10, 20 or 30 minutes. Choose it on the opening page, in Settings, or in the waiting room of a class with friends (whoever starts the class decides). A longer class is a warm-up (slow breathing and an easy routine), then rounds of new moves followed by a **Dance** that strings together the moves you just learned, a rest with water every so often, and a cool-down with breathing. The top line shows the minutes left. It ends within a minute or two of the time you picked.

How it works: `program(mins, belt, seed)` in `index.html` builds the list of parts, and always builds the same one from the same three values. In a class with friends only those three values are sent, so the messages stay small and the room server did not change. The class goes to the cool-down when time is nearly up, however far it has got. Alone, the clock waits while you are paused or out of view. Moves in longer classes give fewer points each (half at 10 minutes, 0.3 at 20, 0.25 at 30) and there is no streak bonus, so belts are not handed out too fast.

At the end you see each move's grade, the points earned, and your progress to the next belt.

**Easier moves with Walter:** Walter is the class assistant, an older man on a chair who does a smaller version of every move (for example, arms halfway up instead of overhead). Turn on **Follow Walter** in Settings and he takes the coach's place, with his own instructions. After two "Nice try" grades in a row, the coach offers a **Follow Walter** button, once per class. Both versions earn the same points and belts, and doing the full move while following Walter counts too. In a class with friends each person follows their own version. The easier versions are in the `EASY` table in `index.html`. They were not checked by a physical therapist yet. In a class too big to show the coach, only the instructions and scoring change.

**Belts:** points add up across classes (saved in that browser only). White 0 → Yellow 400 → Orange 1,000 → Green 2,000 → Blue 3,500 → Purple 5,500 → Brown 8,000 → Black 11,000. Earning a belt gets a ceremony screen. Each belt unlocks new moves and makes the coach a little stricter: a smaller margin for "perfect", a longer hold (1 s at white up to 2.4 s at black) and a shorter time to get there. At a steady pace, black belt takes roughly 30 to 50 classes.

| Belt | Moves added |
|---|---|
| White | Reach for the sky, Open wings, Hands on shoulders, Clap up high, Big V, Big welcome, Clock arms right / left |
| Yellow | Archer right / left, Jab right, Jab left, Double punch (boxing moves, in the spirit of Rock Steady Boxing) |
| Orange | Disco point right / left, Give yourself a hug |
| Green | Cactus arms |
| Blue | Side stretch right / left |
| Purple and up | Twist right / left (turning the chest, which Parkinson's tends to stiffen) |

**Why it suits Parkinson's:**
- **Big movement:** the moves are large, open and upright (reaching tall, opening the chest, straight arms), and the coaching keeps asking for more range ("Bigger!", "Think big!"). That follows the "move big" approach physiotherapists use for Parkinson's.
- **Scores your real movement:** Move boost still makes the avatar's moves look bigger, but the coach scores what you really did, so it keeps encouraging bigger movement. People who pick a kinder **Coach scoring** in Settings get a bit more leeway.
- **Seated or standing:** every move is upper body only. The intro says "If your balance feels unsteady, dance sitting down", and with Seated mode on, the coach sits on a chair too.
- **Unhurried:** join in as soon as you're ready while the coach explains (about 5 seconds), then about 10 more seconds, and the clock waits for you. Small tremors don't count against you, because the score is averaged over the hold.
- **Voice and text together:** the coach speaks every instruction and tip (the music dips while it talks), and the same words appear in large text. The voice is a natural recorded one, free to use, and works on TVs that have no voice of their own. In a class with friends it says 1,080 common first names; any other name is left out of the spoken cheer but stays on the screen. Turn the voice off with **Coach voice** (key **V**). **Next move** (key **N**) skips a move.

This is a fitness and fun product, not a medical one. A real launch should say so and suggest that people check with their care team.

**Limits:** the coach judges shapes you hold, not rhythm or flow yet. Depth is estimated, so the punch and twist moves (which depend on forward/back) are judged more loosely. Points live in one browser. Accounts would be needed to carry belts between devices or show progress to a class leader or therapist.

**Testing hooks:** `?mode=class&test=mimic` makes the test dancer copy the coach, so every move should score Perfect. Add `&lag=3` to start each move 3 seconds behind the coach. `&test=fake` uses a random dancer and shows the critiques. `&moves=reach,jabR` picks the moves. `&pts=380` starts with that many points. `&easy=1` follows Walter. `window.__class.selfTest()` checks that each coach pose passes its own move, and `window.__class.cross()` shows how each pose scores against every other move (nothing scores Perfect on the wrong move; the closest is 0.88). `&mins=0`, `10`, `20` or `30` sets the class length (0 is Quick), and `window.__class.program(20, 0, 1)` lists the parts of a class.

### Thinking challenges (moving and thinking at once)

Settings > **Thinking challenge** adds one short game halfway through a class. It is off until someone turns it on there or on the opening page. The games take turns from class to class:

- **Remember the moves:** watch two moves, then do them in order without the coach. Get them all and the next one has one more, up to four.
- **Coach says:** make the move only when the coach says "Coach says". Otherwise stay still.
- **Listen for the animal:** open your arms wide for an animal, and stay still for any other word.

Safety choices, because doing two things at once can make balance harder with Parkinson's or in later life, and many people dance alone at home: arms only (no steps, leans or turns), the coach suggests sitting down first unless you already are, the words are also on screen, nobody loses points, and the coach shows the move after 6 seconds. Leave a game with Settings > **Next move**.

With friends, whoever starts the class decides if there is a game. Everyone gets the same one, at a level that suits the whole class, and **each person is judged on their own**: their own result and points, on their own screen. The room server did not change; the page that leads the class sends the plan for the game.

What the evidence says (checked Dec 30, 2026): a [2023 review of 17 trials with 826 people](https://pmc.ncbi.nlm.nih.gov/articles/PMC10525074) found dual-task training improved walking, balance and movement in Parkinson's. A [trial with 121 people](https://www.pubmed.gov/28440888/) found faster walking while multitasking, but no significant change in fall risk. The Parkinson's Foundation [exercise guidelines](https://parkinson.org/sites/default/files/documents/Parkinsons-Exercise-Guidelines-2025.pdf) include it, with supervision matched to the person. For older people in general, a [review of 44 studies with 2,782 people](https://link.springer.com/article/10.1007/s41999-025-01328-3) found better balance and fewer falls, with very low to moderate certainty. These trials mostly trained standing and walking, not seated arm moves, so the app makes no health claim. In particular, don't say it grows brain cells: that is [still debated in people](https://pmc.ncbi.nlm.nih.gov/articles/PMC11271207).

Testing: `?mode=class&test=mimic&brain=1&game=says` (or `remember`, `word`). `&slip=1` falls for the tricky ones, `&slip=2` never moves.

## Class with friends (up to 40 homes, one coach)

![Six people in one class, with a cheer everyone sees](preview-class-friends.png)

![Forty people in one class](preview-class-forty.jpg)

**How to start:**
- **Starting on a TV:** open the page, scan the code with your phone, tap **With friends** and type a name. The phone then shows **Invite friends** and **Start class**.
- **Starting on a phone or computer:** tap **With friends**, type a name and say where you'll watch. For the TV, open the page there and scan its code (or type it). The phone remembers your choice for 30 minutes, so after the scan there is only **Start camera** to tap.
- **Friends** open the link, which says who invited them, type a name, and join. If they start on their TV instead, scanning its code offers your class first when that phone opened your link in the last 6 hours. They can also join partway, or type the 6-character code. Nobody is asked about sitting or standing: turn on **Seated** on the phone or in Settings.
- **Anyone** in the class can press start. There are 12 seconds to put the phone down and find your place.

**Class chat:** comments show beside the dancers, with the sender's name. Type one on the phone or computer, tap a ready-made one, or speak it: turn on **Speak comments** on the phone, then say "Goji go" or "Okay Goji" and your comment. The coach and music go quiet while you speak, the words show for 4 seconds, and "Goji stop" takes them back. The sound never leaves the device (see `listen/README.md`, also for how well it hears). Comments aren't stored: people who join later don't see earlier ones. Tap a comment to hide that person on your screen. Each person can send a few at once, then one every 1.5 seconds.

**One link for good:** your class code is kept in your browser, so friends can save the link and use it every time. **Make a new link** under **More** on the home page replaces it. Your name is in the link after the `#`, which browsers don't send to any server.

**Big classes:**
- **A class takes 40 people.** The next new person with the same code gets **Class 2**, then Class 3, up to 25. Each runs on its own, with its own start.
- **Friends are never split up.** An invite link carries its sender's friend group, and a friend always lands in the same class, even if it already has 40 (there are 20 spare places for this). A group holds 8 people. Anyone after that joins as a new person. Typing the code instead of using the link counts as a new person too.
- **The room adjusts.** Up to 6 people it looks as before. With more, the studio gets bigger, the view moves up a little, and everyone stands in rows that fit the free space: a few long rows on a wide screen, more and shorter ones on an upright phone or beside a side panel. Friends stand nearest. Names show where they fit, and the person being cheered always has one.
- **It stays light.** People in the rows are simpler copies (see [people](people/README.md)), slower screens work out fewer new poses per frame, and body points are sent about 4 times a second instead of 12.
- **The class moves on when 4 in 5 have finished**, so it doesn't wait for the last few. Cheers go round, starting with whoever has had fewest, also over several classes.

**Who sees what:**

| Only on your own screen | On everyone's screen |
|---|---|
| The coach's tips, praise and voice | The move the class is doing |
| Your grade for each move, your points and belt | Each person's dancer and chosen name |
| | Now and then, a kind word about one person, by name ("Raj held that beautifully!") |

A shared cheer comes after every second move, or after every move with 4 or more people. Whoever has been named least comes next, and it is always kind: a great move gets a cheer for the move, anyone else gets one for being there. The cheers are in `SHOUTS` in `index.html`.

**Keeping together:** everyone does the same move at the same time. The class moves on when everybody has finished, or after 22 seconds. **Pause** becomes **Rest**: the class carries on and you rejoin when you're ready. The moves are ones that everyone's belt has unlocked, and each person is still scored at their own belt's level. Music speed follows whoever has been there longest. If that person leaves, the next one takes over and the class continues.

**How it works:** every screen connects to the [room server](room-server/README.md) and scores its own dancer. Besides body points (12 times a second, fewer in a big class), it shares the name, a friend group, whether you are seated or resting, your belt level, and whether you have finished the move and earned a star. The belt level is used only to pick the moves and isn't shown to anyone.

**Limits:** friends appear as the person they picked, or as a simple figure in their own colour if they use the Robot, a photo dancer or their own file. Points and belts are saved in the browser that shows the class, so on a TV they belong to the TV.

**Testing:** `?class=CODE&test=mimic` (or `test=fake`) joins with a test dancer. `window.__class.group()` shows the class state. Tested in headless Chrome against a local copy of the server: three people through a whole class, a phone page driving a TV-layout screen, the leader dropping out, joining late, resting, a full class, and six people on Chromium 85. Not tested: real homes, real phones or a real TV.

## A class with a real teacher

![The teacher's screen with forty students](preview-teacher.jpg)

A teacher opens **More**, then **Teach a class** (`?mode=teach`), and gives the class a name and a time. There are no accounts: a secret key stays in the teacher's browser, and **Copy my private teacher link** opens the same class on another device.

- **The class page:** the invite (link, scan code, 6-character code), who is coming next time, the regulars and how many classes each came to, a note to the class, and the plan: ready-made (quick, 10, 20 or 30 minutes) or the teacher's own list of moves.
- **The studio:** everyone as a dancer on one screen. Whoever pressed Help, raised a hand or is having trouble with the move comes first. The teacher can talk to everyone, hold a button to talk to one student only, send one student a few words, pause, go on, take someone out, or press **Everyone watch me**, which pauses the class and makes the teacher's picture big.
- **Students** open the invite, see who teaches and when, tap **I'll be there** or add it to their calendar, and find the class on their home page next time. In class they see the teacher, can raise a hand, and still get the coach's tips. Help always tells the teacher. They wait until the teacher starts.
- **When a class is full** (40, and friends of someone already in it up to 60) there is no second class, because there is one teacher.
- **If the teacher's connection drops** the class waits. Reloading the page and opening the studio again carries on from the same move.

**What is shared:** students see and hear the teacher. The teacher sees each student's dancer, name, the coach's tips for them, and how often they came. Never a student's camera or voice. The teacher's voice and picture are passed on and not kept. The server keeps what the teacher typed, and each person's chosen name and visits. The teacher can remove a person or delete the class, and a class nobody uses for 180 days is deleted.

**Picture and voice** go through the room server (`live.js`), so there is no video service to pay for. The teacher's camera is sent as real video: 720 by 720, 30 pictures a second, about 2.5 Mbit/s for the teacher to send and for each student to receive. The browser makes and opens the video itself (WebCodecs, H.264 or VP8). On a slow line the teacher's page steps down to 540 or 360, so the voice stays on time. A student who falls behind skips to the next whole picture. Browsers that can't open the video (Samsung TVs from 2022 and before, older iPhones) get up to 12 simple pictures a second. Not yet tried with a real teacher, on real phones and TVs, or between homes.

Anyone can make a class. There is no public list, so students only come by invite. A check on who may teach is needed before there is one.

## Asking for help

A red **Help** button is on the phone and on the big screen. It opens a full-screen panel on both, rests the class and stops the music. On a phone the panel has **Call 911**, and buttons to call or text your emergency contact if you chose one (on the phone's first page, or in Settings). The contact's name and number stay on that phone.

A web page can't place a call or send a text by itself, so someone has to tap. After 10 seconds, friends in the class see "Raj asked for help" unless you tap **I'm OK** first. In a class of up to 6 that means everyone. In a bigger class it means your own friend group only, and if you have none there, the panel says that nobody gets a message.

It does not notice a fall, and it is not a medical alert service. 911 is the number for the US and Canada.

## Dancing close to a laptop (no need to fit your legs in)

Most laptop webcams only see from the waist up at a normal distance, so the page no longer needs your legs:

- **Upper body is enough.** When your hips or legs are out of frame, the avatar stands on its own legs and they follow your groove: when your shoulders dip, its knees bend. Side-to-side moves come from your shoulders instead of your hips. If you step back far enough for your legs to show, they switch to real tracking on their own.
- **Framing guide.** A panel in the corner ticks off what the camera can see (Head, Shoulders, Hands, Hips, Legs) and gives one plain tip, such as "move back a little so your hands show when you raise them". It fades once tracking is good and comes back if something drops out. The status chip says **Upper body** or **Tracking**.
- **Widest view.** The camera now opens at 16:9 and zoomed all the way out where the browser allows it. On a phone using the back camera, the page picks the 0.5× ultra-wide lens when the phone lists one. That fits your whole body at about 1.5 to 2 m.
- **Fit my whole body (phones, front camera).** A button in Settings, and on the phone camera screen. It keeps the front camera, so you can still see the screen, and opens it at its widest: the full square picture on iPhone 17 and later, and the taller 16:9 picture on earlier iPhones. With the phone upright at waist height, plan on about 4 to 5 feet (1.2 to 1.5 m) on iPhone 17 and later, and 5 to 6 feet (1.5 to 1.8 m) on earlier ones. These distances are calculated from the lens angle, not measured on a phone. The lens can't go wider than that.
- **Best setup for full-body tracking:** prop a phone 2 to 3 m away as the camera (the phone camera button, or an iPhone as the Mac's webcam), and use the computer or TV as the screen.

## Natural movement

Earlier versions turned each tracked limb to point the same way as yours (forward kinematics). Now the motion is cleaned up in several ways before it reaches the avatar:

- **Steady limbs:** arms and legs keep a constant length instead of stretching and shrinking with tracker noise. Lengths start at typical adult values and adjust to yours whenever the camera sees you clearly.
- **Smoother motion:** every joint is smoothed. Small wobbles are damped, but quick moves come through at full speed, so it doesn't feel laggy. The avatar is drawn a moment (about a tenth of a second) behind the camera so it can glide between camera frames instead of stepping from one to the next.
- **Natural joint ranges:** the head can turn about 57° from the chest and the spine can twist about 45°. Tracking glitches can no longer snap the neck or spin the torso.
- **Weight shift and groove:** when your legs aren't in view, the hips shift under your shoulders as you lean and sway gently side to side on the beat, with a small bounce. The feet stay where they are.
- **Inverse kinematics (rigged avatars):**
  - **Hands:** two-bone arm IK puts the avatar's hands where yours are, relative to your shoulders and scaled to the avatar's arm length. Claps, hands on hips and touching your head line up even when the avatar's proportions differ from yours. In a test clap the hands went from 16 cm apart to 9 cm. A hand near your face goes to the same place on the avatar's face, and arms rest on the body and face instead of going through them.
  - **Reaching forward and across:** one camera guesses depth badly. `armDepth` corrects it from the length of the arm: an arm that looks short is pointing at the camera (a punch), and a hand seen over the chest or by the chin of a folded arm rests there. Scoring uses the corrected arm too.
  - **Fingers:** a second model (MediaPipe Hand Landmarker) looks at a small picture cut out around each hand, one hand at a time, and tells an open hand from a fist or a pointing finger. A change counts only when two looks agree, and only an open palm's tilt is followed, slowly: single looks are too rough and made the hands shake. On a slow device it looks less often, then stops, before the body tracking suffers. Tap the camera view to see its cost and the finger lines. Friends and the big screen get the fingers too (`f` in the packet; older pages ignore it).
  - **Feet:** leg IK plants the feet. They can't sink into the floor, they stay put while you dance and only take a step when your body moves away. The knees bend naturally when your hips dip.
  - The **IK** button switches this on and off so you can compare.

## Music

The dance floor now plays original music that the page makes itself with the browser's sound engine. There are no music files, licences or streaming. It fits the "original music first" plan. There are four styles, set by the opening page's music choice or the **Style** menu: Warm and slow (80 BPM, the default, with softer drums), Groove (110), House (128) and High energy (140). They all use the same four-chord loop, so treat them as placeholders until your own or AI-made tracks are ready.

- Browsers won't play sound until you tap or press a key. Music starts from the door or "Let's go" tap. If the page was opened straight into a mode, the status chip says **Tap anywhere to start the music**.
- **Music** menu: on, quiet, loud, off, or **my own file…** to play any audio file from your computer (it loops). With your own file, set **Style** to the nearest tempo so the beat lights roughly match. Choose **studio music** to go back.
- With the built-in music, the beat lights and the seated foot taps all follow the music's own clock, so they stay in time even when you change style.
- Music plays on the big screen, not on the phone that sends the pose.

## Built for people who don't get to move much

The first time you start a class on your own or dance on this screen, one page shows a few choices. (The big screen and a class with friends skip it.) Something is already picked in every row, so **Let's go** works straight away:

- **Your dancer:** Frank, Ruth, George, Maya, James, Anna, or the simple teal figure. They are realistic people from Microsoft's free Rocketbox library (MIT licence). See [`people/`](people/README.md). The Robot is still in Settings
- **Music:** Calm / Groovy / Upbeat / Fast (80, 110, 128 or 140 BPM)
- **Feel the beat:** Sound, or Sound and lights (turns on **Beat cues**)
- **Thinking game in class:** No thanks (already picked) / Yes, add one. See [Thinking challenges](#thinking-challenges-moving-and-thinking-at-once)

Answers are saved only in that browser, and nothing is sent anywhere. That's a useful point when you talk to clinics and care settings. **Opening choices** in Settings shows the page again. How kindly the coach scores small moves is **Coach scoring** in Settings.

- **Seated mode** (**Seated** in Settings, on the phone that is the camera, or key **S**; it stays as you left it): only the upper body is tracked. The avatar sits on a wooden chair with its legs resting naturally and its feet tapping gently to the beat. The view swings to a three-quarter angle so the seated pose reads clearly. It works for a chair or a wheelchair, and it doesn't matter if the legs, the hips or the chair are out of view.
- **Make my moves bigger** (called Move boost in this guide): makes small movements bigger on screen. It enlarges arm raises, elbow bends and torso leans while keeping the avatar's proportions, so a small shrug or a hand lifted a few centimetres turns into a real dance move.
- **See the beat** (key **B**, called Beat cues in this guide): for Deaf or hard-of-hearing dancers, or a noisy room. A soft ring glows around each mat on every beat, orange on beat 1 and teal on the others, the screen edges glow gently, and four dots at the top count 1-2-3-4. Even at the fastest setting the flashes stay below 3 per second (the photosensitivity safety limit). If the device has "reduce motion" turned on, the edge glow is switched off and the counter and floor pulse stay on.

The beat lights follow the built-in music (see Music above).

## Try it in 2 minutes (Mac mini + TV)

1. Download `index.html` and double-click it so it opens in **Chrome**. Safari may block the camera when a page is opened from a file.
2. Choose **Move on this screen** and allow the camera.
3. Step back about 2 to 3 m so your whole body, feet included, is in view, and dance.
4. For the TV: connect the Mac mini by HDMI (or AirPlay it to the TV) and press **Full screen** or the **F** key.

**Using your iPhone as the camera with zero setup:** the Mac mini can use an iPhone as its webcam (Continuity Camera). Put the iPhone near the Mac on a stand in landscape, with the same Apple ID, Wi-Fi and Bluetooth on. Then pick it from the **Camera** menu at the bottom of the screen. This is the most reliable way to do "phone camera, avatar on TV" today.

Controls: the bottom of the screen only has **← Home** and **⚙ Settings** (plus **Invite** when dancing with a friend). **← Home** always stays on screen; the others fade after a few seconds and come back when you move the mouse or tap. In a class, **Home** sits next to Pause, and Settings has **← Back to class** at the top and bottom. On phones and tablets, **Fit my whole body** is the first thing in Settings. Everything else is in the Settings sheet, grouped as How you dance, Music and beat, Your dancer, and Camera and screen: **Seated**, **Move boost**, **Beat cues** and **Tempo** (see above), **Mirror** (on by default, so it moves like a reflection), **Camera view** (small preview with the tracked skeleton), **Avatar** (Teal figure, a rigged Robot, or your own .glb), **Full screen**. The controls hide after 4 seconds; move the mouse to bring them back.

## Dance with a friend (two homes, one dance floor)

Two people on different computers dance next to each other. Each screen shows **You** (teal) and **Friend** (orange) side by side, in time with the same music.

**How to start (once the page is online, see the next section):**
1. Open the page and tap **More**, then **Move with a friend**. Make your opening choices and allow the camera.
2. A panel shows an invite link, a **Copy** button (and **Share…** on phones), and a 7-letter code. Send the link by text, email or WhatsApp, or read out the code. You can dance while you wait.
3. Your friend opens the link and taps one big **Join the dance** button. If they don't have the link, they can type the code under **I have a code** on the home page.
4. When they arrive, a "Your friend has joined" message pops up and their avatar appears beside yours. The **Invite** button at the bottom brings the panel back.

**What gets shared:** only 33 body points (about 1 KB, 30 times a second), each person's Seated and Move-boost choice, and which dancer they picked (for a dancer made from a photo, the id your friend's browser uses to load it). No video, picture or sound is shared between the computers. Each friend's own Seated and Move-boost settings follow their avatar to the other screen.

**Music in time:** both computers make the same music themselves, so no audio is sent. The person who opened the room first keeps the beat. The other computer measures the delay between them and keeps its music lined up to within a few hundredths of a second. If either person changes **Style**, both change. A song loaded with "my own file…" plays only on that computer and can't be kept in time.

**Who stands where:** whoever opened the room first is on the left on both screens. With Mirror on, when you reach toward your friend, your avatar reaches toward theirs on their screen too.

**If someone drops out:** the other person sees "Your friend left the dance floor" and keeps dancing. The same link works to come back, in either order, so nobody has to start again. A room holds two people; a third person who opens it is told it's full.

**Testing it on one computer:** open the page in two Chrome windows (or one normal and one Incognito window so the opening choices stay separate), choose **Move with a friend** in one, and paste its link into the other. Both windows can share the webcam. Developer shortcut: adding `&test=fake` to a room link replaces the camera with a built-in test dancer, so you can see two avatars without anyone moving.

How it connects: the same free PeerJS matchmaking service the phone mode uses. Each browser takes the room code as its name there; the first one in holds the room and the second connects straight to it over WebRTC. PeerJS also provides a free relay for home networks that block direct links. There are no accounts or servers to set up. The free service has no uptime guarantee, so a real launch should run its own small PeerJS server (one command) or use a paid relay.

## Putting the page online (needed for phone mode and Dance with a friend)

**This page is live at https://gogogo-rooms.paisleymedia-9b4.workers.dev/** since Dec 30, 2026. The Cloudflare Worker in `room-server/` serves the page and the rooms from one address, and every push to `main` publishes both. `.assetsignore` lists what stays out, `_headers` sets how long browsers keep files, and no file may be over 25 MB. GitHub Pages is still on: once it publishes this version, old links there go on to the new address and take your belt, settings and class code along.

To put up a copy of your own, a phone only allows camera access on an `https://` page, so the file needs a web address first. GitHub Pages is free:

1. On github.com, create a **public** repository (e.g. `gogogo-dance`) and upload `index.html`.
2. In the repository, go to **Settings → Pages → Deploy from a branch → main / (root)** and save. After a minute it's live at `https://YOUR-NAME.github.io/gogogo-dance/`.
3. On the TV or computer browser, open that address and choose **Use this as the big screen**.
4. Scan the QR code with your phone (or open the same address and type the code), allow the camera, prop the phone up and dance.
5. For **Dance with a friend**, just open that address on both computers. The invite link it makes already points there.

How it connects: there are two ways, set by `ROOM_SERVER` in `index.html`.

- **Room server (recommended, needs a free Cloudflare account):** the phone and the screen each connect to a small server that passes body points along. They can be on different networks. Setup and cost are in [room-server/README.md](room-server/README.md).
- **Direct link (used while `ROOM_SERVER` is empty):** the two devices find each other through PeerJS's free public server, then link directly over WebRTC. Work, school and mobile networks often block this. Use the same home Wi-Fi for both. After two tries the phone says what to check.

Smart TV browsers vary a lot (some lack WebGL or WebRTC). If yours struggles, use a computer plugged into the TV, or cast a Chrome tab or AirPlay the Mac's screen.

**On a TV (built for a 2022 Samsung, Chromium 85):** the page notices it is on a TV and shows one door, the big screen, and skips the opening choices. Classes work there too, chosen on the phone. The remote's arrows move between buttons, OK presses and Back goes back. The status chip shows how fast the TV is drawing (`picture 30 fps`); under 24 it softens the picture, then drops shadows. If something breaks, the message appears on the TV itself so you can photograph it. Add `?tv=1` to see this layout on a computer. Browsers without import maps load three.js from `vendor/` (see `vendor/README.md`).

**As an app with its own button:** see [tv-app/samsung/README.md](tv-app/samsung/README.md). The version for Samsung's store, with the page inside it, is in [tv-app/store](tv-app/store/README.md).

Tested in Chromium 85 on a computer, with a second browser as the phone and a self-run PeerJS server. Not tested: a real Samsung TV, its remote, its drawing speed, or an iPhone linked to it.

## Put yourself in (a dancer with your face and hair)

![Test faces and the dancers made from them](preview-hero.jpg)

**Put yourself in**, on the home page and under **Settings → Your dancer**, takes one camera picture and makes a dancer with the person's own face and hair. They choose a body (woman or man, and an age), then it guides them ("Come a little closer", "Face a window or a lamp") and takes the picture by itself after a 3 second countdown, so nobody has to reach for the screen. A photo works too. Then they can change the outfit colour, hair, hair colour, glasses and body. Hair is one of three: like the picture, short and neat, or none.

**The head** is built new, in the shape of the person's own: outline and depth come from the face points, the features are painted on from the picture in soft strokes, and the hair's edge, height, width, length and colour come from the hair in the picture. The body is one of the realistic people in plain colours.

**The makeover** is gentle: even studio light instead of the room's, a balanced face, and a hero outfit with a gold star. It doesn't slim anyone or make them younger. It keeps their skin colour, correcting only for coloured lamps, and they can adjust it.

**Privacy:** the picture is worked on in the browser and isn't uploaded. A small face picture, 468 face points, a coarse map of the hair and a few colours stay in that browser until they press **Delete my hero**. When a phone is the camera for a big screen, these go to that screen, through the room server, which doesn't store them. Friends in a class or a room see the ready-made person whose body was chosen, not the face.

How it works is explained at the top of `hero.js`. When the saved recipe changes shape, raise `v` in `hero.js` and in the two places `index.html` checks it. `people/hero/` holds the face map for each person; to make one for a new person, run `people/hero/build/extract.js`, then `masks.py`, and look at the resulting picture.

**Limits:** curls and tied-up hair aren't recognised and come out as plain short hair. Long hair is only made when the picture shows long hair. Hats and head coverings aren't modelled. Strongly coloured light can still tint the hair colour, which can be changed by hand. Not yet tried on a wide range of real faces.

## Make a dancer from a photo

People can turn a full-body photo of themselves into a dancer that copies their moves. The button is on the home page and under **Settings → Your dancer**. It takes a few minutes, carries on if the panel is closed, and survives a reload. A friend in the same room sees the made dancer, and so does the big screen when a phone connects.

It stays hidden until you set up the small server in [`avatar-server/`](avatar-server/README.md) and put its address in `AVATAR_SERVER` near the top of the script in `index.html`.

**This is the one feature that sends a picture off the device.** The photo goes to your server and to Meshy only after the person ticks a consent box. Your server never stores it, and asks Meshy to delete it once the dancer is ready. The finished dancer stays in your storage until the person deletes it. Its owner key is kept in that browser only, so clearing the browser's data means you would have to delete it for them.

## Swapping in your own Blender avatar

1. Give the character a humanoid armature. Any of these bone-naming styles works:
   - **Mixamo** (`mixamorig:Hips`, `LeftArm`, `LeftForeArm`, `LeftUpLeg`, …). The quickest path is to upload your mesh to Mixamo's auto-rigger.
   - **Blender / Rigify deform bones** (`upper_arm.L`, `forearm.L`, `hand.L`, `thigh.L`, `shin.L`, `foot.L`, `toe.L`, `spine…`, `neck`, `head`; a `DEF-` prefix is fine).
2. Character faces the front view (−Y in Blender), feet on the ground, T-pose or A-pose, transforms applied (Ctrl+A → All Transforms).
3. **File → Export → glTF 2.0**, format **glTF Binary (.glb)**, with Skinning on. Animations aren't needed.
4. In the page, choose **Avatar → load my .glb**. It's scaled to 1.75 m automatically. If a required bone isn't found, the status chip lists the bone names it saw, so you can rename them.

**AI-generated characters (no Blender needed for most):** Meshy and Tripo can both rig a character from a prompt or image and export a `.glb`. In their rig settings pick the **Mixamo** skeleton (Tripo also offers **VRM**). Meshy's default 24-bone rig and Unreal-style names (`pelvis`, `upperarm_l`, `thigh_l`…) also load. Models that face away from the camera are turned around automatically. See `rig-tests/` for the test screenshots.

How retargeting works: each frame it turns the tracked hips and shoulders into hip, spine and chest rotations, then aims each upper arm, forearm, hand, thigh, shin and foot bone at the next tracked joint. It only applies the smallest rotation needed, so your rig's rest twist is kept. The same logic carries over to a Unity C# script later.

## Known limits (expected for single-camera tracking)

- Depth (toward and away from the camera) is estimated, so spins and arms crossing the body can wobble.
- If your legs leave the frame, the avatar's legs ease into a standing pose instead of flailing.
- Facial expressions and jumps aren't tracked yet. Fingers are, when the camera has a clear view of the hand; fast punches blur and keep the last hand shape for a moment. Squats and side-to-side moves are.
- Move boost scales arms and torso lean only. Head and leg movements aren't boosted yet.
- In seated mode the legs are posed, not tracked, so leg movements from the chair won't show yet.
- One dancer per camera. **Move with a friend** holds two homes; **Class with friends** holds forty, and opens another class when it is full.
- The friend's avatar arrives about 0.1 to 0.2 s after their real move (network travel), so it is a touch behind the beat. A later version can delay your own music to match.
- A friend's own .glb file shows as the Robot on the other screen, because the file isn't sent. A dancer made from a photo does show.
- Low light and baggy clothes reduce accuracy. A plain background and a well-lit room help a lot.

## What was tested

A class with a real teacher: one teacher and two students in browsers, from the invite to the end screen, a phone with a TV, and 40 connected students, all on one computer with a pretend camera and microphone. Not yet with a real teacher, on real phones or TVs, or between homes.

Make a dancer from a photo, tested in headless Chrome with the server running locally and a stand-in for Meshy: consent, upload, reload partway, dancing with the result, a friend loading it, deleting it, a photo that fails, daily limits, and many simultaneous checks paying for only one rig. The server was moved to version 2 of Meshy's API in December 2026 and its server tests were run again against a stand-in written from Meshy's documentation, with the page itself unchanged. Not tested: the real Meshy service, a real person's photo, the deployed server, or passing a dancer from a phone to the big screen.

Dance with a friend, tested in headless Chrome with two and three separate browser windows and a self-run copy of the PeerJS matchmaking server:
- Two windows find each other from the same link and each shows both avatars side by side, with the room holder on the left on both screens.
- Music stayed in time between the two windows: about 4 to 14 ms apart after the first few seconds, including after a style change.
- A Style change in the guest's window reached the room holder.
- When the room holder closed their window, the guest kept dancing, took over the room, and a third window joined it with the same link.
- The same results with the real camera and pose tracker running (fake camera feed), and with the built-in test dancer.
- Solo mode, the demo floor and the home page still work.

Not tested: two real computers on different home networks using the public PeerJS service (the test machine can't reach it), and real people dancing.

Solo mode, tested in headless Chrome:
- The page loads with no script errors.
- The studio, the simple figure, a Mixamo-named rigged skeleton and the camera and tracker startup all work.
- Mirroring is correct: raising your left hand raises the avatar's arm on the left of the screen.
- The opening choices apply their settings, seated mode works on both avatars, Move boost turns a small arm movement into a large one, and the beat cues show.

Not tested:
- Live tracking of a real person. The test machine has no human video to feed the tracker.
- The phone-to-screen link, and "Dance with a friend" over the public PeerJS service. The test machine's network can't reach that server.
