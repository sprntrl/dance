/* The teacher's own screen (?mode=teach). A teacher makes a class, sends its invite, plans it, and holds it live.

   It uses the page's own class (cls in index.html) as the one that leads: cls moves the class on and sends it round, and here the
   students are drawn in a grid instead of in the studio. What only a teacher does (making the class, seeing how each student gets on,
   talking to one or to all, being seen) is in this file. The server side is in room-server/worker.js.

   There are no accounts. Making a class makes a secret key, which stays in this browser. The private teacher link opens it elsewhere. */
import { openMic, openCam, openFilm, voicePacket, picturePacket, filmPacket } from './live.js?v=1';

let X, root, me = null; // X: what index.html lends us. me: the class that is open, { code, key, info, plan }
const el = (tag, props = {}, ...kids) => { const { cls, ...rest } = props, e = Object.assign(document.createElement(tag), rest); if (cls) e.className = cls; for (const k in props) if (/^(aria|data)-/.test(k)) e.setAttribute(k, props[k]); if (tag === 'button' && !props.type) e.type = 'button'; e.append(...kids.filter(k => k != null && k !== false)); return e; };
const get = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch (e) { return or; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const isKey = k => typeof k === 'string' && /^[A-Z0-9]{32}$/.test(k);
const newKey = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join('');
const mine = () => { const a = get('gogogo-teach', []); return Array.isArray(a) ? a.filter(c => X.isClassCode(c?.code) && isKey(c.key)) : []; };
const keep = c => put('gogogo-teach', [...mine().filter(x => x.code !== c.code), c]);
const PLAN = { own: false, mins: 10, moves: [], auto: true, coach: true, bpm: 80 };
const api = (c, path, method = 'GET', body) => X.classApi(c.code, path, { method, headers: { 'X-Teacher-Key': c.key }, ...(body && { body }) });
const oops = e => e.status ? e.message : 'That did not go through. Check your internet connection and try again.';
const inviteLink = c => X.SITE + '?class=' + c.code;
let toastT; function say(text) { let t = document.getElementById('tToast'); if (!t) document.body.append(t = el('div', { id: 'tToast', role: 'status' })); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 4000); }
function done(btn, text) { const was = btn.dataset.was || (btn.dataset.was = btn.textContent); btn.textContent = text; setTimeout(() => { btn.textContent = was; }, 3000); }

export async function open(lent) {
  X = lent; document.body.append(root = el('main', { id: 'teach' }));
  const [, code, key] = location.hash.match(/^#teacher=([A-Z0-9]{6})\.([A-Z0-9]{32})$/) || []; // the private teacher link
  if (code) { if (!mine().some(c => c.code === code)) keep({ code, key }); history.replaceState(null, '', location.pathname + location.search); }
  const all = mine(); await (all.length ? classPage(all.find(c => c.code === code) || all[all.length - 1]) : form());
}

/* ---------- making or changing a class ---------- */
const field = (label, input, hint) => el('label', { cls: 'field' }, label, input, hint && el('small', {}, hint));
function form(c) {
  const i = c?.info || {}, back = mine().length > 0;
  const teacher = el('input', { maxLength: 24, value: i.teacher || get('gogogo-teacher-name', ''), autocomplete: 'name' }), title = el('input', { maxLength: 40, value: i.title || '', placeholder: 'Tuesday Movers' }), about = el('textarea', { maxLength: 300, rows: 3, value: i.about || '' });
  const next = X.nextTime(i), local = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16), when = el('input', { type: 'datetime-local', value: next ? local(next) : '' }), weekly = el('input', { type: 'checkbox', checked: i.at ? !!i.weekly : true });
  const err = el('p', { cls: 'err', role: 'alert' }), go = el('button', { cls: 'main', type: 'submit' }, c ? 'Save' : 'Make my class');
  const f = el('form', { cls: 'tform' }, el('h1', {}, c ? 'Change your class' : 'Teach your own class'),
    !c && el('p', { cls: 'dim' }, 'You lead it live. Your students join from home with your invite, and you see everyone as a dancer on one screen.'),
    field('Your name', teacher, 'Students see this.'), field('Name of the class', title), field('When is it?', when, 'You can leave this empty and add a time later.'), el('label', { cls: 'tick' }, weekly, 'Every week at this time'),
    field('About the class (optional)', about, 'For example: gentle, seated is fine, bring some water.'), err, el('div', { cls: 'row' }, go, (c || back) && el('button', { onclick: () => c ? classPage(c) : classPage(mine().at(-1)) }, 'Cancel'), !back && el('button', { onclick: () => { location.href = location.pathname; } }, '← Home')));
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = ''; if (!teacher.value.trim()) { err.textContent = 'Type your name first.'; return teacher.focus(); } if (!title.value.trim()) { err.textContent = 'Give your class a name.'; return title.focus(); }
    go.disabled = true; const d = when.value ? new Date(when.value) : null, body = { teacher: teacher.value, title: title.value, about: about.value, note: i.note || '', mins: i.mins || 0, ...(d && { when: when.value.slice(0, 16), at: +d, weekly: weekly.checked, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) };
    try {
      let it = c || { code: X.newCode(6), key: newKey() };
      for (let n = 0; ; n++) try { it.info = await api(it, '', 'PUT', body); break; } catch (x) { if (c || x.status !== 409 || n > 3) throw x; it = { code: X.newCode(6), key: it.key }; } // that code was taken
      put('gogogo-teacher-name', teacher.value.trim()); if (!keep({ code: it.code, key: it.key })) say('This browser is not saving anything. Copy your private teacher link before you close the page.');
      classPage(it);
    } catch (x) { err.textContent = oops(x); go.disabled = false; }
  };
  root.className = ''; root.replaceChildren(f); if (!c) (teacher.value ? title : teacher).focus();
}

