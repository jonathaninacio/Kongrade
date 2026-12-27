# Security

A mod can come from anyone. A user must be able to open one without any risk for their computer. So Kongrade follows one rule:
**what comes in is checked once, where it is read, and is only data after that.**

`tests/bnzon/hostileMods.test.ts` has the traps that these checks were made against. A new way to bring data in needs its own trap
there.

## What a mod can hold

| What | The check | Where |
|---|---|---|
| The patch | Each field has a type and limits: lengths, depth, numbers, number of operations. | `core/bnzon/reading/` |
| The package | Only known files. No path outside, no file that grows without end. | `core/bnzmap/`, `core/formats/zip/` |
| The texts | Only the codes of the game. | `core/formats/texts/gameTextCodes.ts` |
| The names | No invisible letter, and no letter that turns the text around. | `core/formats/unsafeCharacters.ts` |
| The pieces of ground | A grid cannot be larger than the largest one of the game. | `core/voxel/voxelGrid.ts` |
| Voxel files made elsewhere | They are read, then written again. What was hidden in them does not reach the game. | `core/voxel/files/pieceAssets.ts` |

A code that names something of the game, such as a button, is only installed when a text of the game has the same one.

**Risky mods.** A mod says itself that it is risky. But the patcher does not trust it: `core/bnzon/riskyPatch.ts` looks at what the
patch does.

**Damaged files.** `tests/damagedFiles.test.ts` damages every kind of file at random. Each one must be read, or refused with a
sentence.

## What a mod can write

The patcher only writes in the `mods` folder of the recomp, and only game files. A path that leaves this folder is refused, and so
are programs, scripts of the game and shaders.

## The windows

- **No connection.** The apps never go online, and `tests/isolation.test.ts` forbids any network code.
- **Few files.** A page can only load the files of its own app, by an address that starts with `app://kongrade/`. In Electron, a
  page opened as a file could read the whole disk (`core/app/localOnly.ts`).
- **One right only.** A page asks Electron before it uses something of the computer. The editor can hold the mouse, for its first
  person view. Everything else is refused, and the patcher has no right at all (`core/app/localOnly.ts`).
- **No code from a text.** The same test forbids everything that turns a text into code, or into a part of the page.
- **Checked requests.** The main process only answers its own page, and checks each value (`core/app/pageRequests.ts`).

## The computer

- **The programs of Windows are named by their whole path.** Otherwise Windows looks in the current folder first, and could run a
  program left there by a mod (`core/app/systemPrograms.ts`).
- **The settings for developers** (`BNZ_…`) do nothing in an installed app.
- **The installed program** only runs its own code, and refuses it when it was changed. See [Packaging](packaging.md).

## The AI

An AI reads the texts of a mod, so they could try to give it orders. [The editor driven by an AI](ai.md) says what is done about
it.
