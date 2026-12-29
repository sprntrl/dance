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
   v=2; a page from before them can only be in a small class. */

import { DurableObject } from 'cloudflare:workers';

const MAX_MESSAGE = 4096, MAX_PER_SECOND = 60, STUDENT_PER_SECOND = 30, SMALL = 6;
const CLASS = 40, GROUP = 8, ROOM = 60, CLASSES = 25; // people in a class, in a group of friends, in a class with the friends who came late, and classes per code
const QUIET = 20000; // a student sends something every second, so 20 seconds of silence means a dead connection
// close codes the page understands
const TAKEN = 4409, REPLACED = 4410, FULL = 4413, TOO_MUCH = 4429;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), as = url.searchParams.get('as');
    const m = url.pathname.match(as === 'student' ? /^\/classes\/([A-Z0-9]{6})$/ : /^\/rooms\/([A-Z0-9]{5})$/);
    if (!m || !['screen', 'phone', 'student'].includes(as)) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('This address is for WebSockets', { status: 426 });
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(req.headers.get('Origin'))) return new Response('This page is not allowed to use the rooms', { status: 403 });
    const room = n => env.ROOMS.get(env.ROOMS.idFromName(n > 1 ? m[1] + '~' + n : m[1]));
    if (as !== 'student') return room(1).fetch(req);
    // pages from before there were bundles (no v=2) only know small classes
    const q = k => url.searchParams.get(k) || '', { n, apart } = q('v') === '2' ? await room(1).seat(m[1], q('key'), q('g'), +q('at') || 0) : { n: 1 };
    url.searchParams.set('n', n); url.searchParams.set('apart', apart ? 1 : ''); return room(n).fetch(new Request(url, req));
  },
};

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
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  open(role) { return this.ctx.getWebSockets(role).filter(ws => ws.readyState === WebSocket.OPEN && !ws.deserializeAttachment()?.gone); }
  drop(ws, code, why) { ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true }); try { ws.close(code, why); } catch (e) {} }

  async fetch(req) {
    const url = new URL(req.url), as = url.searchParams.get('as'), key = url.searchParams.get('key') || '';
    const { 0: client, 1: ws } = new WebSocketPair(), others = this.open(as);
    if (as === 'student') { this.enter(ws, key, cleanName(url.searchParams.get('name')), url.searchParams.get('v') === '2', url.searchParams.get('g') || '', +url.searchParams.get('n') || 1, url.searchParams.get('own') || '', !!url.searchParams.get('apart')); return new Response(null, { status: 101, webSocket: client }); }
    if (as === 'screen' && others.some(o => o.deserializeAttachment().key !== key)) { ws.accept(); ws.close(TAKEN, 'another screen has this code'); }
    else {
      this.ctx.acceptWebSocket(ws, [as]); ws.serializeAttachment({ as, key });
      others.forEach(o => this.drop(o, REPLACED, 'opened somewhere else')); this.announce();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // the front desk: which class this person goes to. One at a time, so a rush at the start of a class is counted right
  seat(code, key, g, at) { const next = this.line.then(() => this.choose(code, key, g, at)); this.line = next.catch(() => {}); return next; }
  // where they were a moment ago, then where their friends are, then the first class with a free place
  async choose(code, key, g, at) {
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

  // the same home coming back (same key) keeps its id, name and place in the list
  enter(ws, key, want, bundles, g, cls, own, apart) {
    this.sweep();
    const all = this.students(), old = key && all.find(o => o.deserializeAttachment().key === key), rest = all.filter(o => o !== old);
    if (rest.length >= (bundles ? ROOM : SMALL)) { ws.accept(); ws.close(FULL, 'this class is full'); return; }
    const taken = new Set(rest.map(o => o.deserializeAttachment().name.toLowerCase()));
    let name = want; for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${want} ${n}`;
    const was = old && old.deserializeAttachment(), last = rest.reduce((a, o) => Math.max(a, o.deserializeAttachment().n), 0);
    const full = apart || !!g && rest.filter(o => o.deserializeAttachment().g === g).length >= GROUP, id = was ? was.id : crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(ws, ['student']);
    ws.serializeAttachment({ as: 'student', key, name, id, n: was ? was.n : last + 1, cls, g: (full ? own !== g && own : g) || id, apart: full });
    this.heard.set(ws, Date.now());
    if (old) this.drop(old, REPLACED, 'opened somewhere else');
    this.announceClass();
  }
  students() { return this.open('student').sort((a, b) => a.deserializeAttachment().n - b.deserializeAttachment().n); }
  announceClass() {
    const all = this.students(), who = all.map(ws => ws.deserializeAttachment()), groups = [...new Set(who.map(a => a.g))];
    const list = JSON.stringify(who.map(({ id, name, g }) => ({ id, name, g: groups.indexOf(g) })));
    all.forEach((ws, i) => this.pass(ws, `{"cls":{"me":"${who[i].id}","n":${who[i].cls || 1},"apart":${!!who[i].apart},"list":${list}}}`));
  }
  bundle() {
    this.timer = null; if (!this.fresh.size) return;
    const out = `{"all":[${[...this.fresh.values()].join()}]}`; this.fresh.clear();
    for (const ws of this.open('student')) this.pass(ws, out);
  }
  // close students whose connection died without saying so. After a nap this server has no times, so counting starts again
  sweep() {
    const now = Date.now(); let gone = false; this.swept = now;
    for (const ws of this.open('student')) {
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
    if (typeof text !== 'string' || text.length > MAX_MESSAGE || n > MAX_PER_SECOND) { this.drop(ws, TOO_MUCH, 'too much data'); return me.as === 'student' ? this.announceClass() : this.announce(); }
    if (me.as === 'student') {
      this.heard.set(ws, Date.now()); if (Date.now() - (this.swept || 0) > 5000 && this.sweep()) this.announceClass();
      if (n > STUDENT_PER_SECOND) return; // a short burst is dropped, a flood ends the connection
      let m; try { m = JSON.parse(text); } catch (e) { return; } // only whole messages go round, so one can't break or fake a part of a bundle
      const out = `{"m":${text},"from":"${me.id}"}`, all = this.open('student');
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
  leave(ws) { const me = ws.deserializeAttachment(); if (!me || me.gone) return; this.drop(ws, 1000, 'bye'); if (me.as === 'student') this.announceClass(); else this.announce(); }
}
