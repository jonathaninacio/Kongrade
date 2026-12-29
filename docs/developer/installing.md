# Installing mods

`applyBnzonPatches` (`core/bnzon/applyPatches.ts`) applies the mods of a list. It is the only way to do it: the patcher, the test
install of the editor and the tests all use it. It writes nothing on the disk. It gives the changed files to its caller.

## One mod after the other

Several mods change the same files, such as the list of what a map loads. So each mod reads the game as the mods before it left
it. A mod that fails is named in the error, with the reason. When the mod would work alone, the error says that it does not go with
the mods before it.

For each mod:

1. A sublayer becomes a patch of the map above it. See [Sublayers](sublayers.md).
2. The operations run in order (`core/bnzon/apply/operations.ts`). `patchRun.ts` keeps what the mod has done so far.
3. `changedFiles.ts` gathers the changed files.

## New Ids

A new object gets an Id computed from two texts: the `idNamespace` of the patch and the `idSeed` of the operation
(`core/identity/uuid5.ts`). The same patch always gives the same Ids.

An object can be held in several links of one copy. It is still one object, as in the game: it has the same Id everywhere.

## The room of a file in the memory

The game has a table with the memory that each file takes: the resource size table 🔠. The game stops when a file needs more than
its room. Nobody knows the exact room that a file needs, so `core/patcher/resourceSizes.ts` follows rules found by measuring:

- a changed file keeps its margin, which is its room minus its size;
- a new file gets the margin of a game file of the same kind;
- a file inside an actor pack 🔠 has a room of its own;
- a file of text attributes 🔠 needs 144 bytes for each label.

The table knows a file by a number, computed from its path. Two paths can have the same number by chance. A new file must never
take the number of another file, so `core/bnzon/apply/freeNames.ts` then gives it another name. This name is computed from the
patch, so the same mod always gets the same one.

## The files that a map loads

A map has a preload list 🔠 for each scenario. The files of a new object must be in it.

A map can only register a fixed number of files. Past that number, it works the first time, and the game stops when the map is
loaded again. `core/patcher/resourceCapacity.ts` raises the number by as many files as the mods add.

## The cameras

Each object that uses a camera has a camera ticket 🔠. The game stops when an object has lost its ticket. So a copy gets a copy of
the tickets, moved with it (`core/patcher/cameras/cameraTickets.ts`).

## The save

The game declares everything that it saves in one list (`GameData/GameDataList…`). Each entry has the hash of a name
(`core/identity/murmur3.ts`).

A new banana or a new saved switch gets copies of the entries of an object of the game, with its own hashes
(`core/patcher/saveData/`). Without them, DK can take the banana, but the game forgets it.

Two things were seen in the game:

- a save made without a mod loads with it, and the reverse;
- a saved switch is forgotten when DK changes layer. A switch with `saveKept`, or one that uses the entry of a banana, is kept.

## The data files

Before it changes a data file, the patcher writes it back unchanged and compares. The bytes must be the same, or at least the
content. Otherwise it does not touch the file (`core/patcher/dataFiles.ts`).

## The texts

A new text goes in every language, in the archives of the player's game (`core/bnzon/apply/messages.ts`). A label that is missing in
one language could stop the game.

## The versions

A patch says which recomp 🔠 and which game it was made with. Other versions give a warning, not a refusal: most mods still work
(`compatibility.ts`). When such a mod fails, the error also says that the versions differ.