/* ---------- the class's own page: invite, people, plan ---------- */
async function classPage(c) {
  root.className = '';
  if (!c.info) root.replaceChildren(el('p', { cls: 'dim' }, 'Opening your class…'));
  try { c.info = await api(c, ''); } catch (e) {
    if (e.status === 404) { put('gogogo-teach', mine().filter(x => x.code !== c.code)); return mine().length ? classPage(mine().at(-1)) : form(); }
    return root.replaceChildren(el('div', { cls: 'tform' }, el('p', { cls: 'err' }, oops(e)), el('button', { cls: 'main', onclick: () => classPage(c) }, 'Try again')));
  }
  if (!c.info.mine) { root.replaceChildren(el('div', { cls: 'tform' }, el('p', { cls: 'err' }, 'This teacher link is not the right one for the class.'), el('button', { onclick: () => { put('gogogo-teach', mine().filter(x => x.code !== c.code)); location.href = location.pathname; } }, '← Home'))); return; }
  me = c; c.plan = { ...PLAN, ...get('gogogo-plan-' + c.code, {}) }; c.plan.moves = c.plan.moves.filter(goodItem);
  const i = c.info, next = X.nextTime(i), coming = X.comingTo(i, next), others = mine().filter(x => x.code !== c.code);
  const save = el('button', {}, 'Save the note'), note = el('textarea', { maxLength: 300, rows: 3, value: i.note, placeholder: 'Lovely class today! Next week we add a new dance.', 'aria-label': 'A note to your class' });
  save.onclick = async () => { save.disabled = true; try { c.info = await api(c, '', 'PUT', { ...i, note: note.value }); i.note = c.info.note; done(save, 'Saved'); } catch (e) { say(oops(e)); } save.disabled = false; };
  const people = el('ul', { cls: 'folk' }), drawPeople = () => people.replaceChildren(...[...c.info.people].filter(p => p.n).sort((a, b) => b.n - a.n).map(p => {
    const x = el('button', { cls: 'textbtn', 'aria-label': `Take ${p.name} off the list` }, 'Remove'); x.onclick = async () => { if (x.textContent === 'Remove') { x.textContent = 'Sure?'; return setTimeout(() => { x.textContent = 'Remove'; }, 4000); } try { c.info = await api(c, '/remove', 'POST', { id: p.id }); drawPeople(); } catch (e) { say(oops(e)); } };
    return el('li', {}, el('b', {}, p.name), el('span', {}, `${p.n} ${p.n > 1 ? 'classes' : 'class'}, last on ${new Date(p.last).toLocaleDateString([], { month: 'short', day: 'numeric' })}`), x);
  })); drawPeople();
  const link = inviteLink(c), words = `Join my class "${i.title}" on GoGoGo${next ? ', ' + X.sayTime(next) : ''}. Tap the link, type your name, and dance along from home: ${link}`;
  const copy = async (b, text) => { try { await navigator.clipboard.writeText(text); done(b, 'Copied'); } catch (e) { say('Your browser did not allow copying. Select the link and copy it.'); } };
  const qr = el('div', { cls: 'tqr', role: 'img', 'aria-label': 'A code that opens your invite' }); if (window.qrcode) { const q = qrcode(0, 'M'); q.addData(link); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  const del = el('button', { cls: 'textbtn' }, 'Delete this class'); del.onclick = async () => { if (del.textContent !== 'Tap again to delete it for everyone') { del.textContent = 'Tap again to delete it for everyone'; return setTimeout(() => { del.textContent = 'Delete this class'; }, 5000); } try { await api(c, '', 'DELETE'); put('gogogo-teach', mine().filter(x => x.code !== c.code)); mine().length ? classPage(mine().at(-1)) : form(); } catch (e) { say(oops(e)); } };
  root.replaceChildren(
    el('header', { cls: 'thead' }, el('div', {}, el('h1', {}, i.title), el('p', { cls: 'dim' }, next ? X.sayTime(next) + (i.weekly ? ', every week' : '') : 'No time set yet')), el('div', { cls: 'row' }, el('button', { cls: 'main', onclick: () => studio(c) }, 'Open the studio'), el('button', { onclick: () => form(c) }, 'Change name or time'))),
    el('div', { cls: 'tcols' },
      el('section', {}, el('h2', {}, 'Invite your students'),
        el('div', { cls: 'invite' }, qr, el('div', {}, el('input', { readOnly: true, value: link, 'aria-label': 'Your invite link', onfocus: e => e.target.select() }), el('div', { cls: 'row' }, el('button', { cls: 'main', onclick: e => copy(e.currentTarget, words) }, 'Copy the invite'), navigator.share ? el('button', { onclick: () => navigator.share({ title: i.title, text: words }).catch(() => {}) }, 'Share') : el('a', { cls: 'btn', href: `mailto:?subject=${encodeURIComponent(i.title)}&body=${encodeURIComponent(words)}` }, 'Email it')), el('p', { cls: 'dim' }, 'Or they type the code ', el('b', {}, c.code), '. The link stays the same every week, and only people you send it to can find the class.'))),
        el('h2', {}, 'Coming next time'), el('p', { cls: coming.length ? '' : 'dim' }, coming.length ? `${coming.length}: ${coming.join(', ')}` : next ? 'Nobody has said yes yet. Students tap “I\'ll be there” on your invite.' : 'Set a time, so students can say they are coming.'),
        el('h2', {}, 'Your regulars'), people, !people.childElementCount && el('p', { cls: 'dim' }, 'After your first class you see here who came, and how often.'),
        el('h2', {}, 'A note to your class'), el('p', { cls: 'dim' }, 'Students see it on the invite and when a class ends.'), note, el('div', { cls: 'row' }, save)),
      planner(c)),
    el('footer', { cls: 'tfoot' }, ...others.map(o => el('button', { onclick: () => classPage(o) }, 'Open class ' + o.code)), el('button', { onclick: () => form() }, 'Make another class'), el('button', { onclick: e => copy(e.currentTarget, X.SITE + '?mode=teach#teacher=' + c.code + '.' + c.key) }, 'Copy my private teacher link'), el('span', { cls: 'dim' }, 'It opens this page on your other devices. Anyone who has it can run your class, so don\'t send it to students.'), del, el('button', { cls: 'textbtn', onclick: () => { location.href = location.pathname; } }, '← Home')));
}
const goodItem = id => ['breathe', 'water'].includes(id) || X.MOVES.some(m => m.id === id);
const nameOfItem = id => X.itemOf(id)?.name || '';
function planner(c) {
  const p = c.plan, box = el('section', { cls: 'planner' }), keepPlan = () => { put('gogogo-plan-' + c.code, p); draw(); };
  const choice = (name, on, text, sub, pick) => el('label', { cls: 'choice' + (on ? ' on' : '') }, el('input', { type: 'radio', name, checked: on, onchange: pick }), el('span', {}, el('b', {}, text), sub && el('small', {}, sub)));
  const draw = () => box.replaceChildren(...[el('h2', {}, 'Plan the class'),
    choice('plan', !p.own, 'Ready-made', 'Warm-up, moves, dances and a cool-down, matched to your students', () => { p.own = false; keepPlan(); }),
    !p.own && el('div', { cls: 'row sub' }, ...X.MINUTES.map(m => el('button', { 'aria-pressed': p.mins === m, onclick: () => { p.mins = m; keepPlan(); } }, m ? m + ' min' : 'Quick'))),
    choice('plan', p.own, 'My own moves', 'Pick them in the order you want', () => { p.own = true; keepPlan(); }),
    p.own && el('div', { cls: 'sub' }, el('ol', { cls: 'order' }, ...p.moves.map((id, n) => el('li', {}, nameOfItem(id), el('button', { cls: 'textbtn', 'aria-label': `Take out ${nameOfItem(id)}`, onclick: () => { p.moves.splice(n, 1); keepPlan(); } }, 'Take out')))), !p.moves.length && el('p', { cls: 'dim' }, 'Tap moves below to add them.'),
      el('div', { cls: 'moves' }, ...['breathe', 'water', ...X.MOVES.map(m => m.id)].map(id => el('button', { disabled: p.moves.length >= 40, onclick: () => { p.moves.push(id); keepPlan(); } }, nameOfItem(id))))),
    el('h3', {}, 'Moving on'), el('div', { cls: 'row' }, el('button', { 'aria-pressed': p.auto, onclick: () => { p.auto = true; keepPlan(); } }, 'When everyone is done'), el('button', { 'aria-pressed': !p.auto, onclick: () => { p.auto = false; keepPlan(); } }, 'When I press Next')),
    el('h3', {}, 'The recorded coach'), el('div', { cls: 'row' }, el('button', { 'aria-pressed': p.coach, onclick: () => { p.coach = true; keepPlan(); } }, 'Explains and gives tips'), el('button', { 'aria-pressed': !p.coach, onclick: () => { p.coach = false; keepPlan(); } }, 'Silent, I do the talking')), el('p', { cls: 'dim' }, 'The coach still shows every move on screen, and goes quiet whenever you speak.'),
    el('h3', {}, 'Music'), el('div', { cls: 'row' }, ...[[80, 'Calm'], [110, 'Groovy'], [128, 'Upbeat'], [140, 'Fast']].map(([b, t]) => el('button', { 'aria-pressed': p.bpm === b, onclick: () => { p.bpm = b; keepPlan(); } }, t)))].filter(Boolean));
  draw(); return box;
}

/* ---------- the studio: the live class ---------- */
let T = null; // the live screen, while it is open
const LOW = 0.6; // below this, a move needs some help
async function studio(c) {
  const { cls, THREE, S, music } = X; music.unlock(); S.musicVol = 0; S.bpm = c.plan.bpm; music.tempo(S.bpm); X.playMusic(false); X.stayAwake();
  T = { c, tiles: new Map(), info: new Map(), pick: null, talk: null, all: false, helps: new Map(), order: '', seq: Math.floor(Date.now() / 1000) % 1e7 * 100, film: { h: 0, v: 0, none: 0 }, /* goes up even when this page is reloaded */ came: new Set() };
  const b = (id, text, props = {}) => T[id] = el('button', props, text);
  T.name = el('h1', {}, c.info.title); T.sub = el('p', { cls: 'dim', role: 'status' }, 'Connecting…'); T.grid = el('div', { cls: 'tgrid' }); T.side = el('aside', {}); T.alert = el('div', { cls: 'talert', role: 'alert' });
  T.video = el('video', { muted: true, playsInline: true, autoplay: true }); T.meter = el('i'); T.canvas = el('canvas', { id: 'teachCanvas' }); T.feed = el('div', { cls: 'tfeed', role: 'log', 'aria-label': 'What your students write' });
  T.canvas.setAttribute('aria-hidden', 'true'); T.one = el('div', { cls: 'tone' });
  b('startB', 'Start the class', { cls: 'main', onclick: start }); b('holdB', 'Pause', { onclick: () => hold(!cls.st.hold) }); b('nextB', 'Next', { onclick: () => { hold(false); cls.next(); } }); b('followB', 'Everyone watch me', { 'aria-pressed': false, onclick: () => follow(!cls.st.big) }); b('endB', 'End class', { cls: 'textbtn', onclick: end }); b('leaveB', 'Leave', { cls: 'textbtn', onclick: leave });
  b('allB', 'Talk to everyone', { cls: 'talk', 'aria-pressed': false, onclick: async () => { if (!T.mic && !await media({ audio: true })) return; T.all = !T.all; drawMine(); } }); b('camB', 'Camera on', { onclick: () => T.cam ? camOff() : media({ video: true }) });
  T.tune = el('select', { 'aria-label': 'Music on your side', onchange: e => { S.musicVol = +e.target.value; music.unlock(); X.playMusic(S.musicVol > 0); } }, ...[[0, 'Music for you: off'], [0.25, 'Music for you: quiet'], [0.6, 'Music for you: on']].map(([v, t]) => el('option', { value: v }, t)));
  const text = el('input', { maxLength: 140, placeholder: 'Write to the class', 'aria-label': 'Write to the class', autocomplete: 'off' }), write = el('form', { cls: 'twrite' }, text, el('button', { type: 'submit' }, 'Send')); write.onsubmit = e => { e.preventDefault(); if (cls.say(text.value)) text.value = ''; };
  T.side.append(T.one, T.feed, write, el('div', { cls: 'tme' }, el('div', { cls: 'tcam' }, T.video, el('div', { cls: 'meter', 'aria-hidden': 'true' }, T.meter)), el('div', {}, T.allB, el('div', { cls: 'row' }, T.camB, T.tune)), T.mineNote = el('p', { cls: 'dim', role: 'status' })));
  root.className = 'live'; root.replaceChildren(el('div', { cls: 'tbar' }, el('div', { cls: 'tnow' }, T.name, T.sub), el('div', { cls: 'row' }, T.startB, T.holdB, T.nextB, T.followB, T.endB, T.leaveB)), T.alert, T.grid, T.side, T.canvas);
  stage(); lead(c); drawOne(); drawMine(); draw(); media({ video: true, audio: true });
}
const live = () => !['lobby', 'done'].includes(X.cls.st.ph);

// make the page's class the leading one, drawn here
let borrowed = null;
function lead(c) {
  const { cls } = X; if (!borrowed) borrowed = { hear: cls.hear, drive: cls.drive, start: cls.start, move: cls.move, people: cls.people };
  Object.assign(cls, {
    teaching: true, active: true, crowd: true, code: c.code, g: '', joining: false, n: 0, apart: false, list: [], me: 'teacher', st: cls.fresh(), friends: new Map(), mine: { fin: '', k: '' }, driven: performance.now(), listen: 0, note: '', shut: false,
    spread() {}, place() {}, props() {}, tellPhone() {}, lobby: draw,
    tell() { if (!this.active) return; this.sendSt(); save(); draw(); },
    sendSt() { this.link.send({ t: 'st', ...this.st, moves: this.st.mins ? [] : this.st.moves, pt: +this.pt.toFixed(2), bpm: X.S.bpm, beat: X.music.beat() ?? performance.now() / 6e4 * X.S.bpm }, true); },
    people(m) { borrowed.people.call(this, m); for (const p of this.list) T.came.add(p.name); drawOne(); this.sendSt(); },
    hear(m, from) { if (!m || typeof m !== 'object') return; if (m.t === 'top') return top(m, from); if (m.t === 'help') return asked(m, from); if (m.t === 'st' || m.t === 'start') return; borrowed.hear.call(this, m, from); },
    drive() { if (!c.plan.auto && ['try', 'game'].includes(this.st.ph)) { this.driven = performance.now(); return; } borrowed.drive.call(this); },
    move(...a) { hold(false, true); this.st.big = false; borrowed.move.apply(this, a); order(); },
    said(m, from) { const t = X.cleanText(m.text); if (!t) return false; const f = this.friends.get(from); note(from === 'teacher' ? (m.only ? `You to ${this.nameOf(m.only) || 'a student'}` : 'You') : this.nameOf(from), t, f && X.FRIEND_COLOURS[f.ci][0], from); return true; },
    say(text) { const m = { t: 'say', id: X.newCode(8), text: X.cleanText(text) }; return !!m.text && this.link.send(m, true) && this.said(m, 'teacher'); },
  });
  const was = get2('gogogo-teach-live'); // this page was reloaded in the middle of a class: carry on from there
  if (was && was.code === c.code && Date.now() - was.at < 10 * 6e4) { cls.st = was.st; cls.t0 = performance.now() - was.pt * 1000 - (was.st.hold ? 0 : Date.now() - was.at); } else cls.st.run = Math.floor(Date.now() / 1000); // always newer than the class before
  cls.link = X.joinRoom(c.code, 'teacher', {
    data: d => { if (d?.film) T.film = d.film; if (d?.whole) T.shoot?.whole(); if (d?.cls) cls.people(d.cls); else if (d?.whole) return; else for (const x of Array.isArray(d?.all) ? d.all : [d]) if (x?.m && typeof x.from === 'string') cls.hear(x.m, x.from); },
    lost: () => { cls.note = 'Reconnecting. Your students wait for you.'; draw(); },
    closed: n => { cls.note = n === 4410 ? 'You opened this class somewhere else, so this screen has stopped.' : 'The connection closed. Leave, then open the studio again.'; cls.shut = true; draw(); },
  }, '', () => '&tkey=' + c.key);
  T.timers = [setInterval(() => cls.tell(), 1000), setInterval(() => cls.drive(), 250)];
}
const get2 = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };
const save = () => { try { sessionStorage.setItem('gogogo-teach-live', JSON.stringify({ code: T.c.code, st: X.cls.st, pt: X.cls.pt, at: Date.now() })); } catch (e) {} };

