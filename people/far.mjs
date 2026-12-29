// The light copies of the people, for classes of more than 6: node far.mjs <id> ...   (needs npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp)
// people/<id>-small.glb -> <id>-far.glb: about a quarter of the triangles, 24 bones and no pictures inside,
// and <id>-far-0.webp, -1 and -2: one picture for the whole person (body, head and hair side by side), with the clothes in three colours.
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, joinPrimitives, prune, quantize, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import path from 'path';
const dir = process.env.PEOPLE || path.dirname(new URL(import.meta.url).pathname), io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
await MeshoptSimplifier.ready;
const SPOT = { body: [0, 0, 512], head: [512, 0, 256], opacity: [512, 256, 256] }, KEEP = { body: 1300, head: 900, opacity: 260 }; // place in the picture, triangles kept
const HUES = { frank: [0, 60, 190], ruth: [0, 215, 140], george: [0, 170, 330], maya: [0, 205, 330], james: [0, 150, 320], anna: [0, 110, 220], coach: [0, 0, 0] };
for (const id of process.argv.slice(2)) {
  const doc = await io.read(`${dir}/${id}-small.glb`), root = doc.getRoot(), pics = [], a = [], w = [];
  await doc.transform(dequantize(), weld());
  const skin = root.listSkins()[0], old = skin.listJoints(), names = old.map(j => j.getName());
  // fingers move with the hand, and eyes and jaw with the head. One finger bone stays: it shows which way the hand points
  const into = names.map((n, i) => { let j = old[i]; while (/Hand(Thumb|Index|Middle|Ring|Pinky)|Eye|Lid|Jaw/.test(j.getName())) j = j.getParentNode(); return names.indexOf(j.getName()); });
  const stay = names.map((n, i) => into[i] === i), at = names.map((n, i) => stay.slice(0, into[i]).filter(Boolean).length);
  for (const mesh of root.listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const k = p.getMaterial().getName(); if (!SPOT[k]) { p.dispose(); continue; }
      const [x0, y0, size] = SPOT[k], uv = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), pos = p.getAttribute('POSITION');
      pics.push({ input: await sharp(Buffer.from(p.getMaterial().getBaseColorTexture().getImage())).resize(size, size, { fit: 'fill' }).ensureAlpha().raw().toBuffer(), x0, y0, size, k });
      for (let i = 0; i < uv.getCount(); i++) {
        uv.getElement(i, a); const u = a.map(v => v - Math.floor(v - 1e-6)); uv.setElement(i, [(x0 + u[0] * (size - 1) + 0.5) / 768, (y0 + u[1] * (size - 1) + 0.5) / 512]);
        J.getElement(i, a); W.getElement(i, w); const sum = new Map(); a.forEach((j, n) => sum.set(at[j], (sum.get(at[j]) || 0) + w[n])); const l = [...sum].sort((p, q) => q[1] - p[1]); while (l.length < 4) l.push([0, 0]);
        J.setElement(i, l.map(e => e[0])); W.setElement(i, l.map(e => e[1]));
      }
      const P = new Float32Array(pos.getArray()), idx = new Uint32Array(p.getIndices().getArray()), UV = new Float32Array(uv.getArray());
      const [less, err] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, UV, 2, [1, 1], null, Math.min(idx.length, KEEP[k] * 3), 0.05);
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(less).setBuffer(root.listBuffers()[0])); p.setAttribute('TANGENT', null);
      console.log(id, k, idx.length / 3, '->', less.length / 3, 'error', err.toFixed(3));
    }
    const ps = mesh.listPrimitives(), mat = ps[0].getMaterial(); ps.forEach(p => { p.setMaterial(mat); p.setIndices(p.getIndices().setArray(new Uint32Array(p.getIndices().getArray()))); });
    const one = joinPrimitives(ps); ps.forEach(p => p.dispose()); mesh.addPrimitive(one);
    mat.setName('far').setAlphaMode('MASK').setAlphaCutoff(0.4).setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null);
  }
  // fewer bones
  const inv = skin.getInverseBindMatrices(), m = [], keep = []; old.forEach((j, i) => { if (stay[i]) keep.push(...inv.getElement(i, m)); });
  const ibm = doc.createAccessor().setType('MAT4').setArray(new Float32Array(keep)).setBuffer(root.listBuffers()[0]);
  old.forEach((j, i) => { if (!stay[i]) skin.removeJoint(j); }); skin.setInverseBindMatrices(ibm);
  old.forEach((j, i) => { if (!stay[i] && !/HandMiddle1/.test(names[i])) { for (const c of j.listChildren()) j.removeChild(c); j.dispose(); } });
  await doc.transform(weld(), prune({ keepAttributes: true }), quantize());
  await io.write(`${dir}/${id}-far.glb`, doc);
  // the picture. Clothes change colour; skin, hair and the head stay as they are
  for (let n = 0; n < 3; n++) {
    const out = Buffer.alloc(768 * 512 * 3, 90), alpha = Buffer.alloc(768 * 512, 255);
    for (const { input, x0, y0, size, k } of pics) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const s = (y * size + x) * 4, d = (y0 + y) * 768 + x0 + x; let c = [input[s], input[s + 1], input[s + 2]];
      if (k === 'body' && n) c = recolour(c, HUES[id][n], n, id === 'james');
      out.set(c, d * 3); if (k === 'opacity') alpha[d] = input[s + 3];
    }
    const file = `${dir}/${id}-far-${n}`; await sharp(out, { raw: { width: 768, height: 512, channels: 3 } }).joinChannel(alpha, { raw: { width: 768, height: 512, channels: 1 } }).webp({ quality: 78, alphaQuality: 80 }).toFile(file + '.webp');
  }
}
function recolour([r, g, b], hue, n, dark) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = mx === mn ? 0 : mx === r ? ((g - b) / (mx - mn) * 60 + 360) % 360 : mx === g ? (b - r) / (mx - mn) * 60 + 120 : (r - g) / (mx - mn) * 60 + 240;
  const s = mx ? (mx - mn) / mx : 0; if (h > 5 && h < 32 && s > 0.24 && s < 0.75 && mx > (dark ? 60 : 130)) return [r, g, b]; // skin
  const H = hue / 60, C = Math.min(l, 255 - l) * (n === 1 ? 0.24 : 0.2), X = C * (1 - Math.abs(H % 2 - 1)), rgb = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(H) % 6];
  return rgb.map(v => Math.max(0, Math.min(255, Math.round(l + 2 * v - C))));
}
