/* GoGoGo room server (Cloudflare Worker): the phone and the big screen both connect here, and it passes body points along.

   GET /rooms/:code?as=screen&key=...   WebSocket. One screen per code; the key lets that same screen come back
   GET /rooms/:code?as=phone            WebSocket. One phone per room; a newer phone takes over

   The server says { room: { screen, phone } } whenever someone comes or goes. Everything else a phone sends goes to the
   screen, and the other way round. "ping" is answered with "pong". Nothing is stored. */

import { DurableObject } from 'cloudflare:workers';

const MAX_MESSAGE = 4096, MAX_PER_SECOND = 60;
// close codes the page understands
const TAKEN = 4409, REPLACED = 4410, TOO_MUCH = 4429;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = url.pathname.match(/^\/rooms\/([A-Z0-9]{5})$/), as = url.searchParams.get('as');
    if (!m || !['screen', 'phone'].includes(as)) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('This address is for WebSockets', { status: 426 });
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(req.headers.get('Origin'))) return new Response('This page is not allowed to use the rooms', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.counts = new WeakMap(); // messages per socket in the current second
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  open(role) { return this.ctx.getWebSockets(role).filter(ws => ws.readyState === WebSocket.OPEN && !ws.deserializeAttachment()?.gone); }
  drop(ws, code, why) { ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true }); try { ws.close(code, why); } catch (e) {} }

  async fetch(req) {
    const url = new URL(req.url), as = url.searchParams.get('as'), key = url.searchParams.get('key') || '';
    const { 0: client, 1: ws } = new WebSocketPair(), others = this.open(as);
    if (as === 'screen' && others.some(o => o.deserializeAttachment().key !== key)) { ws.accept(); ws.close(TAKEN, 'another screen has this code'); }
    else {
      this.ctx.acceptWebSocket(ws, [as]); ws.serializeAttachment({ as, key });
      others.forEach(o => this.drop(o, REPLACED, 'opened somewhere else')); this.announce();
    }
    return new Response(null, { status: 101, webSocket: client });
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
    if (typeof text !== 'string' || text.length > MAX_MESSAGE || n > MAX_PER_SECOND) { this.drop(ws, TOO_MUCH, 'too much data'); return this.announce(); }
    for (const other of this.open(me.as === 'phone' ? 'screen' : 'phone')) this.pass(other, text);
  }
  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }
  leave(ws) { if (!ws.deserializeAttachment()?.gone) { this.drop(ws, 1000, 'bye'); this.announce(); } }
}