function start() {
  const { cls } = X, p = T.c.plan; cls.st.hold = cls.st.big = false; if (p.own && !p.moves.length) return say('Your own plan has no moves yet. Leave the studio to add some.');
  if (p.own) { cls.st = { ...cls.fresh(), run: cls.st.run + 1, ph: 'intro', moves: [...p.moves], brain: false, mins: 0, belt: 0 }; cls.t0 = performance.now(); cls.allDone = 0; } else borrowed.start.call(cls, false, p.mins);
  cls.st.quiet = !p.coach; X.music.unlock(); cls.tell(); order();
}
function hold(on, quiet) {
  const { cls } = X, st = cls.st; if (!live() || !!st.hold === on) return; if (on) { st.hp = +cls.pt.toFixed(2); st.hold = true; } else { cls.t0 = performance.now() - (st.hp || 0) * 1000; st.hold = false; if (st.big) st.big = false; }
  if (!quiet) cls.tell();
}
function follow(on) { const { cls } = X; if (on && !T.cam) return say('Turn your camera on first, so they can see you.'); if (live()) hold(on, true); cls.st.big = on; cls.tell(); }
function end() { if (T.endB.textContent !== 'Tap again to end') { T.endB.textContent = 'Tap again to end'; setTimeout(() => { if (T) T.endB.textContent = 'End class'; }, 4000); return; } X.cls.move('done'); T.endB.textContent = 'End class'; }
function leave() {
  const { cls } = X; if (live() && T.leaveB.textContent !== 'Leave during class?') { T.leaveB.textContent = 'Leave during class?'; setTimeout(() => { if (T) T.leaveB.textContent = 'Leave'; }, 4000); return; }
  T.timers.forEach(clearInterval); cls.link.stop(); T.stop = true; micOff(); camOff(); T.stream.getTracks().forEach(t => t.stop()); X.playMusic(false); T.renderer.dispose(); try { sessionStorage.removeItem('gogogo-teach-live'); } catch (e) {}
  location.href = location.pathname + '?mode=teach' + X.keepTest(); // a clean start, like leaving a class
}

