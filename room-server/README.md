# Room server

A small Cloudflare Worker that the phone and the big screen both connect to. It passes body points from one to the other over an ordinary secure web connection, so they can be on different networks. Without it, they have to link directly to each other, which many networks block.

It handles one screen and one phone per code. Friend rooms and classes with several people could use it later; they don't yet.

**What passes through:** body points and the code. Never video, pictures or sound. Nothing is stored.

## What it costs

Cloudflare's free plan should cover testing: about 18 hours of dancing a day, added up over everyone. That is worked out from the limits Cloudflare listed in December 2026 (100,000 requests a day, with 20 messages counted as one request) at 30 messages a second. Past the limit, rooms stop working until midnight UTC. The paid plan starts at $5 a month. Check the [current prices](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Setup in the browser

1. Create a free account at cloudflare.com.
2. Go to **Workers & Pages**, **Create application**, **GitHub**, and choose this repository.
3. Name it `gogogo-rooms` (it must match `wrangler.toml`), and set the **Deploy command** to `npx wrangler deploy --cwd room-server`. Leave the build command empty.
4. Select **Save and Deploy**. You get an address such as `https://gogogo-rooms.your-name.workers.dev`.
5. Put that address in `ROOM_SERVER` in `index.html`, with no slash at the end, and publish the page.

Or, on a computer with Node.js, run `npx wrangler login` and `npx wrangler deploy` in this folder.

If the page moves to another address, change `ALLOWED_ORIGINS` in `wrangler.toml`.
