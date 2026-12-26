/* GoGoGo "Hero me": your own face, from one camera picture, on one of the realistic people, with a kind makeover.
   Everything here runs on this device. The picture is never uploaded: only a small crop of the face, 478 face points and
   a few colours are kept (see makeRecipe), in this browser, until you delete them.

   The makeover: even studio light instead of whatever the room did, softer shadows under the eyes, a level and balanced
   face, and a hero outfit. It does not lighten, slim or make anyone younger.

   people/hero/faces.json: where each of the 478 face points sits on each person's head texture (uv) and head (at, in mm from
   between the eyes), plus the triangles that join them. people/hero/<id>.png: left half marks the head's skin (red) and hair (green),
   right half the body's bare skin (red), top (green) and trousers (blue). Both are made by people/hero/build/. */

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYES = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]];
const SKIN = [50, 280, 205, 425, 101, 330, 151, 108, 337, 195]; // cheeks, forehead, nose: rarely covered by hair, beard or glasses
const PTS = 478;

const lin = v => (v /= 255) > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92;
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
const GAM = Uint8ClampedArray.from({ length: 4097 }, (_, i) => { const v = i / 4096; return 255 * (v > 0.0031308 ? 1.055 * Math.pow(v, 1 / 2.4) - 0.055 : 12.92 * v) + 0.5; });
const gam = v => GAM[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mid = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
const midRGB = px => [0, 1, 2].map(k => mid(px.map(p => p[k])));
export const hex = c => '#' + c.map(v => gam(v).toString(16).padStart(2, '0')).join('');
export const unhex = h => [1, 3, 5].map(i => LIN[parseInt(h.slice(i, i + 2), 16)]);
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const pixels = (img, w, h) => { const c = canvas(w, h).getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, w, h); return c.getImageData(0, 0, w, h); };
const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('picture did not load')); i.src = src; });

/* ---------- is this a good moment to take the picture? ---------- */
// L: face points (0..1), w/h: picture size, light: mean brightness of the face (0..255). Returns what to tell the person, or null when it's good
export function faceAdvice(L, w, h, light) {
  if (!L) return 'Look at the camera';
  const x = i => L[i].x * w, y = i => L[i].y * h, wide = Math.hypot(x(454) - x(234), y(454) - y(234)), tall = Math.hypot(x(152) - x(10), y(152) - y(10));
  if (L.some(p => p.x < 0.01 || p.x > 0.99 || p.y < 0.01 || p.y > 0.99)) return 'Move so your whole face is in the picture';
  if (wide < Math.min(w, h) * 0.22) return 'Come a little closer';
  if (light < 55) return 'It\'s a bit dark. Face a window or a lamp';
  const turn = (x(4) - x(234)) / (x(454) - x(234)) - 0.5, nod = (y(4) - y(10)) / tall;
  if (Math.abs(turn) > 0.13) return 'Turn to face the camera';
  if (nod < 0.42 || nod > 0.7) return 'Hold the camera level with your eyes';
  if (Math.hypot(x(13) - x(14), y(13) - y(14)) > tall * 0.05) return 'Close your mouth, a small smile is lovely';
  return null;
}

