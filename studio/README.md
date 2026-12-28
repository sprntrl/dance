# The therapy studio backdrop

The room behind the dancers: oak floor, tall windows, a ballet barre, wall bars, exercise balls, a bench with mats and blankets, a piano.

All its light and shadow was worked out once in Blender and saved into pictures, so phones and TVs only have to draw it. Nothing here is a downloaded photo or model, so there is no licence to track.

| File | What it is |
| --- | --- |
| `studio.glb` | The shapes: `floor`, `shell` (walls and ceiling), `garden` (view outside), `props` (everything else) |
| `floor.webp`, `walls.webp`, `things.webp` | Their pictures, 2048 × 2048, light included |
| `light.webp` | The room seen all around from the middle, used to light the dancers |

`index.html` loads these in `loadStudio()` and places them in `buildStudio()`. If they can't load, the plain painted room shows instead.

**Choices that matter**

- The dancers stand in front of the calm part of the wall, and the floor has low contrast, because busy patterns can be hard to look at for people with Parkinson's.
- There is no big mirror. The dancers would have to show in it, which means drawing everyone twice, and TVs can't spare that.
- Shiny highlights are saved as seen from the usual camera spot, so they don't move when you turn the view.

**Changing the room**

The scripts are in `source/` (about 8 minutes on 4 processor cores, no graphics card). Move furniture or change colours in `model.py`.

```
pip install bpy==5.3.1 numpy pillow scipy pyoidn     # Python 3.13
cd studio/source
python garden.py            # the view outside
python look.py              # quick test picture: work/stand.png
python bake.py              # work out the light (python bake.py 0.06 is a rough, fast try; the saved room used 0.5)
python finish.py            # clean it up and write the files into studio/
```
