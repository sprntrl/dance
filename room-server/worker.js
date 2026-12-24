/* GoGoGo room server (Cloudflare Worker): the phone and the big screen both connect here, and it passes body points along.
   Classes with friends meet here too.

   GET /rooms/:code?as=screen&key=...   WebSocket. One screen per code; the key lets that same screen come back
   GET /rooms/:code?as=phone            WebSocket. One phone per room; a newer phone takes over

   The server says { room: { screen, phone } } whenever someone comes or goes. Everything else a phone sends goes to the
   screen, and the other way round. "ping" is answered with "pong". Nothing is stored.

   GET /classes/:code?as=student&name=...&key=...   WebSocket. One per home, up to MAX_STUDENTS; the key lets the same home come back

   The server says { cls: { me, list: [{ id, name }] } } whenever someone comes or goes, longest here first. Everything else a
   student sends goes to all the others as { m: message, from: id }. Class codes have 6 characters and screen codes 5. */

import { DurableObject } from 'cloudflare:workers';

const MAX_MESSAGE = 4096, MAX_PER_SECOND = 60, MAX_STUDENTS = 6;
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
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

// a name people can read: no control or text-direction characters, one line, 14 characters at most
const cleanName = s => [...(s || '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('').trim() || 'Dancer';

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.counts = new WeakMap(); // messages per socket in the current second
    this.heard = new WeakMap(); // when each student last sent something
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  open(role) { return this.ctx.getWebSockets(role).filter(ws => ws.readyState === WebSocket.OPEN && !ws.deserializeAttachment()?.gone); }
  drop(ws, code, why) { ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true }); try { ws.close(code, why); } catch (e) {} }

  async fetch(req) {
    const url = new URL(req.url), as = url.searchParams.get('as'), key = url.searchParams.get('key') || '';
    const { 0: client, 1: ws } = new WebSocketPair(), others = this.open(as);
    if (as === 'student') { this.enter(ws, key, cleanName(url.searchParams.get('name'))); return new Response(null, { status: 101, webSocket: client }); }
    if (as === 'screen' && others.some(o => o.deserializeAttachment().key !== key)) { ws.accept(); ws.close(TAKEN, 'another screen has this code'); }
    else {
      this.ctx.acceptWebSocket(ws, [as]); ws.serializeAttachment({ as, key });
      others.forEach(o => this.drop(o, REPLACED, 'opened somewhere else')); this.announce();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // the same home coming back (same key) keeps its id, name and place in the list
  enter(ws, key, want) {
    this.sweep();
    const all = this.students(), old = key && all.find(o => o.deserializeAttachment().key === key), rest = all.filter(o => o !== old);
    if (rest.length >= MAX_STUDENTS) { ws.accept(); ws.close(FULL, 'this class is full'); return; }
    const taken = new Set(rest.map(o => o.deserializeAttachment().name.toLowerCase()));
    let name = want; for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${want} ${n}`;
    const was = old && old.deserializeAttachment(), last = rest.reduce((a, o) => Math.max(a, o.deserializeAttachment().n), 0);
    this.ctx.acceptWebSocket(ws, ['student']);
    ws.serializeAttachment({ as: 'student', key, name, id: was ? was.id : crypto.randomUUID().slice(0, 8), n: was ? was.n : last + 1 });
    this.heard.set(ws, Date.now());
    if (old) this.drop(old, REPLACED, 'opened somewhere else');
    this.announceClass();
  }
  students() { return this.open('student').sort((a, b) => a.deserializeAttachment().n - b.deserializeAttachment().n); }
  announceClass() {
    const all = this.students(), list = all.map(ws => { const { id, name } = ws.deserializeAttachment(); return { id, name }; });
    all.forEach((ws, i) => this.pass(ws, JSON.stringify({ cls: { me: list[i].id, list } })));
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
      const out = `{"m":${text},"from":"${me.id}"}`; // "from" comes last, so nothing inside the message can replace it
      for (const other of this.open('student')) if (other !== ws) this.pass(other, out);
      return;
    }
    for (const other of this.open(me.as === 'phone' ? 'screen' : 'phone')) this.pass(other, text);
  }
  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }
  leave(ws) { const me = ws.deserializeAttachment(); if (!me || me.gone) return; this.drop(ws, 1000, 'bye'); if (me.as === 'student') this.announceClass(); else this.announce(); }
}
