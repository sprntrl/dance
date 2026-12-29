/* GoGoGo "Hero me": a dancer with your own face and hair, made from one camera picture.
   Everything here runs on this device. The picture is never uploaded: only a small crop of the face, the face points, a coarse
   map of where your hair is and a few colours are kept (see makeRecipe), in this browser, until you delete them.

   The head is built new, in the shape of yours: its outline and depth come from the face points, your features are painted on
   from the picture in soft brush strokes, and the hair is modelled from the hair in the picture. It stands on a simple
   ready-made body (woman or man, and an age) in plain colours.

   The makeover: even studio light instead of whatever the room did, a level and balanced face, and a hero outfit. It does not
   lighten, slim or make anyone younger.

   Lengths are in metres and the head's own space has its middle between the eyes: x to the dancer's left, y up, z forward.

   people/hero/faces.json: the triangles that join the face points, and where the points sit on a head, to find each point's twin
   on the other side. people/hero/<id>.png: the right half marks the body's bare skin (red), top (green) and trousers (blue).
   Both are made by people/hero/build/. */

const SKIN = [50, 280, 205, 425, 101, 330, 151, 108, 337, 195]; // cheeks, forehead, nose: rarely covered by hair, beard or glasses
// the outline of the face, top to chin: a point on the left and its twin on the right
const OUTLINE = [[10, 10], [338, 109], [297, 67], [332, 103], [284, 54], [251, 21], [389, 162], [356, 127], [454, 234], [323, 93], [361, 132], [288, 58], [397, 172], [365, 136], [379, 150], [378, 149], [400, 176], [377, 148], [152, 152]];
const LID = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]; // round the left eye: corner, over the top, corner, under
const LID2 = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], MOUTH = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const HOLES = [LID, LID2, MOUTH].flatMap(q => { const n = q.length / 2, t = []; for (let i = 0; i < n; i++) for (const [a, b, c] of [[i, i + 1, q.length - i], [i + 1, q.length - i - 1, q.length - i]]) t.push(q[a], q[b % q.length], q[c % q.length]); return t; }); // the triangles of the face leave the eyes and the mouth open: these close them
const PTS = 468, TALL = 0.178; // every face is brought to this height, forehead to chin
const FACE = { half: 0.1, top: 0.084 }; // the kept picture: 20 cm square, from 8.4 cm above the eyes
const MAP = { w: 64, h: 100, half: 0.16, top: 0.2, tall: 0.5 }; // the hair map: 32 x 50 cm