/* ---------- the picture becomes a recipe ---------- */
// frame: a canvas with the picture (not mirrored). L: its 478 points (0..1). hair: optional { w, h, at(x, y) 0..1 } over the whole frame
export function makeRecipe(frame, L, hair) {
  const W = frame.width, H = frame.height, P = L.slice(0, PTS).map(p => [p.x * W, p.y * H]);
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const size = Math.max(x1 - x0, y1 - y0) * 1.16, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, left = cx - size / 2, top = cy - size / 2;
  const N = 384, face = canvas(N, N), c = face.getContext('2d'); c.fillStyle = '#777'; c.fillRect(0, 0, N, N);
  c.imageSmoothingQuality = 'high'; c.drawImage(frame, left, top, size, size, 0, 0, N, N);
  const pts = P.map(p => [(p[0] - left) / size, (p[1] - top) / size]);
  const all = frame.getContext('2d').getImageData(0, 0, W, H).data;
  const at = (x, y) => { x = clamp(x | 0, 0, W - 1); y = clamp(y | 0, 0, H - 1); const i = (y * W + x) * 4; return [LIN[all[i]], LIN[all[i + 1]], LIN[all[i + 2]]]; };
  const hairAt = (x, y) => hair ? hair.at(x / W, y / H) : 0;
  const spot = (x, y, r) => { const px = []; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) px.push(at(x + i * r / 3, y + j * r / 3)); return midRGB(px); };
  const wide = x1 - x0, tall = y1 - y0, skins = SKIN.filter(i => hairAt(...P[i]) < 0.3).map(i => spot(P[i][0], P[i][1], wide * 0.03));
  const seen = midRGB(skins.length > 2 ? skins : SKIN.map(i => spot(P[i][0], P[i][1], wide * 0.03)));
  // orange lamps and blue screens push skin outside the colours skin comes in; the push back is the lamp's colour, so hair and eyes get it too
  const real = [clamp(seen[0] / Math.max(seen[1], 0.004), 1.25, 2.45), 1, clamp(seen[2] / Math.max(seen[1], 0.004), 0.47, 0.88)], fix = real.map((v, k) => v * seen[1] / Math.max(seen[k], 0.004)), keep = lum(...seen) / lum(...seen.map((v, k) => v * fix[k]));
  const wb = c => c.map((v, k) => clamp(v * fix[k] * keep, 0, 1)), skin = wb(seen);
  // hair colour, from the hair around the face
  const hp = []; for (let y = y0 - tall * 0.5; y < y1; y += tall / 60) for (let x = x0 - wide * 0.35; x < x1 + wide * 0.35; x += wide / 60) if (x > 0 && y > 0 && x < W && y < H && hairAt(x, y) > 0.8) hp.push(at(x, y));
  // eye colour: the ring of the iris, without the pupil and the shine
  const ep = []; for (const [c, e] of [[468, 469], [473, 474]]) if (P[e]) { const q = Math.hypot(P[e][0] - P[c][0], P[e][1] - P[c][1]); for (let a = 0; a < 40; a++) for (const k of [0.55, 0.7, 0.8]) { const t = a / 40 * Math.PI * 2; if (Math.abs(Math.sin(t)) < 0.7) ep.push(at(P[c][0] + Math.cos(t) * q * k, P[c][1] + Math.sin(t) * q * k)); } }
  // the top you're wearing, just under the neck
  const tp = []; for (let y = y1 + tall * 0.45; y < Math.min(H - 2, y1 + tall * 0.9); y += tall / 40) for (let x = cx - wide * 0.55; x < cx + wide * 0.55; x += wide / 40) if (x > 0 && x < W && hairAt(x, y) < 0.3) tp.push(at(x, y));
  // where hair falls over the face, so it isn't painted on as skin
  let cover = ''; for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) cover += Math.round(9 * clamp(hairAt(left + (i + 0.5) / 24 * size, top + (j + 0.5) / 24 * size), 0, 1));
  return { v: 1, face: face.toDataURL('image/jpeg', 0.88), pts: pts.flat().map(v => Math.round(v * 1e4)), cover, skin: hex(skin), hair: hp.length > 60 ? hex(wb(midRGB(hp))) : null, eyes: ep.length ? hex(wb(midRGB(ep))) : null, top: tp.length > 200 ? hex(wb(midRGB(tp))) : null };
}
// a lighter copy, for sending from the phone to its big screen
export async function packRecipe(r) {
  const c = canvas(288, 288); c.getContext('2d').drawImage(await loadImage(r.face), 0, 0, 288, 288);
  const { v, pts, cover, skin, hair, eyes, build, outfit, tone, id } = r; return { v, pts, cover, skin, hair, eyes, build, outfit, tone, id, face: c.toDataURL('image/jpeg', 0.8) };
}
export const goodRecipe = r => !!r && r.v === 1 && typeof r.face === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.face) && r.face.length < 200000 &&
  Array.isArray(r.pts) && r.pts.length === PTS * 2 && r.pts.every(Number.isFinite) && /^\d{576}$/.test(r.cover) && ['skin', 'hair', 'eyes', 'top', 'outfit'].every(k => r[k] == null && k !== 'skin' || /^#[0-9a-f]{6}$/.test(r[k]));

/* ---------- small image helpers ---------- */
// three box blurs, close to a Gaussian. a: Float32Array w*h, r: radius
function blur(a, w, h, r) {
  const t = new Float32Array(a.length); r = Math.max(1, Math.round(r));
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[clamp(i, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
// blur that ignores pixels outside m
function blurIn(a, m, w, h, r) { const n = Float32Array.from(a, (v, i) => v * m[i]), d = Float32Array.from(m); blur(n, w, h, r); blur(d, w, h, r); return n.map((v, i) => v / Math.max(d[i], 1e-4)); }
function fillPoly(ids, uv, x0, y0, w, h, S) { const c = canvas(w, h).getContext('2d'); c.fillStyle = '#fff'; c.beginPath(); ids.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](uv[p * 2] * S - x0, uv[p * 2 + 1] * S - y0)); c.fill(); const d = c.getImageData(0, 0, w, h).data, o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] / 255; return o; }

// recolour the masked part of a texture so its usual colour becomes `to`, keeping the folds and shading. detail < 1 calms the pattern
function recolour(d, m, ch, to, detail, top = 4) {
  const px = []; for (let i = 0; i < d.length; i += 4 * 37) if (m[i + ch] > 200) px.push([LIN[d[i]], LIN[d[i + 1]], LIN[d[i + 2]]]);
  if (px.length < 20) return;
  const Y0 = Math.max(0.004, lum(...midRGB(px)));
  detail /= 1 + Math.max(0, Math.log2(lum(...to) / Y0)) * 0.45; // pale colours on a dark texture would turn its grain into blotches
  for (let i = 0; i < d.length; i += 4) { const a = m[i + ch] / 255; if (a < 0.02) continue; const k = Math.pow(clamp(lum(LIN[d[i]], LIN[d[i + 1]], LIN[d[i + 2]]) / Y0, 0.05, top), detail);
    for (let c = 0; c < 3; c++) d[i + c] += (gam(to[c] * k) - d[i + c]) * a; }
}
// skin keeps its own variety (redder cheeks, darker creases): each colour is scaled, not replaced
function reskin(d, m, from, to) {
  const g = [0, 1, 2].map(c => to[c] / Math.max(0.004, from[c])), p = Math.min(1, 1 / Math.sqrt(Math.max(1, g[1]))); // lifting dark textures would also lift their noise
  for (let i = 0; i < d.length; i += 4) { const a = m[i] / 255; if (a < 0.02) continue; for (let c = 0; c < 3; c++) { const v = to[c] * Math.pow(LIN[d[i + c]] / Math.max(0.004, from[c]), p); d[i + c] += (gam(v) - d[i + c]) * a; } }
}

/* ---------- paint the recipe onto a loaded person ---------- */
let atlas = null; const masks = {};
export const FACES_URL = new URL('people/hero/', import.meta.url).href;
export async function heroAssets(id) {
  if (!atlas) atlas = fetch(FACES_URL + 'faces.json').then(r => { if (!r.ok) throw new Error('faces.json ' + r.status); return r.json(); }).catch(e => { atlas = null; throw e; });
  if (!masks[id]) masks[id] = loadImage(FACES_URL + id + '.png').catch(e => { delete masks[id]; throw e; });
  const [a, mask] = await Promise.all([atlas, masks[id]]); if (!a.faces[id]) throw new Error('no face map for ' + id);
  return { tri: a.tri, uv: a.faces[id].uv, at: a.faces[id].at, mask };
}

// T: three.js. gltf: the loaded person. id: which person. r: recipe, with r.outfit (hero colour) and r.tone (-1..1, skin a little deeper or lighter) from the panel
export async function paintHero(T, gltf, id, r) {
  const A = await heroAssets(id), photo = pixels(await loadImage(r.face), 384, 384).data, mats = {};
  gltf.scene.traverse(o => { if (o.isMesh) mats[o.material.name] = o.material; });
  const skin = unhex(r.skin).map(v => clamp(v * Math.pow(1.35, r.tone || 0), 0, 0.95));
  const S = mats.head.map.image.width, head = pixels(mats.head.map.image, S, S), hd = head.data;
  const side = (x, n) => { const c = canvas(n, n).getContext('2d'); c.drawImage(A.mask, x, 0, 256, 256, 0, 0, n, n); return c.getImageData(0, 0, n, n).data; };
  const hm = side(0, S);
  const base = midRGB(SKIN.map(i => { const p = (Math.round(A.uv[i * 2 + 1] * S) * S + Math.round(A.uv[i * 2] * S)) * 4; return [LIN[hd[p]], LIN[hd[p + 1]], LIN[hd[p + 2]]]; }));
  reskin(hd, hm, base, skin);
  if (r.hair) recolour(hd, hm, 1, unhex(r.hair), 0.9, 2);
  if (r.eyes) paintEyes(hd, S, unhex(r.eyes));
  paintFace(hd, S, A, photo, r);
  put(T, mats.head, head);
  if (mats.head.normalScale) mats.head.normalScale.multiplyScalar(0.5); // the bumps are this person's wrinkles, not yours

  const B = mats.body.map.image.width, body = pixels(mats.body.map.image, B, B), bm = side(256, B);
  reskin(body.data, bm, base, skin); // same change as the head, so the neck meets the chest without a line
  recolour(body.data, bm, 1, unhex(r.outfit || '#1f6f6b'), 0.7);
  recolour(body.data, bm, 2, unhex('#232c3d'), 0.7);
  put(T, mats.body, body, c => emblem(T, gltf, c, B, r.outfit));
  if (mats.glasses) mats.glasses.visible = false; // your own glasses are in your picture
  if (r.hair && mats.opacity) { const im = mats.opacity.map.image, o = pixels(im, im.width, im.height), m = new Uint8ClampedArray(o.data.length); for (let i = 0; i < m.length; i += 4) m[i + 1] = o.data[i + 3] > 40 ? 255 : 0; recolour(o.data, m, 1, unhex(r.hair), 0.9); put(T, mats.opacity, o); }
  shapeHead(T, gltf, A, r);
  return gltf;
}
function put(T, mat, data, draw) {
  const c = canvas(data.width, data.height), old = mat.map; c.getContext('2d').putImageData(data, 0, 0); if (draw) draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c); t.flipY = old.flipY; t.colorSpace = old.colorSpace; t.wrapS = old.wrapS; t.wrapT = old.wrapT; t.channel = old.channel; t.anisotropy = 4;
  mat.map = t; mat.needsUpdate = true; old.dispose();
}