/* ---- your camera and microphone ---- */
async function media(want) {
  T.stream = T.stream || new MediaStream(); let ok = true;
  for (const [k, ask] of [['video', { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }], ['audio', { echoCancellation: true, noiseSuppression: true, autoGainControl: true }]]) {
    if (!want[k] || (k === 'video' ? T.cam : T.mic)) continue;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ [k]: ask }), t = s.getTracks()[0]; if (!T || T.stop) return t.stop(); T.stream.addTrack(t);
      if (k === 'video') { T.video.srcObject = new MediaStream([t]); await T.video.play().catch(() => {}); drawOne(true);
        // real video for everyone who can play it, and simple pictures only if someone can't
        const kind = () => { const { h, v } = T.film, ok = k => !T.shoot?.cant.has(k); return h && ok('h') && (h >= v || !ok('v')) ? 'h' : v && ok('v') ? 'v' : ''; }; T.kind = kind;
        T.shoot = openFilm(T.video, { kind, waiting: () => X.cls.link.waiting, piece: (d, whole, k) => { X.cls.link.bytes(filmPacket(++T.seq, d, whole, k), 1e9); T.shot = (T.shot || 0) + 1; T.shotBytes = (T.shotBytes || 0) + d.length; } });
        T.cam = openCam(T.video, async p => X.cls.link.bytes(await picturePacket(T.jpg = (T.jpg || T.seq) + 1, p)), () => { const { h, v, none } = T.film, k = T.shoot && kind(); return none > 0 || X.cls.list.length > (k === 'h' ? h : k === 'v' ? v : 0); }); t.onended = camOff; }
      else T.mic = await openMic(new MediaStream([t]), { level: v => { T.meter.style.transform = `scaleX(${v.toFixed(2)})`; }, piece: d => { const to = T.talk ? [T.talk] : T.all ? [] : null; if (to) { X.cls.link.bytes(voicePacket(to, d), 120000); T.sent = (T.sent || 0) + 1; } } });
    } catch (e) { console.warn(k, e); ok = false; T.why = k === 'video' ? 'Your camera is off, so students only hear you. Allow the camera for this page in your browser to be seen.' : 'Your microphone is off. Allow it for this page in your browser, then tap Talk to everyone.'; }
  }
  if (ok) T.why = ''; drawMine(); return ok;
}
function camOff() { T.cam?.stop(); T.shoot?.stop(); T.cam = T.shoot = null; drawOne(true); T.stream?.getVideoTracks().forEach(t => { t.stop(); T.stream.removeTrack(t); }); T.video.srcObject = null; if (X.cls.st.big) follow(false); drawMine(); }
function micOff() { T.mic?.stop(); T.mic = null; T.stream?.getAudioTracks().forEach(t => t.stop()); }
function drawMine() {
  T.allB.setAttribute('aria-pressed', T.all); T.allB.textContent = T.all ? 'Everyone hears you' : 'Talk to everyone'; T.camB.textContent = T.cam ? 'Turn camera off' : 'Turn camera on'; T.side.classList.toggle('cam', !!T.cam);
  const who = T.talk && X.cls.nameOf(T.talk); T.mineNote.textContent = who ? `Only ${who} hears you now.` : T.why || (T.all ? 'Tap again to go quiet.' : 'Nobody hears you until you tap Talk to everyone, or hold a student\'s button.');
}

