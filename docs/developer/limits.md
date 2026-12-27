# Measures and known limits

## Reading and writing the game's files

`node tools/measureRoundTrip.ts` reads each map of the game, writes it back unchanged, and compares. It takes about two minutes.
On version 3.2.0 of the game:

- 234 map archives of 234 come back with the same bytes;
- 234 map documents of 234 keep the same content. 63 of them also have the same bytes. The others have the same values in another
  order, which the game accepts.

`node tools/measureBfresModels.ts` reads every model of the game: 4,977 files, without any error.

## What a mod cannot do

- **No new level.** A mod changes a level of the game, or adds a floor under it.
- **No object made from nothing.** Everything that is not ground is a copy of an object of the game.
- **One map for each mod.** But the operations on data files, such as the banana lists, can change any of them.
- **No path with a dot in a name.** No field of the maps that Kongrade uses has one.

## What View does not show

- An object without a model is a small cube or a box.
- The pieces of ground in the "hgeob" format are not drawn. Their details say so.
- The light, the sky and the fog are not those of the game. See [Drawing the game](drawing.md).
- The scale of the shapes that add or take ground away is read as half of their size. This was not compared with the game.

## What was not tested

- `bakeVoxelShapes` was never tried in the game.
- Only a few of the 81 characters that can give a banana were tried in the game.

## Files that are not supported

- Archives in big-endian order. The game's files are in little-endian order.
- Archives whose files have no names.