// every person's eye sits at the same place on the head texture
function paintEyes(hd, S, eye) {
  const X = 0.264 * S, Y = 0.932 * S, R = 0.0215 * S, px = [];
  const each = f => { for (let y = Math.floor(Y - R); y <= Y + R; y++) for (let x = Math.floor(X - R); x <= X + R; x++) { const d = Math.hypot(x - X, y - Y) / R; if (d < 1) f((y * S + x) * 4, d); } };
  each((p, d) => { if (d > 0.5 && d < 0.85) px.push(lum(LIN[hd[p]], LIN[hd[p + 1]], LIN[hd[p + 2]])); });
  const Y0 = Math.max(0.01, mid(px)), l = lum(...eye), up = clamp(l, 0.03, 0.2) / Math.max(l, 0.004); // a tiny picture of an eye reads darker than it is
  each((p, d) => { const k = clamp(lum(LIN[hd[p]], LIN[hd[p + 1]], LIN[hd[p + 2]]) / Y0, 0, 2.5), a = clamp((1 - d) * 6, 0, 1); for (let c = 0; c < 3; c++) hd[p + c] += (gam(eye[c] * up * k) - hd[p + c]) * a; });
}

// a small gold star on the left of the chest. Finds the patch of cloth there and lays the star flat on it, whatever the texture layout
function emblem(T, gltf, c, B, outfit) {
  gltf.scene.updateMatrixWorld(true);
  let m; const bones = {}; gltf.scene.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'body') m = o; if (o.isBone) bones[o.name] = o.getWorldPosition(new T.Vector3()); });
  if (!m || !bones.LeftArm || !bones.Hips) return;
  const x = bones.LeftArm.x * 0.5, y = bones.LeftArm.y - (bones.LeftArm.y - bones.Hips.y) * 0.2, g = m.geometry, uv = g.attributes.uv, ix = g.index, a = [0, 1, 2].map(() => new T.Vector3()); m.skeleton.update(); let best = null;
  for (let i = 0; i < ix.count; i += 3) {
    const v = [0, 1, 2].map(k => ix.getX(i + k)); v.forEach((j, k) => m.localToWorld(m.getVertexPosition(j, a[k])));
    const D = (a[1].y - a[2].y) * (a[0].x - a[2].x) + (a[2].x - a[1].x) * (a[0].y - a[2].y); if (Math.abs(D) < 1e-9) continue;
    const p = ((a[1].y - a[2].y) * (x - a[2].x) + (a[2].x - a[1].x) * (y - a[2].y)) / D, q = ((a[2].y - a[0].y) * (x - a[2].x) + (a[0].x - a[2].x) * (y - a[2].y)) / D, s = 1 - p - q; if (p < 0 || q < 0 || s < 0) continue;
    const z = p * a[0].z + q * a[1].z + s * a[2].z; if (best && z < best.z) continue;
    const U = v.map(j => uv.getX(j) * B), V = v.map(j => uv.getY(j) * B), dx = [(a[1].y - a[2].y) / D, (a[2].y - a[0].y) / D], dy = [(a[2].x - a[1].x) / D, (a[0].x - a[2].x) / D], slope = (W, d) => d[0] * (W[0] - W[2]) + d[1] * (W[1] - W[2]);
    best = { z, u: p * U[0] + q * U[1] + s * U[2], v: p * V[0] + q * V[1] + s * V[2], m: [slope(U, dx), slope(V, dx), slope(U, dy), slope(V, dy)] };
  }
  if (!best) return;
  c.save(); c.transform(best.m[0], best.m[1], best.m[2], best.m[3], best.u, best.v); // from here on, metres on the chest, y up
  c.beginPath(); for (let i = 0; i < 10; i++) { const t = Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? 0.0135 : 0.03; c[i ? 'lineTo' : 'moveTo'](Math.cos(t) * d, Math.sin(t) * d); } c.closePath();
  c.lineJoin = 'round'; c.lineWidth = 0.007; c.strokeStyle = '#fff8ea'; c.stroke(); c.fillStyle = outfit === '#e0a526' ? '#1f6f6b' : '#f2b632'; c.fill(); c.restore();
}