const lin = v => (v /= 255) > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92;
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
const GAM = Uint8ClampedArray.from({ length: 4097 }, (_, i) => { const v = i / 4096; return 255 * (v > 0.0031308 ? 1.055 * Math.pow(v, 1 / 2.4) - 0.055 : 12.92 * v) + 0.5; });
const gam = v => GAM[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mid = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, bump = (d, s) => Math.exp(-d * d / (2 * s * s));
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
// frame: a canvas with the picture (not mirrored). L: its face points (0..1). hair: optional { at(x, y) 0..1 } over the whole frame
export function makeRecipe(frame, L, hair) {
  const W = frame.width, H = frame.height, P = L.map(p => [p.x * W, p.y * H, p.z * W]), far = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
  // level the head, put the eyes in the middle, and bring it to size
  const ox = (P[33][0] + P[133][0] + P[263][0] + P[362][0]) / 4, oy = (P[33][1] + P[133][1] + P[263][1] + P[362][1]) / 4;
  const tilt = Math.atan2(P[263][1] + P[362][1] - P[33][1] - P[133][1], P[263][0] + P[362][0] - P[33][0] - P[133][0]), c = Math.cos(tilt), s = Math.sin(tilt), k = TALL / far(10, 152);
  const to = p => [(c * (p[0] - ox) + s * (p[1] - oy)) * k, (s * (p[0] - ox) - c * (p[1] - oy)) * k, -p[2] * k];
  const from = (x, y) => [(c * x + s * y) / k + ox, (s * x - c * y) / k + oy];
  const N = 384, face = canvas(N, N), g = face.getContext('2d'), z = k * N / (FACE.half * 2); g.fillStyle = '#777'; g.fillRect(0, 0, N, N); g.imageSmoothingQuality = 'high';
  g.setTransform(z * c, -z * s, z * s, z * c, N / 2 - z * (c * ox + s * oy), FACE.top / (FACE.half * 2) * N - z * (c * oy - s * ox)); g.drawImage(frame, 0, 0);

  const all = frame.getContext('2d').getImageData(0, 0, W, H).data, at = (x, y) => { const i = (clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1)) * 4; return [LIN[all[i]], LIN[all[i + 1]], LIN[all[i + 2]]]; };
  const hairAt = (x, y) => hair && x >= 0 && y >= 0 && x < W && y < H ? hair.at(x / W, y / H) : 0;
  const wide = far(454, 234), tall = far(10, 152), r = wide * 0.03, spot = i => { const px = []; for (let j = -3; j <= 3; j++) for (let q = -3; q <= 3; q++) px.push(at(P[i][0] + q * r / 3, P[i][1] + j * r / 3)); return midRGB(px); };
  const bare = SKIN.filter(i => hairAt(...P[i]) < 0.3), seen = midRGB((bare.length > 2 ? bare : SKIN).map(spot));
  // orange lamps and blue screens push skin outside the colours skin comes in; the push back is the lamp's colour, so hair and eyes get it too
  const real = [clamp(seen[0] / Math.max(seen[1], 0.004), 1.25, 2.45), 1, clamp(seen[2] / Math.max(seen[1], 0.004), 0.47, 0.88)], fix = real.map((v, i) => v * seen[1] / Math.max(seen[i], 0.004)), keep = lum(...seen) / lum(...seen.map((v, i) => v * fix[i]));
  const wb = q => q.map((v, i) => clamp(v * fix[i] * keep, 0, 1));
  // hair colour: beside the head, where hair is thick. What looks most like skin is scalp showing through, so that part is dropped
  const locks = min => { const l = []; for (let y = oy - tall * 1.1; y < P[2][1]; y += tall / 70) for (let x = ox - wide; x < ox + wide; x += wide / 70) if (Math.abs(x - ox) > min * wide && hairAt(x, y) > 0.8) l.push(at(x, y)); return l; };
  let l = locks(0.44); if (l.length < 60) l = locks(0);
  const tint = q => { const t = q[0] + q[1] + q[2] + 0.02; return [q[0] / t, q[1] / t, q[2] / t]; }, st = tint(seen), off = q => { const t = tint(q); return Math.hypot(t[0] - st[0], t[1] - st[1], t[2] - st[2]) + Math.abs(lum(...q) - lum(...seen)) * 0.1; };
  l = l.map(q => [off(q), q]).sort((a, b) => b[0] - a[0]).slice(0, Math.ceil(l.length * 0.8)).map(q => q[1]);
  const lit = [0, 1, 2].map(i => { const a = l.map(q => q[i]).sort((x, y) => x - y); return a.length ? a[(a.length * 0.8) | 0] : 0; });
  // the top you're wearing, just under the neck
  const tp = []; for (let y = P[152][1] + tall * 0.45; y < Math.min(H - 2, P[152][1] + tall * 0.9); y += tall / 40) for (let x = ox - wide * 0.55; x < ox + wide * 0.55; x += wide / 40) if (x > 0 && x < W && hairAt(x, y) < 0.3) tp.push(at(x, y));
  let map = ''; for (let j = 0; j < MAP.h; j++) for (let i = 0; i < MAP.w; i++) map += Math.round(9 * clamp(hairAt(...from(((i + 0.5) / MAP.w - 0.5) * 2 * MAP.half, MAP.top - (j + 0.5) / MAP.h * MAP.tall)), 0, 1));
  const out = { v: 2, face: face.toDataURL('image/jpeg', 0.88), pts: P.slice(0, PTS).flatMap(p => to(p).map(v => Math.round(v * 1e4))), map, skin: hex(wb(seen)), hair: l.length > 60 ? hex(wb(lit)) : null, top: tp.length > 200 ? hex(wb(midRGB(tp))) : null };
  out.style = 'mine'; return out;
}
const hairIn = r => (x, y) => { // how much hair the picture has at a spot of the head
  const u = clamp((x / MAP.half / 2 + 0.5) * MAP.w - 0.5, 0, MAP.w - 1.001), v = clamp((MAP.top - y) / MAP.tall * MAP.h - 0.5, 0, MAP.h - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = (p, o) => +r.map[o * MAP.w + p] / 9;
  return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
};
const hangs = hair => { let y0 = 0; for (let y = -0.05; y > -0.29; y -= 0.004) { let n = 0; for (const s of [-1, 1]) for (let x = 0.05; x < 0.13; x += 0.005) n += hair(s * x, y) > 0.5; if (n >= 4) y0 = y; } return y0; }; // how far down hair hangs beside the face
// the cut to build: the person's own, a plain short one, or none. Length is never picked by hand: long hair added to a short cut looks like a wig
function cutOf(r) { return r.style === 'none' || r.style === 'neat' ? r.style : !r.hair ? 'none' : hangs(hairIn(r)) < -0.1 ? 'long' : 'short'; }
// a lighter copy, for sending from the phone to its big screen
export async function packRecipe(r) {
  const c = canvas(320, 320); c.getContext('2d').drawImage(await loadImage(r.face), 0, 0, 320, 320);
  const { v, pts, map, skin, hair, style, glasses, build, outfit, tone, id } = r; return { v, pts, map, skin, hair, style, glasses, build, outfit, tone, id, face: c.toDataURL('image/jpeg', 0.8) };
}
const STYLES = [['mine', 'Like my picture'], ['neat', 'Short and neat'], ['none', 'No hair']], OLD_STYLES = ['short', 'curly', 'long', 'waves', 'up']; // heroes saved with an old style now get 'mine'
export const goodRecipe = r => !!r && r.v === 2 && typeof r.face === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.face) && r.face.length < 200000 &&
  Array.isArray(r.pts) && r.pts.length === PTS * 3 && r.pts.every(Number.isFinite) && typeof r.map === 'string' && r.map.length === MAP.w * MAP.h && /^\d+$/.test(r.map) && (STYLES.some(s => s[0] === r.style) || OLD_STYLES.includes(r.style)) && ['skin', 'hair', 'top', 'outfit'].every(k => r[k] == null && k !== 'skin' || /^#[0-9a-f]{6}$/.test(r[k]));

/* ---------- the shape of the head ---------- */
// one smooth surface: the outline comes from the face points, the front from their depth, and the back of the head is a usual one
function shapeOf(r, A) {
  const raw = i => [r.pts[i * 3] / 1e4, r.pts[i * 3 + 1] / 1e4, r.pts[i * 3 + 2] / 1e4], twin = twins(A);
  // left and right are mostly averaged, so a slightly turned head or an uneven moment doesn't show
  const P = Array.from({ length: PTS }, (_, i) => { const p = raw(i), q = raw(twin[i]); return [mix(p[0], (p[0] - q[0]) / 2, 0.8), mix(p[1], (p[1] + q[1]) / 2, 0.8), (p[2] + q[2]) / 2]; });
  const chin = P[152][1], crown = -chin * 1.06, brow = P[10][1], nose = P[4][1], eyeX = (P[263][0] + P[362][0] - P[33][0] - P[133][0]) / 4;
  const side = OUTLINE.map(([a, b]) => [(P[a][1] + P[b][1]) / 2, Math.abs(P[a][0] - P[b][0]) / 2]), wide = Math.max(...side.map(p => p[1])) * 1.05, N = 140;
  const rough = y => {
    if (y > 0.02) return wide * Math.sqrt(clamp(1 - Math.pow(clamp((y - 0.02) / (crown - 0.02), 0, 1), 2.3), 0, 1));
    for (let i = 1; i < side.length; i++) if (y <= side[i - 1][0] && y >= side[i][0]) return Math.min(wide, mix(side[i][1], side[i - 1][1], (y - side[i][0]) / Math.max(1e-5, side[i - 1][0] - side[i][0])));
    return y > 0 ? wide : 0;
  };
  const rows = Array.from({ length: N + 1 }, (_, i) => rough(mix(chin, crown, i / N))), half = rows.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 5); j <= Math.min(N, i + 5); j++) { const w = bump(j - i, 2.6); s += rows[j] * w; n += w; } return s / n; });
  half[0] = 0; for (let i = 1; i < 6; i++) half[i] = Math.min(half[i], half[6] * Math.sqrt(i / 6));
  const W = y => { const f = clamp((y - chin) / (crown - chin), 0, 1) * N, i = Math.min(N - 1, f | 0); return mix(half[i], half[i + 1], f - i); };
  // depth of the face at a spot: a small tilted plane fitted to the points around it. The eyes always sit 83 mm in front of the ears
  const z0 = (P[33][2] + P[263][2] + P[133][2] + P[362][2]) / 4, pt = P.map(p => [p[0], p[1], p[2] - z0 + 0.083]).filter(p => p[2] > 0);
  const depth = (x, y) => {
    let n = 0, mx = 0, my = 0, mz = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0;
    for (const p of pt) { const dx = p[0] - x, dy = p[1] - y, e = dx * dx + dy * dy; if (e > 0.0022) continue; const w = Math.exp(-e / 5.4e-5) + 0.012 * Math.exp(-e / 3.4e-4); n += w; mx += w * dx; my += w * dy; mz += w * p[2]; xx += w * dx * dx; xy += w * dx * dy; yy += w * dy * dy; xz += w * dx * p[2]; yz += w * dy * p[2]; }
    if (n < 1e-9) return null; mx /= n; my /= n; mz /= n;
    const a = xx / n - mx * mx + 8e-6, b = xy / n - mx * my, c = yy / n - my * my + 8e-6, d = xz / n - mx * mz, e = yz / n - my * mz, det = a * c - b * b;
    return mz + clamp(-((d * c - e * b) * mx + (e * a - d * b) * my) / det, -0.005, 0.005);
  };
  // u: the way round, 0 in front. t: 0 at the chin, 1 at the crown. Gives [x, y, z, height on the picture]
  const at = (u, t) => {
    const y = mix(chin, crown, 0.5 - 0.5 * Math.cos(Math.PI * t)), w = W(y), q = (y - chin) / (crown - chin), s = Math.sin(u), c = Math.cos(u);
    const front = mix(0.062, 0.092, step(0, 0.35, q)) * Math.sqrt(1 - Math.pow(clamp((q - 0.55) / 0.45, 0, 1), 2.6)) * mix(0.62, 1, Math.min(1, Math.sqrt(q / 0.09)));
    const back = mix(0.035, 0.112, step(0.02, 0.5, q)) * Math.sqrt(1 - Math.pow(clamp((q - 0.5) / 0.5, 0, 1), 2.2)) * Math.min(1, Math.sqrt(q / 0.06));
    const x = w * Math.sign(s) * Math.pow(Math.abs(s), 0.86); let z = c > 0 ? front * Math.pow(c, 0.8) : -back * Math.pow(-c, 0.85);
    if (c > 0) {
      const ax = Math.abs(x), k = step(0.99, 0.72, ax / Math.max(w, 1e-4)) * step(brow + 0.002, brow - 0.045, y), d = k > 0 ? depth(x, y) : null, under = 1 - clamp((y - chin) / 0.02, 0, 1);
      if (d !== null) z = mix(z, d - (1 - Math.sqrt(1 - under * under * 0.98)) * 0.034, k);
      z -= 0.003 * bump(ax - eyeX, 0.014) * bump(y, 0.011);
    }
    return [x, y + clamp(0.062 - z, 0, 0.075) * 0.36 * step(0.2, 0, q), z, y]; // under the chin the jaw rises towards the ears
  };
  return { P, raw, at, W, chin, crown, brow, nose, eyeX, wide, depth };
}
let pairs = null;
function twins(A) { return pairs || (pairs = Array.from({ length: PTS }, (_, i) => { let best = i, d0 = 1e9; for (let j = 0; j < PTS; j++) { const d = Math.hypot(2 * A.at[12] - A.at[i * 3] - A.at[j * 3], A.at[i * 3 + 1] - A.at[j * 3 + 1]); if (d < d0) { d0 = d; best = j; } } return best; })); }

