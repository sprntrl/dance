/* GoGoGo room server (Cloudflare Worker): the phone and the big screen both connect here, and it passes body points along.
   Classes with friends meet here too.

   GET /rooms/:code?as=screen&key=...   WebSocket. One screen per code; the key lets that same screen come back
   GET /rooms/:code?as=phone            WebSocket. One phone per room; a newer phone takes over

   The server says { room: { screen, phone } } whenever someone comes or goes. Everything else a phone sends goes to the
   screen, and the other way round. "ping" is answered with "pong". Nothing is stored.

   GET /classes/:code?as=student&v=2&name=...&key=...&g=...   WebSocket. One per home; the key lets the same home come back

   A class takes CLASS people. When it is full, the next new person with the same code goes into class 2, then class 3, up to CLASSES.
   g is a friend group: everyone who came by the same friend's link has the same one. Friends are never split: they go where their group
   is, even when that class has its 40, because the places up to ROOM are kept for them. A group holds GROUP people; whoever comes
   after that is a new person like any other, and starts a group of their own (own). Each class is its own object, named CODE, CODE~2, ... and CODE is also the front desk.

   The server says { cls: { me, n, apart, list: [{ id, name, g }] } } (n: which class, apart: this person's group was full, g: a number per
   group, so a page can tell who is with whom) whenever someone comes or goes, longest here first. Everything else a
   student sends goes to all the others as { m: message, from: id }. Class codes have 6 characters and screen codes 5.

   In a class of more than SMALL people, body points (t: "p") and statuses (t: "me") would be too many to pass on one by one: 40 people
   would each get hundreds of messages a second. So the newest of each is kept, and everyone gets them together a few times a second as
   { all: [{ m, from }, ...] }, their own included. Anything else is still passed on at once. Pages that can read bundles connect with
   v=2; a page from before them can only be in a small class.

   A class can belong to a real teacher. Then it is one class of its own (no class 2), and only the teacher moves it on.

   GET    /api/classes/:code                What the invite page shows. With the X-Teacher-Key header, also who has been coming
   PUT    /api/classes/:code                Make or change the class. The key the teacher sends the first time is the one that counts from then on
   DELETE /api/classes/:code                Delete the class and everything kept about it
   POST   /api/classes/:code/coming         { home, name, for } "I'll be there" (for: which class, in ms), or { home, on: false } to take it back
   POST   /api/classes/:code/remove         { id } The teacher takes someone off the list of people
   GET    /api/classes/:code/calendar.ics   For the student's own calendar
   GET    /classes/:code?as=teacher&tkey=   WebSocket. One per class; a newer one takes over

   The list then also carries teacher: { name, here }. What the teacher sends goes to every student as { m, from: 'teacher' }, or only to some
   with { to: [ids], m }. Students' t: 'top' (how a move is going) and t: 'hand' go to the teacher alone. The teacher's voice and picture are binary:
   voice    in:  1, number of ids (0 = everyone), the ids (8 characters each), sound      out: 1, 1 if only for some, sound
   film     in:  3, flags (1: a whole picture, 2: VP8 and not H.264), 4 bytes that count up, a piece of video     out: the same
   picture  in:  2, 4 bytes that count up, a JPEG, for screens that can't play the film   out: the same
   None is kept. A student's page says which film it can play (film=h, v or hv) and the teacher is told how many can: { film: { h, v, none } }. A piece of
   film only makes sense after the ones before it, so whoever missed some waits for the next whole picture, and the teacher is asked for one: { whole: true }. { kick: id } takes someone out of the class. A student says in t: 'me' which picture came last (vf), so someone on a slow connection gets less film and not a late voice.

   Kept for a teacher's class, and only there: what the teacher typed, a scrambled copy of the key, and per person a chosen name, how many classes they
   came to and when. All of it goes away after KEEP without a class. */

import { DurableObject } from 'cloudflare:workers';

