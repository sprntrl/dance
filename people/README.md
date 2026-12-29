# people

The realistic coach and dancers. They come from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT licence, see `LICENSE.md`), converted for the web with `convert.py`.

| File | Rocketbox name |
|---|---|
| coach | Professions/Sports_Female_02 |
| anna | Adults/Female_Adult_17 |
| maya | Professions/Medical_Female_01 |
| ruth | Professions/Business_Female_02 |
| frank | Adults/Male_Adult_03 |
| james | Adults/Male_Adult_12 |
| george | Adults/Male_Adult_14 |

- `name.glb`: 1024 px textures, for you, the coach and one friend. `name-small.glb`: 512 px, for the friends in the back row of a class.
- One mesh, with separate materials that keep the original UV layout: `body`, `head`, and where the person has them `opacity` (hair and lashes, cut out) and `glasses`.
- Bones use Mixamo names (`Hips`, `LeftArm`, ...), plus `LeftLid`, `RightLid`, `LeftEye`, `RightEye` and `Jaw`. The converter hangs the legs from the hips and the shoulders from the chest (the originals hang from the spine and neck), and adds a small smile.

To add someone: `pip install bpy pillow numpy`, then

```
python convert.py path/to/Male_Adult_05 out.glb 1024
npx @gltf-transform/cli weld out.glb w.glb && npx @gltf-transform/cli quantize w.glb name.glb
```

Run it again with 512 for `name-small.glb`, add a square `name.jpg` portrait, and list the person in `PEOPLE` in `index.html`.

`hero/` holds what `hero.js` needs to put someone's own head on each person's body. A new person needs one too: see `hero/build/`.

`<id>-far.glb` and `<id>-far-0/1/2.webp` are light copies for the rows of a big class (more than 6 people): about 2,300 triangles, and one picture each in three colours of clothes. After changing a person, make them again with `far.mjs` (what it needs is on its first line).