const NU = 160, NT = 120; // the net all round the head: the skin and the hair share it
function net(T, f, uv) {
  const p = new Float32Array((NU + 1) * (NT + 1) * 3), ix = []; let n = 0;
  for (let j = 0; j <= NT; j++) for (let i = 0; i <= NU; i++) { const v = f(i, j); p[n++] = v[0]; p[n++] = v[1]; p[n++] = v[2]; }
  for (let j = 0; j < NT; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = g.attributes.normal, v = new T.Vector3(); // no seam down the back
  for (let j = 0; j <= NT; j++) { const a = j * (NU + 1), b = a + NU; v.set(m.getX(a) + m.getX(b), m.getY(a) + m.getY(b), m.getZ(a) + m.getZ(b)).normalize(); m.setXYZ(a, v.x, v.y, v.z); m.setXYZ(b, v.x, v.y, v.z); }
  return g;
}

/* ---------- your features, painted ---------- */
// three box blurs, close to a Gaussian. a: Float32Array n*n, r: radius
function blur(a, n, r) {
  const t = new Float32Array(a.length), run = (from, to, o, d) => { let s = 0; for (let i = -r; i < n; i++) { if (i + r < n) s += from[o + (i + r) * d]; if (i - r > 0) s -= from[o + (i - r - 1) * d]; if (i >= 0) to[o + i * d] = s / (2 * r + 1); } };
  for (let pass = 0; pass < 3; pass++) { for (let y = 0; y < n; y++) run(a, t, y * n, 1); for (let x = 0; x < n; x++) run(t, a, x, n); }
  return a;
}
function paintFace(T, S, A, photo, n, hair, skin) {
  const px = v => (v / FACE.half / 2 + 0.5) * n, py = v => (FACE.top - v) / FACE.half / 2 * n, X = i => (i / n - 0.5) * 2 * FACE.half, Y = j => FACE.top - j / n * 2 * FACE.half;
  // the picture, with every face point moved to its place on the evened-out head
  const a = [0, 1, 2].map(() => new Float32Array(n * n)), on = new Uint8Array(n * n);
  const tri = A.tri.concat(HOLES);
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]]; if (v.some(i => i >= PTS)) continue;
    const x = v.map(i => px(S.P[i][0])), y = v.map(i => py(S.P[i][1])), q = v.map(S.raw), u = q.map(p => px(p[0])), w = q.map(p => py(p[1])), D = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]); if (Math.abs(D) < 1e-6) continue;
    for (let j = Math.max(0, Math.floor(Math.min(...y))); j <= Math.min(n - 1, Math.ceil(Math.max(...y))); j++) for (let i = Math.max(0, Math.floor(Math.min(...x))); i <= Math.min(n - 1, Math.ceil(Math.max(...x))); i++) {
      const e = ((y[1] - y[2]) * (i - x[2]) + (x[2] - x[1]) * (j - y[2])) / D, f = ((y[2] - y[0]) * (i - x[2]) + (x[0] - x[2]) * (j - y[2])) / D, g = 1 - e - f; if (e < -0.02 || f < -0.02 || g < -0.02) continue;
      const U = clamp(e * u[0] + f * u[1] + g * u[2], 0, n - 1.01), V = clamp(e * w[0] + f * w[1] + g * w[2], 0, n - 1.01), iu = U | 0, iv = V | 0, fu = U - iu, fv = V - iv, p = (iv * n + iu) * 4, o = j * n + i;
      for (let c = 0; c < 3; c++) a[c][o] = (photo[p + c] * (1 - fu) + photo[p + 4 + c] * fu) * (1 - fv) + (photo[p + n * 4 + c] * (1 - fu) + photo[p + n * 4 + 4 + c] * fu) * fv; on[o] = 1;
    }
  }
  const sk = skin.map(gam), beard = (x, y) => y < S.nose && Math.abs(x) < S.W(y) * 0.85, bangs = (x, y) => beard(x, y) ? 0 : hair(x, y); // a beard is part of the face, hair over the forehead isn't
  // studio light: the broad light, shadow and tint of the room give way to the skin colour. Beards, brows and hair don't count as shadow
  const cheek = i => clamp(py(S.P[i][1]) | 0, 0, n - 1) * n + clamp(px(S.P[i][0]) | 0, 0, n - 1);
  const push = [0, 1, 2].map(c => clamp(sk[c] / Math.max(1, mid(SKIN.map(i => a[c][cheek(i)]))), 0.3, 3)); push.forEach((k, c) => { for (let i = 0; i < n * n; i++) a[c][i] *= k; });
  const grey = i => a[0][i] * 0.3 + a[1][i] * 0.6 + a[2][i] * 0.1, usual = mid(SKIN.map(i => grey(cheek(i)))), inn = new Float32Array(n * n), R = Math.round(n * 0.062);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i; inn[o] = on[o] && grey(o) > usual * 0.42 && hair(X(i), Y(j)) < 0.35 ? 1 : 0; }
  const near = blur(inn.slice(), n, R);
  for (let c = 0; c < 3; c++) { const b = blur(inn.map((v, i) => v * a[c][i]), n, R); for (let i = 0; i < n * n; i++) if (near[i] > 0.02) a[c][i] *= Math.pow(clamp(sk[c] / Math.max(1, b[i] / near[i]), 0.4, 2.5), 0.85); }
  // an orange lamp leaves hardly any blue in a picture, so what little there is turns blotchy: tie it to the other two colours. The whites of the eyes must not turn blue
  if (push[2] > push[0] * 1.1) for (let i = 0; i < n * n; i++) if (on[i]) {
    if (Math.hypot((Math.abs(X(i % n)) - S.eyeX) / 0.019, Y((i / n) | 0) / 0.01) < 1) { a[2][i] = Math.min(a[2][i], a[1][i] * 1.08); continue; }
    if (push[2] < push[0] * 1.4) continue; const l = (a[0][i] / sk[0] + a[1][i] / sk[1]) / 2 * sk[2]; a[2][i] = clamp(a[2][i], l * 0.88, l * 1.12);
  }
  // brush strokes: each spot takes the calmest of the four patches around it, which keeps edges and drops noise
  const out = canvas(n, n), oc = out.getContext('2d'), im = oc.createImageData(n, n), B = 4;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * n + i, x = X(i), y = Y(j), al = on[o] ? step(1, 0.74, Math.abs(x) / (S.W(y) * 0.93 + 1e-5)) * step(S.chin - 0.003, S.chin + 0.006, y) * step(S.brow + 0.004, S.brow - 0.014, y) * (1 - step(0.25, 0.6, bangs(x, y))) : 0; if (!al) continue;
    let calm = 1e9, r = 0, g = 0, b = 0;
    for (let k = 0; k < 4; k++) {
      const dx = k & 1 ? 1 : -1, dy = k & 2 ? 1 : -1; let s0 = 0, s1 = 0, s2 = 0, l1 = 0, l2 = 0, m = 0;
      for (let v = 0; v <= B; v++) for (let u = 0; u <= B; u++) { const xx = i + dx * u, yy = j + dy * v; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue; const p = yy * n + xx; if (!on[p]) continue; const l = grey(p); s0 += a[0][p]; s1 += a[1][p]; s2 += a[2][p]; l1 += l; l2 += l * l; m++; }
      const e = m > 5 ? l2 / m - (l1 / m) * (l1 / m) : 1e8; if (e < calm) { calm = e; r = s0 / m; g = s1 / m; b = s2 / m; }
    }
    im.data[o * 4] = r * 1.03; im.data[o * 4 + 1] = g * 1.03; im.data[o * 4 + 2] = b * 1.03; im.data[o * 4 + 3] = al * 255;
  }
  oc.putImageData(im, 0, 0);
  const C = 1024, c = canvas(C, C), g = c.getContext('2d'); g.fillStyle = hex(skin); g.fillRect(0, 0, C, C); g.imageSmoothingQuality = 'high'; g.drawImage(out, 8, 8, C - 16, C - 16);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return { map: t, uv: (x, y) => [(8 + px(x) / n * (C - 16)) / C, 1 - (8 + py(y) / n * (C - 16)) / C] };
}

