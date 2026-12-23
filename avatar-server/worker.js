/* GoGoGo avatar server (Cloudflare Worker): photo in, rigged dancing .glb out.

   POST   /jobs            JPEG body. Starts a dancer, returns { job }
   GET    /jobs/:job       { status: working | done | failed, progress, avatar?, error? }
   DELETE /jobs/:job       cancels it, or deletes the finished dancer
   GET    /avatars/:id.glb the dancer

   The job id is the owner's private key (it can delete). The avatar id is a separate random id that is
   safe to share with a friend's browser. The photo is passed to Meshy and never stored here.
   Jobs move forward each time the page asks about them; the cron does the same for closed pages. */

const PHOTO_MAX = 4 * 1024 * 1024, GLB_MAX = 50 * 1024 * 1024;
const STALE = 2 * 60e3, GIVE_UP = 2 * 3600e3, FORGET = 3 * 24 * 3600e3;
const NO_BODY = 'We could not find a whole body in that photo. Try one that shows you from head to feet, facing the camera, with your arms a little away from your sides.';
const BAD_PHOTO = 'That photo could not be used. Please try a different one.';
const TROUBLE = 'Something went wrong while making your dancer. Please try again.';

const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const today = () => new Date().toISOString().slice(0, 10);
const jobKey = id => `jobs/${id}.json`, activeKey = id => `active/${id}`, avatarKey = id => `avatars/${id}.glb`;
const ended = job => ['done', 'failed', 'cancelled'].includes(job.stage);

class HttpError extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = { 'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : 'null', Vary: 'Origin' };
    const json = (body, status = 200) => Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, X-Passcode', 'Access-Control-Max-Age': '86400' } });