const MAX_MESSAGE = 4096, MAX_PER_SECOND = 60, STUDENT_PER_SECOND = 30, SMALL = 6;
const CLASS = 40, GROUP = 8, ROOM = 60, CLASSES = 25; // people in a class, in a group of friends, in a class with the friends who came late, and classes per code
const QUIET = 20000; // a student sends something every second, so 20 seconds of silence means a dead connection
// close codes the page understands
const TAKEN = 4409, REPLACED = 4410, FULL = 4413, TOO_MUCH = 4429, NOT_YOURS = 4403, OUT = 4404;
const KEEP = 180 * 864e5, PEOPLE = 300, MAX_MEDIA = 400000, BEHIND = 24, FILM_BEHIND = 75; // a class nobody used is deleted after this long, people on a teacher's list, bytes in one picture or piece of voice, pictures or pieces of film a student may be behind

export default {
  async fetch(req, env) {
    const url = new URL(req.url), as = url.searchParams.get('as'), api = url.pathname.match(/^\/api\/classes\/([A-Z0-9]{6})(\/(?:coming|remove|calendar\.ics))?$/);
    if (api) return this.api(req, env, api[1]);
    const taught = as === 'teacher';
    const m = url.pathname.match(as === 'student' || taught ? /^\/classes\/([A-Z0-9]{6})$/ : /^\/rooms\/([A-Z0-9]{5})$/);
    if (!m || !['screen', 'phone', 'student', 'teacher'].includes(as)) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('This address is for WebSockets', { status: 426 });
    if (!origins(env).includes(req.headers.get('Origin'))) return new Response('This page is not allowed to use the rooms', { status: 403 });
    const room = n => env.ROOMS.get(env.ROOMS.idFromName(n > 1 ? m[1] + '~' + n : m[1]));
    if (as !== 'student') return room(1).fetch(req);
    // pages from before there were bundles (no v=2) only know small classes
    const q = k => url.searchParams.get(k) || '', { n, apart } = q('v') === '2' ? await room(1).seat(m[1], q('key'), q('g'), +q('at') || 0) : { n: 1 };
    url.searchParams.set('n', n); url.searchParams.set('apart', apart ? 1 : ''); return room(n || 1).fetch(new Request(url, req)); // n = 0: a teacher's class that is full
  },
  async api(req, env, code) {
    const from = req.headers.get('Origin'), ok = origins(env).includes(from), cors = ok ? { 'Access-Control-Allow-Origin': from, Vary: 'Origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, X-Teacher-Key', 'Access-Control-Max-Age': '86400' } });
    if (!ok && (from || req.method !== 'GET')) return Response.json({ error: 'This page is not allowed' }, { status: 403 }); // a page's own GETs carry no Origin
    const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req), out = new Response(res.body, res);
    for (const k in cors) out.headers.set(k, cors[k]); out.headers.set('Cache-Control', 'no-store'); return out;
  },
};
const origins = env => (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
// one line of plain text of at most n characters; lines: may have line breaks
const clean = (s, n, lines) => [...String(s ?? '').slice(0, n * 4).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, c => c === '\n' && lines ? c : ' ').replace(/[^\S\n]+/g, ' ').trim()].slice(0, n).join('').trim();
const scramble = async key => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map(b => b.toString(16).padStart(2, '0')).join('');
const isKey = k => typeof k === 'string' && /^[A-Z0-9]{20,64}$/.test(k);