function paintFace(hd, S, A, photo, r) {
  const uv = A.uv; let x0 = S, y0 = S, x1 = 0, y1 = 0; for (const p of OVAL) { x0 = Math.min(x0, uv[p * 2] * S); x1 = Math.max(x1, uv[p * 2] * S); y0 = Math.min(y0, uv[p * 2 + 1] * S); y1 = Math.max(y1, uv[p * 2 + 1] * S); }
  x0 = Math.floor(x0) - 4; y0 = Math.floor(y0) - 4; const w = Math.ceil(x1) + 5 - x0, h = Math.ceil(y1) + 5 - y0, n = w * h, N = 384;
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], on = new Float32Array(n), free = new Float32Array(n);
  // warp: every triangle of face points in the picture onto the same triangle of the texture
  for (let t = 0; t < A.tri.length; t += 3) {
    const v = [A.tri[t], A.tri[t + 1], A.tri[t + 2]], X = v.map(i => uv[i * 2] * S - x0), Y = v.map(i => uv[i * 2 + 1] * S - y0), U = v.map(i => r.pts[i * 2] / 1e4 * N), V = v.map(i => r.pts[i * 2 + 1] / 1e4 * N);
    const D = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(D) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(h - 1, Math.ceil(Math.max(...Y))); y++) for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(w - 1, Math.ceil(Math.max(...X))); x++) {
      const a = ((Y[1] - Y[2]) * (x - X[2]) + (X[2] - X[1]) * (y - Y[2])) / D, b = ((Y[2] - Y[0]) * (x - X[2]) + (X[0] - X[2]) * (y - Y[2])) / D, c = 1 - a - b; if (a < -0.02 || b < -0.02 || c < -0.02) continue;
      const u = clamp(a * U[0] + b * U[1] + c * U[2], 0, N - 1.01), q = clamp(a * V[0] + b * V[1] + c * V[2], 0, N - 1.01), iu = u | 0, iv = q | 0, fu = u - iu, fv = q - iv, i = y * w + x, p = (iv * N + iu) * 4;
      for (let k = 0; k < 3; k++) ch[k][i] = (LIN[photo[p + k]] * (1 - fu) + LIN[photo[p + 4 + k]] * fu) * (1 - fv) + (LIN[photo[p + N * 4 + k]] * (1 - fu) + LIN[photo[p + N * 4 + 4 + k]] * fu) * fv;
      on[i] = 1; const g = 24 / N, ci = clamp(u * g - 0.5, 0, 22.99), cj = clamp(q * g - 0.5, 0, 22.99), i0 = ci | 0, j0 = cj | 0, fi = ci - i0, fj = cj - j0, cv = (a2, b2) => +r.cover[b2 * 24 + a2] / 9;
      free[i] = 1 - ((cv(i0, j0) * (1 - fi) + cv(i0 + 1, j0) * fi) * (1 - fj) + (cv(i0, j0 + 1) * (1 - fi) + cv(i0 + 1, j0 + 1) * fi) * fj);
    }
  }
  const at = i => (((i / w) | 0) + y0) * S * 4 + (i % w + x0) * 4;
  // studio light: the broad light and shadow in the picture gives way to the even light of the texture underneath
  const R = w * 0.13, inn = on.map((v, i) => v * (free[i] > 0.5 ? 1 : 0.02));
  for (let k = 0; k < 3; k++) {
    const under = Float32Array.from({ length: n }, (_, i) => LIN[hd[at(i) + k]]), mine = blurIn(ch[k], inn, w, h, R), theirs = blurIn(under, inn, w, h, R);
    for (let i = 0; i < n; i++) if (on[i]) ch[k][i] *= Math.pow(clamp(theirs[i] / Math.max(mine[i], 0.003), 0.3, 3.5), 0.8);
  }
  // soften tired shadows (dark patches the size of an eye bag) by a third; lines, freckles, beards and brows stay
  const Y = Float32Array.from({ length: n }, (_, i) => lum(ch[0][i], ch[1][i], ch[2][i])), small = blurIn(Y, on, w, h, w * 0.012), big = blurIn(Y, on, w, h, w * 0.05);
  for (let i = 0; i < n; i++) if (on[i]) { const q = small[i] / Math.max(big[i], 0.002); if (q < 1 && q > 0.72) for (let k = 0; k < 3; k++) ch[k][i] *= 1 + (1 - q) * 0.35; }
  // blend: full strength inside, fading out before the edge of the face; the eyes themselves are the model's, and hair over the face is left out
  const m = fillPoly(OVAL, uv, x0, y0, w, h, S), soft = w * 0.045; blur(m, w, h, soft); const eye = EYES.map(e => fillPoly(e, uv, x0, y0, w, h, S)); eye.forEach(e => blur(e, w, h, S / 1024)); blur(free, w, h, w * 0.01);
  for (let i = 0; i < n; i++) { if (!on[i]) continue; const a = clamp((m[i] - 0.6) * 2.7, 0, 1) * clamp(free[i] * 1.5 - 0.4, 0, 1) * (1 - Math.max(eye[0][i], eye[1][i])); if (a <= 0) continue; const p = at(i); for (let k = 0; k < 3; k++) hd[p + k] += (gam(ch[k][i]) - hd[p + k]) * a; }
}

