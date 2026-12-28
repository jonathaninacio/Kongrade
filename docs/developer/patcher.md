# The patcher

Kongrade Patcher keeps a list of mods and installs them in the game. It is a second Electron app, with the same split as the
editor: `patcher/main/` is the main process, and `patcher/renderer/` is the window.

## The list of mods (`patcher/library/`)

**The patcher has its own copy of each mod.** So a mod stays in the list when the user moves the file that they imported.

**The versions of a mod have the same id**, which is its `idNamespace`. Importing another version replaces the one of the list, at
the same place. The name of the mod, its author and the name of its file do not count. See
[what the editor writes](patches.md#what-the-editor-writes).

**Two authors can use the same id**, when one mod was made from the other. The user can then keep both. The second one gets an id
of its own, and all the names made from it change too (`modCopy.ts`).

**The first mod is always there.** The modatory mod opens a tunnel at the bottom of the Rhinodrome, and all the sublayers go under
it. The name is a play on words: a mod that is mandatory. It is in `patcher/modatory/`.

**The order is the order of the floors.** `installPlan.ts` makes the list to install, and `refusals.ts` says why a mod cannot be
imported or installed: a risky mod without the risky mode, or a sublayer under a mod without an exit.

**A mod that cannot be read** stays in the list, so that the user can remove it. Nothing can be installed until then.

## The installation (`patcher/install/`)

It runs in another thread, because a large mod takes half a minute (`installWorker.ts`). It calls `applyBnzonPatches`, as the
tests do. See [Installing mods](installing.md).

The result goes in the `mods` folder of the recomp, which the game reads in place of its own files (`modsFolder.ts`):

- the new folder is first written under another name, so a failure never leaves half of it;
- a folder that the patcher did not write is renamed, and never deleted;
- only game files can be written there. A program or a script of the game is refused.

The game must be closed.

## The saves (`patcher/saves/`)

The patcher copies the saves before each installation. The ten latest copies are kept, and the very first one too, because it was
made before any mod. The user can put one back in the Parameters.

## The sounds

After an installation, the window plays a sound of DK, read from the user's game. After a failure, it plays a sound of its own,
made by the code (`patcher/renderer/install/sounds.ts`).

## The first installation

The user must read the disclaimer once before the first installation (`install/readFirst.ts`).