// a name people can read: no control or text-direction characters, one line, 14 characters at most
const cleanName = s => [...(s || '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('').trim() || 'Dancer';

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.counts = new WeakMap(); // messages per socket in the current second
    this.heard = new WeakMap(); // when each student last sent something
    this.fresh = new Map(); // big class: id + kind -> the newest message, waiting for the next bundle
    this.timer = null;
    this.line = Promise.resolve(); this.sent = []; // front desk
    this.taught = null; this.pics = new WeakMap(); // a teacher's class, and per student which pictures were sent and which arrived
    ctx.blockConcurrencyWhile(async () => { this.taught = (await ctx.storage.get('taught')) || null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  open(role) { return this.ctx.getWebSockets(role).filter(ws => ws.readyState === WebSocket.OPEN && !ws.deserializeAttachment()?.gone); }
  drop(ws, code, why) { ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true }); try { ws.close(code, why); } catch (e) {} }

  async fetch(req) {
    const url = new URL(req.url), as = url.searchParams.get('as'), key = url.searchParams.get('key') || '';
    if (url.pathname.startsWith('/api/')) return this.api(req, url);
    const mine = as === 'teacher' && await this.isTeacher(url.searchParams.get('tkey')); // before the socket is made, so nobody comes in between
    const { 0: client, 1: ws } = new WebSocketPair(), others = this.open(as);
    if (as === 'student') { this.enter(ws, key, cleanName(url.searchParams.get('name')), url.searchParams.get('v') === '2', url.searchParams.get('g') || '', +(url.searchParams.get('n') ?? 1), url.searchParams.get('own') || '', !!url.searchParams.get('apart'), url.searchParams.get('home'), url.searchParams.get('film') || ''); return new Response(null, { status: 101, webSocket: client }); }
    if (as === 'teacher') {
      if (!mine) { ws.accept(); ws.close(NOT_YOURS, 'not your class'); return new Response(null, { status: 101, webSocket: client }); }
      this.ctx.acceptWebSocket(ws, ['teacher']); this.pics = new WeakMap(); ws.serializeAttachment({ as }); this.heard.set(ws, Date.now());
      others.forEach(o => this.drop(o, REPLACED, 'opened somewhere else')); this.used(); this.announceClass();
      for (const s of this.students()) this.visit(s.deserializeAttachment());
      return new Response(null, { status: 101, webSocket: client });
    }
    if (as === 'screen' && others.some(o => o.deserializeAttachment().key !== key)) { ws.accept(); ws.close(TAKEN, 'another screen has this code'); }
    else {
      this.ctx.acceptWebSocket(ws, [as]); ws.serializeAttachment({ as, key });
      others.forEach(o => this.drop(o, REPLACED, 'opened somewhere else')); this.announce();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  /* ---- a teacher's class ---- */
  async isTeacher(key) { return !!this.taught && isKey(key) && await scramble(key) === this.taught.key; }
  get teacher() { return this.open('teacher')[0]; }
  used() { this.ctx.storage.setAlarm(Date.now() + KEEP); }
  async alarm() { if (this.taught && !this.teacher && !this.students().length) await this.forget(); else if (this.taught) this.used(); }
  async forget() { this.taught = null; this.people = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async folk() { return this.people ||= (await this.ctx.storage.get('people')) || {}; } // home -> { id, name, n: classes, last, for }
  async saveFolk() {
    const all = Object.entries(this.people); if (all.length > PEOPLE) { all.sort((a, b) => (b[1].last || b[1].for || 0) - (a[1].last || a[1].for || 0)); this.people = Object.fromEntries(all.slice(0, PEOPLE)); }
    await this.ctx.storage.put('people', this.people);
  }
  // someone is in the class together with the teacher: that counts as one class, however often they reconnect
  async visit({ home, name }) {
    if (!this.taught || !home || !this.teacher) return; const all = await this.folk(), now = Date.now(), p = all[home] ||= { id: crypto.randomUUID().slice(0, 8), n: 0, last: 0 };
    const again = now - p.last < 6 * 36e5; if (again && p.name === name) return; if (!again) p.n++; Object.assign(p, { name, last: again ? p.last : now }); await this.saveFolk();
  }
  async api(req, url) {
    const no = (status, error) => Response.json({ error }, { status }), what = url.pathname.split('/')[4], key = req.headers.get('X-Teacher-Key'), mine = await this.isTeacher(key);
    let d = {}; if (req.method === 'PUT' || req.method === 'POST') { const text = await req.text(); if (text.length > 8000) return no(413, 'Too long'); try { d = JSON.parse(text); } catch (e) {} if (!d || typeof d !== 'object') d = {}; }
    if (req.method === 'PUT' && !what) {
      if (this.taught ? !mine : !isKey(key) || this.open('student').length) return no(409, 'This code belongs to someone else');
      const title = clean(d.title, 40), teacher = clean(d.teacher, 24), when = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(d.when) && Number.isFinite(d.at) ? { when: d.when, at: d.at, weekly: !!d.weekly, tz: /^[\w+\-/]{1,40}$/.test(d.tz) ? d.tz : 'UTC' } : { when: null };
      if (!title || !teacher) return no(400, 'A class needs a name and a teacher');
      this.taught = { key: this.taught?.key || await scramble(key), made: this.taught?.made || Date.now(), out: this.taught?.out || [], title, teacher, about: clean(d.about, 300, true), note: clean(d.note, 300, true), mins: [0, 10, 20, 30].includes(d.mins) ? d.mins : 0, ...when };
      await this.ctx.storage.put('taught', this.taught); this.used(); this.announceClass(); return this.info(true);
    }
    if (!this.taught) return no(404, 'No teacher has a class with this code');
    if (req.method === 'GET' && !what) return this.info(mine);
    if (req.method === 'GET' && what === 'calendar.ics') return this.calendar(url);
    if (req.method === 'DELETE' && !what) { if (!mine) return no(403, 'Not your class'); await this.forget(); for (const ws of [...this.students(), ...this.open('teacher')]) this.drop(ws, NOT_YOURS, 'the class was deleted'); return Response.json({ ok: true }); }
    if (req.method === 'POST' && what === 'remove') { if (!mine) return no(403, 'Not your class'); const all = await this.folk(); for (const h in all) if (all[h].id === d.id) delete all[h]; await this.saveFolk(); return this.info(true); }
    if (req.method === 'POST' && what === 'coming') {
      if (!isKey(d.home)) return no(400, 'Something is missing'); const all = await this.folk(), p = all[d.home];
      if (d.on === false) { if (p) { p.for = 0; if (!p.n) delete all[d.home]; } }
      else { if (!clean(d.name, 14) || !Number.isFinite(d.for)) return no(400, 'Type your name first'); if (!p && Object.keys(all).length >= PEOPLE) return no(409, 'The list is full'); all[d.home] = { id: crypto.randomUUID().slice(0, 8), n: 0, last: 0, ...p, name: cleanName(d.name), for: d.for }; }
      await this.saveFolk(); return this.info(false);
    }
    return no(404, 'Not found');
  }
  async info(mine) {
    const { key, made, out, ...c } = this.taught, all = Object.values(await this.folk());
    return Response.json({ ...c, here: !!this.teacher, count: this.students().length, coming: all.filter(p => p.for).map(p => ({ name: p.name, for: p.for })), ...(mine && { mine: true, people: all.map(({ id, name, n, last }) => ({ id, name, n, last })) }) });
  }
  calendar(url) {
    const { title, teacher, when, tz, weekly, mins } = this.taught; if (!when) return new Response('No time yet', { status: 404 });
    const esc = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), code = url.pathname.split('/')[3], link = `${url.origin}/?class=${code}`;
    const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GoGoGo//Class//EN', 'BEGIN:VEVENT', `UID:${code}@gogogo`, 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), `DTSTART;TZID=${tz}:${when.replace(/[-:]/g, '')}00`, `DURATION:PT${(mins || 10) + 5}M`,
      ...(weekly ? ['RRULE:FREQ=WEEKLY'] : []), 'SUMMARY:' + esc(`${title} with ${teacher}`), 'DESCRIPTION:' + esc('Open this link to join: ' + link), 'URL:' + link, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(title), 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    return new Response(text, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="class.ics"' } });
  }
  // what the teacher sends: words and class steps to all or some students, and voice and pictures as they are
  fromTeacher(data) {
    if (typeof data !== 'string') {
      const b = new Uint8Array(data), all = this.students(); if (b.length < 6 || b.length > MAX_MEDIA) return;
      if (b[0] === 1) {
        const n = b[1], ids = new Set(Array.from({ length: n }, (_, i) => String.fromCharCode(...b.subarray(2 + i * 8, 10 + i * 8)))), out = b.slice(n * 8); out[0] = 1; out[1] = n ? 1 : 0;
        for (const ws of all) if (!n || ids.has(ws.deserializeAttachment().id)) this.pass(ws, out);
      } else if (b[0] === 2) {
        const seq = new DataView(data).getUint32(1), film = Date.now() - (this.filmAt || 0) < 3000 ? this.filmKind : null; // those who get the film don't need these too
        for (const ws of all) { if (film && ws.deserializeAttachment().film.includes(film)) continue; const p = this.sentTo(ws, seq, 'jpeg'); if (p.sent - p.got > BEHIND) continue; p.sent = seq; this.pass(ws, b); }
      } else if (b[0] === 3 && b.length > 6) {
        const seq = new DataView(data).getUint32(2), whole = b[1] & 1, kind = b[1] & 2 ? 'v' : 'h'; let ask = false; this.filmAt = Date.now(); this.filmKind = kind;
        for (const ws of all) {
          if (!ws.deserializeAttachment().film.includes(kind)) continue;
          const p = this.sentTo(ws, seq, kind);
          const late = p.sent - p.got > (p.wait ? 15 : FILM_BEHIND); if (late) { p.wait = true; continue; } // once behind, catch up well before starting again
          if (p.wait && !whole) { ask = true; continue; } if (p.wait) { p.wait = false; p.got = seq; } p.sent = seq; this.pass(ws, b);
        }
        if (ask && Date.now() - (this.asked || 0) > 700) { this.asked = Date.now(); if (this.teacher) this.pass(this.teacher, '{"whole":true}'); }
      }
      return;
    }
    let d; try { d = JSON.parse(data); } catch (e) { return; } if (!d || typeof d !== 'object') return;
    if (typeof d.kick === 'string') { // out of the class, and not back in from the same browser
      const ws = this.students().find(s => s.deserializeAttachment().id === d.kick); if (!ws) return; const a = ws.deserializeAttachment();
      this.taught.out = [...this.taught.out, a.home || a.key].slice(-100); this.ctx.storage.put('taught', this.taught); this.drop(ws, OUT, 'the teacher ended your visit'); return this.announceClass();
    }
    const out = `{"m":${JSON.stringify(d.to ? d.m : d)},"from":"teacher"}`; if (out.length > MAX_MESSAGE * 2) return;
    for (const ws of this.students()) if (!d.to || Array.isArray(d.to) && d.to.includes(ws.deserializeAttachment().id)) this.pass(ws, out);
  }

  // the front desk: which class this person goes to. One at a time, so a rush at the start of a class is counted right
  seat(code, key, g, at) { const next = this.line.then(() => this.choose(code, key, g, at)); this.line = next.catch(() => {}); return next; }
  // where they were a moment ago, then where their friends are, then the first class with a free place
  async choose(code, key, g, at) {
    if (this.taught) { // one class, and when it is full it is full. Friends still come in where their group is
      this.sent = this.sent.filter(p => Date.now() - p.at < 5000 && p.key !== key); const c = this.look(key, g, this.sent), ok = c.back || c.count < CLASS || c.friends && c.count < ROOM;
      if (ok) this.sent.push({ n: 1, key, g, at: Date.now() }); return { n: ok ? 1 : 0, apart: false };
    }
    const now = Date.now(), top = (await this.ctx.storage.get('top')) || 1; this.sent = this.sent.filter(p => now - p.at < 5000 && p.key !== key); // sent to a class, perhaps not there yet
    const all = await Promise.all(Array.from({ length: top }, (_, i) => {
      const n = i + 1, due = this.sent.filter(p => p.n === n).map(p => ({ key: p.key, g: p.g }));
      return n === 1 ? this.look(key, g, due) : this.env.ROOMS.get(this.env.ROOMS.idFromName(code + '~' + n)).look(key, g, due);
    }));
    const find = f => all.findIndex(f) + 1, apart = !all.some(c => c.back) && all.some(c => c.friends >= GROUP);
    const n = find(c => c.back) || (!apart && find(c => c.friends && c.count < ROOM)) || (at >= 1 && all[at - 1]?.count < ROOM ? at : 0) || find(c => c.count < CLASS) || Math.min(top + 1, CLASSES);
    let last = n; all.forEach((c, i) => { if (c.count) last = Math.max(last, i + 1); }); if (last !== top) await this.ctx.storage.put('top', last); // forget the classes at the end that everyone has left
    this.sent.push({ n, key, g: apart ? '' : g, at: now }); return { n, apart };
  }
  look(key, g, due) {
    this.sweep(); const here = this.students().map(ws => ws.deserializeAttachment()), keys = new Set(here.map(a => a.key)), all = [...here, ...due.filter(d => !keys.has(d.key))];
    return { count: all.length, back: !!key && keys.has(key), friends: g ? all.filter(a => a.g === g).length : 0 };
  }

  // how far a student is. Film and pictures each have their own numbers, so a change of kind starts afresh
  sentTo(ws, seq, kind) { let p = this.pics.get(ws); if (p?.kind !== kind) this.pics.set(ws, p = { kind, sent: seq, got: seq, wait: true }); return p; }

  // the same home coming back (same key) keeps its id, name and place in the list
  enter(ws, key, want, bundles, g, cls, own, apart, home, film) {
    if (this.taught && (this.taught.out.includes(key) || home && this.taught.out.includes(home))) { ws.accept(); ws.close(OUT, 'the teacher ended your visit'); return; }
    this.sweep();
    const all = this.students(), old = key && all.find(o => o.deserializeAttachment().key === key), rest = all.filter(o => o !== old);
    if (!cls || rest.length >= (bundles ? ROOM : SMALL) || this.taught && !bundles) { ws.accept(); ws.close(FULL, 'this class is full'); return; }
    const taken = new Set(rest.map(o => o.deserializeAttachment().name.toLowerCase()));
    let name = want; for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${want} ${n}`;
    const was = old && old.deserializeAttachment(), last = rest.reduce((a, o) => Math.max(a, o.deserializeAttachment().n), 0);
    const full = apart || !!g && rest.filter(o => o.deserializeAttachment().g === g).length >= GROUP, id = was ? was.id : crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(ws, ['student']);
    ws.serializeAttachment({ as: 'student', key, name, id, n: was ? was.n : last + 1, cls, g: (full ? own !== g && own : g) || id, apart: full, home: this.taught && isKey(home) ? home : '', film: this.taught ? film.replace(/[^hv]/g, '').slice(0, 2) : '' });
    this.heard.set(ws, Date.now());
    if (old) this.drop(old, REPLACED, 'opened somewhere else');
    this.announceClass(); this.visit(ws.deserializeAttachment());
  }
  students() { return this.open('student').sort((a, b) => a.deserializeAttachment().n - b.deserializeAttachment().n); }
  announceClass() {
    const all = this.students(), who = all.map(ws => ws.deserializeAttachment()), groups = [...new Set(who.map(a => a.g))];
    const list = JSON.stringify(who.map(({ id, name, g }) => ({ id, name, g: groups.indexOf(g) })));
    const boss = this.teacher, by = this.taught ? `,"teacher":${JSON.stringify({ name: this.taught.teacher, title: this.taught.title, here: !!boss })}` : '';
    all.forEach((ws, i) => this.pass(ws, `{"cls":{"me":"${who[i].id}","n":${who[i].cls || 1},"apart":${!!who[i].apart},"list":${list}${by}}}`));
    if (boss) this.pass(boss, `{"cls":{"me":"teacher","list":${list}${by}},"film":${JSON.stringify({ h: who.filter(a => a.film?.includes('h')).length, v: who.filter(a => a.film?.includes('v')).length, none: who.filter(a => !a.film).length })}}`);
  }
  bundle() {
    this.timer = null; if (!this.fresh.size) return;
    const out = `{"all":[${[...this.fresh.values()].join()}]}`; this.fresh.clear();
    for (const ws of [...this.open('student'), ...this.open('teacher')]) this.pass(ws, out);
  }
  // close students whose connection died without saying so. After a nap this server has no times, so counting starts again
  sweep() {
    const now = Date.now(); let gone = false; this.swept = now;
    for (const ws of [...this.open('student'), ...this.open('teacher')]) {
      if (!this.heard.has(ws)) this.heard.set(ws, now);
      else if (now - this.heard.get(ws) > QUIET) { this.drop(ws, 1001, 'went quiet'); gone = true; }
    }
    return gone;
  }

  announce() {
    const text = JSON.stringify({ room: { screen: this.open('screen').length > 0, phone: this.open('phone').length > 0 } });
    for (const ws of [...this.open('screen'), ...this.open('phone')]) this.pass(ws, text);
  }
  pass(ws, text) { try { ws.send(text); } catch (e) { /* it is closing; webSocketClose tidies up */ } }

  webSocketMessage(ws, text) {
    const me = ws.deserializeAttachment(); if (!me || me.gone) return;
    const sec = Math.floor(Date.now() / 1000), c = this.counts.get(ws), n = c?.sec === sec ? c.n + 1 : 1;
    this.counts.set(ws, { sec, n });
    if (me.as === 'teacher' && n <= MAX_PER_SECOND * 3) { this.heard.set(ws, Date.now()); if (Date.now() - (this.swept || 0) > 5000 && this.sweep()) this.announceClass(); return this.fromTeacher(text); }
    if (typeof text !== 'string' || text.length > MAX_MESSAGE || n > MAX_PER_SECOND) { this.drop(ws, TOO_MUCH, 'too much data'); return me.as !== 'screen' && me.as !== 'phone' ? this.announceClass() : this.announce(); }
    if (me.as === 'student') {
      this.heard.set(ws, Date.now()); if (Date.now() - (this.swept || 0) > 5000 && this.sweep()) this.announceClass();
      if (n > STUDENT_PER_SECOND) return; // a short burst is dropped, a flood ends the connection
      let m; try { m = JSON.parse(text); } catch (e) { return; } // only whole messages go round, so one can't break or fake a part of a bundle
      const out = `{"m":${text},"from":"${me.id}"}`, all = this.open('student'), boss = this.teacher;
      if (this.taught) { // the teacher leads: nobody else moves the class on. How a move is going, and a raised hand, are for the teacher only
        if (m?.t === 'st' || m?.t === 'start') return; if (m?.t === 'top' || m?.t === 'hand') return boss && this.pass(boss, out);
        const p = m?.t === 'me' && this.pics.get(ws); if (p && Number.isInteger(m.vf)) p.got = Math.min(p.sent, Math.max(p.got, m.vf));
        if (m?.t === 'me' && m.nofilm === true && me.film) { ws.serializeAttachment({ ...me, film: '' }); this.announceClass(); } // it could not play the film after all
        if (boss && !(all.length > SMALL && (m?.t === 'p' || m?.t === 'me'))) this.pass(boss, out);
      }
      if (all.length > SMALL && (m?.t === 'p' || m?.t === 'me')) {
        this.fresh.set(me.id + m.t, out); this.timer = this.timer || setTimeout(() => this.bundle(), all.length > 30 ? 250 : 200); return;
      }
      for (const other of all) if (other !== ws) this.pass(other, out);
      return;
    }
    for (const other of this.open(me.as === 'phone' ? 'screen' : 'phone')) this.pass(other, text);
  }
  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }
  leave(ws) { const me = ws.deserializeAttachment(); if (!me || me.gone) return; this.drop(ws, 1000, 'bye'); if (me.as === 'student' || me.as === 'teacher') this.announceClass(); else this.announce(); }
}