/* ---------- the head: skin, ears, eyelids, hair and glasses ---------- */
function makeHead(T, r, A, photo, n, skin) {
  const S = shapeOf(r, A), g = new T.Group(), hair = hairIn(r), shade = (c, k) => new T.Color().setRGB(...c.map(v => clamp(v * k, 0, 1))), mat = o => new T.MeshStandardMaterial({ roughness: 0.62, ...o });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(geo, m); q.position.set(x, y, z); g.add(q); return q; };
  const at = []; for (let j = 0; j <= NT; j++) for (let i = 0; i <= NU; i++) at.push(S.at(i / NU * Math.PI * 2 - Math.PI, j / NT));
  const paint = paintFace(T, S, A, photo, n, hair, skin), uv = at.flatMap((p, k) => { const i = k % (NU + 1); return paint.uv(i > NU / 4 && i < NU * 3 / 4 ? p[0] : i < NU / 2 ? -0.099 : 0.099, p[3]); }); // the back of the head uses the plain edge of the painting
  const face = add(net(T, (i, j) => at[j * (NU + 1) + i], uv), mat({ map: paint.map })), flesh = mat({ color: shade(skin, 1) }), fold = mat({ color: shade(skin, 0.62) });
  for (const s of [-1, 1]) for (const [m, w, x, y, z, a, b, c] of [[flesh, 0.0035, 0, -0.012, -0.006, 0.008, 0.0265, 0.0165], [fold, 0.0075, 0, -0.0105, -0.001, 0.0055, 0.0165, 0.0095]]) { const e = add(new T.SphereGeometry(1, 24, 18), m, s * (S.W(-0.012) + w), y, z); e.scale.set(a, b, c); e.rotation.set(-0.12, s * 0.45, -s * 0.1); }
  lids(T, g, S, face, flesh);
  const cut = cutOf(r); if (cut !== 'none') makeHair(T, S, hair, r, cut, at, add);
  if (r.glasses) {
    const m = mat({ color: 0x2b2522, roughness: 0.35 }), z = S.depth(S.eyeX, 0) + 0.016;
    for (const s of [-1, 1]) { const t = add(new T.TorusGeometry(0.0235, 0.0016, 10, 40), m, s * S.eyeX * 1.05, -0.003, z); t.scale.set(1.1, 0.86, 1); t.rotation.y = s * 0.14; const a = add(new T.CylinderGeometry(0.0016, 0.0016, z, 8), m, s * (S.W(0) + 0.001), 0.002, z / 2 - 0.004); a.rotation.x = Math.PI / 2; const b = add(new T.CylinderGeometry(0.0016, 0.0016, Math.max(0.004, S.W(0) - S.eyeX * 1.05 - 0.024), 8), m, s * (S.W(0) + S.eyeX * 1.05 + 0.025) / 2, 0.002, z - 0.004); b.rotation.z = Math.PI / 2; }
    add(new T.TorusGeometry(0.008, 0.0015, 8, 20, Math.PI), m, 0, 0, z + 0.004).scale.set(Math.max(0.4, (S.eyeX * 1.05 - 0.025) / 0.008), 0.6, 1);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.userData = { chin: S.chin }; return g;
}
// eyelids: a patch of skin over each eye, rolled down when the person's own (now unused) eyelid bones blink
function lids(T, g, S, face, flesh) {
  const E = LID.map(i => S.P[i]), top = E.slice(0, 9), low = [E[0], ...E.slice(9).reverse(), E[8]], N = 6, pair = [];
  const along = (l, t) => { const f = t * (l.length - 1), i = Math.min(l.length - 2, f | 0); return [mix(l[i][0], l[i + 1][0], f - i), mix(l[i][1], l[i + 1][1], f - i)]; }, y0 = Math.max(...top.map(p => p[1])) + 0.002;
  for (const s of [1, -1]) {
    const p = [], ix = [];
    for (let i = 0; i <= 12; i++) { const a = along(top, i / 12), b = along(low, i / 12); for (let j = 0; j <= N; j++) { const x = mix(a[0], b[0], j / N), y = mix(a[1] + 0.002, b[1] - 0.001, j / N); p.push(s * x, y - y0, S.depth(x, y) - 0.003 * bump(y, 0.011) + 0.0018); if (i < 12 && j < N) { const k = i * (N + 1) + j, m = k + N + 1; s > 0 ? ix.push(k, m, k + 1, m, m + 1, k + 1) : ix.push(k, k + 1, m, m, k + 1, m + 1); } } }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); const m = flesh.clone(); m.color.multiplyScalar(0.8); m.side = T.DoubleSide;
    const lid = new T.Mesh(q, m); lid.position.y = y0; lid.visible = false; g.add(lid); pair.push(lid);
  }
  const v = new T.Vector3(); let bone = null, rest = null, way = 0;
  face.onBeforeRender = () => {
    if (!bone) { let o = g; while (o.parent) o = o.parent; bone = o.getObjectByName('LeftLid'); if (!bone) { face.onBeforeRender = () => {}; return; } rest = g.userData.lid; way = 0.0127 / bone.parent.getWorldScale(v).x; }
    const shut = clamp(v.copy(bone.position).sub(rest).length() / way, 0, 1); for (const l of pair) { l.visible = shut > 0.05; l.scale.y = Math.max(0.05, shut); }
  };
}
// hair: a shell over the head whose front edge, height and width come from the picture, and a band that hangs down for long hair
function makeHair(T, S, photoHair, r, cut, at, add) {
  // on a turned head one side is seen better: that side then stands for both
  const L = S.raw(454)[0], Rt = -S.raw(234)[0], turn = (L - Rt) / (L + Rt), good = turn > 0 ? L : Rt, hair = Math.abs(turn) < 0.05 ? photoHair : (x, y) => photoHair(Math.sign(turn) * Math.abs(x) * good * 2 / (L + Rt), y);
  const long = cut === 'long', has = (x, y) => hair(x, y) > 0.5, c0 = unhex(r.hair || '#3b2618'), mine = cut !== 'neat' && /[5-9]/.test(r.map);
  const col = new T.Color().setRGB(...c0.map(v => clamp(v * 1.25, 0, 1))), m = new T.MeshStandardMaterial({ color: col, vertexColors: true, roughness: 0.72 });
  // how far the hair stands out from the head at each height, and on top
  const wide = Array.from({ length: 21 }, (_, i) => { const y = mix(S.chin, S.crown, i / 20), w = S.W(y); let s = 0; for (const k of [-1, 1]) { let e = 0; for (let d = 0; d < 0.12; d += 0.002) if (has(k * (w * 0.9 + d), y)) e = d; s += e / 2; } return mine ? clamp(s - w * 0.1, 0.005, long ? 0.03 : 0.07) : 0.011; });
  let up = 0; for (let d = -0.05; d < 0.09; d += 0.002) if (has(0, S.crown + d)) up = d; const high = mine ? clamp(up + 0.004, 0.007, 0.08) : 0.017;
  let full = 0, k = 0; for (let y = S.crown - 0.055; y < S.crown - 0.01; y += 0.006) for (let x = -0.03; x <= 0.03; x += 0.01) { full += has(x, y); k++; } const thin = mine && full / k < 0.25; // a bare crown stays bare
  const ears = !long && !(has(S.wide * 1.02, -0.02) && has(-S.wide * 1.02, -0.02)), M = new Float32Array(at.length), H = M.slice();
  at.forEach(([x, y, z], n) => {
    const a = Math.abs((n % (NU + 1)) / NU * Math.PI * 2 - Math.PI), q = clamp((y - S.chin) / (S.crown - S.chin), 0, 1), low = mix(-0.022, -0.07, step(1.75, 2.5, a)); // behind the ear the edge slopes down to the nape
    const seen = (hair(x * 0.985, y - 0.004) + hair(x * 0.985, y) + hair(x * 0.985, y + 0.004)) / 3, line = mix(S.brow + 0.013 - 0.006 * bump(x, 0.02), 0.004, step(0.72, 1.3, a)), front = !mine ? step(line - 0.005, line + 0.005, y) : y > S.crown - 0.034 ? 1 : step(0.3, 0.62, seen);
    let on = mix(step(low - 0.008, low + 0.008, y), front, step(1.62, 1.2, a)); if (thin) on *= step(S.crown - 0.025, S.crown - 0.06, y);
    if (a < 1.3 && y < S.nose) on = 0; // that is a beard, and it's painted on
    if (ears && a > 1) on *= 1 - step(1.15, 0.85, Math.hypot((z + 0.006) / 0.024, (y + 0.014) / 0.034));
    if (long && a < 1.7) on *= step(-0.035, -0.01, y);
    M[n] = on; H[n] = mix(wide[Math.round(q * 20)], high, step(0.55, 0.98, q)) * (0.75 + 0.25 * step(0.8, 2.2, a));
  });
  // calm the edge and the height, so the hairline is a clean curve
  const calm = (A, times) => { for (let t = 0; t < times; t++) { const c = A.slice(); for (let j = 1; j < NT; j++) for (let i = 0; i <= NU; i++) { const o = j * (NU + 1), w = q => c[o + (q + NU) % NU]; A[o + i] = (c[o + i] * 2 + w(i - 1) + w(i + 1) + c[o + i - NU - 1] + c[o + i + NU + 1]) / 6; } } }; calm(M, 3); calm(H, 10);
  const inside = M.slice(); calm(inside, 9); // thin at the edge and fuller further in, so it lies on the head instead of sitting there like a cap
  const tone = [], geo = net(T, (i, j) => {
    const n = j * (NU + 1) + i, [x, y, z] = at[n], on = step(0.38, 0.72, M[n]), ly = (y - 0.02) * 0.9, l = Math.hypot(x, ly, z) || 1, flow = Math.atan2(x - 0.022, Math.abs(z) + 0.03) * 13 + y * 30;
    const lock = (Math.sin(flow) + 0.5 * Math.sin(flow * 2.3 + 1)) * 0.0011, d = mix(-0.004, H[n] * mix(0.3, 1, step(0.45, 0.95, inside[n])) + lock, on) / l;
    const v = 0.95 + 0.17 * Math.sin(flow * 0.85) * Math.sin(flow * 2.05 + 2) + 0.07 * Math.sin(flow * 5.5); tone.push(v, v, v); return [x + x * d, y + ly * d, z + z * d];
  }); geo.setAttribute('color', new T.Float32BufferAttribute(tone, 3)); add(geo, m);
  if (long) {
    const end = Math.min(-0.11, hangs(hair) || -0.15), A = 80, B = 44, p = [], c = [], ix = [], open = 1.18; // a closed band round the back, from ear to ear, as long as in the picture
    for (let j = 0; j <= B; j++) {
      const t = j / B, w = S.W(Math.max(mix(0.05, end, t), -0.045)), tip = Math.sqrt(1 - Math.pow(t, 9)), grow = step(-0.02, 0.3, t);
      for (let i = 0; i <= A * 2; i++) {
        const f = i <= A ? i / A : 2 - i / A, y = mix(0.05, end + 0.04 * Math.pow(Math.abs(f * 2 - 1), 5), t), u = mix(open, Math.PI * 2 - open, f), thick = Math.pow(Math.sin(Math.PI * clamp(f * 0.985 + 0.0075, 0, 1)), 0.175) * tip;
        const d = ((i <= A ? 0.0215 : 0.0215 - 0.02 * thick) + 0.004 * Math.sin(t * 2.6)) * grow + (1 - grow) * 0.004 + 0.0014 * Math.sin(f * 120 + t * 3) + 0.003 * Math.sin(t * 9 + f * 7) * t - 0.013 * step(0.72, 1, t);
        p.push(Math.sin(u) * (w + d), y, Math.cos(u) * ((Math.cos(u) > 0 ? 0.055 : mix(0.112, 0.098, t)) + d)); const v = 0.95 + 0.12 * Math.sin(f * 47) + 0.06 * Math.sin(f * 131); c.push(v, v, v);
      }
    }
    const n = A * 2 + 1; for (let j = 0; j < B; j++) for (let i = 0; i < A * 2; i++) { const a = j * n + i, b = a + n; ix.push(a, b, a + 1, b, b + 1, a + 1); } for (let i = 0; i < A; i++) { const a = B * n + i, b = B * n + A * 2 - i; ix.push(a, b, a + 1, a + 1, b, b - 1); }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.setAttribute('color', new T.Float32BufferAttribute(c, 3)); q.setIndex(ix); q.computeVertexNormals(); const both = m.clone(); both.side = T.DoubleSide; add(q, both);
  }
}