// nudge the head towards your proportions (face width, jaw, nose, mouth, eyes). Left and right are averaged, so a turned head or an
// uneven moment doesn't show, and no point moves more than 7 mm
function shapeHead(T, gltf, A, r) {
  const at = A.at, use = []; for (let i = 0; i < 468; i += 1) use.push(i);
  const P = use.map(i => [r.pts[i * 2], -r.pts[i * 2 + 1]]), Q = use.map(i => [at[i * 3], at[i * 3 + 1]]);
  const mean = a => [0, 1].map(k => a.reduce((s, p) => s + p[k], 0) / a.length), mp = mean(P), mq = mean(Q); let sc = 0, ss = 0, d = 0;
  P.forEach((p, i) => { const a = p[0] - mp[0], b = p[1] - mp[1], c = Q[i][0] - mq[0], e = Q[i][1] - mq[1]; sc += a * c + b * e; ss += a * e - b * c; d += a * a + b * b; });
  const c = sc / d, s = ss / d; let D = P.map((p, i) => { const a = p[0] - mp[0], b = p[1] - mp[1]; return [c * a - s * b + mq[0] - Q[i][0], s * a + c * b + mq[1] - Q[i][1]]; });
  const axis = Q[4][0], twin = Q.map(q => { let best = 0, bd = 1e9; Q.forEach((o, j) => { const e = Math.hypot(2 * axis - q[0] - o[0], q[1] - o[1]); if (e < bd) { bd = e; best = j; } }); return best; });
  D = D.map((v, i) => { const o = D[twin[i]], x = (v[0] - o[0]) / 2 * 0.65, y = (v[1] + o[1]) / 2 * 0.65, k = Math.min(1, 7 / Math.max(0.01, Math.hypot(x, y))); return [x * k, y * k]; });
  gltf.scene.updateMatrixWorld(true);
  const eyeL = new T.Vector3(), eyeR = new T.Vector3(); let bone = null; gltf.scene.traverse(o => { if (o.name === 'LeftEye') o.getWorldPosition(eyeL); if (o.name === 'RightEye') o.getWorldPosition(eyeR); if (o.name === 'Head') bone = o; });
  const mid0 = eyeL.add(eyeR).multiplyScalar(0.5), v = new T.Vector3(), minY = Math.min(...Q.map(q => q[1]));
  gltf.scene.traverse(o => {
    if (!o.isSkinnedMesh || o.material.name === 'body') return;
    o.skeleton.update(); const k = o.skeleton.bones.indexOf(bone); if (k < 0) return;
    // in the resting pose every bone carries the head the same way, so one matrix takes a vertex to the world and back
    const M = o.matrixWorld.clone().multiply(o.bindMatrixInverse).multiply(new T.Matrix4().multiplyMatrices(bone.matrixWorld, o.skeleton.boneInverses[k])).multiply(o.bindMatrix), back = M.clone().invert();
    const g = o.geometry, pos = g.attributes.position, out = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M); const x = (v.x - mid0.x) * 1000, y = (v.y - mid0.y) * 1000, z = (v.z - mid0.z) * 1000;
      const fade = clamp((z + 95) / 70, 0, 1) * clamp((y - minY + 45) / 45, 0, 1); // the back of the head and the neck stay put
      if (fade > 0) { let sx = 0, sy = 0, sw = 0; for (let j = 0; j < Q.length; j += 2) { const e = (x - Q[j][0]) * (x - Q[j][0]) + (y - Q[j][1]) * (y - Q[j][1]), wt = 1 / ((e + 30) * (e + 30)); sx += D[j][0] * wt; sy += D[j][1] * wt; sw += wt; } v.x += sx / sw * fade / 1000; v.y += sy / sw * fade / 1000; }
      v.applyMatrix4(back).toArray(out, i * 3);
    }
    g.setAttribute('position', new T.BufferAttribute(out, 3)); g.computeBoundingSphere();
  });
}