      let m = url.pathname.match(/^\/avatars\/([0-9a-f]{32})\.glb$/);
      if (m && req.method === 'GET') {
        const file = await env.STORE.get(avatarKey(m[1]));
        if (!file) throw new HttpError(404, 'missing', 'That dancer no longer exists.');
        return new Response(file.body, { headers: { 'Content-Type': 'model/gltf-binary', 'Content-Length': file.size, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
      }

      if (url.pathname === '/jobs' && req.method === 'POST') {
        if (!allowed.includes(origin)) throw new HttpError(403, 'origin', 'This page is not allowed to make dancers.');
        return json({ job: await create(req, env) }, 201);
      }
      m = url.pathname.match(/^\/jobs\/([0-9a-f]{32})$/);
      if (m && req.method === 'GET') return json(view(await advance(env, m[1])));
      if (m && req.method === 'DELETE') { await cancel(env, m[1]); return json({ ok: true }); }
      throw new HttpError(404, 'missing', 'Not found.');
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
      console.error(e); return json({ error: TROUBLE, code: 'server' }, 500);
    }
  },

  async scheduled(_event, env) {
    for await (const { key } of listAll(env, 'active/')) {
      try { await advance(env, key.slice('active/'.length)); } catch (e) { console.error(key, e); }
    }
    for await (const { key } of listAll(env, 'limits/')) if (key !== `limits/${today()}.json`) await env.STORE.delete(key);
  },
};

async function* listAll(env, prefix) {
  let cursor;
  do { const page = await env.STORE.list({ prefix, cursor }); yield* page.objects; cursor = page.truncated ? page.cursor : null; } while (cursor);
}

/* ---------- Meshy (API v2: each kind of task has its own address to start it, and /tasks/:id to read or delete it) ---------- */
async function meshy(env, method, path, body) {
  const res = await fetch((env.MESHY_BASE || 'https://api.meshy.ai') + '/openapi/v2' + path, {
    method, headers: { Authorization: `Bearer ${env.MESHY_API_KEY}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  if (method === 'DELETE') return res.status;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(`Meshy ${method} ${path.replace(/[0-9a-f-]{20,}/, ':id')} ${res.status} ${data.code || ''}: ${data.message || ''}`), { meshy: res.status, code: data.code || '' });
  return data;
}
const refused = e => [400, 403, 404, 422].includes(e.meshy) && e.code !== 'input_task_not_ready'; // trying again will not help
const photoProblem = e => /^(moderation_blocked|input_file_invalid|input_download_failed)/.test(e.code || ''); // the photo's fault, not ours

/* ---------- starting a dancer ---------- */
async function create(req, env) {
  if (!env.MESHY_API_KEY) throw new HttpError(503, 'setup', 'The dancer maker is not set up yet.');
  if (env.PASSCODE && !(await sameText(req.headers.get('X-Passcode') || '', encodeURIComponent(env.PASSCODE)))) throw new HttpError(401, 'passcode', 'Type the passcode you were given to make a dancer.');
  if (+(req.headers.get('Content-Length') || 0) > PHOTO_MAX) throw new HttpError(413, 'photo', 'That photo is too big.');
  const photo = new Uint8Array(await req.arrayBuffer());
  if (photo.length > PHOTO_MAX) throw new HttpError(413, 'photo', 'That photo is too big.');
  if (photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) throw new HttpError(415, 'photo', 'That file is not a photo we can read.');

  const who = await hash(today() + (req.headers.get('CF-Connecting-IP') || '') + env.MESHY_API_KEY);
  await count(env, who, +1);
  let task;
  try {
    task = (await meshy(env, 'POST', '/image-to-3d', {
      image_url: 'data:image/jpeg;base64,' + base64(photo), ai_model: env.MESHY_MODEL || 'latest',
      should_texture: true, texture_model: 'meshy-7', texture_resolution: '2k', should_remesh: true, target_polycount: 30000,
      pose_mode: 'a-pose', moderation: true, target_formats: ['glb'],
    })).id;
    if (!task) throw new Error('Meshy returned no task id');
  } catch (e) {
    console.error(e); await count(env, who, -1);
    if (photoProblem(e)) throw new HttpError(422, 'photo', BAD_PHOTO);
    if (e.meshy === 401) throw new HttpError(503, 'setup', 'The dancer maker is not set up correctly: Meshy did not accept its key.');
    if (e.meshy === 402) throw new HttpError(503, 'credits', 'The dancer maker is out of Meshy credits, or its Meshy plan does not include the API.');
    if (e.meshy === 429) throw new HttpError(503, 'busy', 'Lots of dancers are being made right now. Try again in a minute.');
    throw new HttpError(502, 'maker', 'The dancer maker is not available right now. Please try again later.');
  }
  const id = newId();
  await env.STORE.put(activeKey(id), '');
  await env.STORE.put(jobKey(id), JSON.stringify({ id, stage: 'modelling', model: task, progress: 0, created: Date.now(), tries: 0 }));
  return id;
}

// today's totals; the conditional write means two people arriving together cannot slip past the cap
async function count(env, who, by) {
  const key = `limits/${today()}.json`;
  for (let i = 0; i < 8; i++) {
    const old = await env.STORE.get(key), c = old ? await old.json() : { total: 0, people: {} }, mine = c.people[who] || 0;
    if (by > 0 && c.total >= +(env.MAX_PER_DAY || 10)) throw new HttpError(429, 'limit', 'All of today\'s new dancers have been made. Please come back tomorrow.');
    if (by > 0 && mine >= +(env.MAX_PER_PERSON_PER_DAY || 3)) throw new HttpError(429, 'limit', 'You have made as many dancers as you can today. Please come back tomorrow.');
    c.total = Math.max(0, c.total + by); c.people[who] = Math.max(0, mine + by);
    if (await env.STORE.put(key, JSON.stringify(c), { onlyIf: old ? { etagMatches: old.etag } : { etagDoesNotMatch: '*' } })) return;
  }
  if (by > 0) throw new HttpError(503, 'busy', 'Lots of people are making dancers right now. Try again in a minute.');
}

/* ---------- moving a dancer along: model -> skeleton -> saved ---------- */
async function load(env, id) {
  const o = await env.STORE.get(jobKey(id));
  if (!o) throw new HttpError(404, 'missing', 'That dancer no longer exists.');
  return { job: await o.json(), etag: o.etag };
}
// saves only if nobody else changed the job since we read it; returns null if someone did
async function save(env, job, etag) {
  const o = await env.STORE.put(jobKey(job.id), JSON.stringify(job), { onlyIf: { etagMatches: etag } });
  return o ? { job, etag: o.etag } : null;
}

async function advance(env, id) {
  let s;
  try { s = await load(env, id); } catch (e) { if (e.status === 404) await forgetOldMarker(env, id); throw e; }
  const { job } = s, step = async (change) => (s = await save(env, { ...s.job, ...change }, s.etag));
  const finish = async change => { const r = await step(change); if (!r) return (await load(env, id)).job; await cleanUp(env, r.job); return r.job; };

  if (ended(job)) { if (!job.clean) await cleanUp(env, job); return job; }
  if (Date.now() - job.created > GIVE_UP) return finish({ stage: 'failed', error: TROUBLE });

  // "starting" and "saving" are claims: whoever wrote them is doing that work now. Take over if they died
  if (job.stage === 'starting' || job.stage === 'saving') {
    if (Date.now() - job.since > STALE) await step({ stage: job.stage === 'starting' ? 'modelling' : 'rigging' });
    return job;
  }

  const rigging = job.stage === 'rigging';
  let task;
  try { task = await meshy(env, 'GET', `/tasks/${rigging ? job.rig : job.model}`); }
  catch (e) { console.error(e); return refused(e) ? finish({ stage: 'failed', error: TROUBLE }) : job; }

  if (task.status === 'FAILED' || task.status === 'CANCELED') {
    const why = task.task_error || {}, theirs = why.type === 'invalid_input' || why.code === 'model_not_riggable';
    console.error('Meshy task failed', why.type, why.code, why.message);
    return finish({ stage: 'failed', error: rigging && theirs ? NO_BODY : theirs || photoProblem(why) ? BAD_PHOTO : TROUBLE });
  }
  if (task.status !== 'SUCCEEDED') {
    const progress = Math.round(rigging ? 80 + (task.progress || 0) * 0.18 : (task.progress || 0) * 0.8);
    if (progress !== job.progress) await step({ progress });
    return { ...job, progress };
  }

  if (!await step({ stage: rigging ? 'saving' : 'starting', since: Date.now(), progress: rigging ? 98 : 80 })) return job;
  try {
    if (!rigging) {
      const rig = (await meshy(env, 'POST', '/rigging', { input_task_id: job.model, height_meters: 1.75, skeleton_template: 'mixamo' })).id;
      if (!rig) throw new Error('Meshy returned no rig id');
      if (await step({ stage: 'rigging', rig, tries: 0 })) return s.job;
      const now = await load(env, id); // cancelled meanwhile: remember the new task so it is removed too
      await env.STORE.put(jobKey(id), JSON.stringify({ ...now.job, rig, clean: false })); await env.STORE.put(activeKey(id), '');
      return now.job;
    }
    const res = await fetch(task.output?.rigged_character_glb_url, { signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error('GLB download ' + res.status);
    if (+(res.headers.get('Content-Length') || 0) > GLB_MAX) return finish({ stage: 'failed', error: TROUBLE });
    const glb = await res.arrayBuffer();
    if (glb.byteLength > GLB_MAX || new DataView(glb).getUint32(0, true) !== 0x46546c67) throw new Error('Not a usable GLB');
    const avatar = newId();
    await env.STORE.put(avatarKey(avatar), glb);
    const r = await step({ stage: 'done', progress: 100, avatar });
    if (!r) { await env.STORE.delete(avatarKey(avatar)); return (await load(env, id)).job; } // cancelled meanwhile
    await cleanUp(env, r.job); return r.job;
  } catch (e) {
    console.error(e);
    if (!s) return (await load(env, id)).job;
    const tries = (job.tries || 0) + 1;
    if (refused(e) || tries >= 5) return finish({ stage: 'failed', error: !rigging && refused(e) ? NO_BODY : TROUBLE });
    await step({ stage: job.stage, tries }); return job;
  }
}

// remove the photo and models from Meshy. A task that is still running cannot be removed yet, so the cron keeps trying
async function cleanUp(env, job) {
  let clean = true;
  for (const path of [job.rig, job.model].filter(Boolean).map(id => `/tasks/${id}`)) {
    const status = await meshy(env, 'DELETE', path).catch(() => 0);
    if (!(status >= 200 && status < 300) && status !== 404) clean = false;
  }
  if (!clean && Date.now() - job.created < FORGET) return;
  const now = await load(env, job.id).catch(() => null);
  if (now && now.job.rig === job.rig && await save(env, { ...now.job, clean: true }, now.etag)) await env.STORE.delete(activeKey(job.id));
}
async function forgetOldMarker(env, id) {
  const marker = await env.STORE.head(activeKey(id));
  if (marker && Date.now() - marker.uploaded.getTime() > STALE) await env.STORE.delete(activeKey(id));
}

async function cancel(env, id) {
  for (let i = 0; i < 8; i++) {
    const { job, etag } = await load(env, id);
    if (job.avatar) await env.STORE.delete(avatarKey(job.avatar));
    const { avatar, ...rest } = job, r = await save(env, { ...rest, stage: 'cancelled' }, etag);
    if (r) return job.clean ? undefined : cleanUp(env, r.job);
  }
  throw new HttpError(503, 'busy', 'Could not delete that just now. Please try again.');
}

function view(job) {
  if (job.stage === 'cancelled') throw new HttpError(404, 'missing', 'That dancer no longer exists.');
  return { status: job.stage === 'done' || job.stage === 'failed' ? job.stage : 'working', progress: job.progress, avatar: job.avatar, error: job.error };
}

/* ---------- helpers ---------- */
function base64(bytes) { if (bytes.toBase64) return bytes.toBase64(); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
async function hash(text) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join(''); }
async function sameText(a, b) { return (await hash(a)) === (await hash(b)); }