/* ---------- the whole dancer ---------- */
let atlas = null; const masks = {};
export const FACES_URL = new URL('people/hero/', import.meta.url).href;
export async function heroAssets(id) {
  if (!atlas) atlas = fetch(FACES_URL + 'faces.json').then(r => { if (!r.ok) throw new Error('faces.json ' + r.status); return r.json(); }).catch(e => { atlas = null; throw e; });
  if (!masks[id]) masks[id] = loadImage(FACES_URL + id + '.png').catch(e => { delete masks[id]; throw e; });
  const [a, mask] = await Promise.all([atlas, masks[id]]); if (!a.faces[id]) throw new Error('no face map for ' + id);
  return { tri: a.tri, at: a.faces[id].at, mask };
}

// T: three.js. gltf: the loaded person whose body it is. id: which person. r: recipe, with r.outfit (hero colour) and r.tone (-1..1, skin a little deeper or lighter) from the panel
export async function paintHero(T, gltf, id, r) {
  const A = await heroAssets(id), img = await loadImage(r.face), n = img.naturalWidth, photo = pixels(img, n, n).data, mesh = {}, v = new T.Vector3();
  const raw = unhex(r.skin), grey = lum(...raw), skin = raw.map(c => clamp(mix(c, grey, 0.06) * 1.1 * Math.pow(1.35, r.tone || 0), 0, 0.95)); // colours read a little stronger on a plain surface than on real skin
  gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh) mesh[o.material.name] = o; });
  const spot = b => gltf.scene.getObjectByName(b).getWorldPosition(new T.Vector3()), eye = spot('LeftEye').add(spot('RightEye')).multiplyScalar(0.5), nz = spot('Neck').z;
  const where = m => { m.skeleton.update(); return Array.from({ length: m.geometry.attributes.position.count }, (_, i) => m.localToWorld(m.getVertexPosition(i, v)).toArray()); };
  for (const k of ['opacity', 'glasses']) if (mesh[k]) { const m = mesh[k]; m.removeFromParent(); m.geometry.dispose(); for (const t of ['map', 'normalMap']) if (m.material[t]) m.material[t].dispose(); m.material.dispose(); }

  // of the ready-made head only the foot of the neck stays; a plain neck of the same width goes up from there
  const head = mesh.head, p = where(head), ix = head.geometry.index, keep = [], neck = ([x, y, z]) => { const d = eye.y - y, a = Math.abs(x - eye.x); return d > (z > nz + 0.055 ? 0.137 : 0.115) && (z > nz ? d > 0.145 || a < 0.068 : d > 0.22 || Math.hypot(a, z - nz - 0.01) < 0.075); };
  const thick = clamp(Math.max(...p.filter(([x, y, z]) => eye.y - y > 0.11 && eye.y - y < 0.14 && Math.abs(z - nz) < 0.03 && Math.abs(x - eye.x) < 0.068).map(([x]) => Math.abs(x - eye.x))), 0.049, 0.061);
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every(j => neck(p[j]))) keep.push(...t); }
  head.geometry.setIndex(keep); for (const t of ['map', 'normalMap']) if (head.material[t]) head.material[t].dispose();
  const flesh = new T.MeshStandardMaterial({ color: new T.Color().setRGB(...skin), roughness: 0.62 }); head.material.dispose(); head.material = flesh; head.receiveShadow = true;
  dress(T, gltf, mesh.body, where(mesh.body), nz, A, skin, r.outfit || '#1f6f6b');

  const h = makeHead(T, r, A, photo, n, skin), size = 1.16, stem = new T.Mesh(new T.CylinderGeometry(thick * 0.96, thick * 1.02, 0.17, 40), flesh); stem.castShadow = true;
  h.scale.setScalar(size); h.position.set(eye.x, eye.y - 0.124 - h.userData.chin * size, eye.z - 0.082 * size + 0.004); stem.position.set(eye.x, eye.y - 0.13, nz + 0.064 - thick * 0.9); stem.rotation.x = 0.2;
  gltf.scene.add(h, stem); gltf.scene.updateMatrixWorld(true); gltf.scene.getObjectByName('Head').attach(h); gltf.scene.getObjectByName('Neck').attach(stem);
  const lid = gltf.scene.getObjectByName('LeftLid'); if (lid) h.userData.lid = lid.position.clone();
  return gltf;
}
// the body in plain colours, like the head: skin, hero top, dark trousers, white shoes
function dress(T, gltf, mesh, p, nz, A, skin, outfit) {
  const B = 1024, n = 256, uv = mesh.geometry.attributes.uv, ix = mesh.geometry.index, c = canvas(n, n).getContext('2d'); c.lineWidth = 2;
  // which parts of the texture are above the hips: what the mask leaves open there is skin inside a collar in front (red) and cloth behind (green), not a shoe
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every(j => p[j][1] > 1.1)) { c.fillStyle = c.strokeStyle = t.every(j => p[j][2] > nz - 0.04) ? '#f00' : '#0f0'; c.beginPath(); t.forEach((j, k) => c[k ? 'lineTo' : 'moveTo'](uv.getX(j) * n, uv.getY(j) * n)); c.closePath(); c.fill(); c.stroke(); } }
  const high = c.getImageData(0, 0, n, n).data, g = canvas(B, B).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(A.mask, 256, 0, 256, 256, 0, 0, B, B);
  const im = g.getImageData(0, 0, B, B), d = im.data, col = [skin.map(gam), ...[outfit, '#2b3650', '#f1ece2'].map(h => unhex(h).map(gam))];
  for (let i = 0; i < d.length; i += 4) { const [a, b, e] = [d[i], d[i + 1], d[i + 2]], o = i / 4, h = ((((o / B) | 0) >> 2) * n + ((o % B) >> 2)) * 4, k = a > b && a > e && a > 70 ? 0 : b > e && b > 70 ? 1 : e > 70 ? 2 : high[h + 3] < 60 ? 3 : high[h] > high[h + 1] ? 0 : 1; for (let q = 0; q < 3; q++) d[i + q] = col[k][q]; d[i + 3] = 255; }
  put(T, mesh.material, im, c => emblem(T, gltf, c, B, outfit)); mesh.material.roughness = 0.8; if (mesh.material.normalScale) mesh.material.normalScale.multiplyScalar(0.35); mesh.receiveShadow = true;
}
function put(T, mat, data, draw) {
  const c = canvas(data.width, data.height), old = mat.map; c.getContext('2d').putImageData(data, 0, 0); if (draw) draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c); t.flipY = old.flipY; t.colorSpace = old.colorSpace; t.wrapS = old.wrapS; t.wrapT = old.wrapT; t.channel = old.channel; t.anisotropy = 4;
  mat.map = t; mat.needsUpdate = true; old.dispose();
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


