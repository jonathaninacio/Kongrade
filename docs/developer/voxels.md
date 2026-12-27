# Voxels

DK can break almost all the ground of the game, because it is made of voxels. This page says how Kongrade makes and changes such
ground. The code is in `core/voxel/`.

## A piece of ground

A voxel piece 🔠 is a box filled with cells. Each cell says how far it is from the surface: more than 0 outside the ground, less
than 0 inside. A cell that is farther than one cell away is only "full" or "empty". `core/formats/vgeob.ts` reads and writes the
file.

**A grid always has an odd number of samples on each side.** The game places the samples from the centre of the box. With an even
number, it draws the piece half a cell too low, and the objects on it seem to float (`voxelGrid.ts`).

**The type of a piece sets the size of its cells.** The game ignores the size that the file gives. It uses the one of the parts
type 🔠. The editor offers five sizes, from 0.5 to 1.5 m, and writes the type that goes with each (`files/partsTypes.ts`).

**The type also says if the piece shows on the map that the player opens in the game.** The five types of the editor show there,
whatever the size of their cells. A piece that a script makes appear shows there too. ⚠️ The type `SculptureSceneMapObj` also
has cells of 0.5 m, but the game never shows its pieces on this map. So the editor writes `MapObj50cm`.

**A new piece needs three files** (`files/voxelPieceFiles.ts`): its cells, their description, and an actor. The actor is a copy of
the actor of a piece of the game. It says in which box the piece shows. ⚠️ The game hides a piece when this box is out of view, so
the box must be larger than the piece.

A piece is a part of the ground by default, and the save keeps its holes. With `objectModel`, it takes the settings of an object of
the game instead, so that it can break or move.

## What a piece is made of

| Source | What it is | Code |
|---|---|---|
| `shapes` | Boxes, cylinders and tubes that the patch writes. | `shapes.ts` |
| `solids` | The Write, Erase and Dig blocks of the editor. | `solids/` |
| `model` | 3D models of the author, in STL files. | `models/` |
| `derived` | A piece of the game, made again on the player's computer. | `pieces/` |
| `asset` | Voxel files made with other tools. | `files/pieceAssets.ts` |

The patcher builds the piece on the player's computer in every case. `core/bnzon/apply/pieceVoxels.ts` chooses how.

### The blocks

A Write block adds ground. An Erase block takes all the ground away. A Dig block only takes one material away. The Write blocks of
one piece are joined, then the other blocks cut them (`solids/buildSolidPiece.ts`).

A block can have bumps. A noise moves its surface in and out, so that it looks natural (`solids/solidNoise.ts`). The editor and the
patcher must find the same numbers. So the noise only uses simple operations, and its series starts from the seed of the block.

⚠️ The game stops when a piece that breaks is empty. So the patcher leaves out a block that the others take away whole, and the
editor says it before the export (`solids/emptySolids.ts`).

### The 3D models

Each sample of the grid gets its distance to the nearest triangle. To know whether a sample is inside, a straight line goes through
the row of samples along X. Each triangle that it meets makes it enter the model or leave it. So the model must be closed
(`models/openEdges.ts`).

## The rains (`rain/`)

The game has rains that change its ground, such as grass on rock. It lets them fall on its own ground only, when it is computed in
advance. It never does it on a piece that a mod adds. So the patcher makes them fall itself.

1. The drops start from the top of an area, one at each interval, and fall straight down.
2. Each drop lands on the first surface that it meets.
3. When this surface is the target of the rain, the drop leaves a flat round shape there.

A rain can do one of three things:

- **paint**: the ground takes the material of the rain;
- **coat**: the material is added on the ground, which does not change (`onTop`). It is for snow;
- **dig**: the ground is dug, and the hollow takes the material (`digDepth`). It is one smooth hollow, not a pit for each drop.

**The skin.** The game draws a surface with the materials that it finds up to two cells under it. A thin coat of grass would show
stains of stone. So the material of the surface fills the three cells under it (`surfaceSkin.ts`).

**Compared with the game.** The way that the game does it is not known. This one was adjusted on an island of the game. It finds
97 % of the grass of the game, and 89 % of its own grass is where the game has some.

**The order counts.** A rain on grass must fall after the rain that makes the grass. The editor sorts them
(`editor/viewer/rain/rainOrder.ts`).

## The materials (`materials/`)

A piece does not name its material. It says a type and a number, such as `Rock_Type_03`. The palette of the map then says which
material it is. When the number is too large, the game takes the first material of the type.

A piece can bring a palette of another map. ⚠️ A scene can have 12 palettes. Past that, the game stops while it loads the map, so
the patcher refuses the mod (`PALETTE_LIMIT`).

A material also says how it behaves: whether DK can break it, climb it, eat it, or get hurt by it. `materialSheet.ts` reads it, and
the material window of the editor puts it in words.

## The ground that the game computed in advance (`ground/`)

The large maps do not build their ground when they load. Their files already have it, in boxes called fields. `fieldFiles.ts`
describes these files. The editor draws them.

In such a map, the game does not read the shapes and most of the pieces that the ground was made from. The editor shows them in its
Source mode, and nobody can change them there.

## The decor (`decor/`)

The game puts decor on some materials: grass, flowers, small stones. The decor of a level is already placed in its files. A new
piece can get tufts of grass from the actor that it copies, and `removeActorDecor` takes them away.

## Drawing the voxels (`mesh/`)

The editor draws a surface net 🔠. A block of samples that the surface goes through gets one point, and the points of the
neighbour blocks are joined. A large piece is averaged into bigger blocks while it is read, so its cells are never all in the
memory (`reduceVgeob.ts`).
