# Developer guide

Start here. This page says how to start the project, how it is built, where each thing is, and how to check a change. Each
subject then has a page of its own. [How to send code](../CONTRIBUTING.md) says how to send your change.

Read [the glossary](GLOSSARY.md) first. It defines the words of the project. In these pages, the sign 🔠 follows a word of the
glossary the first time that a section uses it.

## The pages

| Page | What it explains |
|---|---|
| [Formats of the game](developer/formats.md) | How the files of the game are read and written. |
| [Patches and packages](developer/patches.md) | What a mod is made of: the `.bnzon` patch and the `.bnzmap` package. |
| [Installing mods](developer/installing.md) | How the patcher makes the files of the game from the mods of a list. |
| [Sublayers](developer/sublayers.md) | How a new floor is put under another one: tunnels, limits, intro, mood. |
| [Voxels](developer/voxels.md) | How the ground is made: pieces, blocks, 3D models, rains, materials. |
| [Characters and texts](developer/characters.md) | Dialogues, bananas that a character gives, names in every language. |
| [The editor](developer/editor.md) | The window of Kongrade Editor, what a mod holds there, and how it is exported. |
| [Drawing the map](developer/drawing.md) | The 3D view: models, terrain, render, slice, and what a frame costs. |
| [The editor driven by an AI](developer/ai.md) | The tools that an AI app can use. |
| [Kongrade Patcher](developer/patcher.md) | The window of the patcher, its list of mods, and the copies of the saves. |
| [Security](developer/security.md) | What protects a user from a mod made to harm. |
| [Packages and versions](developer/packaging.md) | The installers, the version, the releases, and the project's web page. |
| [Measures and limits](developer/limits.md) | What was measured, and what the project cannot do. |

[The design charter](DESIGN.md) describes the look of both apps.

## Start the project

You need Node.js 24 or newer.

```
npm install
npm run editor
npm run patcher
npm run check
```

The first command installs the packages. The next two build an app and open it. The last one checks the types and runs every test.

**Where the game is.** Each app asks for the install folder of the recomp in its Parameters. The tests and the commands look for
it in these places, in this order:

1. the variable `BNZ_RECOMP_INSTALL`;
2. the file `local-settings.json`, at the root of the project. The editor writes it when you choose the folder in its Parameters.
   You can also write it by hand:

   ```json
   { "recompInstallFolder": "C:\\path\\to\\the\\install folder" }
   ```

3. the folders around the project. This works when the project is in a folder beside `romfs` and `mods`.

## Technical choices

- **TypeScript in strict mode everywhere.** The core, both apps and the tests share one language. Node.js runs the `.ts` files
  directly: it takes the types away and runs the rest. So the code only uses TypeScript that is pure types, with no `enum`, no
  `namespace` and no parameter property.
- **No package in the core.** Node.js reads Zstandard 🔠 by itself.
- **Electron and Three.js for the windows.** They are the only packages that the apps load, at fixed versions. `npm run build`
  compiles the windows into `build/`. The core and the tests run without it.
- **One type for each thing.** A value that comes from outside (a file, a message, a page) has the type `JsonValue` or `unknown`
  until it is checked. It then has its real type for good.

## Folders

The project has two apps that share one core. **Kongrade Editor** makes maps. **Kongrade Patcher** installs them.

| Folder | What it has |
|---|---|
| `core/` | Everything that needs no window. It imports nothing from the apps, and no package. |
| `core/formats/` | One reader, and often one writer, for each format. |
| `core/game/` | The files of the user's game, and the lists that the game gives: its maps, its moods. |
| `core/bnzon/` | The patch. `reading/` checks it, `apply/` applies it, `sublayer/` and `tunnels/` make a new floor. |
| `core/bnzmap/` | The package. |
| `core/patcher/` | What a mod needs besides its map: actors, cameras, dialogues, save data, memory. |
| `core/voxel/` | The ground: `pieces/`, `solids/` (blocks), `models/` (3D models), `rain/`, `materials/`, `ground/`, `mesh/`. |
| `core/app/` | What the two main programs share, mostly for safety. |
| `editor/main/` | The main program of the editor. It reads the game and answers the window. |
| `editor/viewer/` | What the editor knows, without any window. The window, the main program and the AI use it. |
| `editor/renderer/` | The window of the editor. |
| `editor/ai/` | The server that an AI app starts. |
| `patcher/` | Kongrade Patcher: `main/`, `library/` (its mods), `install/`, `saves/`, `renderer/` (its window). |
| `ui/` | The design charter that both windows share: colours, sizes, components, icons. |
| `start/` | The start of the installed program, one for both apps. |
| `packaging/` | What makes the installers. |
| `maps/` | The maps given with each release. The tests check each one. |
| `tests/` | The tests, in the same folders as the code. `tests/support/` has what they share, and `tests/mods/` the small mods that they use. |
| `tools/` | Scripts for developers: measures and comparisons. They are not part of the apps. |

`tests/isolation.test.ts` checks who can import what. The start of each file says what the file is for.

## Commands

| Command | What it does |
|---|---|
| `npm run check` | Checks every type, then runs every test. A change is ready when it passes. |
| `npm run editor` | Builds and opens the editor. |
| `npm run patcher` | Builds and opens the patcher. |
| `node tools/buildMod.ts <mod> <folder>` | Applies a mod to the user's game and writes the changed files in a folder. |
| `node core/cli/createPackageCommand.ts <patch> <package> [assets folder]` | Makes a `.bnzmap` from a patch. |
| `node core/cli/applyPatchCommand.ts <mod> <folder>` | Applies a mod, on the command line. |

## Tests

Most tests need no file of the game. They use small maps invented in memory (`tests/support/`).

The tests of `tests/game/` read the game of the user. Without a game, they are skipped, and they say why. GitHub has no game, so
these tests only run on a computer that has one. `BNZ_ALL_MAPS=1` makes `realMaps.test.ts` check every map instead of four.

A test must fail when the code is wrong. To be sure, break the code on purpose, see the test fail, then put the code back.

## Common changes

**A new operation in the patches.** Add its type in `core/bnzon/bnzonTypes.ts` and what the editor writes in
`core/bnzon/writtenOperations.ts`. Read and check it in `core/bnzon/reading/`. Apply it in `core/bnzon/apply/`, and name it in
`operations.ts` there. Describe it in [Patches and packages](developer/patches.md).

**A new block in Create.** Its settings go in `editor/viewer/blocks/`, its card in `editor/viewer/catalogue/blockCards.ts`, its
Properties in `editor/renderer/properties/`, and what it becomes in the game in `editor/viewer/export/`.

**A new action of the window.** The AI gets it in the same change, as a tool of `editor/viewer/aiTools/`.

**Something new for the players or the map makers.** Explain it in [the user guide](USER_GUIDE.md), in the same change. In its
pages, the words in bold are the words of the screen. `tests/about/guides.test.ts` looks for them in the texts of the apps, so a
button that gets another name also changes in the guide.

**A new kind of file.** `tests/damagedFiles.test.ts` damages it at random: each damaged file must be read, or refused with a
sentence.