/* ---------- the panel: pick a build, take a picture, see yourself ---------- */
const MODELS = 'https://storage.googleapis.com/mediapipe-models/';
const OUTFITS = [['#1f6f6b', 'Teal'], ['#24407a', 'Blue'], ['#a8322b', 'Red'], ['#6b2f7a', 'Purple'], ['#e0a526', 'Gold'], ['#2f7a43', 'Green']];
const HAIRS = [['#15110e', 'Black'], ['#3b2618', 'Dark brown'], ['#6d4a2f', 'Brown'], ['#b08a55', 'Blonde'], ['#8a3f1d', 'Red'], ['#8d8a86', 'Grey'], ['#d9d5cf', 'White']];
const CSS = `
#hero{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9;overflow:auto;padding:clamp(20px,4vw,48px) max(5vw,16px) calc(28px + env(safe-area-inset-bottom));background:var(--grain),var(--bg)}
#hero .hbox{width:min(960px,100%);margin:0 auto}
#hero h2{margin-bottom:14px;font-size:clamp(28px,4.4vw,46px);line-height:1.1;text-wrap:balance}
#hero p{font-size:18px;color:var(--dim);margin:10px 0 18px;max-width:62ch}
#hero .err{color:var(--warn);font-weight:600}#hero .err:empty{display:none}
#hero .builds{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px;margin:0 0 20px}
#hero .builds button{padding:8px 8px 10px;border-radius:18px;border:3px solid transparent;font-size:18px;display:block}
#hero .builds img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;margin-bottom:6px;background:var(--line)}
#hero [aria-pressed=true]{border-color:var(--teal)}
#hero .cam{position:relative;width:min(640px,100%);aspect-ratio:4/3;max-height:62vh;border-radius:22px;overflow:hidden;background:#2e2a25}
#hero .cam video{position:absolute;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
#hero .cam i{position:absolute;left:50%;top:47%;height:72%;aspect-ratio:3/4;transform:translate(-50%,-50%);border:5px dashed #fff8ea;border-radius:50%;box-shadow:0 0 0 999px rgba(30,26,22,.35)}
#hero .cam.good i{border:6px solid #f2b632}
#hero .cam b{position:absolute;left:50%;top:47%;transform:translate(-50%,-50%);font-size:110px;color:#fff;text-shadow:0 3px 18px #000}
#hero .say{min-height:2.6em;font-size:24px;font-weight:600;color:var(--ink);margin:14px 0}
#hero .row{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
#hero .two{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(16px,3vw,36px);align-items:start}
#hero .view{position:relative;aspect-ratio:4/5;max-height:68vh;width:100%;border-radius:22px;overflow:hidden;background:linear-gradient(#e9d9bd,#cdb48c)}
#hero .view canvas{position:absolute;width:100%!important;height:100%!important}
#hero .view span{position:absolute;left:0;right:0;bottom:14px;text-align:center;font-size:18px;color:var(--ink)}
#hero fieldset{border:0;padding:0;margin:0 0 18px}#hero legend{font-size:18px;font-weight:600;padding:0;margin-bottom:8px}
#hero .sw{width:48px;height:48px;padding:0;border-radius:50%;border:3px solid var(--card);box-shadow:0 0 0 1px var(--edge)}
#hero .sw[aria-pressed=true]{box-shadow:0 0 0 4px var(--teal)}
#hero .sw.txt{width:auto;padding:0 16px;border-radius:999px}
#hero .bigbtn:disabled{opacity:.35}
@media(max-width:760px){#hero .two{grid-template-columns:1fr}#hero .view{aspect-ratio:1;max-height:46vh}#hero .builds{grid-template-columns:repeat(3,1fr)}}`;

/* o: { T, GLTFLoader, vision: () => import of tasks-vision, wasm, people: [{ id, name }], url: id => model address, pic: id => portrait address,
        recipe (the saved one or null), build (id to start with), live (a playing camera <video> to share, or null), save(recipe), remove(), closed() } */
