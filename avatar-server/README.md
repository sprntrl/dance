# Avatar server

A small Cloudflare Worker that turns a photo into a rigged `.glb` using Meshy. It exists because GoGoGo is a single web page, and a Meshy key placed in the page could be copied by anyone.

## What it costs

Checked in December 2026; see the [current prices](https://docs.meshy.ai/api/pricing).

- **Meshy:** the API needs a paid plan. Pro is $20 a month for 1,000 credits. Each dancer uses 35 (30 for the textured model, 5 for the skeleton), so that is about 28 dancers a month. Meshy refunds a step that fails, but a photo that fails at the skeleton step still uses the 30.
- **Cloudflare:** the free plan and R2's free monthly allowance should cover testing. Turning on R2 goes through a checkout page, and use beyond the allowance is billed.

`wrangler.toml` limits you to **10 dancers a day** in total and 3 per internet address. Raise the numbers when you're ready. For a private test, also set a `PASSCODE`.

## Setup in the browser

1. On a paid [Meshy](https://www.meshy.ai/pricing) plan, [create an API key](https://www.meshy.ai/developers/keys).
2. In [Cloudflare](https://dash.cloudflare.com), open **Storage & databases > R2 > Overview** and complete the checkout. You don't need to create a bucket.
3. Go to **Workers & Pages**, **Create application**, **GitHub**, and choose this repository. Name it `gogogo-avatars` (it must match `wrangler.toml`), leave the build command empty, and set **Deploy command** to `npx wrangler deploy --cwd avatar-server`. **Save and Deploy** also creates the storage bucket.
4. In the new Worker, open **Settings > Variables and Secrets** and add two entries of type **Secret**: `MESHY_API_KEY`, with your key, and `PASSCODE`, with a word of your choice (optional, but recommended).
5. Put the Worker's address, such as `https://gogogo-avatars.your-name.workers.dev`, in `AVATAR_SERVER` in `index.html`, with no slash at the end, and publish the page.
6. Make one dancer from your own photo before sharing it.

Or, on a computer with Node.js, do steps 1 and 2, then run `npx wrangler login`, `npx wrangler deploy`, `npx wrangler secret put MESHY_API_KEY` and `npx wrangler secret put PASSCODE` in this folder.

If the page moves to another address, change `ALLOWED_ORIGINS` in `wrangler.toml`: just `https://name.github.io`, with no path.

Never put the Meshy key in `index.html`, `wrangler.toml` or anywhere else in this public repository.

## Good to know

- Finished dancers are kept until their owner deletes them. To expire them automatically, add an R2 lifecycle rule for the `avatars/` prefix.
- Anyone with a dancer's id can load it (that is how a friend sees it), but only its owner's browser can delete it.
- Every five minutes the server finishes dancers whose owner closed the page, and retries deleting photos and models from Meshy.
- `ALLOWED_ORIGINS` stops other websites using your server, not a determined script. The daily limit and passcode are what protect your credits.
- It uses version 2 of Meshy's API. Version 1 stops working on March 15, 2027.
