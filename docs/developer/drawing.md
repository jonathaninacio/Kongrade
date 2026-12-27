# Drawing the game

The editor draws the game's own models, ground and textures in a web page, with Three.js. Everything is read from the user's game.

## The models

`core/formats/bfres/` reads the model files, and `editor/viewer/gameModels/` turns them into triangles.

A model of a character comes with its skeleton, in its rest pose. The parts that the game hides at the start are left out
(`hiddenBones.ts`). The editor draws one level of detail 🔠 of each model.

## The textures (`core/formats/textures/`, `core/formats/astc/`)

Most textures of the game are in ASTC, a format that the graphics cards of computers cannot read. So the main process decodes
them, at half their size. It takes time, so the result is kept in the user's folder (`editor/textureCache.ts`). It is safe to
delete this folder.

**The ground has no texture coordinates.** Its texture is projected along the three axes of the world (`scene/triplanar.ts`). The
size of the texture is not in a file of the game that can be read, so the user can set it.

**What the render does not have:** the relief of the textures, the light of the game, its sky and its fog.

## The ground

- **Voxel pieces.** Each piece becomes a surface net 🔠 (`core/voxel/mesh/surfaceNet.ts`).
- **Ground computed in advance.** The files of a field are read by chunks (`core/voxel/ground/`).
- **Shapes that add or take rock away.** They are measured together on one grid (`map/modifierTerrain.ts`).
- **Erasers.** A piece can dig another one. The ground is taken away before it is drawn (`carveGrid.ts`).

"Terrain detail" in the Parameters chooses how fine the ground is. It changes the time to load and the memory, not the speed of
the drawing.

## See-through surfaces

A see-through surface is drawn as a fine grid of points: some pixels are drawn, and the others are not (`scene/dither.ts`). With
real transparency, thousands of surfaces would need to be sorted at each frame.

## The slice

The slice cuts the view with a plane, to see inside the ground (`editor/renderer/slice/`). It needs closed surfaces. A piece that
is not closed can leave gaps.

## The labels

The labels are part of the page, over the 3D view. `labels/showLabels.ts` moves them, and hides the ones that would cover each
other.

## Speed

**The view is only drawn when something changes** (`scene/renderLoop.ts`). A map that does not move costs almost nothing.

**The objects with the same model are drawn at once** (`map/modelInstances.ts`). What costs is the number of drawings, not the
number of triangles:

| Map | Drawings for each frame | Time of a frame |
|---|---|---|
| Rhinodrome, one by one | 2,969 | 13.5 ms |
| Rhinodrome, together | 800 | 5.7 ms |
| Forest, one by one | 6,042 | 31.5 ms |
| Forest, together | 1,012 | 11.7 ms |

These times were measured with the same triangles, on one computer. Without the ground, a frame is only 1 ms faster. So drawing
the far ground with less detail would not help.