/* ---------- the panel: pick a body, take a picture, see yourself ---------- */
const MODELS = 'https://storage.googleapis.com/mediapipe-models/';
const OUTFITS = [['#1f6f6b', 'Teal'], ['#24407a', 'Blue'], ['#a8322b', 'Red'], ['#6b2f7a', 'Purple'], ['#e0a526', 'Gold'], ['#2f7a43', 'Green']];
const HAIRS = [['#15110e', 'Black'], ['#3b2618', 'Dark brown'], ['#6d4a2f', 'Brown'], ['#b08a55', 'Blonde'], ['#8a3f1d', 'Red'], ['#8d8a86', 'Grey'], ['#d9d5cf', 'White']];
// the ready-made bodies, youngest first
const WHO = [['woman', 'Woman', ['anna', 'maya', 'ruth']], ['man', 'Man', ['james', 'george', 'frank']]], AGES = ['Under 40', '40 to 60', 'Over 60'];
const bodyOf = id => { const w = WHO.find(w => w[2].includes(id)); return w ? { who: w[0], age: w[2].indexOf(id) } : { who: null, age: null }; };
const bodyId = b => b.who === null || b.age === null ? null : WHO.find(w => w[0] === b.who)[2][b.age];
const CSS = `
#hero{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9;overflow:auto;padding:clamp(20px,4vw,48px) max(5vw,16px) calc(28px + env(safe-area-inset-bottom));background:var(--grain),var(--bg)}
#hero .hbox{width:min(960px,100%);margin:0 auto}
#hero h2{margin-bottom:14px;font-size:clamp(28px,4.4vw,46px);line-height:1.1;text-wrap:balance}
#hero p{font-size:18px;color:var(--dim);margin:10px 0 18px;max-width:62ch}
#hero .err{color:var(--warn);font-weight:600}#hero .err:empty{display:none}
#hero [aria-pressed=true]{border-color:var(--teal);box-shadow:0 0 0 2px var(--teal)}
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
#hero .pick button{font-size:20px;min-height:56px;padding:10px 24px;border-width:3px}
#hero .bigbtn:disabled{opacity:.35}
@media(max-width:760px){#hero .two{grid-template-columns:1fr}#hero .view{aspect-ratio:1;max-height:46vh}}`;