export function openHero(o) {
  if (!document.getElementById('heroCss')) document.head.append(Object.assign(document.createElement('style'), { id: 'heroCss', textContent: CSS }));
  const el = document.createElement('section'), from = document.activeElement; el.id = 'hero'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'heroTitle'); document.body.append(el);
  let r = o.recipe ? { ...o.recipe } : null, build = (r && r.build) || o.build, step = 0, stop = () => {}, tools = null, over = false;
  const $ = q => el.querySelector(q), page = html => { stop(); stop = () => {}; step++; el.innerHTML = `<div class="hbox">${html}</div>`; el.scrollTop = 0; const h = $('h2'); h.id = 'heroTitle'; h.tabIndex = -1; h.style.outline = 'none'; h.focus(); return step; };
  const close = () => { if (over) return; over = true; stop(); removeEventListener('keydown', esc, true); el.remove(); if (tools) tools.then(t => { t.face.close(); if (t.hair) t.hair.close(); }, () => {}); if (from && from.focus) from.focus(); o.closed(); };
  const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }; addEventListener('keydown', esc, true);
  const press = (box, b) => { box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };

  const getTools = () => tools || (tools = (async () => {
    const v = await o.vision(), fs = await v.FilesetResolver.forVisionTasks(o.wasm);
    const face = await v.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODELS + 'face_landmarker/face_landmarker/float16/latest/face_landmarker.task', delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1 });
    const hair = await v.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: MODELS + 'image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite', delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false }).catch(e => { console.warn('hair finder did not load', e); return null; });
    return { face, hair };
  })().catch(e => { tools = null; throw e; }));

  function use(frame, L, t) {
    let hair = null;
    if (t.hair) try { t.hair.segment(frame, res => { const m = res.confidenceMasks[res.confidenceMasks.length - 1], a = m.getAsFloat32Array().slice(), w = m.width, h = m.height; hair = { at: (x, y) => x < 0 || y < 0 || x >= 1 || y >= 1 ? 0 : a[((y * h) | 0) * w + ((x * w) | 0)] }; }); } catch (e) { console.warn(e); }
    const old = r || {}; r = { ...makeRecipe(frame, L, hair), build, outfit: old.outfit || OUTFITS[0][0], tone: 0 }; r.found = r.hair; reveal();
  }

  function choose() {
    page(`<h2>Become the hero of your dance</h2><p>One picture from your camera puts your own face on a dancer, with good lighting and a hero outfit. First, whose build is closest to yours? You can change it later.</p>
      <div class="builds">${o.people.map(p => `<button data-id="${p.id}" aria-pressed="${p.id === build}"><img src="${o.pic(p.id)}" alt="">${p.name}</button>`).join('')}</div>
      <p>Your picture is used on this device only. It isn't uploaded. A small picture of your face stays in this browser until you delete it. If you dance with this phone as the camera for a big screen, it's also sent to that screen.</p>
      <p class="err" role="alert"></p><div class="row"><button class="bigbtn" id="hCam">Turn on the camera</button><button id="hFile">Use a photo instead</button><button id="hX">Close</button></div><input type="file" accept="image/*" hidden>`);
    const box = $('.builds'); $('#hCam').disabled = $('#hFile').disabled = !build;
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return; build = b.dataset.id; press(box, b); $('#hCam').disabled = $('#hFile').disabled = false; };
    getTools().catch(() => {}); // start loading while they choose
    $('#hCam').onclick = camera; $('#hX').onclick = close; $('#hFile').onclick = () => $('input').click();
    $('input').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; const me = step, err = $('.err'); err.textContent = ''; $('#hFile').textContent = 'Looking at your photo…';
      try {
        const url = URL.createObjectURL(f), img = await loadImage(url).finally(() => URL.revokeObjectURL(url)), k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = canvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const t = await getTools(), L = t.face.detect(c).faceLandmarks[0]; if (me !== step || over) return;
        if (L) return use(c, L, t); err.textContent = 'We couldn\'t find a face in that photo. Try one where you face the camera.';
      } catch (x) { console.error(x); if (me === step) err.textContent = 'That photo could not be used. Check your connection, or try another one.'; }
      if (me === step) { $('#hFile').textContent = 'Use a photo instead'; e.target.value = ''; }
    };
  }

  async function camera() {
    const me = page(`<h2>Look at the camera</h2><div class="cam"><video playsinline muted autoplay></video><i></i><b aria-hidden="true"></b></div><p class="say" aria-live="polite">Getting the camera ready…</p>
      <div class="row"><button class="bigbtn" id="hNow" disabled>Take it now</button><button id="hBack">Back</button></div>`);
    const video = $('video'), cam = $('.cam'), say = $('.say'), n = $('b'); let stream = null, timer = 0, L = null, frame = null, good = 0, last = '', since = 0; const own = !o.live;
    stop = () => { clearTimeout(timer); if (own && stream) stream.getTracks().forEach(t => t.stop()); video.srcObject = null; };
    $('#hBack').onclick = choose;
    try {
      stream = own ? await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } } }) : o.live.srcObject;
      if (me !== step || over) { if (own) stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream; video.play().catch(() => {});
      var t = await getTools();
    } catch (e) { console.error(e); if (me === step) say.textContent = /NotAllowed|Security/.test(e.name) ? 'The camera is blocked. Allow it in your browser\'s settings, or go back and use a photo.' : 'The camera or the face finder didn\'t start. Check your connection, or go back and use a photo.'; return; }
    if (me !== step || over) return;
    const take = () => { if (L && frame) use(frame, L, t); }; $('#hNow').onclick = take;
    const small = canvas(8, 8).getContext('2d', { willReadFrequently: true });
    const look = () => {
      if (me !== step || over) return; const w = video.videoWidth, h = video.videoHeight;
      if (w) {
        const c = canvas(w, h); c.getContext('2d').drawImage(video, 0, 0); const f = t.face.detect(c).faceLandmarks[0] || null; let light = 255;
        if (f) { L = f; frame = c; small.drawImage(c, f[234].x * w, f[10].y * h, Math.max(1, (f[454].x - f[234].x) * w), Math.max(1, (f[152].y - f[10].y) * h), 0, 0, 8, 8); const d = small.getImageData(0, 0, 8, 8).data; light = 0; for (let i = 0; i < 256; i += 4) light += (d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1) / 64; $('#hNow').disabled = false; }
        const tip = faceAdvice(f, w, h, light), now = performance.now(); if (tip) good = 0; else if (!good) good = now;
        cam.classList.toggle('good', !tip); const left = good ? 3 - Math.floor((now - good) / 1000) : 0; n.textContent = good && left > 0 ? left : '';
        const msg = tip || 'Lovely. Hold still…'; if (msg !== last && now - since > 700) { say.textContent = last = msg; since = now; }
        if (good && left <= 0) return use(c, f, t);
      }
      timer = setTimeout(look, 90);
    };
    look();
  }

  function reveal() {
    const sw = (list, on, first) => first + list.map(([c, name]) => `<button class="sw" style="background:${c}" data-c="${c}" title="${name}" aria-label="${name}" aria-pressed="${c === on}"></button>`).join('');
    const me = page(`<h2>Here you are</h2><div class="two"><div class="view"><span role="status">Dressing your hero…</span></div><div>
      <fieldset><legend>Hero outfit</legend><div class="row" id="hOut">${sw(OUTFITS, r.outfit, r.top ? `<button class="sw txt" data-c="${r.top}" aria-pressed="${r.top === r.outfit}">Like mine</button>` : '')}</div></fieldset>
      <fieldset><legend>Hair colour</legend><div class="row" id="hHair">${sw(HAIRS, r.hair, r.found ? `<button class="sw txt" data-c="${r.found}" aria-pressed="${r.found === r.hair}">From my picture</button>` : '')}</div></fieldset>
      <fieldset><legend>If the light changed your skin colour</legend><div class="row"><button id="hDeep">Deeper</button><button id="hLight">Lighter</button></div></fieldset>
      <fieldset><legend>Build and hairstyle</legend><div class="row" id="hBuild">${o.people.map(p => `<button data-id="${p.id}" aria-pressed="${p.id === r.build}">${p.name}</button>`).join('')}</div></fieldset>
      <p class="err" role="alert"></p><div class="row"><button class="bigbtn" id="hOk" disabled>This is me</button><button id="hAgain">Take another picture</button>${o.recipe ? '<button id="hDel">Delete my hero</button>' : ''}<button id="hX">Close</button></div></div></div>`);
    const T = o.T, view = $('.view'), note = $('.view span'), scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.05, 20); let gl = null, body = null, raf = 0, job = 0, busy = false;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    try { gl = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { note.textContent = 'This browser can\'t show 3D.'; return; }
    gl.setPixelRatio(Math.min(2, devicePixelRatio)); view.prepend(gl.domElement); scene.add(new T.HemisphereLight(0xffffff, 0xcdbb9f, 2.3)); const key = new T.DirectionalLight(0xfff4e2, 1.5), rim = new T.DirectionalLight(0xffe2a8, 1.6); key.position.set(1, 1.6, 2.4); rim.position.set(-1.6, 1.4, -1.8); scene.add(key, rim);
    const drop = g => { if (!g) return; scene.remove(g); g.traverse(x => { if (x.isMesh) { x.geometry.dispose(); for (const k of ['map', 'normalMap']) if (x.material[k]) x.material[k].dispose(); x.material.dispose(); } }); };
    stop = () => { cancelAnimationFrame(raf); job++; drop(body); gl.dispose(); gl.forceContextLoss(); };
    const draw = ms => { raf = requestAnimationFrame(draw); const w = view.clientWidth, h = view.clientHeight; if (!w || !body) return; const s = gl.getSize(new T.Vector2()); if (s.x !== w || s.y !== h) { gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } body.rotation.y = calm ? 0.25 : Math.sin(ms / 1900) * 0.5; gl.render(scene, cam); };
    raf = requestAnimationFrame(draw);
    const dress = async () => {
      if (busy) { job++; return; } busy = true; let mine;
      do {
        mine = job; const want = { ...r };
        try {
          const g = await new o.GLTFLoader().loadAsync(o.url(want.build)); await paintHero(T, g, want.build, want); if (me !== step || over) { drop(g.scene); return; }
          drop(body); body = g.scene; scene.add(body); body.updateMatrixWorld(true); const e = body.getObjectByName('LeftEye').getWorldPosition(new T.Vector3()); cam.position.set(0, e.y - 0.05, e.z + 1.4); cam.lookAt(0, e.y - 0.13, 0); note.textContent = ''; $('#hOk').disabled = false; $('.err').textContent = '';
        } catch (x) { console.error(x); if (me === step) $('.err').textContent = 'Your hero did not load. Check your connection and pick a build again.'; }
      } while (mine !== job && me === step); busy = false;
    };
    const pick = (id, f) => { const box = $(id); box.onclick = e => { const b = e.target.closest('button'); if (!b) return; press(box, b); f(b.dataset); dress(); }; };
    pick('#hOut', d => { r.outfit = d.c; }); pick('#hHair', d => { r.hair = d.c; }); pick('#hBuild', d => { build = r.build = d.id; });
    const tone = k => () => { r.tone = clamp(Math.round((r.tone + k) * 100) / 100, -1.5, 1.5); dress(); }; $('#hDeep').onclick = tone(-0.25); $('#hLight').onclick = tone(0.25);
    $('#hAgain').onclick = choose; $('#hX').onclick = close; $('#hOk').onclick = () => { if (o.save(r)) close(); else $('.err').textContent = 'This browser would not save your hero. Private browsing or full storage can cause that.'; };
    let sure = false; if ($('#hDel')) $('#hDel').onclick = e => { if (!sure) { sure = true; e.target.textContent = 'Tap again to delete'; return; } o.remove(); close(); };
    dress();
  }
  if (r) reveal(); else choose();
}
