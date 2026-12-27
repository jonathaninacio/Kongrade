# The editor

## Two processes

Kongrade Editor is an Electron app, so it runs as two processes:

- **the main process** (`editor/main/`) reads and writes the files, and reads the game;
- **the window** (`editor/renderer/`) shows the page. It cannot read any file.

The page asks the main process through a small list of requests (`editor/preload.cts`). `editor/main/requests.ts` answers them,
and `requestValues.ts` checks each value that comes from the page.

The rules of a mod are in a third folder, `editor/viewer/`. They know nothing of the page, so the tests and the AI use them too.

**Follow this rule for each new feature:** the decision goes in `editor/viewer/` with its test, and the drawing goes in
`editor/renderer/`.

⚠️ A file that the window imports must not use Node. `tsconfig.renderer.json` finds it, because it does not know the types of
Node.

## The window

`editor/renderer/window/actions.ts` names what one part of the window asks of another, such as "show this element". Each folder is
a subject, and each file sets itself up with a `setUp…` function.

What the window shows now is in a few shared objects: `mapState` for View, `modState` for Create, and one for each other
environment.

The page has five environments: View, Create, Script, Voxelize and Export. `data-env` in `index.html` says which ones an element of
the page belongs to.

### View

View shows a map of the game and changes nothing in it. `editor/viewer/gameMap/` reads it, and turns each object into a drawing: a
model, a piece of ground, or a box.

The same map is shown in four ways, or modes (`gameMap/editModes.ts`): what the player sees, what the ground is made from, the
areas, and what makes things happen.

### Create

Create shows the mod. The mod is a document: `ModDocument`, in `editor/viewer/document/modDocument.ts`. Each element is a
`ModPlacement`: the asset that it is a copy of, its place, and its settings.

**A document never changes.** Each edit makes a new one. So a step of the history is just the document as it was
(`editHistory.ts`), and Undo shows it again.

**An asset** is an element of the game that the catalogue keeps, with what it needs to be copied (`catalogue/`). The mod has its
own copy of each asset that it uses. So a change in the catalogue changes nothing in the mod.

**The blocks of the editor** are assets that do not come from the game (`blocks/`):

| Block | What it is in the patch |
|---|---|
| Write, Erase, Dig | A voxel piece, made of blocks. |
| Water | A copy of a water area of the game. |
| Custom rain | Nothing by itself: a rain in the pieces that it falls on. |
| Barrel | A copy of a barrel of the game, with a landing point. |
| Camera | A camera for a script, for a conversation, or for the intro. |
| World mood | The mood of the sublayer. |
| Danger zone | An area that kills DK or sends him back. |
| Region | Nothing. It names a place of the map, for the author. |
| Script | Switches, gates and links. |

**Baked together.** The Write blocks of a group can make one piece in the game (`bake/bakeTogether.ts`). They must have the same
material and the same size of cells. The piece has no seam, and the game has one object instead of many.

**My builds.** An author can keep a group in the catalogue, and place it again in any mod (`catalogue/builds/`).

### Script

A script says what happens, and when. An event starts it, then its steps play one after the other. "After another script" makes a
script follow another one.

The game has no scripts of this kind. It has objects that listen to switches, and gates that turn a switch on when others are. So
the export turns a script into switches, gates and links (`export/scripts/`). An author only sees the script.

A script can play each time, once for each visit, or once for ever. The third one needs a switch that the save keeps.

### Voxelize

Voxelize turns the 3D models of the author into voxels. The models are STL files.

**The models are the author's, not the mod's** (`catalogue/models/myModels.ts`). They are in the catalogue, so the page works without
a mod, and all the mods can use them. Each change is saved at once (`renderer/create/keepMyModels.ts`).

**A model has two states.** First it is a draft: the triangles as the files hold them, then a turn and a scale. "Voxelize" makes an
`ImportedModel` from the draft (`document/importedModel.ts`). Its triangles are in metres, and Create can place it. "Voxelize again"
makes a draft from the model, with the same id. The model stays until the new voxels take its place.

**A mod has its own copy of each model that it uses** (`catalogue/models/modelsInMod.ts`). So a session can be shared, and a mod that
is not open never changes. The copy keeps the id of the model in the catalogue (`catalogueId`). While the mod is open, both stay the
same: a change in Voxelize goes to the copy, and a material chosen in Create goes to the catalogue.

**A step of Undo has the mod and the models** (`renderer/create/editedState.ts`), because one change can touch both.

**The page is drawn from the models.** Each action makes a new list of models, then `voxelizePage.ts` draws the panels and the view
again. `pageState.ts` only holds what is not in the models: which one is open, and which cards are open.

**The parts share one palette** 🔠, because the game reads one palette for a piece. `document/modelMaterials.ts` applies this rule
everywhere: on the page, in Create and for the AI.

**The voxels of the page are those of the game.** `gameModels/importedModelMesh.ts` calls the same code as the patcher. It keeps the
last shapes, so a new material does not make the voxels again.

**DK** comes from the game of the author (`gameModels/donkeyKong.ts`). He takes the first moment of his waiting animation.
`gameModels/standingPlace.ts` finds where he stands, from the surface under the mouse.

### Export

Export shows the package file by file, and what is wrong with it. `export/exportBlockers.ts` lists what stops an export.

`export/modPatch.ts` makes the patch. "Test install" then runs the real installation in another thread and writes nothing
(`editor/installTestWorker.ts`). "Test in game" installs the mod in the user's game, with the same code as the patcher.

## The session

A session is one file, `.bnzsession`, with the mod, its picture and the places of the cameras
(`editor/viewer/document/editorSession.ts`).

Reading it follows the same rule as a patch: everything is checked once, in `document/read/`, and has its type after that. A
session made by an older version is read too.

## The catalogue

Each captured element is kept in the user's folder, with its picture (`editor/catalogueFiles.ts`). A capture also takes what the
element needs: the files that its map loads for it, and the objects of its links (`catalogue/`). The groups and the 3D models that
the author keeps have their own files, beside it.

A file that cannot be read is copied before it is written over, so nothing is lost.

## The settings

`editor/main/settings.ts` keeps them. From the sources, they are in `local-settings.json`, at the root of the project. An
installed app keeps them in the user's profile (`core/app/settingsPlace.ts`).
