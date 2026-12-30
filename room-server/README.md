# Room server

It also serves the page itself (`[assets]` in `wrangler.toml`), at the same address. Page files don't count towards the request limits below.

A small Cloudflare Worker that the phone and the big screen both connect to, and where friends meet for a class. It passes body points from one to the other over an ordinary secure web connection, so they can be on different networks. Without it, they have to link directly to each other, which many networks block.

It handles one screen and one phone per 5-letter code, and classes of up to 40 homes per 6-letter class code. When a class is full, the next person gets a new class with the same code, but friends always go where their group is (`CLASS`, `GROUP` and `ROOM` in `worker.js`). "Move with a friend" still links directly and doesn't use it.

**What passes through:** body points and the code. In a class with friends, also each person's chosen name, whether they are seated or resting, their belt level, whether they have finished the move, and whether that move earned a star. The coach's comments, points and grades never leave the person's own screen. Never video, pictures or sound. Nothing is stored.

## What it costs

Cloudflare's free plan should cover testing: about 18 hours of dancing a day, added up over everyone. That is worked out from the limits Cloudflare listed in December 2026 (100,000 requests a day, with 20 messages counted as one request) at 30 messages a second. In a class with friends each home sends about 13 more messages a second, so count about 12 hours a day in total, added up over everyone.

**A class of 40 needs the paid plan.** On the free plan it would run for about 25 minutes a day if everyone uses a phone as the camera and a TV or computer as the screen, or about 2½ hours if everyone uses one device. On the paid plan ($5 a month) the first hours are included, about 4 of the phone-and-TV kind, and after that an hour costs roughly 5 to 30 cents. These are worked out from the prices, not measured.

Past the limit, rooms stop working until midnight UTC. The paid plan starts at $5 a month. Check the [current prices](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Setup in the browser

1. Create a free account at cloudflare.com.
2. Go to **Workers & Pages**, **Create application**, **GitHub**, and choose this repository.
3. Name it `gogogo-rooms` (it must match `wrangler.toml`), and set the **Deploy command** to `npx wrangler deploy --cwd room-server`. Leave the build command empty.
4. Select **Save and Deploy**. You get an address such as `https://gogogo-rooms.your-name.workers.dev`.
5. Put that address in `ROOM_SERVER` in `index.html`, with no slash at the end, and publish the page.

Or, on a computer with Node.js, run `npx wrangler login` and `npx wrangler deploy` in this folder.

If the page moves to another address, change `ALLOWED_ORIGINS` in `wrangler.toml`.
