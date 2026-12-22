# Avatar server

A small Cloudflare Worker that turns a photo into a rigged `.glb` using Meshy. It exists because GoGoGo is a single web page, and a Meshy key placed in the page could be copied by anyone.

## What it costs

At the prices Meshy listed in October 2026, each dancer uses 30 credits for the textured model and 5 for the skeleton: 35 in total. A photo that fails at the skeleton step still uses the 30. Check the [current prices](https://docs.meshy.ai/en/api/pricing) first.

`wrangler.toml` limits you to **10 dancers a day** in total and 3 per internet address. Raise the numbers when you're ready. For a private test, also set a `PASSCODE`.

## Setup (on a computer with Node.js)

1. Create an API key at meshy.ai, and a Cloudflare account with R2 storage turned on.
2. In `wrangler.toml`, check that `ALLOWED_ORIGINS` is where your page lives: just `https://name.github.io`, with no path.
3. In this folder, run:

   ```
   npx wrangler login
   npx wrangler r2 bucket create gogogo-avatars
   npx wrangler deploy
   npx wrangler secret put MESHY_API_KEY
   npx wrangler secret put PASSCODE        (optional)
   ```

4. `deploy` prints an address such as `https://gogogo-avatars.your-name.workers.dev`. Put it in `AVATAR_SERVER` in `index.html`, with no slash at the end, and publish the page.
5. Make one dancer from your own photo before sharing it.

Never put the Meshy key in `index.html`, `wrangler.toml` or anywhere else in this public repository.

## Good to know

- Finished dancers are kept until their owner deletes them. To expire them automatically, add an R2 lifecycle rule for the `avatars/` prefix.
- Anyone with a dancer's id can load it (that is how a friend sees it), but only its owner's browser can delete it.
- Every five minutes the server finishes dancers whose owner closed the page, and retries deleting photos and models from Meshy.
- `ALLOWED_ORIGINS` stops other websites using your server, not a determined script. The daily limit and passcode are what protect your credits.