/* o: { T, GLTFLoader, vision: () => import of tasks-vision, wasm, url: id => model address,
        recipe (the saved one or null), live (a playing camera <video> to share, or null), save(recipe), remove(), closed() } */
export function openHero(o) {
  if (!document.getElementById('heroCss')) document.head.append(Object.assign(document.createElement('style'), { id: 'heroCss', textContent: CSS }));
  const el = document.createElement('section'), from = document.activeElement; el.id = 'hero'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'heroTitle'); document.body.append(el);
  let r = o.recipe ? { ...o.recipe } : null, body = bodyOf(r && r.build), page0 = 0, stop = () => {}, tools = null, over = false;
  const $ = q => el.querySelector(q), page = html => { stop(); stop = () => {}; page0++; el.innerHTML = `<div class="hbox">${html}</div>`; el.scrollTop = 0; const h = $('h2'); h.id = 'heroTitle'; h.tabIndex = -1; h.style.outline = 'none'; h.focus(); return page0; };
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
    const old = r || {}; r = { ...makeRecipe(frame, L, hair), build: bodyId(body), outfit: old.outfit || OUTFITS[0][0], glasses: !!old.glasses, tone: 0 }; r.found = r.hair; reveal();
  }

  const bodyRows = () => `<fieldset><legend>Body</legend><div class="row pick" id="hWho">${WHO.map(([k, name]) => `<button data-who="${k}" aria-pressed="${k === body.who}">${name}</button>`).join('')}</div></fieldset>
      <fieldset><legend>Age</legend><div class="row pick" id="hAge">${AGES.map((name, i) => `<button data-age="${i}" aria-pressed="${i === body.age}">${name}</button>`).join('')}</div></fieldset>`;
  const pickBody = f => { for (const id of ['#hWho', '#hAge']) { const box = $(id); box.onclick = e => { const b = e.target.closest('button'); if (!b) return; press(box, b); if (b.dataset.who) body.who = b.dataset.who; else body.age = +b.dataset.age; f(); }; } };

  function choose() {
    page(`<h2>Become the hero of your dance</h2><p>One picture from your camera makes a dancer with your own face and hair, in a hero outfit. First, choose a body for your dancer. You can change it later.</p>
      ${bodyRows()}
      <p>Your picture is used on this device only. It isn't uploaded. A small picture of your face stays in this browser until you delete it. If you dance with this phone as the camera for a big screen, it's also sent to that screen.</p>
      <p class="err" role="alert"></p><div class="row"><button class="bigbtn" id="hCam">Turn on the camera</button><button id="hFile">Use a photo instead</button><button id="hX">Close</button></div><input type="file" accept="image/*" hidden>`);
    const ready = () => { $('#hCam').disabled = $('#hFile').disabled = !bodyId(body); }; ready(); pickBody(ready);
    getTools().catch(() => {}); // start loading while they choose
    $('#hCam').onclick = camera; $('#hX').onclick = close; $('#hFile').onclick = () => $('input').click();
    $('input').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; const me = page0, err = $('.err'); err.textContent = ''; $('#hFile').textContent = 'Looking at your photo…';
      try {
        const url = URL.createObjectURL(f), img = await loadImage(url).finally(() => URL.revokeObjectURL(url)), k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = canvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const t = await getTools(), L = t.face.detect(c).faceLandmarks[0]; if (me !== page0 || over) return;
        if (L) return use(c, L, t); err.textContent = 'We couldn\'t find a face in that photo. Try one where you face the camera.';
      } catch (x) { console.error(x); if (me === page0) err.textContent = 'That photo could not be used. Check your connection, or try another one.'; }
      if (me === page0) { $('#hFile').textContent = 'Use a photo instead'; e.target.value = ''; }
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
      if (me !== page0 || over) { if (own) stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream; video.play().catch(() => {});
      var t = await getTools();
    } catch (e) { console.error(e); if (me === page0) say.textContent = /NotAllowed|Security/.test(e.name) ? 'The camera is blocked. Allow it in your browser\'s settings, or go back and use a photo.' : 'The camera or the face finder didn\'t start. Check your connection, or go back and use a photo.'; return; }
    if (me !== page0 || over) return;
    const take = () => { if (L && frame) use(frame, L, t); }; $('#hNow').onclick = take;
    const small = canvas(8, 8).getContext('2d', { willReadFrequently: true });
    const look = () => {
      if (me !== page0 || over) return; const w = video.videoWidth, h = video.videoHeight;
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
      <fieldset><legend>Hair</legend><div class="row" id="hStyle">${STYLES.map(([k, name]) => `<button data-s="${k}" aria-pressed="${k === (OLD_STYLES.includes(r.style) ? 'mine' : r.style)}">${name}</button>`).join('')}</div></fieldset>
      <fieldset><legend>Hair colour</legend><div class="row" id="hHair">${sw(HAIRS, r.hair, r.found ? `<button class="sw txt" data-c="${r.found}" aria-pressed="${r.found === r.hair}">From my picture</button>` : '')}</div></fieldset>
      <fieldset><legend>Glasses</legend><div class="row" id="hGlass"><button data-g="" aria-pressed="${!r.glasses}">No glasses</button><button data-g="1" aria-pressed="${!!r.glasses}">Glasses</button></div></fieldset>
      <fieldset><legend>If the light changed your skin colour</legend><div class="row"><button id="hDeep">Deeper</button><button id="hLight">Lighter</button></div></fieldset>
      ${bodyRows()}
      <p class="err" role="alert"></p><div class="row"><button class="bigbtn" id="hOk" disabled>This is me</button><button id="hAgain">Take another picture</button>${o.recipe ? '<button id="hDel">Delete my hero</button>' : ''}<button id="hX">Close</button></div></div></div>`);
    const T = o.T, view = $('.view'), note = $('.view span'), scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.05, 20); let gl = null, model = null, raf = 0, job = 0, busy = false;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    try { gl = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { note.textContent = 'This browser can\'t show 3D.'; return; }
    gl.setPixelRatio(Math.min(2, devicePixelRatio)); view.prepend(gl.domElement); scene.add(new T.HemisphereLight(0xffffff, 0xcdbb9f, 2.3)); const key = new T.DirectionalLight(0xfff4e2, 1.5), rim = new T.DirectionalLight(0xffe2a8, 1.6); key.position.set(1, 1.6, 2.4); rim.position.set(-1.6, 1.4, -1.8); scene.add(key, rim);
    const drop = g => { if (!g) return; scene.remove(g); g.traverse(x => { if (x.isMesh) { x.geometry.dispose(); for (const k of ['map', 'normalMap']) if (x.material[k]) x.material[k].dispose(); x.material.dispose(); } }); };
    stop = () => { cancelAnimationFrame(raf); job++; drop(model); gl.dispose(); gl.forceContextLoss(); };
    const draw = ms => { raf = requestAnimationFrame(draw); const w = view.clientWidth, h = view.clientHeight; if (!w || !model) return; const s = gl.getSize(new T.Vector2()); if (s.x !== w || s.y !== h) { gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } model.rotation.y = calm ? 0.25 : Math.sin(ms / 1900) * 0.5; gl.render(scene, cam); };
    raf = requestAnimationFrame(draw);
    const dress = async () => {
      if (busy) { job++; return; } busy = true; let mine;
      do {
        mine = job; const want = { ...r };
        try {
          const g = await new o.GLTFLoader().loadAsync(o.url(want.build)); await paintHero(T, g, want.build, want); if (me !== page0 || over) { drop(g.scene); return; }
          drop(model); model = g.scene; scene.add(model); model.updateMatrixWorld(true); const e = model.getObjectByName('LeftEye').getWorldPosition(new T.Vector3()); cam.position.set(0, e.y - 0.03, e.z + 1.5); cam.lookAt(0, e.y - 0.1, 0); note.textContent = ''; $('#hOk').disabled = false; $('.err').textContent = '';
        } catch (x) { console.error(x); if (me === page0) $('.err').textContent = 'Your hero did not load. Check your connection and try another choice.'; }
      } while (mine !== job && me === page0); busy = false;
    };
    const pick = (id, f) => { const box = $(id); box.onclick = e => { const b = e.target.closest('button'); if (!b) return; press(box, b); f(b.dataset); dress(); }; };
    pick('#hOut', d => { r.outfit = d.c; }); pick('#hStyle', d => { r.style = d.s; }); pick('#hHair', d => { r.hair = d.c; }); pick('#hGlass', d => { r.glasses = !!d.g; }); pickBody(() => { r.build = bodyId(body); dress(); });
    const tone = k => () => { r.tone = clamp(Math.round((r.tone + k) * 100) / 100, -1.5, 1.5); dress(); }; $('#hDeep').onclick = tone(-0.25); $('#hLight').onclick = tone(0.25);
    $('#hAgain').onclick = choose; $('#hX').onclick = close; $('#hOk').onclick = () => { if (o.save(r)) close(); else $('.err').textContent = 'This browser would not save your hero. Private browsing or full storage can cause that.'; };
    let sure = false; if ($('#hDel')) $('#hDel').onclick = e => { if (!sure) { sure = true; e.target.textContent = 'Tap again to delete'; return; } o.remove(); close(); };
    dress();
  }
  if (r) reveal(); else choose();
}