/* ---- the students ---- */
const topOf = id => T.info.get(id) || {};
function top(m, from) { const was = topOf(from); T.info.set(from, { live: m.live === true, s: Number.isFinite(m.s) ? m.s : null, tip: X.cleanText(m.tip).slice(0, 60), hand: m.hand === true }); if (m.hand === true && !was.hand) { chime([880]); order(); } draw(); }
// an answer to Help: a sound, a banner that stays, and that student is picked
function asked(m, from) {
  const name = X.cls.nameOf(from); if (!name || typeof m.id !== 'string') return;
  if (!m.on) { if (T.helps.delete(from)) say(`${name} is OK now`); } else if (T.helps.get(from)?.id !== m.id) { T.helps.set(from, { id: m.id, name }); chime([660, 880, 660, 880]); pick(from); order(); }
  drawAlert(); draw();
}
function drawAlert() {
  T.alert.replaceChildren(...[...T.helps].map(([id, h]) => el('div', {}, el('b', {}, `${h.name} pressed Help`), el('span', {}, h.ack ? `We told ${h.name} that you will call.` : 'Talk to them now, or call them. If you can\'t reach them and think they are in danger, call 911 and give their address.'), !h.ack && el('button', { onclick: () => { h.ack = true; X.cls.link.send({ to: [id], m: { t: 'help', ack: h.id } }, true); drawAlert(); } }, 'I\'ll call them'), el('button', { onclick: () => { T.helps.delete(id); drawAlert(); draw(); } }, 'Close'))));
}
function chime(notes) { const x = X.music.ctx; if (!x) return; notes.forEach((f, i) => { const o = x.createOscillator(), g = x.createGain(), t = x.currentTime + i * 0.3; o.frequency.value = f; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g).connect(x.destination); o.start(t); o.stop(t + 0.3); }); }
// what to say about someone: [words, kind]. kind: help, hand, low, off, good
function state(id) {
  const { cls } = X, f = cls.friends.get(id), i = topOf(id), trying = cls.st.ph === 'try' && !cls.st.hold;
  if (T.helps.has(id)) return ['Needs help', 'help']; if (i.hand) return ['Hand up', 'hand']; if (f?.me.rest) return ['Resting', 'off']; if (i.live === false) return ['Out of view', 'off'];
  if (trying && f?.me.fin === cls.key) return [f.me.k === 'star' ? 'Did it' : 'Done', 'good']; if (trying && i.s != null && i.s < LOW && i.tip) return [i.tip, 'low']; return ['', ''];
}
const RANK = { help: 0, hand: 1, low: 2 };
// those who need you come first. Only sorted now and then, so nobody jumps away while you look at them
function order() { if (!T) return; T.sort = X.cls.list.map((p, i) => [RANK[state(p.id)[1]] ?? 3, i, p.id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(a => a[2]); }
function draw() {
  if (!T || !X.cls.link) return; const { cls } = X, { st, list } = cls, on = live(), c = T.c;
  const mv = on && X.itemOf(st.moves[st.i]); T.name.textContent = !on ? c.info.title : st.ph === 'intro' ? 'Welcome' : st.ph === 'cheer' ? 'A cheer for the class' : `${mv.name}, ${st.i + 1} of ${st.moves.length}`;
  const after = on && st.moves[st.i + 1], left = st.mins ? Math.max(1, Math.round((st.mins * 60 - (st.el || 0) - cls.pt) / 60)) : 0;
  T.sub.textContent = cls.note || (!list.length ? 'You are live. Waiting for your students to join.' : `${list.length} ${list.length > 1 ? 'students' : 'student'} here` + (st.ph === 'done' ? '. The class has finished. Stay and chat, or start another.' : !on ? '. Say hello, then start when you are ready.' : (st.big ? '. Everyone is watching you.' : st.hold ? '. The class is paused.' : after ? `. Next: ${nameOfItem(after)}` : '. Last one') + (left ? `. About ${left} min left` : '')));
  T.startB.textContent = st.ph === 'done' ? 'Start another' : 'Start the class'; for (const [k, v] of [['startB', !on], ['holdB', on && !st.big], ['nextB', on], ['endB', on]]) T[k].classList.toggle('hidden', !v); T.startB.disabled = cls.shut || !list.length;
  T.holdB.textContent = st.hold ? 'Continue' : 'Pause'; T.followB.textContent = st.big ? 'Back to the class' : 'Everyone watch me'; T.followB.setAttribute('aria-pressed', !!st.big);
  if (!T.sort || T.sort.length !== list.length || list.some(p => !T.sort.includes(p.id))) order();
  for (const [id, t] of T.tiles) if (!list.some(p => p.id === id)) { t.box.remove(); T.tiles.delete(id); T.info.delete(id); T.helps.delete(id) && drawAlert(); }
  for (const p of list) {
    let t = T.tiles.get(p.id); if (!t) { t = { box: el('button', { cls: 'tile', onclick: () => pick(p.id) }), pic: el('div', { cls: 'pic' }), name: el('b'), note: el('span') }; t.box.append(t.pic, t.name, t.note); T.tiles.set(p.id, t); }
    const [all, kind] = state(p.id), text = kind === 'low' ? (all.match(/\b(left|right) (arm|elbow|hand|fist)\b/i)?.[0] || all).replace(/^./, c => c.toUpperCase()) : all; /* the whole tip is in the panel */ if (t.name.textContent !== p.name) t.name.textContent = p.name; if (t.note.textContent !== text) t.note.textContent = text; t.box.className = 'tile ' + kind + (T.pick === p.id ? ' on' : ''); t.box.setAttribute('aria-pressed', T.pick === p.id);
  }
  const key = T.sort.join(); if (key !== T.order) { T.order = key; T.grid.append(...T.sort.map(id => T.tiles.get(id)?.box).filter(Boolean)); fit(); }
  T.grid.classList.toggle('empty', !list.length); oneNote();
}
// as many columns as make the tiles biggest
function fit() {
  const n = Math.max(1, T.tiles.size), w = T.grid.clientWidth, h = T.grid.clientHeight, phone = innerWidth < 800; let best = [0, 1];
  for (let k = 1; k <= n; k++) { const rows = Math.ceil(n / k), s = Math.min(w / k, (h - rows * 34) / rows); if (s > best[0]) best = [s, k]; }
  T.grid.style.gridTemplateColumns = `repeat(${phone ? Math.max(2, Math.min(4, best[1])) : Math.max(best[1], Math.floor(w / 420))}, minmax(0, 1fr))`;
}
function pick(id) { T.pick = T.pick === id ? (T.helps.has(id) ? id : null) : id; drawOne(); draw(); }
function drawOne(again) {
  if (again && !T.pick) T.oneKey = null;
  const { cls } = X, id = T.pick, p = cls.list.find(q => q.id === id); if (id && !p) T.pick = null; const key = p ? id + p.name : ''; if (key === T.oneKey) return; T.oneKey = key; T.big = null; stopTalk();
  T.one.classList.toggle('none', !p); if (!p) {
    const v = T.video.srcObject && el('video', { muted: true, playsInline: true, autoplay: true, srcObject: T.video.srcObject });
    return T.one.replaceChildren(...(v ? [el('h2', {}, 'What your students see'), el('div', { cls: 'self' }, v), el('p', {}, 'Step back until your head and feet both fit, with room to open your arms. Light from the front looks best.')] : []), el('p', { cls: 'dim' }, 'Tap a student to see them up close and talk to just them.'));
  }
  const talk = el('button', { cls: 'talk main' }, `Hold to talk to ${p.name}`), on = async e => { if (e.type === 'keydown' && (e.repeat || ![' ', 'Enter'].includes(e.key))) return; e.preventDefault(); if (!T.mic && !await media({ audio: true })) return; T.talk = id; talk.classList.add('on'); talk.textContent = `Talking to ${p.name}`; drawMine(); };
  T.off = () => { talk.classList.remove('on'); talk.textContent = `Hold to talk to ${p.name}`; };
  talk.onpointerdown = e => { talk.setPointerCapture?.(e.pointerId); on(e); }; talk.onkeydown = on; talk.onpointerup = talk.onpointercancel = talk.onkeyup = talk.onblur = stopTalk; talk.oncontextmenu = e => e.preventDefault();
  T.lower = el('button', { onclick: () => { cls.link.send({ to: [id], m: { t: 'lower' } }, true); } }, 'Hand answered'); T.oneText = el('p', { role: 'status' });
  const send = t => { const m = { t: 'say', id: X.newCode(8), text: t }; if (cls.link.send({ to: [id], m: { ...m, only: true } }, true)) cls.said({ ...m, only: id }, 'teacher'); };
  const out = el('button', { cls: 'textbtn' }, 'Take out of the class'); out.onclick = () => { if (out.textContent !== 'Tap again to take out') { out.textContent = 'Tap again to take out'; return setTimeout(() => { out.textContent = 'Take out of the class'; }, 4000); } cls.link.send({ kick: id }, true); };
  T.one.replaceChildren(el('h2', {}, p.name), T.big = el('div', { cls: 'pic' }), T.oneText, talk, el('div', { cls: 'row' }, ...['Beautiful!', 'Take your time', 'Try sitting down'].map(t => el('button', { onclick: () => send(t) }, t)), T.lower, out)); oneNote();
}
function oneNote() { if (!T.pick || !T.oneText) return; const [text] = state(T.pick), f = X.cls.friends.get(T.pick), words = [text, f?.me.seated && 'Seated'].filter(Boolean).join(' · ') || 'Doing fine'; if (T.oneText.textContent !== words) T.oneText.textContent = words; T.lower.classList.toggle('hidden', !topOf(T.pick).hand); }
function stopTalk() { if (!T.talk) return; T.talk = null; T.off?.(); drawMine(); }
function note(name, text, colour, from) { const r = el('div', {}, el('b', {}, name + ': '), text); if (colour) r.firstChild.style.color = colour; if (from !== 'teacher') r.onclick = () => { T.pick = from; drawOne(); draw(); }; T.feed.append(r); while (T.feed.childElementCount > 60) T.feed.firstChild.remove(); T.feed.scrollTop = T.feed.scrollHeight; }

/* ---- drawing them: one picture over the whole screen, with a small window for each tile ---- */
function stage() {
  const { THREE, cls } = X, r = T.renderer = new THREE.WebGLRenderer({ canvas: T.canvas, alpha: true, antialias: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20), wood = new THREE.MeshStandardMaterial({ color: 0x8a6540, roughness: 0.8 });
  r.setPixelRatio(Math.min(2, devicePixelRatio)); scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c4a4, 2.3)); const sun = new THREE.DirectionalLight(0xfff4e4, 1.3); sun.position.set(2, 4, 5); scene.add(sun);
  X.setStage({ scene }); // where cls puts its dancers. Not the studio, so the rest of the page leaves it alone
  const chair = () => { const g = new THREE.Group(), part = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(x, y, z); g.add(m); }; part(0.5, 0.045, 0.46, 0, 0.4, 0); for (const x of [-0.22, 0.22]) { part(0.04, 0.39, 0.04, x, 0.195, 0.2); part(0.04, 0.9, 0.04, x, 0.45, -0.21); } part(0.44, 0.07, 0.025, 0, 0.84, -0.21); part(0.44, 0.07, 0.025, 0, 0.66, -0.21); return g; };
  let W = 0, H = 0, last = 0; const T0 = performance.now(), every = +X.params.get('drawms') || 45; // drawms: tests draw less often
  const shot = (f, box) => {
    const b = box.getBoundingClientRect(); if (!f?.av || b.width < 8 || b.bottom < 0 || b.top > H) return; f.g.visible = true; cam.aspect = b.width / b.height; cam.position.set(0, 1.02, 4.7 * Math.max(1, 0.85 / cam.aspect)); cam.lookAt(0, 1.02, 0); cam.updateProjectionMatrix();
    r.setViewport(b.left, H - b.bottom, b.width, b.height); r.setScissor(b.left, H - b.bottom, b.width, b.height); r.render(scene, cam); f.g.visible = false;
  };
  const loop = () => {
    if (!T || T.stop) return; requestAnimationFrame(loop); const now = performance.now(); if (now - last < every) return; last = now;
    if (W !== innerWidth || H !== innerHeight) { r.setSize(W = innerWidth, H = innerHeight, false); fit(); }
    cls.drawRows((now - T0) / 1000, { pulse: 0, count: 0, beat: null }, now); r.setScissorTest(false); r.clear(); r.setScissorTest(true);
    for (const f of cls.friends.values()) { if (f.av && !f.clear) { f.clear = f.av; f.av.group.traverse(o => { if (o.isMesh) o.material.emissiveIntensity = 0; }); } /* paler only in the studio's back rows */ f.g.visible = false; f.tag.visible = false; if (f.me.seated && !f.seat3) f.g.add(f.seat3 = chair()); if (f.seat3) f.seat3.visible = !!f.me.seated; }
    for (const [id, t] of T.tiles) shot(cls.friends.get(id), t.pic); if (T.big && T.pick) shot(cls.friends.get(T.pick), T.big);
  };
  r.autoClear = false; requestAnimationFrame(loop);
}
export const peek = () => T && { st: X.cls.st, list: X.cls.list.map(p => p.name), info: [...T.info], cam: !!T.cam, mic: !!T.mic, sent: T.sent || 0, shot: T.shot || 0, shotBytes: T.shotBytes || 0, film: T.film, kind: T.kind?.(), step: T.shoot?.step, seq: T.seq, helps: [...T.helps.values()], leading: X.cls.leading }; // for tests
