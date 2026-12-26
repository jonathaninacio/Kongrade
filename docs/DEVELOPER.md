# Developer guide

Read [`GLOSSARY.md`](GLOSSARY.md) first: it defines the words used here.

## Technical choices

- **TypeScript in strict mode everywhere.** One language for the core, both apps and the tests.
  Node.js runs the `.ts` files directly: it removes the types and runs the rest. For that reason, the code only uses
  TypeScript syntax that is pure types (`erasableSyntaxOnly`): no `enum`, no `namespace`, no constructor parameter
  properties. `tsc --noEmit` checks every type before the tests run.
- **No dependency at run time** for the core. Node.js has Zstandard 🔠 built in (since 23.8). Every
  dependency of the project is at a fixed version.
- **The editor window:** Electron for the desktop window (the same Chromium, so the same 3D, on Windows and Linux)
  and Three.js for 3D, at fixed versions (`electron`, `three`, `@types/three`). The window code is compiled by `tsc`
  into `build/` (`npm run build`); Node.js still runs the core and the tests directly.

## Folders

The project holds two apps that share one core: **Kongrade Editor** (`editor/`) and **Kongrade Patcher** (`patcher/`).
Users download both together, with one Electron: a Windows installer or a Linux AppImage. "Seen in game" and "proven in
game", here and in the code, mean that a test mod was installed and played. `core/` (formats, the patcher's work, reading the game, voxel pieces) never reaches the
editor and uses no package; `patcher/` reaches only itself, `core/` and `ui/`. `ui/` is the design charter both apps
share (tokens, components, icons): it reaches nothing else. `tests/isolation.test.ts` checks all three.

| Folder | Content |
|---|---|
| `core/binary/` | Safe byte reading (`ByteReader`) and a growable byte buffer (`ByteWriter`). |
| `core/formats/` | File formats: `sarc.ts`, `zstd.ts`, `byml/` (types, reader, writer), `vgeob.ts` (voxel data), `bfres.ts` (3D models), `bntx.ts` (textures), `astc.ts` and `bc1.ts` (texture decoders), `resourceSizeTable.ts`, `zip.ts`, `bfevfl.ts` and `bfevflDictionary.ts` (NPC dialogues). |
| `core/game/` | Access to the user's game files: finding the install folder 🔠, reading the RomFS 🔠, with the game's add-on content when the user has it (`aoc-<n>` folders: their own `romfs.bin`, listed in a binary `aoc-index.bin`, `parseAddOnIndex` in `RomfsReader.ts`; their files are added to the game's, the base game's copy read when a path is in both; DK Island's ground is only there). |
| `core/app/` | What the two apps' main processes share for safety: `localOnly.ts` (a page reaches its own files only, and only it is answered), `readUserFile.ts` (a file's size is checked before it is read), `systemPrograms.ts` (Windows' programs by their whole path). |
| `core/maps/` | Opening and saving a stage map (archive, document, scenarios). |
| `core/bnzon/` | The `.bnzon` patch format: types, reading and checking, typed values, field paths, the patcher. |
| `core/identity/` | Name-based identifiers (UUID version 5) for the objects a patch adds. |
| `core/voxel/` | Voxel pieces 🔠: grids, simple shapes, the checks of an author's own piece files, and the game files of a new piece. |
| `core/patcher/` | What the patcher handles besides the maps: data files, camera tickets of copies, the room of each file in the resource size table 🔠, the number of resources a map can hold (`resourceCapacity.ts`), and the dialogue, parameter file and actor of an NPC that gives a banana. |
| `core/bnzmap/` | The `.bnzmap` package 🔠: a patch and its assets in a safe zip file. |
| `core/cli/` | Command line tools: `applyPatchCommand.ts`, `createPackageCommand.ts`. |
| `editor/viewer/` | What the editor needs from the game, without any window: the scene of a map scenario, piece meshes, and the data types shared with the window. |
| `core/about/` | About, the same in the editor and the patcher (they always show the same information): `about.ts` (`AboutInfo`, `aboutRows`: Kongrade Editor and Kongrade Patcher, one version, the recomp's and the game's; `PROJECT_PAGE`, the project's address, the only one the apps open, in the user's browser; no DOM, no Node), `suiteVersion.ts` (`readSuiteVersion`: the package.json's version, read by both main processes). `ui/aboutTable.ts` draws the rows, then the project's page as a link, in both windows (CSS `.about-table` in `ui/components.css`); the editor adds its risky mode below. |
| `patcher/` | Kongrade Patcher's window (Electron): `main.ts` (main process: the recomp's folder, whether the game runs, the requests checked), `preload.cts` (the bridge), `modSummary.ts` (what a mod changes, counted on its patch, for the window to say before it is added), `modCopy.ts` ("Add a copy": another author's mod that says it is one of the list, in a name space of its own, its voxel pieces renamed, so that both can be installed), `modLibrary.ts` (the imported mods, `proposalOf` and `importChosen` (`patcher:importMod` reads the file and proposes, `patcher:finishImport` takes the answer), their order, removing one (`fileOf`, `remove`; `patcher:removeMod` puts the file in the recycle bin with `shell.trashItem` first), what is installed, the modatory mod: the one shipped in `patcher/modatory/`, unless the profile's hidden `modatory` folder holds one), `installMods.ts` (Install: `installModsWithProgress` applies the mods step by step with `applyBnzonPatchSteps` and sends `patcher:installProgress` to the window, whose status bar at the bottom, as in the editor, shows a progress bar and the step), `patcherTypes.ts`, `renderer/` (the page; each tag of a card, Mandatory, Risky, strata, Installed, Update, Not installed, says what it means in a tooltip: `text.tips` in `renderer/strings.ts`; Parameters has a table of contents on the left, as the editor's: Disclaimer (opened first: the risks of mods, and the advice to copy the saves, `<install folder>\profile\save`; at its bottom "I have read and I accept": until then (setting `disclaimerAccepted`) Install is refused, and at each start a message says to read it), Install folder, About, with the risky mode below as in the editor (setting `riskyMode`: risky mods other than the modatory one can be imported, `importPackage(…, allowRisky)`, and installed, `installPlan(…, allowRisky)`; turned off, a risky mod still on the list stops Install with `riskyRefusal`; in the risky mode the modatory mod's card has an "Active" checkbox: unticked (after "Are you sure?"), setting `modatoryLeftOut`, the mod is left out of the install, `installPlan(null, …)`, which then refuses the sublayer mods; turning the risky mode off ticks it again))), `icon/` (the banana and hammer in colour; the editor's `icon/` has the same drawing as a blueprint. The .png and .ico are drawn from the .svg). Run with `npm run patcher` or `Start patcher.cmd`; its folder is `%APPDATA%/kongrade-patcher`. For checks: `BNZ_PATCHER_PROFILE=<folder>` uses a test profile, `BNZ_PATCHER_CAPTURE=<file.png>` saves a picture of the window and closes (`BNZ_PATCHER_CAPTURE_CLICKS=parameters,parameters-topic-about` clicks those elements first), `BNZ_PATCHER_IMPORT=<file.bnzmap>` stands for the file chosen by Import mod. |
| `ui/` | The design charter shared by both apps (`docs/DESIGN.md`): `tokens.css`, `components.css`, `icons.ts`, `confirmDialog.ts`. |
| `editor/` | The editor's window (Electron): `main.ts` (main process), `preload.cts` (the bridge), `renderer/` (the page, in Three.js), `icon/`. |
| `editor/ai/` | The editor driven by an AI: `mcpServer.ts` (an MCP server on the standard input and output; the open window when there is one, else `editorCommands.ts`, the same actions on a session file). See "The editor driven by an AI". |
| `examples/` | Example patches and packages. Each one is tested automatically. |
| `maps/` | The maps given beside the apps with each release (`.github/workflows/package.yml`), as Export wrote them. Each one is tested automatically. |
| `tests/` | Tests, in the same folders as the code they test. `tests/support/` holds test helpers. |
| `tools/` | Development scripts that are not part of the product (measurements, comparisons). |

## How the formats work

### SARC archives (`core/formats/sarc.ts`)

A SARC 🔠 holds named files. Its header gives the data offset. The SFAT table lists one entry per file: the hash of
its name, the offset of its name, and where its data starts and ends. The entries are sorted by name hash, so the game
can search them quickly. The hash multiplies the previous value by a multiplier stored in the archive (0x65 in the
game) and adds each byte of the name **as a signed number**: a byte over 0x7F counts as negative.

The writer rebuilds the archive in the same order as the game's tool. It sorts the entries by hash, writes the names
padded to 4 bytes, and aligns each file's data (0x80 for map archives).

### BYML documents (`core/formats/byml/`)

A BYML 🔠 document starts with a 16-byte header, then a key table and a string table 🔠, then the nodes. A node starts
with a 4-byte header (type code and item count). Arrays store one type code per item, then one 4-byte slot per item.
Hashes store one 8-byte entry per item: key number and type code, then the slot. A slot holds the value itself
(4-byte numbers), a table index (strings), or an offset (containers, 8-byte numbers, binary data).

**Why numbers are kept as bytes.** A scalar 🔠 keeps its type code and its exact 4 or 8 bytes (`BymlScalar`). If we
turned them into JavaScript numbers, a float32 would become a float64, NaN payloads would be lost, and the written file
would differ from the game's. Keeping the bytes makes a round trip 🔠 lossless.

**Sorted tables.** The game searches the key and string tables by bisection, so they must be sorted by UTF-8 bytes
(`compareUtf8`). The tests check this on written documents and on the game's own documents.

**Sharing.** The game's writer stores identical sub-trees only once (sharing 🔠). Without it, the RaceLevelStage map
grows from 1.2 MB to 3.9 MB. To find identical sub-trees quickly, the writer gives each value an identity number, built
from the numbers of its children, bottom up. Two sub-trees with the same number are equal, and the cost stays
proportional to the size of the document.

**Writing order.** Header, key table, string table, then the root container and its children depth first: a container
writes its header and empty slots, then each child is written and its slot is filled. This order matches the Python
prototype that was used to mod the game, byte for byte (see "Measured results").

### EventFlow files (`core/formats/bfevfl.ts`, `core/formats/bfevflDictionary.ts`)

An NPC's dialogue is an EventFlow file (`Event/EventFlow/<name>.bfevfl`): one flowchart 🔠 of events 🔠 that start at
entry points 🔠 ("Talk" when DK talks to the NPC). Each action or switch event uses an actor 🔠 (`NpcCommon`,
`Player`…) and names one of its actions or queries; a switch's answer chooses the next event. `readBfevfl` turns a
file into an `EventFlowChart` (plain typed data: indexes between events, `NO_EVENT` at the end of a branch), and
`writeBfevfl` writes one back. The patcher uses it to make an NPC's dialogue on the player's computer, so no
dialogue of the game ever goes into a mod.

**Layout.** Little-endian; pointers are 8-byte offsets from the start of the file, and every non-zero pointer is
listed in the relocation table at the end (a base offset and a 32-bit mask of the pointer fields after it), as the game
expects. A string is its length (2 bytes), its UTF-8 bytes and a zero byte, all in one string block. Parameters are
containers of named values (13 types, from integers to string arrays). The file's header comment gives the blocks and
their sizes, and named tables give every field.

**Dictionaries.** Lists of names (entry points, parameter names) are radix trees (Patricia trees): each entry tests one
bit of the name, counted from its last byte, and goes left or right. The builder adds the names one by one: it walks
down to the nearest entry, finds the first bit where the names differ, and puts the new entry under the last entry
whose bit is smaller. Built so, the dictionaries are identical to the game's.

**Checks.** `writeBfevfl` first checks the flowchart (`checkEventFlowChart`): every event index points to an event,
every action or query exists in its actor, entry points and parameter names are unique, counts fit in their 2-byte
fields. A made dialogue that breaks one of these rules is refused with a message that names the event.

**Measured.** The game has 364 EventFlow files: 277 dialogues and 87 cut scenes. Each dialogue, written again, reads
back the same flowchart, its entry point dictionary is the game's entry for entry, and every pointer of its relocation
table points inside the file (about 0.3 s for all of them). The written bytes are the same as those of the
prototype that made the first dialogues tested in the game, for all 277 dialogues and for a banana giver's.

**Limits.** Cut scenes (files with timelines, or several flowcharts) and entry point variables are refused, not read:
no dialogue of the game uses them. A written file is not the same bytes as the game's: the game orders its strings in
another way and lists a few zero pointers in its relocation table, which changes nothing for the game.

## The `.bnzon` patch format (`core/bnzon/`)

**The problem it solves.** A creation must be shareable without containing any piece of the original game. So a
patch 🔠 does not store changed files: it stores **operations**, and the patcher 🔠 applies them to each player's own
game files.

**The file.** A `.bnzon` file is JSON with a fixed header and a list of `operations`. The header starts with
`format`, `formatVersion` and `recompVersion`, so the versions are the first thing a reader sees; then `game`,
`gameVersion`, `tool`, `name`, `author`, `idNamespace`, `map`, `scenario` (or, for a sublayer, `kind`: see below), the
optional tunnels `arrival` and `exit` (see below) and `layerCount` (how many layers, the
game's "strates", the creation makes: 1 today, more when a creation adds several; optional, 1 when absent, so the
patches written before it stay valid), the optional `risky` (true for a patch that changes the game's base strata,
a stratum of one of its own maps, rather than adding a stratum of its own: what Create makes from a game layer, View's
"Risk it", `isRiskyDocument`; the editor opens it only in the risky mode, `riskyMode` of the parameters; false when
absent), then the optional texts `version` (the creation's own version), `description`, `contact` (how to reach the author) and
`website`, then the optional `remix`: the creation this one was made from, credited (its `name`, `author`, `version`,
`description`, `contact`, `website`, and its own `remix` when it was a remix already, at most 64 deep; `RemixCredit`).
The Export environment writes it on a `.bnzmap` imported (`importedPackage`, `withRemix`). `parseBnzon` checks every field once,
when the file is read, and gives typed data (`bnzonTypes.ts`). Error messages say where the problem is, for example
`operations[3].expected`.

**Dialogues of two or three balloons, NPCs of another map**: Export writes every balloon
dialogue as "addTalkingNpc": one balloon (its "afterSwitch" line: link SwitchEventChange[Save]), two balloons
("moreBalloons" SwitchLow / SwitchHigh: links NewSwitchEventChange[Save] / NewSwitchEventChange2[Save], each the mod
switch its line chose), three balloons (SwitchOn, and BreakOn, whose condition is unknown). An NPC captured in another
map than the one changed, and every NPC of a sublayer, names its map ("fromMap"): the patcher copies it from there and
writes its lines in a message file of the map it is put in, with the settings of a balloon (or conversation) that map
already has (`findMessageModel`). Only an NPC whose first balloon is empty in every language stays "not in the patch".

**A conversation's third line**: "addTalkingNpc" with talk "message" may have a "thirdLine" (`{ "line", "lines" }`,
checked as a conversation): message "<Id>_Third" (`THIRD_LINE_SUFFIX`, the game's own ending for Cranky's "you already
had your banana"), in the first line's message file, with its settings, in every language. The banana dialogue
(below) says it once DK has the banana; lines added the same way worked in the
game. Export writes it for an NPC that gives a banana only.

**A dialogue's Type**: the Dialogue tab opens with "Type": the NPC's own kind (marked "its
own"), "One balloon", or "Conversation" (DK talks to the NPC: event file SimpleLookCameraTalk_LookCameraTalk, proven in
game); two or three balloons only for an NPC made so (`dialogueKindsFor`). Changing it keeps the
lines in the same places (the first, the one after a switch) and leaves out a text that does not fit the new shape,
counted in the status bar (`withDialogueKind`). A conversation's line is a text area: pages separated by an empty line,
at most 6 pages of 3 lines, a line up to CONVERSATION_LINE_LENGTH (core/bnzon/balloonLength.ts: 44 in English, 26 in
Japanese, 58 in Thai…, the game's own longest, read 2026-12-14). In the file of texts a page break is "[[0.4]]" alone on
a line (the game's page code). Export writes "talk": "message" and, when the NPC's own event file differs, sets
"EventFileParamPath"; the patcher then takes the settings of one of the map's conversation lines (`messageModelOf`).
The balloon limits (BALLOON_LINE_LENGTH) moved to core/bnzon/balloonLength.ts too: the patcher holds each language to
its own (it held all of them to 38 before, which refused the game's own Thai lines).

**The Type "Gives a banana"**: offered in a sublayer only (`bananaOfferedTo` in
editor/renderer/viewer.ts), to an NPC that can give one (`canGiveBanana`: not the actors of `OWN_DIALOGUE_ACTOR`, which
lives in core/bnzon/bananaGivers.ts, a file with no imports that the patcher and the editor's window both read). Its
lines (editor/viewer/npcDialogue.ts): "BananaOffer", "BananaGiving", "BananaAlreadyGiven", conversations said "always"
(no switch: the patcher's dialogue handles them). Its banana's name is `NpcDialogue.bananaName` (the banana name
limits, `withGivenBananaName`; in the file of texts under "BananaName"). Made from another Type, the first line stays as
the offer (`SAME_PLACES`); leaving it, the banana's names are counted as dropped. Export (editor/viewer/modExport.ts):
"addTalkingNpc" with "givesBanana" (line, afterSwitch, thirdLine; no EventFileParamPath: the patcher names its own),
then "addBanana" from `GIVEN_BANANA` (a LakeLevelStage banana, its three preload lines, 1.5 m above and
4.7 m behind the NPC, as tested in game), its name or "Banana of <the NPC's label>", "givenBy" the NPC's
copy. A line empty in every language stops the export ("bananaLines"). To the scripts it is a "giver": it appears,
disappears and is replaced as an NPC, but never says a script's next line (its lines are the patcher's). Checked
2026-12-15: a sublayer made with the editor's own functions, with a zebra that gives a banana, installed by the
patcher on the player's game with no error (its actor, dialogue and parameter file made, its banana held).
An NPC that talks its own way in the game (Cranky, the snake, Squawks: an event file that is neither a balloon nor a
conversation) gets the Dialogue tab too, in a sublayer (`ownDialogueOffered`), with "Gives a banana" as its only
Type, chosen from an empty Type ("Choose a Type"; no "its own dialogue" choice). Its lines start
empty. Checked the same way for Cranky, the snake and Squawks.

**"Said when" in place of switches** (the switch menu was hard to understand): a line said after
a switch shows the Script blocks that make the NPC say it (links that select them, Action mode), or "Not said yet" and
"Add a Script", which puts a Script block above the NPC, its action "nextLine" already chosen (`scriptDoing`), and
selects it (`scriptsActingOn` finds them, start chosen or not). The switch menu is gone from the interface; a switch
of the game kept from the game's NPC is left out at export without a warning (it means nothing in a mod).

**Checks before export** (editor/viewer/exportChecks.ts): Export's patch.bnzon shows "Checks",
made by the main process (`viewer:exportChecks`, it holds the game's files) on the package Export would write (the
session's mod or the .bnzmap imported), again a moment after its details or preview change. An error keeps the export
from being written (the button greyed, and `viewer:exportBnzmap` refuses it too): `repeatedSeed`, two operations making
an object from the same `idSeed` (the patcher refuses it at Install). Warnings: `erasedBlock`, a
Write block that the Erase and Dig blocks take away whole (core/voxel/erasedBlock.ts; the patcher leaves it out with a
warning of its own, as an empty piece that breaks crashed the game, 2026-12-19); `goneTargets`, a script that names
elements no longer in the mod (editor/viewer/scriptChecks.ts, 2026-12-22: read from the mod and not from its package,
where nothing of it is left, so the window and the AI's `check` add it to the package's checks); `gameFile`, a file of the package
(below "assets/", or preview.png) byte for byte one of the game's, as stored or decompressed (only the game files of the
same size are read: `RomfsReader.sizeIndex`, made once, the ".zs" files' content size read from their Zstandard frame
header, core/formats/zstdFrameSize.ts; about 3 s for the 77 000 files): the mod may be forbidden, the file being under
the license of the original game's developers (the user's own words; never the publisher's name); `bigPackage`, above
`BIG_PACKAGE_BYTES` (50 MB); `otherGameVersion`, a mod made with another game version than the one installed (a .bnzmap
taken up again). The types live in exportCheckTypes.ts (the window reads them without node's).

**Test install** (editor/installTestWorker.ts): Export's button installs the package as Kongrade
Patcher would, with its own code, in a worker thread (`viewer:exportTestInstall`; about 35 s for a mod of 48 operations,
the main process stays free; how far it is: `viewer:testInstallProgress`). The worker puts the .bnzmap in a library of
its own, in a temporary folder, after the mandatory mod the patcher ships (patcher/modatory), risky mode on, applies
the patches (`applyBnzonPatchSteps`) on the game's files read only, and removes the folder: nothing is written to the
game, the "mods" folder or the patcher's library. Its result: the files changed and the version warnings, or the error
that would stop Install (`TestInstallResult`). One at a time; forgotten when the package changes.

**Test in game** (patcher/inGameTest.ts): Export's second button. The game closed, the worker
of the test install applies the mod after the mandatory mod, renames the user's "mods" folder to "mods (Kongrade Editor
test backup)" (at once, whatever its size; none: a marker in an empty one) and writes the result as "mods"; main.ts
launches dkb.exe and looks every 3 s whether it runs (`tasklist`, as Kongrade Patcher): once it is closed, the test's
folder is removed and the user's renamed back (a file still in use: tried again at the next look). The folder set aside
is the test's mark: Kongrade Patcher refuses to install while it is there, and an editor that stopped during a test
watches the game again when it opens the install folder ("Restore now" does it at once, the game closed). Only the
"mods" folder is touched; the game's saves are not put back (warned in the window). The window hears each step
("viewer:inGameTest", `InGameTestState`).

**Save copies** (patcher/saveCopies.ts): before each install (Kongrade Patcher) and each test in
game (Kongrade Editor), the recomp's "profile/save" and "profile/save-tx" are copied to "<install folder>/Kongrade
save copies/<date>" with a copy.json (when, why, first). No copy, no install or test. A copy the same as the latest is
not made again; the ten latest are kept, and the very first, never removed. Parameters, Saves lists them; Restore (the
game closed) copies the saves as they are first, then puts the copy back. About 40 ms for the user's 3 MB of saves.
The recomp's own "profile/save-backup" is left alone.

**Release notes**: the patch's optional "releaseNotes" (after "website"; `ModInfo.releaseNotes`,
2000 characters at most, the field "What's new" of Create's mod details), what changed in this version. Kongrade
Patcher shows it on a mod's card only while it is an update (`ModCard.releaseNotes`).

**A mod's own assets** ("each thing added makes its own copy"; the catalogue only keeps
assets at hand): a copy placed from the catalogue makes the mod keep its own copy of the asset (`ModDocument.assets`, by
key, `withModAsset`; `modAsset`, assetCatalogue.ts: the asset without the catalogue's picture and category), once per
asset however many copies place it. Everything that reads a copy's asset reads the mod's (`modAssetOf`: drawing,
Properties, ungrouping, Export's `modPatch`), never the catalogue: an asset taken out of the catalogue, or captured again,
changes nothing in a mod. Copy and paste bring the copied copies' assets along (`copyClipboardAssets`, a paste into
another mod too). A saved session keeps only the assets its copies still place (`withUsedAssetsOnly`); the edit
history keeps the others for undo. Older sessions are not converted: a copy whose asset the mod lacks is "missing" (not drawn, not exported, said by
Export). A .bnzmap holds no catalogue reference (the patch copies from the game's maps) and needs none.

**Tunnels of a game layer and "No stack"**: a sublayer always has one tunnel IN and one tunnel OUT
(its own, never removed or made twice), also in a mod of several sublayers (one pair per sublayer). A game layer (the
risky mode) has no tunnel IN and at most one tunnel OUT: the catalogue has no "Tunnel IN" card any more; a second
tunnel OUT is refused when placed (`hasExitTunnel`, modDocument.ts) and left out of a paste (`withPastedPlacements`, also
an old mod's tunnel IN); Export declares only the first tunnel OUT, never a tunnel IN (counted in `pending` as
"tunnels"). The tunnel OUT is optional: it is only the way to the custom sublayers. A risky mod without one is
**No stack** (`isNoStack`, core/bnzon/placeSublayer.ts, read from the patch: `risky` and no `exit`): Kongrade Patcher shows
a "No stack" badge on its card (`ModCard.noStack`) and refuses a sublayer mod after it on the floors' map, at the
install plan (`ModLibrary.installPlan`, `noStackRefusal`: move it before, or remove it) and again in
`applyBnzonPatchSteps` (the floor to go under is then none).

**A sublayer patch.** `"kind": "sublayer"` (absent: `"map"`) is a new floor that Kongrade Patcher places under the last
one: no `map`, no `scenario`, its two tunnels
`arrival` and `exit` (`position` {X, Y, Z}, `direction` in degrees, `radius`), the arrival at 0, 0, 0, every place
relative to it; its operations name no map (`map`, `toMap` absent). Read, its `map` is `SUBLAYER_MAP` ("$sublayer",
never a stage name). `applyBnzonPatch` refuses it alone; the patcher lists it in the modatory mod's chain
(`chainMapOf`) and `applyBnzonPatches` places it first (`placeSublayer`, core/bnzon/placeSublayer.ts) under the floor
above (`FloorAbove`: the last floor made, the modatory mod's from `floorAboveOf`): turned around its arrival by (exit
above's direction − arrival's direction), so that the two arrows agree (core/bnzon/turnAround.ts: places turned, game
rotations composed as Rz·Ry·Rx; a copy gets `turnY`, which the session applies after `set` to the copy and its linked
objects around its place, camera tickets only moved), then every place moved by the offset that puts its arrival where
the tube above ends (−600 under the Rhinodrome's exit), its operations in that map and scenario,
its bananas on its floor (the floor above's + 1, the Rhinodrome being 1100); its death zone (a copy of the Rhinodrome's
DeathArea, 2500 × 50 × 2500 m, 50 m under its exit's ring: `sublayerDeathZone`, core/bnzon/sublayerShared.ts, which
Create draws too), the level's world border widened (only for a mod without its own wall, see "The world limit"; `worldBorderOperations`: the Rhinodrome's `WorldEndBorderArea`, a
cylinder of 650 m of radius DK cannot leave, felt in a sublayer too: at least 1250 m, and always 300 m beyond the floor area, the exit and every element, so it follows sublayers that all go the same way; left
as it was, it is a giant invisible wall far from the arrival) and its exit tunnel (the same recipe, its tube down to 10 m under the death zone, without the Seal
entry the modatory mod added) are made; the next sublayer goes under that exit. `addReturnCannon` (a sublayer's only:
`idSeed`, `position`, `rotationY`) becomes the Lagoon's cannon, validated in game (without its saved appear switch,
its keep-open ground copied with it, its shot and end cameras off, preloaded), landing DK on the rim of the exit above
(17.5 m from its axis, behind its arrow). `sublayerNames` (optional, at most `layerCount` texts) names the layers;
Create's details form has one "Sublayer name n" field per layer. A new sublayer (`newSublayer`) has two pinned, deletable
built-ins: the return cannon (`RETURN_CANNON_KEY`; Create draws it with the game's model `RETURN_CANNON_MODEL`,
"CannonBarrelSwitch", read through `objectModel` like any copy's model: `buildReturnCannonDrawing` in viewer.ts) and the default environment block (`ENVIRONMENT_BLOCK_KEY`), which
Export writes as a copy of the Lagoon's `YFogInvalidArea_Area` 51333239… (no height fog inside), Create drawing its
box's edges. The game takes the fog away in the ball that fills that zone, not in its box: Export writes the ball around the
box drawn (`fogBallAround`, modExport.ts). It also applies one zone at a time, the one whose middle is the nearest: when a
floor's zone could be nearer to a place of another floor, `placeSublayer` gives that floor a twin of its own zone over the
other's middle (`fogTwin`). It also has three pinned boxes (and the two of "The world limit") that cannot be deleted, moved or stretched but not turned
(`FLOOR_BOX_NAMES`, `withFloorBoxes`, added back on read): "Floor area", "Map border" and "Landing". Export writes them
in the header (`floorBoxes`: `mapBorder`, `floorArea`, `landing`, each `position` relative to the arrival and `scale`;
all three or none), not as copies. They are what makes a floor of the level, as the rules say:
`floorOperations` (placeSublayer.ts) copies the level's own FloorArea (its music and environment; `FloorIdx` and
`Priority` = the floor above's index + 1) and its MapCameraBorderArea (`Floor` = the sublayer's floor), adds a "Floor"
line to the level's banana list (`FloorNum`; copied from the level's own line), and copies a game FloorIntroCamera with
the SwitchOnPlayerGroundInArea that starts it, the ground area made the landing box, the intro set at the same place
from it (preloaded). Every box is placed and turned with the sublayer. A sublayer also has a pinned "Intro camera"
(`INTRO_CAMERA_KEY`, `withIntroCamera`, added back on read; `isFixedPlacement`: never deleted), a point moved only,
34.2 m above the landing by default: Export writes its place in the header (`introCamera`: { `position` }, relative to
the arrival; optional), and the patcher sets the intro's `Links.FloorIntroCamera.0.Translate` (its KeyMoveCameraZoom, the
point the camera turns around and zooms on) there, turned back by the sublayer's turn since `turnY` turns links after
`set` (both `FloorIntroCamera` and `LevelIntroCamera` links move: the game plays the first on landing in the sublayer,
the second, with the level's title, when a save starts again at a checkpoint of the sublayer). Its two cameras
(`introCameras`: `IntroCameras`, start and end, each a camera and what it looks at, offsets from the point; absent =
`DEFAULT_INTRO_CAMERAS`, the Lagoon's zoom; an older `introFraming` is read as two cameras on its line) are drawn in
Create (body, lens, wireframe viewfinder at the measured `INTRO_CAMERA_FOVY`, a cross where it looks;
`placeIntroCameras`), the end one faint, and set with the tools like a RecycleVoxel pair's boxes (`editedIntroPart`:
all, start or end; a click on a camera picks it): start and end have the same Properties and tools as a Camera (below,
editor/viewer/cameraViews.ts), the duration is a field. Export writes `introCamera.rail` { keys:
[{ camera, target }], duration } (and, when the pinned "Return camera", `builtin:ReturnCamera`, has its own view
(`sameAsIntro` absent), `returnCamera` of the same form: it then takes the place of the intro in the `LevelIntroCamera`
link, what a save that starts again in the sublayer shows; proven in game on 2026-12-23), and `placeSublayer` makes the intro's camera the game's rail camera
(`introRailParts`: the link renamed KeyMoveCameraRailMove, a `LookAtRail` through the targets in world coordinates, the
ticket of the game's only rail camera taken by `cameraFrom` with a PointList of angles and distances, its pack
preloaded). Both links get that rail, each its own copy (`INTRO_CAMERAS`):
left as the Lagoon's, the second looked up at the sky from below on coming back from a save. A copy's `cameraFrom` gives it another object's ticket
(`copyCameraTickets`); `introCamera.set` and `introCamera.preload` change the intro's copy and its packs.

**The world limit.** A sublayer has two more boxes, always there (`withWorldLimit`, modDocument.ts, added back on read; 
a ramp of 2000 m must be possible): "Invisible wall" (`worldWall`) and "Death zone" (`deathZone`),
in the header's `floorBoxes` too (both optional, only with the first three). `newSublayer` groups them with the World mood,
the floor area and the map border as "World limit" (`WORLD_LIMIT_GROUP`); a session made before gets them on opening, the
wall 300 m beyond all it holds. `withWorldLimitChanged` sizes the group (its Properties, the AI's `set_world_limit`); the
three boxes that light and name the place never shrink below the wall (`withWorldLimitCovered`, the Scale tool too). The
death zone follows the exit tunnel. `placeSublayer` then makes:
- the wall, a copy of the Lagoon's box `WorldEndBorderArea`, and a passage 80 m wide around the tunnel to the floor above
  (`worldWallOperations`): the game does the same, DK being free inside any of them. It always holds both tunnels and
  goes down to the middle of the death zone (`wallHolding`). The level's own border is then left alone;
- the death zone where its author put it, the exit's tube going under it (`sublayerExitBottom`);
- where the death zone leaves out a part of the wall, a net on the wall's bottom (`wallNet`): DK would be stuck there.

"Death zone" and "Survive zone" (editor/viewer/dangerZone.ts) are catalogue blocks for any place, as many as wanted, their
scale in metres (1 to 20 000): copies of the Rhinodrome's `DeathArea`; a Survive zone has `IsIgnoreArea` and the priority
1000, as in the game's shafts, so nothing kills DK inside, even where a Death zone crosses it.

The catalogue's built-in category also offers these six blocks (`SUBLAYER_BLOCK_KEYS`), to put one back that a mod lacks
(deleted, or an older file): `withSublayerBlock` places it, pinned, where it is dropped. Return cannons and environment
blocks may be added again and again (the environment block also in a game layer); the floor area, map border, landing
and intro camera only in a sublayer that lacks it (a new floor box takes a new sublayer's size), else the status bar
says why.

**Barrels.** The catalogue's built-in "Barrel" (`BARREL_KEY`, editor/viewer/barrelBlock.ts; DESIGN.md "Barrel") is a
copy of the same Lagoon cannon that shoots DK to a landing its author places, in a sublayer or a game layer. A placement
holds `barrel` (`BarrelShot`: `landing` in the mod's frame, `arcHeight` 0–200 m, `fast`, `straight`, `slow`, `alone`, `to`, `itself`;
absent = `barrelOf`'s default, the landing `LANDING_AHEAD` 30 m along +Z); a new one is named by `nextBarrelName`. It always faces its landing
(`aimedBarrel`, run by `withPlacementTransformed`: Rotate.Y = `facingOf`, atan2(dx, dz); X and Z 0; never stretched);
`withBarrelPartMoved` moves the barrel (its landing stays) or its landing; paste and a group drag move both. Export
(modExport.ts) writes `cannonCopies` (core/bnzon/cannonRecipe.ts, shared with `addReturnCannon` in placeSublayer.ts):
the cannon (its target, landing and keep-open switch each a new copy, `linkIdSeeds` `<id>/barrel/target`, `/landing`,
`/keep`) with the landing as a `linkedOffsets` offset (a sublayer's placing moves and turns it with the cannon), its
shot's settings on the target (`ParabolaHeight`, `IsFast`, `IsDirect`, `IsUseCameraShoot`/`End` always off: the game's
cameras of a shot, tried on a barrel on 2026-12-23, were wrong from start to end, so they are not offered), its
keep-open ground 10.35 m under it, and `CANNON_PRELOAD`. A straight shot is `gameShotOf`: `IsDirect`,
however far (in game on 2026-12-23: 122 to 300 m; a limit of 38 m, then of 226 m, was taken away). That is the barrel alone. With its base, DK leaves along the barrel's axis whatever the arc,
so `flightOf` leans the barrel at its landing and shoots straight (`Rotate` X = the lean, Y = the direction, and
`IsKeepPose`, on the target, not on the base; `IsDirect`), 45° from straight up at most (`BASE_LEAN_LIMIT`: a barrel lying
down let DK touch the ground halfway); a landing too low is raised over its place when drawn and exported, the one chosen
staying in the session. Into the next barrel, both kinds use the game's link; from a base straight under it, upright and
without `IsDirect`, as the game's own. All seen in game on 2026-12-23. `shotPoints` draws the game's flight, seen in game on 2026-12-23 with arcs of 10, 40 and
100 m over 150 m: a curve whose top is almost over the landing (`ARC_TOP_ALONG`, read off a drawing), then a straight
line down. To a landing farther below the barrel than the arc is high, DK goes straight (arcs of 5 and 40 m over 226 m,
63 m down). `IsFast`: the same way, quicker. The landing point is turned the way of the shot (`landingTurn`,
cannonRecipe.ts), as 195 of the game's 229 shots along the ground: it kept its model's turn before, and DK left a
straight shot for the left at its end (136° off). The return cannon's landing keeps the Lagoon's. With `alone` (Properties' "Type", "Barrel
alone": the barrel without the base DK climbs on), Export writes `loneBarrelCopy` instead: one copy of a barrel of
WildLevelStage (`LONE_BARREL`, CannonBarrelTargetGround, its landing `Links.PlayerTargetPos.0`), turned with its back
to its landing as the game's are (112 of the 150 that shoot along the ground), `IsFukan` only with `slow` (Properties'
"Slow in the air": it slows DK at the top, proven in game on 2026-12-23 with the same barrel with it, then without; most
of the game's straight-up barrels have it, ours did until then), and `LONE_BARREL_PRELOAD`; copies of that barrel work in game,
shot upward or sideways. Two copies of one object of another map, each
naming a linked object in `linkIdSeeds`, get a linked object each (applyPatch `renewIdentifiers`: a seed named is never
the earlier copy's object; before, two Barrels shared one target and the second was refused). Create draws it with
`BarrelLook` / `placeBarrel` (editor/renderer/barrelDrawing.ts: the cannon model "barrel-model", with its barrel above the base, "barrel-raised", which leans; the tube "barrel-shot"
along `shotPoints`, its own geometry, an arrow head, the landing ring "barrel-landing"), its distance tag
(`addBarrelTag`, at `shotTop`), the landing's grip (`landingGrip`, select tool); `editedBarrelPart`
says what the move tool moves. View draws the shots of the game's barrels with the same parts (`placeShot`, `addGameShot`
in viewer.ts, `THEME_3D.original`): `SceneObject.shot`, read by `gameShotIn` (viewerSession.ts) from a
`CannonBarrelTarget`'s link "PlayerTargetPos" or "CannonBarrelTarget_NextBarrel", or from the target a
`CannonBarrelSwitch` holds; the bonus rooms' `CannonBarrel` has no landing written, so no shot. The AI's `set_barrel` is `withBarrelChanged` (aiCommands.ts), as the Properties.

**What a Barrel shoots to** (`BarrelShot.to`, 2026-12-23): absent, the place `landing`; `{ kind: "barrel", id }`, the next
barrel of a chain; `{ kind: "element", id, point }`, a point of an element in that element's own frame (`pointOn` /
`pointFrom`, groupTransform.ts), so that it follows its moves, turns and stretches. `landing` is always kept too:
`withBarrelsFollowing` puts it back on its target after every change (`withTidiedPlacements`, for the window and the AI;
`followBarrels` during a drag); a target deleted, or a chain that would come back to its start, leaves a place where DK
landed. A landing put by hand is a place again. An element's point is the top of its drawing over its middle
(`topOfDrawing`; without the window, `topOfBlock` of barrelTargets.ts for a Write block, else the AI gives it).
Export makes the last barrel of a chain first (`lastOfChainFirst`): a barrel without a base is held by the one that
shoots into it, in the game's link "CannonBarrelTarget_NextBarrel" (`next` of cannonRecipe.ts: `$node` and `takes`, so
it is no longer in the map's list; the landing point goes), as the 52 links read in the game's maps; two barrels may hold
the same one. A base only starts a chain (tried in game, 2026-12-23): the barrel on it is aimed at the next one's exact
place (`PlayerTargetPos`; with the link, DK did not reach it), and a barrel with a base is no target (`nextBarrels`): DK
would land on the base. `itself` is the target's `IsShootNoWait`, for a barrel alone only (none of the game's 51 barrels
with a base has it, and ours did not shoot); absent, it waits for the player's button.

**Storage** (`editor/storage.ts`, the Parameters' "Storage"): the sizes are measured by the main process when the topic
opens. "Clear" takes the texture cache away at once; the 3D view's cache is Chromium's, in use while the editor runs, so
a mark (`clear-view-cache`) has it cleared at the next start, before the window opens. The window only names the part.

**Cameras.** The catalogue's built-in "Camera" (`CAMERA_KEY`, editor/viewer/cameraBlock.ts; DESIGN.md "Camera") is a
place and what it looks at (`ModPlacement.lookAt`, in the mod's frame), 1 to 1000 m apart; it is never written into the
mod by itself: a script or a conversation shows it. Every camera of a mod, the intro's start and end too, is edited
through editor/viewer/cameraViews.ts and drawn by editor/renderer/cameraDrawing.ts; editor/renderer/cameraPicture.ts
draws the picture in the Properties with the view's own renderer (a corner of its canvas, copied, then the view over it
in the same frame) and works out the frame of "See through it".
What shows a Camera is a `SceneShot` (editor/viewer/sceneShot.ts): { `camera` (a placement's id), `back` "script" |
"time", `later`, `time` }, on screen for the script's length + `later`, or `time`, at most 60 s. The author only picks a
Camera; the editor chooses the way in the game (editor/viewer/scriptCamera.ts):
- a script started by the talk of one NPC that can show a scene (`npcCanShowScene`: neither the building-site Grumpy nor
  a banana giver) keeps the shot in that NPC's dialogue (kind "scene", `NpcDialogue.scene`): the Dialogue tab and the
  Camera card change the same value (`shotOfScript`, `withShotOfScript`). Export writes `addTalkingNpc.scene` (the
  dialogue the patcher makes from the player's game, core/patcher/sceneDialogue.ts);
- any other script keeps it in `Script.camera`. Export (scriptExport.ts `cameraRules`) copies one of the game's fixed
  camera zones (`CAMERA_ZONE_MODEL`), as large as the sublayer, that appears with the script's start and leaves after
  the time, its ticket given the angles, distance and point looked at (the patch's `copyObject.camera`,
  core/patcher/cameraTickets.ts `withFixedCamera`; turned with a sublayer by placeSublayer.ts `turnedCamera`), with
  `CAMERA_ZONE_ARRIVAL` 30 frames to arrive. Proven in game.
A script or a scene without its Camera is told in Export (pending part "cameras"); the NPC then has a plain
conversation. The AI's `set_camera` is `withCameraChanged`, its `set_script` `camera` and `set_npc_texts` `scene` are
`changedShot` (editor/viewer/aiCameras.ts), as the window. Tests: tests/viewer/cameraBlock.test.ts,
tests/viewer/scriptCamera.test.ts, tests/patcher/cameraSet.test.ts.

**What a script waits for** (`SCRIPT_EVENT_KINDS`, scriptBlock.ts; four new ones):
`taken`, `bananas` (`count` of the mod's bananas, absent: all), `entered` (a Trigger area), `beaten` (an enemy), `broken`
(a Write block), `objectBroken` (an object of the game), `talked`, `script`, `rule`. What each can name: `SCRIPT_WANTED`
and `kindOfClass` (scriptExport.ts), one list for the menus, the AI's tools and the export. At export:
- `bananas`: gates of saved switches ("at least j of the first i"), as the game counts nothing for a mod;
- `entered`: the Trigger area block (editor/viewer/triggerArea.ts: an invisible box, its scale is its size in metres, 1 to
  1000 m a side) is a copy of a `SwitchOnArea` of the game, 10 m at scale 1. An area no script waits for writes nothing;
- `beaten`: a copy of the game's `AllDeadWatcher` holds the enemy in its links, and nowhere else (`copyObject.takes`). An
  enemy that a script makes appear is held by a copy of `ContinuousBattleWatcher` instead: the "appear" switch wakes the
  watcher, which brings the enemy about 2 s later, with a camera zoom on the watcher's place: it stands in the middle of
  its enemies (at the script's place, 48 and 67 m away, the camera showed nothing; seen in game, 2026-12-23). Only the classes the game brings this way
  (`BROUGHT_ENEMIES`; the others are of the kind "placedEnemy", never offered in "Appears"): a Hopper left its rock in
  sight from the start (seen in game). An enemy held this way is given `RecoverType` "Never"
  (`CompiledScripts.neverBack`), as all those the game's watchers hold: **it does not come back during the visit**. An
  enemy that scripts make appear and disappear keeps its own links, `SwitchDeadOn` included, which the game gives to a few
  classes only. An enemy that a script makes disappear counts as beaten;
- `objectBroken`: the object's `SwitchDeadOn`. The game has it on decor that breaks, never on crates and barrels: they turn
  nothing on in game (tested), so they are not offered. Neither is the Marksman for `beaten`: DK cannot beat it.
`beaten`, `entered` and `objectBroken` turn on plain switches; a remembered script keeps them through an AND of one input.
Read in the game's maps and tested in game. Tests:
tests/viewer/scriptEvents.test.ts, tests/viewer/triggerArea.test.ts, tests/game/realScriptEvents.test.ts.

**The order of the elements in lists** (editor/viewer/elementOrder.ts `inShownOrder`): the elements
someone named first, then those with the name they came with, each part by name with numbers read as numbers. Used by the
Element list, the script cards' lists, the cameras' lists and what the AI is offered for a script (aiScripts.ts). The document keeps its own
order. Test: tests/viewer/elementOrder.test.ts.

**Tunnels.** A patch only declares its tunnels, where they open and where they face (`arrival`, `exit`: `PatchTunnels`):
Kongrade Patcher makes them at installation. A sublayer has both; a game layer may have either, in its map's places
(the modatory mod: its exit). The core makes them when it applies the patch (`tunnelOperations`,
core/bnzon/patchTunnels.ts: the recipe validated in game, a tube of BaseRock and Seal down under the death area, Seal
added to the material preset), open with the exit peg and the fall zones when a sublayer mod follows it in the list,
plugged with BaseRock (no peg, no zones) otherwise (`applyPatch`'s `tunnelsPlugged`; a mod applied alone is plugged). The open tube
is left empty: the ground the mod puts there closes it until the peg is broken, and stone added inside made the hole's
edges ugly in game (2026-12-23). Only when no piece of a sublayer has ground in the top 8 m of its hole (an exit placed off the land: an
open hole under a peg) does the patcher close it with a stopper, a disc of BaseRock wider than the ring (22 m of radius, 6 m high, 1 m cells, as an
editor's block), which the peg digs through: in game on 2026-12-23, a stopper like the plug was not dug, and a disc of the tube's
radius left ugly edges
(`PlacedSublayer.stopper`, `PatchSession.closeEmptyExit`; the finished cells are read by `hasGroundInTube`,
core/voxel/groundInTube.ts, the game's copied pieces too). Only
the Rhinodrome's exit has a recipe; any other declared tunnel is refused, never dropped silently. `tools/buildMod.ts`
takes a `.bnzmap` too.

**The mod's patch.** Export makes it from Create's mod (`modPatch`, editor/viewer/modExport.ts): the Id namespace
`kongrade-editor/mods/<idKey>` (the same mod gives the same Ids, so an update keeps the save). `idKey` is the mod's
hidden identity in its details (`ModInfo.idKey`): "<author>/<name>" frozen at its first export (`withFrozenIdKey`),
so a renamed mod keeps its Ids, its players' bananas and switches, and the patcher sees it as an update; a mod not
exported yet has none and its current author and name stand in (`modIdKey`). Undo and redo keep it. Each part the way the tests in game validated: a voxel piece (`VoxelFixMapParts`) as a derived
`addVoxelPiece` (its cell size, materials, Priority, its palette: the one chosen in the material window, else the one
of the map it was captured in, `paletteOf`, so that a piece copied from another world keeps its look; every rain of the
mod painted on it with Bake's seeds; the rains themselves are not copied; its name `Kg<mod hash>_<copy>`), an NPC's one-balloon dialogue as `addTalkingNpc` (with its
`WaitAnim`), and otherwise one `copyObject` per element a copy places (with its Priority and `WaitAnim`), with seed `<copy>/<original Id>`, `moveTo` and the
`Rotate`/`Scale` Create shows (only when they differ from the original's), in an order where an element comes after the
ones its links lead to (`copyOrder`: the patcher accepts a copy whose links hold an object copied before, not a copy
whose Id an earlier copy's link already holds), then one `addPreloadEntries`.

**One map per patch.** `map` names the only map the patch changes, and `scenario` the scenarios 🔠 of it the mod is in:
`"scenario": [3, 1, 2]`, said once for the whole mod, the first being the one the editor opens. The mod's tunnels and the
sublayers placed under it are made in each of them (`BnzonPatch.scenarios`): the modatory mod is in the three of the
Rhinodrome, so a mod can be played from the first visit on. A plain number (`"scenario": 3`) is still read: the mod is
in that one alone. Export always writes the list (`gameLayerScenarios`, editor/viewer/modDocument.ts; the session keeps
the scenarios added to the opened one in `alsoIn`, ticked in Create's Properties, "Present in", or by the AI's
`set_details` `presentIn`). Every
operation that changes a map must name this one (`copyObject` may still read another map, through `fromMap`): a patch
cannot change other stages, even by surprise. The patcher checks it twice: when the file is read, and again before a
map is written.

**Operations.** A map is named by its stage name (`RaceLevelStage` means `StageData/RaceLevelStage.alsarc.zs`).
Objects are found by their `Id`. An operation changes the scenarios the patch lists in `scenario`, or all those of the map
when the patch lists none (a plain number, or a sublayer). One operation can still choose its own, in its optional
`scenarios` field (numbers from 1, or `"all"`); the editor does not write it. A scenario number that the map does not
have stops the patcher. `copyObject` can also say from
which scenario of the source map it copies (`fromScenario`); by default it takes the first scenario that has the
object.

| Operation | What it does |
|---|---|
| `setField` | Changes one value of an object, at a field path such as `Translate.Y`. It first checks that the value is still `expected`: if the game or another patch changed it, the patcher stops instead of writing something wrong. |
| `addObject` | Adds an object written in full in the patch. Its identifiers must not exist yet. |
| `copyObject` | Copies an object of the game (from any map) into a map. See "Copies" below. With `takes` (a list of `idSeed`s of this patch), the objects made before that the copy's links hold (as `{ "$node": … }`) leave the map's list and exist only in that link, as the enemies a watcher of the game holds; one that the links do not hold stops the patcher. With `"saveData": true`, the copy also gets its own case in the save data list, like the original's (a member named murmur3 of its Id or of its Guid, whichever the original has): a peg (`SinkholeGenerator`) keeps "destroyed" in a case named by its Id; without it, the copy is back after a change of stratum (found in game). With `linkedOffsets` (`{ "Links.RecycleTarget.0": { X, Y, Z } }`, needs `moveTo`), a linked object goes at that offset from the copy's new place, before `set` and `turnY` (a turn turns it around the copy). A rail the copy holds in its links (its `Nodes` and `Edges`, such as a water flow's `WaterFlowGraphRail`) is moved and turned with it, and its nodes and edges get new identifiers (each edge's `From` / `To` names its new nodes). With `checkpointName` (`{ "name", "names" }`, as `addBanana`'s), a copied checkpoint gets its name on the map: the message `<its Id>_CheckPoint` (`_CheckPointTmp` for a CheckPointTmp) in `Glossary/LevelMsg/Develop/<map>/Location`, in every language 🔠, its text settings those of a checkpoint of the map; a map whose checkpoints have no names leaves it without one (said in the report). With `railPoints` (`{ "Links.WaterFlowGraphRail.0": [{ X, Y, Z }, ...] }`, needs `moveTo`), the rail's nodes go at those offsets from the copy's new place, in their order, and each straight edge's two control points on its ends (tests/game/realWaterfall.test.ts). |
| `removeObject` | Removes an object. |
| `addVoxelNpcShape` | Adds one body shape of DK Island's voxel NPCs (`shape`: `VoxelBodyDodgeBoy`) to the shapes every other map has, for a copy of DodgeBoy in another map (without it the game crashes). No map: it changes `Pack/Actor/VoxelNpcShapeHolder.pack`, with the entry copied from the island's holder of the player's own game; the others are not changed. Its geometry is added to the preload lists that load the holder without it. Nothing is done when another mod already added it. Needs the game's add-on content (DK Island). See `core/patcher/voxelNpcShapes.ts`. |
| `addTalkingNpc` with `remove` | Field paths taken away from the copy before it is placed, as `copyObject`'s `remove` (such as `Links` or `Links.SwitchSaveAppear`): the game character's links the copy must not keep, such as a story step it would wait for before it appears, or a mission it would show. Absent: it keeps them all. |
| `addTalkingNpc` with `withoutSubActors` | The game character's sub-actors the copy does not make, by archive name: the plain Void's flying pod (`Npc2KongTalkerVoidPod`). The patcher makes an actor of the mod for the copy, as for a banana giver (`core/patcher/npcActorPack.ts`): the game actor's pack, plus its settings and its sub-actor settings (`Component/SubActor/<actor>.al__Actor__SubActorParam.bgyml`) without them. Named `<game actor>Kg<mark>`, the mark made from the patch's idNamespace and the sub-actors left out; its pack is preloaded in each scenario that has the copy. Only sub-actors of the actor's own list, not a parent's. `set` may not change `UnitConfigName` or `ObjectName`. Not tested in the game yet. Absent: it makes them all. |
| `addTalkingNpc` with `silhouette` | **Set aside: the code stays as it is, with nothing in the editor. After a break, some shapes come back wrong (seen in game). `"bodyLook": "rocket"` (test setting) keeps the rocket's material model on the body.** A shape of the author's own for the copy of a voxel NPC: `{ "models": [...] }`, closed STL assets joined together, in metres, +Y up, +Z front, **their origin at the NPC's feet**. They become cells of 0.5 m with the material of the NPC's body, or each model its own colour: `"materials": { "<file>.stl": "VoxelNPC012" }`, a voxel material of the game (`Voxel/VoxelMaterial/`; the NPCs' colours have no white, `Rock217` is a light one), written by name (type `Material`) in the geometry, one cell file per colour; the eyes' and legs' skin takes the first model's colour textures (the body's gave light blue feet; a material model of ours with the colour's textures took all colours away: the game fills those textures itself). The body is drawn as the maps' voxels: the rocket's part settings (type `MapObjDefault`, no `DisplayType`) without a material model, as 1 602 voxel parts of the maps, and without the rocket's own part setting in its pack; drawn as the NPCs' bodies (`ModelCpu`, `VoxelNPCNormal.fmdb`) it showed bare violet crystal without the colours (of five settings compared in game, only this one was right). A scene only draws the materials of its `Voxel/Const/<scene>/MaterialTable.bin` (seen in game): the patcher adds the colours at the end of the table of each scenario that has the character (`extendMaterialTable`, `core/voxel/voxelConst.ts`; the game's names keep their numbers), and the eyes' and legs' skin takes the first model's colour by its number there (unless `materialId` is given). The eyes stay at (0, 3.71, 1.04), or where `"eyesAt": [x, y, z]` puts them (from the feet; held by `EyeCenter`, that far from it: the joint has the character's frame at rest; the anchor is held there too and the body is made around it). In "place" mode the patcher leaves out the shape's cells in the column around the legs (`LEGS_COLUMN_RADIUS` 1.1 m from their middle, up to `LEGS_COLUMN_HEIGHT` 1.3 m; `buildMeshPiece`'s `carve`): the NPC stands on a small collision there, and a body that came down to it pushed it away (seen in game); the shape may come down to 40 cm around and over the legs, and hide them. The patcher makes the whole character with actors of the mod (`core/patcher/npcSilhouette.ts`, on the shared `core/patcher/actorPack.ts`): `<game actor>Kg<mark>` (the NPC without its voxel body: it cannot be seen, it moves and talks), `…Anchor` (a part without a surface, held by the joint of the eyes) and `…Body` (voxels that break and come back, `VoxelRegenerateObj`), plus the geometry `KongradeSilhouette<mark>`, made already turned as the NPC is. The placement takes the class `Npc2Banaroot`, which talks and never turns (written in `UnitConfig.ParameterConfigName`, where the game reads it, and in `ParameterClassName`, as the game's maps do: changing only the second one crashed the game). All are preloaded in each scenario that has the copy. The game's voxel NPCs and the shapes they share do not change. `set` may not name `UnitConfigName`, `ObjectName`, `ParameterClassName` or `UnitConfig.ParameterConfigName`, and the copy keeps `Scale` 1; not with `withoutSubActors`. Only for a voxel NPC whose shape the game has by name (not Random, the arrows or DodgeBoy). Tested in the game: it loads, talks, breaks and comes back. Its eyes and legs are actors of the mod (`<actor>EyeCenter`, `<actor>LegCenter`): the game's, their model copied under that name by `core/formats/bfresEdit.ts`, the skin material `Mt_Replace` naming the body's voxel material textures on `_va0` and `_vn0` (the voxel NPCs' class gives them the body's material when it starts, the carrier's does not, and they were white; the copy also sets `use_replace_texture` and `use_auto_replace_texture` to "0"). `silhouette.follow`: `"place"` (default: anchor and `VoxelRegenerateObj` body, follows the eyes' place without leaning) or `"joint"` (no anchor: the body is a `VoxelPartsModel` actor held by `Spine_<shape>`, made from the cutscene club `DemoActorZainWeapon` with the NPC's model and look, its part built from the geometry and held by `Root`; a part on the carrier itself was not drawn; the eyes' and legs' skin also takes the shader params it shares with the body's model material; the geometry is made around that joint at rest, not turned; it did not come back after breaking). In "place" mode the anchor is held by `EyeCenter`; `"eyes"` (test setting): `"joint"` (default: the carrier holds them by `EyeCenter`) or `"body"` (the body holds the growing trees' eyes, `VoxelNPCEyeCenterNoSync` of class `LiveActor`; the NPCs' own crashed there). `"animations"` (test setting, "place" mode): `"small"` (default) gives the carrier its own animation graph `AS/<actor>.root.asb` (and its events `AnimationEvent/AsNode/<actor>.root.baev`, the game's as they are), the game's `VoxelNpc` graph whose default animations play their "Small" twins, where the eyes' joint leans the least (`core/formats/asb.ts` `redirectAsbAnimations`; the voxel NPCs' code picks that kind for their own class only); `"game"` keeps the game's graph. `"materialId"` (test setting, whole number) is written in the eyes' and legs' skin's `material_id` (0 in the game's model), the number by which the skin takes its colour from the voxel materials (seen in game); no editor interface. |
| `addTalkingNpc` with `scene` | **Works in the game; nothing in the editor asks for it yet.** What a conversation shows once its line is said: `"scene": { "waitFrames": 360, "camera": { "lookAt", "angleH", "angleV", "distance" } }`. The camera goes to the scene, the character's `SwitchEventEndOn` turns on one second later, the dialogue waits `waitFrames` (60 a second), then the camera comes back. The patcher makes the dialogue and its parameter file from the player's game (`core/patcher/sceneDialogue.ts`), an actor of the mod that lists it, and the character's two camera tickets (`Look2`, `TalkDefault`: `core/patcher/cameraTickets.ts`). Only with `talk` "message"; not with `givesBanana`, `withoutSubActors` or `silhouette`. In a sublayer, the camera is placed and turned with it. |
| `addTalkingNpc` with `afterSwitch` | A character with two lines: the first one, and the one it says once its event switch is on (a link such as `SwitchEventChangeSave`, with an event file of two states such as `SimpleLookCameraTalk_Balloon`). The second line is stored as `<Id>_TalkBalloon_SwitchOn` or `<Id>_TalkMessage_SwitchOn`, in the same message file. |
| `addVoxelPiece` | Adds a new voxel piece, placed as terrain. It is made of simple shapes (boxes, cylinders, tubes) that the patcher turns into voxel data on the player's computer, or, for a piece that shapes cannot describe (a sculpted mountain), of the author's own files in the package's `assets/`, or (`derived`) of a game piece read on the player's computer, with shape rains painted on it, or (`model`) of the author's 3D models (STL files in `assets/`) turned into voxels on the player's computer, with the rains painted too. See "Voxel pieces". |
| `addVoxelPiece` with `solids` | A piece made of Write / Erase / Dig solids (core/voxel/solids.ts): `"solids": {"solids": [{"form": "cube"\|"sphere"\|"cylinder"\|"model"\|"cone"\|"pyramid"\|"wedge"\|"ring", "effect": "write"\|"erase"\|"dig", "center", "size", "rotation", "material", "model"?, "sides"?, "rounding"?, "relief"?}], "rotation", "scale", "cellSize", "rainfalls"}` (`sides`: a cylinder's, 3–12, a vertex towards its own +Z; `rounding`: a cube's, cylinder's or ring's round edges, metres; the cone and pyramid stand on their base, the wedge is full height at its -Z and none at its +Z, the ring is flat with a hole `RING_HOLE` of its width, all 2026-12-22; `relief` {`noise` "value"|"perlin"|"worley" (absent: perlin), `strength` m, `size` m, `seed`, `lowerHalf`? true: only on its lower half along its own Y, from none at its middle to all at its bottom, smoothstep, `reliefWeight`}: a relief (any form but a model), the noise (0 to 1) centred on the surface, `2n − 1`: its lower half digs in, its upper half goes out, by up to `strength` each way (outward only made the shape thicker), always 4 layers (`RELIEF_LAYERS`; an old `layers` is ignored) at frequency f·(1 + i) and half weight each, core/voxel/solidNoise.ts, read by `readSolidRelief`; the same numbers in Bake and the patcher), the solids in the piece's own frame (size in metres along their own axes, turn Z·Y·X, a cylinder upright along its own Y). A "model" solid has `"model": [{"file", "material"}]` (its elements' STL files in the package, as a `model` piece's) and its `size` is its stretch (1: the model's own size); the model must be closed. A Write model keeps its elements' materials; an Erase or Dig model cuts with all of them. The Write solids of a material are joined; every Erase solid takes matter away from all of them, a Dig solid only from its own `material`. The grid holds the Write solids only; at least one is needed. Placed like a `model` piece (`rotation` and `scale`, `rotationY` 0), painted with the rains. Made by Create's Write / Erase / Dig blocks: one piece per Write block, with the cuts whose boxes overlap it. Not tested in the game yet. |
| `bakeVoxelShapes` | Bakes simple shapes (boxes, cylinders) into the precomputed terrain of the map's scenes (`Voxel/Const/<scene>/<field Id>/`, `core/voxel/constWriter.ts`), on the player's computer: the shapes become part of the terrain the game loads, joined to it (a cell changes only where a shape is denser; its edges are measured again). Shapes are in the map's frame; a material is a name of the scene's `MaterialTable` (for example `BaseRock026`), not a preset slot. A scene shared by several scenarios is baked once; parts outside the fields are left out; turned fields are refused. Not yet proven in game. |
| `setDataValue` | Changes or adds one value in a data file 🔠 (a BYML file, or a BYML member of a SARC archive). It checks `expected` first, or, with `"isNew": true`, that the value does not exist yet. |
| `appendDataEntry` | Adds at the end of a list of a data file a copy of the one entry that matches `copyWhere`, with the changes of `set`. |
| `addBanana` | Adds a collectable banana: a copy of a banana at a new place (of the map, or of another map with `fromMap`; `linkIdSeeds` as `copyObject`), its line in the banana list 🔠 (at the end of the section of `floor`, which must exist; its `Stage` is the map and its `Mstxt` the map's group `Glossary/LevelMsg/Develop/<map>/Bananamond`, as the game does for bananas of sub-maps), and its name in every language (message files 🔠 and text attributes 🔠 of that group; the model message is a banana name of the group). The patch holds `name`, and optionally `names` by language code (`{"EUfr": "…"}`; the other languages say `name`). In a sublayer, `floor` is refused: the patcher gives the sublayer's floor (1101…). |
| `addBanana` + `"saveData": true` | Also declares the banana's cases in the game's save data list (see "Save data"), so the game remembers it as collected and counts it in the collection. Without them it can be collected, but it is not remembered. |
| `addTalkingNpc` | Adds a talking character: a copy of a character whose balloon line is the message `<Id>_TalkBalloon`, at a new place, with its own line in every language. Its optional `lines` (and `afterSwitch.lines`) give the line in some languages by code (`{"EUfr": "…", "JPja": "…"}`, each checked as `line`); the other languages say `line`. Balloon lines are cut by hand with `\n` (at most 3 lines of 37 characters, the longest in the game): the game does not cut them. |
| `copySwitch` | Copies a switch of the game (stored in an object's links) with new identifiers, so that objects of the patch can share it through `{ "$node": "<idSeed>" }`. With `"saveData": true`, a saved switch (`StageSwitchSave`) also gets its case in the save data list: without it, the game forgets the switch when the player leaves the layer (found in game). With `"saveKept": true` too, its case is kept at a change of stratum (its `ResetTypeValue` 1, as a banana's "in the collection" case, instead of the game's 33 for saved switches): Kongrade Editor's scripts and saved switches use it. With `"savedAs": { "bananaCollected": "<banana idSeed>" }`, the switch has no case of its own: it uses the banana's "in the collection" case, so it is on exactly when that banana is in the collection. |
| `addPreloadEntries` | Adds game files to a map's preload lists (for objects the map did not use before, such as a copied cannon). Each path must be a file of the game or of the patch. |

**Copies** (`copyObject`). Reusing an object of the game is the way to add objects whose many settings only the game
knows (a floor intro, a barrel cannon): the patch says which object to copy and what to change, and the copy is made
from the player's own files, so the patch holds no game content. In this order:
1. `remove` takes fields out of the copy, for example a link that means nothing in the new map;
2. the copy and every object in its `Links` get new identifiers (see below), and their `PlacementFileName` becomes the
   target map. In a copy from **another** map, a linked object that an earlier copy of the same patch already copied
   (same source map, same `Id`) is not copied again: the link points to that earlier copy. So objects copied together
   stay connected, like an intro and the area that turns its switch on;
   A copy whose model has a `GuidUInt64` gets one of its own too, made from its seed (as do voxel pieces and copied
   switches): every map piece (FixMapParts, BreakMapParts, BlowBreakMapParts, CoverMapParts) has its own, which is the
   key of its body in the scenario's baked collision (`Phive/StaticCompoundBody/<map>Scenario0N…bphsc`); copies that
   kept their model's had no collision in the game (2026-12-04, test 30);
3. `moveTo` puts the copy at a new place, and its linked objects move by the same offset;
4. `set` changes fields; paths can go into links (`Links.CannonBarrelSwitch_CannonBarrel.0.IsUseCameraShoot`).

The copied objects' **camera tickets** 🔠 come with them (`core/patcher/cameraTickets.ts`): the game stops when it
needs the camera of an object that has none (a copied cannon crashed the game while modding). A copied ticket gets the
copy's identifier, and its positions (values of type `MultVec`) move by the same offset as its object.

**Shared objects** (`{ "$node": "<idSeed>" }`). The game stores a switch inside the links of every object that uses
it. A value `{ "$node": "<idSeed>" }` in a patch stands for an object that an earlier operation of the patch created
(a copy, one of its linked objects, or a switch from `copySwitch`); other keys next to `"$node"` change fields of this
use only, for example `"LinkType": "Read"` for the object that reads the switch (the game's copies of one switch differ
only by `LinkType`, `LinkLabel` and `PlacementDepth`). Voxel pieces take a `set` too, so a piece can appear with a
switch (`Links.SwitchSaveAppear`).

**Data files** (`core/patcher/dataFiles.ts`). Before changing a data file, the patcher rewrites the original and compares:
an archive must come back with the same bytes (this also finds its data alignment), a document with the same bytes or
at least the same content. Otherwise the file is not touched. Maps, preload lists and the size table cannot be named as
data files: the patcher writes them itself. Paths in a patch are checked: no `..`, nothing absolute.

**Typed values** (`taggedValue.ts`). The game reads a value with the wrong number type as garbage, so every number in a
patch says its type: `{ "$f32": -97.8 }`, `{ "$i32": 3 }`, `{ "$bool": true }`… A number without a type is refused,
with an example of the right form. Values that JSON cannot hold exactly (NaN, odd booleans) keep their bytes with
`$raw`. A hash whose only key looks like a tag is wrapped in `$hash`, so it is never mistaken for a number.

**New identifiers** (`core/identity/uuid5.ts`). New objects get name-based identifiers (UUID version 5): the namespace
comes from the patch's `idNamespace`, the name from the operation's `idSeed` (and `<seed>/<link name><position>` for
linked objects, unless `linkIdSeeds` gives another seed for a link path). An object linked at several places of one
copy is one object, as in the game: the game's Cranky links his switch twice (his banana turns it on, "Write"; his
dialogue reads it, "Read"), with the same `Id` and `Guid`. The copy gives it the seed of the first place met (links
in the order of the file, depth first) everywhere, so its identifiers stay the same at every place (each place keeps how
it links), and its camera ticket is copied once (2026-12-15; before, each place got its own identifiers, so the copy
had two switches). The same patch always gives the same files. The rule is the one of the first prototype: a test
checks one of its identifiers.

**Versions** (`compatibility.ts`, `core/game/installedVersions.ts`). The patcher reads the installed recomp and game
versions from the recomp's record `dkb-install.json` in the install folder, and compares them with the patch's. A
difference, or a version the record does not give, is a **warning**, not a refusal: patches often still work. If the
patch then fails, the error message ends with the difference, so the user can understand why a downloaded creation
does not work with their versions. Kongrade Patcher says it, in colour, when a mod is imported.

**Safety.** Nothing is written to disk by the patcher itself. Operations never change the values they read: they
build new values and share the parts that did not change.

**What the patcher also writes** (`applyPatch.ts`, `core/patcher/resourceSizes.ts`). Besides the maps, it writes the
files of new pieces, adds lines to the maps' preload lists 🔠 (one list per scenario: `SystemData/PreLoadList/<map>_<n>`),
and writes a resource size table with enough room for every changed or new file. The rules for the room come from
crashes met while modding:
- a changed game file keeps the margin its entry had over its original size (rounded up to 32 bytes), and never gets
  less than its original entry;
- a new file copies the margin of a game file of the same kind;
- every member of an actor pack 🔠 has its own entry: a new member gets the margin of a game member of the same kind,
  plus 256 bytes;
- a text attribute file needs its size + 807 + 144 per label, plus 256 bytes (a rule fitted on the 657 files of the
  game, at most 15 bytes off).

It also raises the **number of resources a map can hold** (`core/patcher/resourceCapacity.ts`), by as many as the lines
added to its preload list: `SceneResourceMainCapacityNum`, one row per map in `RSDB/HeapSize.Product.<n>.rstbl.byml` (1,800
for most maps). Past that number, the game loads a file without registering it: the map works the first time, then the game
crashes when a save is loaded again after a return to the title screen.

**Several mods at once** (`core/bnzon/applyPatches.ts`, for Kongrade Patcher). The game has one preload list per map
scenario and one resource size table, so the mods are applied together, in the chain's order: each one reads the
game as the mods before it left it (their files, uncompressed, over the user's game files). A preload list then keeps
the lines of every mod, the size table the room every mod gave, a map the changes of all. A mod that fails is named
with its place in the chain; when it would apply alone on the game, the message says it conflicts with the mods before
it (same value changed, same identifier or same file added). A mod may not write a file that an earlier mod added.

**Command lines.**
- `node core/cli/createPackageCommand.ts <patch.bnzon> <creation.bnzmap> [assets folder]` packs a patch (it is checked
  first) and the files of the assets folder.
- `node core/cli/applyPatchCommand.ts <creation.bnzmap | patch.bnzon> <output folder>` writes the changed files at their
  game paths. It does not write into the recomp's `mods` folder: the recomp stops the game if a file there changes
  while it runs.

## The editor driven by an AI (`editor/ai/`)

The user (2026-12-17 and 2026-12-18): a beginner makes their first map in the editor, helped by their own AI app, linked
to the editor; "the AI can do only what the editor already lets a person do, no super power", and "the AI and the person must be able to take turns; to be kept up to date with every new feature". So each tool is one action of the window, through
the same functions, with the same refusals, and **a new action of the window comes with its tool in the same change**
(in `editor/viewer/aiCommands.ts` if it changes the mod, in both `runAiCommand` and `editorCommands.ts`, and in the
server's list; `tests/viewer/aiEditor.test.ts` fails when the window and the server do not offer the same tools).
**The one exception is the risky mode** ("only the person decides to go risky"):
no tool turns it on or off (the same test fails if a tool names it); the AI reads it in `status` and, while the user has
it on, may use its cards.

**Two ways, the same tools.** When the editor is open, its main process listens on a local channel
(`editor/viewer/aiLinkPath.ts`: a named pipe on Windows, a socket file elsewhere; main.ts `startAiLink`; one JSON message
per line, `editor/viewer/aiLinkTypes.ts`); the server sends each tool call there, the window runs it
(viewer.ts `runAiCommand`): its change is a step of the window's history (Undo takes it back), shows at once, and the
status bar says it as for the user's own; a dialog the action opens (Open, Save the first time, Export) is the user's to
answer. When no editor is open, the server works on a session file (`editorCommands.ts`, below), which the user opens
afterwards. `status` says which (`"mode": "window"` or `"file"`). The window also offers the game's NPCs it has read.

The actions on a mod (`editor/viewer/aiCommands.ts`: `withCardPlaced`, `withElementChanged`, `withElementsRemoved`,
`withDetailsChanged`, `documentView`, `cardList`, `blockerText`) are shared by both; a rule the window has is written
once, where both use it:
- placing a card: `editor/viewer/assetPlacing.ts` `placedCard` (the window's `placeAsset` calls it too), with the cards
  (`BUILT_IN_CARDS`, `SOLID_CARDS`, `modelCardsOf`, `cardName`; editor/renderer/cataloguePanel.ts gives them their line
  and icon); the risky cards only in the risky mode;
- moving, turning, stretching and deleting: `allowedChanges` (editorCommands.ts), as the window's `updateCopyTools` and
  `deleteCopies` (a tunnel or return cannon is turned around the vertical only and never stretched, a floor box never
  turned, the intro camera never stretched, a floor box or the intro camera never deleted); a RecycleVoxel pair is not
  moved yet (the window moves its two boxes one by one);
- every change kept to a millimetre, the mod's identity kept, recorded for Undo and Redo, as `setModDocument`; saved with
  only the assets its copies place, as `sessionNow`; the export frozen in identity, as Export.

The workspace is the user's (`userWorkspace`): the install folder and the Parameters (risky mode, history steps) from
`local-settings.json`, the catalogue from the editor's app folder (`%APPDATA%/kongrade-editor/asset-catalogue.json`, or
`BNZ_VIEWER_CATALOGUE_FILE`). The AI works on a session file (.bnzsession), which the user opens in the editor to see
the mod (not open there at the same time: the last one to save wins). A file that exists is never written over, except
the open session's own (save). Export's "Test install" is offered (`test_install`, the window's worker
`editor/installTestWorker.ts`, nothing written to the game); "Test in game" is not: it writes the game's mods folder,
which only the user does.

**The work expected from the AI** (`editor/ai/qualityGuide.ts`): by default a finished map, not a
trial of the tools. `QUALITY_SHORT` opens the server's instructions; `QUALITY_GUIDE` (sizes, plan, a large map of natural land
shaped by the blocks' noises, grass by material rains, the game's own 3D models for the details and never voxel blocks
only, things to do, hidden things, the return cannon exactly under the arrival tunnel, bananas, characters, texts, mood) comes with the
answers of `new_mod` and `open_mod` (`expected`), as an AI app may cut long instructions; `workReview` is what can be
measured (a text missing in some of the 17 languages, a return cannon more than 2 m from the arrival tunnel's vertical axis,
bare cubes), given by
`check` (`review`). They are directives: they refuse nothing, and the user's own words come first.

**View's maps** (core/game/gameWorlds.ts `readGameMaps`, 2026-12-22): the worlds (`readGameWorlds`), then the maps the
layers' sheets name (LevelInfo: `ChallengeCourseList`, `TutorialStage` and `TrialStage`, `BattleStageList` with the two
rushes, `BonusStage` with `BonusStageIslandList`, `IntervalInfo`), each with its kind (`MAP_KINDS`) and its layers: 166
maps. Never guessed from a name; a map no sheet names (credits, technical rooms) is not offered.

**The AI in View** (`editor/viewer/aiCapture.ts`: the AI may capture elements itself). `list_maps` (one `kind` at a time),
`open_map` (View's Load; the user's environment and camera stay, the map loads behind Create as a session's does, and is
framed when View is shown; refused while the mod open in View has changes not saved), `list_map_elements` (View's list:
30 elements at most one by one, else counted by unit), `show_pictures` (cards or elements of the open map, 12 at most, as
MCP images, an element's with its size in metres; models and pieces in the game's textures whatever the view shows,
`texturedPartsOf`) and `capture_elements` (the right-click Capture, `captureNow`; several ids make one group; captured
alone, it says how many linked elements were left out; a character of the game is refused, as in the window:
`isUncapturedNpc`, all but Banaroot). They need the open window, which reads and draws the maps; without
it only the catalogue's pictures are given. Removing or filing a card is left to the user. For checks,
`BNZ_VIEWER_AI_LINK=<name>` links a second editor and its own server, apart from the user's.

**The AI looks and goes** (`editor/viewer/aiLook.ts`). `look_at`: 1 to 4 pictures (960 x 540, WebP) of elements, a group or a point of the mod, from the sides,
the height and the distance asked; drawn by the view's own renderer as a camera's picture is (`cameraPicture.ts`
`pictureFrom`), so with the map around and the current mode's look, without the user's view moving (`moveView` takes it
there too, as a double-click in the Element list). In Create only. `go_to`: the environment menu, the mode buttons and
Render (`setEnvironment`, `setMode`, `setGameRenderShown`). `bake_preview`: the Bake button, or "Bake block" on the ids given
(`bakeForAi`); the scene mode, and so its pictures, shows the blocks only once baked. All three need the open window.

**The MCP server** (`editor/ai/mcpServer.ts`) starts in two ways (installed: `Kongrade Editor.exe` with `ELECTRON_RUN_AS_NODE=1` on
`resources/app.asar/build/editor/ai/mcpServer.js`). From the project, with Node (no build needed: Node
runs the TypeScript): `node "<project>/editor/ai/mcpServer.ts"`. Or with the editor's own program, so the user needs no
Node.js and the installer brings it: the editor's Electron run as Node (environment `ELECTRON_RUN_AS_NODE=1`) on the
built server, `"<project>/node_modules/electron/dist/electron.exe" "<project>/build/editor/ai/mcpServer.js"` (built by
`npm run build`, `tsconfig.app.json` includes `editor/ai/`). Not a `--mcp` start of the editor's window process: on
Windows that process writes a blank line on its output at start (an AI client reads it as a broken message), starts
Chromium for nothing and does not take its standard input. Started on its own, the server finds the project's folder
(the first one up with `package.json`: its `local-settings.json`, the user's own settings), and ends when the AI client
closes its input, even while linked to the open window; `runMcpServer(root, ended)` is its start. A release that turns
Electron's fuses must keep `RunAsNode` on. An AI app's settings (its `mcpServers` entry):
`{"command": "<electron.exe>", "args": ["<project>/build/editor/ai/mcpServer.js"], "env": {"ELECTRON_RUN_AS_NODE": "1"}}`.
**The AI link in one click** (the Parameters' "AI assistant", `editor/ai/aiAppLinks.ts`, its types
`editor/viewer/aiAppTypes.ts`; main.ts `viewer:aiApps`, `viewer:linkAiApp`, `viewer:copyAiSettings`): only the apps of
`AI_APPS`, tested on a real computer (Claude desktop, Claude Code). Claude desktop: one entry, `kongrade-editor`, in its
`claude_desktop_config.json` (`mcpServers`), the file found the most recently changed among `%LOCALAPPDATA%\Claude-Data\*`,
the Store install's `Packages\Claude_*\LocalCache\Roaming\Claude` and `%APPDATA%\Claude`; a copy kept first
(`.kongrade-backup`), written through a temporary file; a file that cannot be read is never written. Claude Code: its
own command (on the PATH, `~/.local/bin`, or the newest one Claude desktop brings), `claude mcp remove` then `claude mcp
add --scope user`; its `.claude.json` is only read. "Linked" means linked to this very copy (the same program, the same
server file); an entry that starts another copy (a former folder, an earlier install) shows "Linked to another copy", and
Link puts this one in its place. The window never names a file or a command. Any other AI app: the
settings to copy (the clipboard, from the main process). Tests: `tests/ai/aiAppLinks.test.ts`.
The protocol: JSON-RPC 2.0,
one message per line on the standard input and output, written by hand (no package); `initialize`, `ping`,
`tools/list`, `tools/call`; a refusal of the editor comes back as a tool result with `isError`, which the AI reads. Its
tools: `status`, `new_mod`, `open_mod`, `describe_mod`, `list_catalogue`, `add_element`, `transform_element`,
`remove_elements`, `look_at`, `go_to`, `bake_preview`, `set_block` (a Write / Erase / Dig block's form, effect, sides, rounding, relief and its steps
`RELIEF_STRENGTHS` / `RELIEF_SIZES`, cell size, a Dig block's material among the Write blocks'), `set_world_mood` (fog, decor, glow, confetti, preset, noMist), `set_barrel` (landing, what it shoots to, arc height, fast, straight, slow, alone, whether it shoots by itself), `set_water` (a Water
block's type and look), `set_region` (a region's name, colour, description and To do list: tasks ticked, unticked,
taken away and added, numbered from 0 in the list before the change), `list_region_elements` (a region's Inside list),
`set_rain` (a custom rain's shape, sliders by their steps `CUSTOM_RAIN_STEPS`, seed,
behaviour, dig depth for a digging rain only, the slot it falls on among the "Falls on" list, priority), `set_script`,
`set_npc_texts`, `set_banana_name`, `set_checkpoint_name`, `export_texts` and `import_texts` (below), `list_materials`
and `set_material` (below), `pin_element`, `rename` (an element or a group: `withElementRenamed`), `add_to_group`
(`withElementsAdded`), `group_elements`, `ungroup`, `bake_together` and `bake_apart` ("Bake together", below), `add_to_catalogue` ("My builds", below), `copy_elements`, `paste` (in the window, the user's own clipboard: either can paste what
the other copied), `set_details`, `undo`, `redo`, `save`, `check`, `test_install`, `export_bnzmap`. `describe_mod` shows
each element's pin, block settings, World mood, Water, custom rain, script, NPC dialogue (with the Types it may take) and game banana's or checkpoint's name, the mod's imported models, and its regions (`regions`: id, name, colour, description, tasks, box). For Claude Code:
`claude mcp add kongrade-editor -- node "<project>/editor/ai/mcpServer.ts"`.
**Bake together** (bake together the blocks of one material): Write blocks of one
material, one palette and one cell size make one `addVoxelPiece` with several "write" solids, in place of one piece per
block. No seam, a far lighter mod than an imported model (a bow of 13 blocks: 0.8 KB in the .bnzmap; its light 3D model:
13.7 KB), one object in the game, one target for the scripts. The blocks are a group whose copies are all marked
`baked`. `editor/viewer/bakedGroups.ts` reads these groups: the first block, in the document's order, stands for the
piece (`"<its id>/solid"` is its seed, for the scripts and switches too). `editor/viewer/bakeTogether.ts` makes them
(`withBakedTogether`, `withBakedApart`), says why it cannot (`bakeProblem`, `bakeProblemText`: the menu's tooltip and the
AI's error) and keeps them whole after every change (`withBakedKept`, in the window's `setModDocument` and the AI's
`edit`): material, palette, cell size, priority, switches and "Not affected by rain" are the piece's, so a change on one block goes to all; a
block that no longer writes ends the bake; scripts name the first block, or the next one when it is deleted.
`terrainPreview.ts` `writeBlockPieces` gives the export and Create's Bake the same pieces.
**Not affected by rain** (snow on the island, none on the gifts nor their bows): a checkbox of a Write
block, a copied voxel piece and an imported model (`ModPlacement.notAffectedByRain`, true or absent; `withNotAffectedByRain`).
The export and Create's Bake give such a piece an empty list of rains (`terrainPreview.ts` `rainsOn`), which the patcher has
always taken: a mod that uses it installs with an older patcher too. The other pieces keep theirs, as each piece is painted
on its own. AI tool: `set_not_affected_by_rain` (`withRainChoice`); `describe_mod` shows it on the element.
**My builds** (`editor/viewer/myBuilds.ts`): Create's right click on a whole group, "Add to catalogue", keeps it to be placed again in any mod.
A `Build` holds the group's placements as they are, with the mod's assets, imported models and switches they use
(`buildOfGroup`; the sublayer's own blocks and the tunnels are left out; null under two elements). `withBuildPlaced` puts a
copy at a point, as Paste does (`pasteAnchor`, `withPastedPlacements`): new ids, a group of the build's name ("Gift bow 2"
when it is taken), still baked. What an element says of another (a script's targets, the Script blocks it waits for, its
camera, a scene's camera: `withEachScriptTarget`) is translated to the new ids when both are in the build, emptied when the
other was left out. A model the mod has already is used again; each copy has switches of its own. A `Build` is a
`PlacingCard` (`isBuildCard`), so a click, a drop and `add_element` place it through `placedCard` / `withCardPlaced`.
Its picture (`buildPicture` in `viewer.ts`) shows the group as the game would: the Write blocks and copied pieces baked as
Bake does, the other copies as Create draws them, what the game does not draw left out. The builds are in a file of their
own, `my-builds.json` beside the catalogue's (`editor/buildsStore.ts`; `viewer:builds`, `viewer:saveBuilds`): each build is
read with the session's own checks (`readBuilds`), one that cannot be read is left out, and a file with such a build is
copied beside (`.unread`) before it is written over. AI: `add_to_catalogue` (window only, it draws the picture);
`list_catalogue`, `show_pictures` and `add_element` know the builds with or without the window. Removing one is the user's.
**Materials** (`editor/viewer/aiMaterials.ts`: the same sheet for the person and the AI): `list_materials` gives the material window's lists, the palettes (the
mod's scene's first) or a palette's slots, each with the window's sheet in words (`describeMaterial`, its colour
measured on its texture); `set_material` is the window's Choose, where the window offers it: a Write block (not a
model's; an Erase block has none, a Dig block's is `set_block`'s), a custom rain, a slot of a copied voxel piece (`pieceSlot`; its palette with
it, as `withPlacementMaterialChoice`) and an element of an imported model (`element`). Past `PALETTE_LIMIT` palettes
the answer warns, as the window does (`scenePaletteCount`, shared with the window). Without the window, the game is
read through a `ViewerSession` made when first needed, and a piece's slots come from its description alone
(`pieceSlotNames`, the names its meshed parts take).
**Scripts** (`editor/viewer/aiScripts.ts`): `set_script` is a Script block's Properties in Create: memory, colour, form
(steps or rules), the start and the steps, the rules (each list given whole; a rule without an id gets `newRuleId`'s).
Each event or action names what the window's menu for its kind offers (`scriptChoicesOf`, shared with the window's
`scriptChoices`), or "" while none is chosen. A script made in the Script environment (lanes) offers only its memory and
colour, as its Properties do; its lanes wait for the Script environment's own tools.
**NPC texts** (`editor/viewer/aiDialogue.ts`): `set_npc_texts` is the Dialogue tab: Clear all, the Type among those
the tab offers (`dialogueOffer`, shared with the window's `ownDialogueOffered`), then in one language the lines and a
banana giver's banana name, each refused past the language's shape (`lineShape`, `BANANA_NAME_SHAPE`), saved as the
tab saves them (a balloon's two lines, a conversation's pages). A copy without its dialogue yet starts from the game's
lines (`newDialogue`, as the tab does when it opens). The game's Japanese texts are never shown to the AI: describe_mod
says only that the language is filled. When a line is said is a Script's `nextLine` (`set_script`), as in the tab. The cards include the game's characters
of the "NPCs" category, as the catalogue shows them once opened: in the window, `list_catalogue` and `add_element`
read them first (`readGameNpcs`); without it, those the editor keeps (`game-npcs.json`), else read from the game.
`set_banana_name` and `set_checkpoint_name` are the Name tab of a game banana and of a game checkpoint
(`nameKindOfAsset`, shared with the window's `nameKindOfPlacement`): Clear all, then its name in one language, one line
held to its kind's length; a copy without its name yet starts from the game's names (`newGameName`). `export_texts` and `import_texts` are the tab's Export texts and Import texts
(`elementTexts`, `withTextsFileImported` in `editor/viewer/modTexts.ts`, shared with the window), one element at a time
(`id`): its file of texts, never the whole mod's, given as text to the AI and back, its Japanese left empty for the AI (`textsFileForAi`), so the AI translates in it and
the import fills the fields. A tunnel's Properties are `transform_element`'s: its place and direction (its radius is
the game's, shown only).
Not offered yet (the window has them): a World mood's mood and its settings by hand, a game piece's cell size, ungrouping a copy of a group asset, the Import environment, capturing from a map, a new game layer, a picture
of the view, the Script environment's lanes. Tests: `tests/viewer/aiEditor.test.ts`, `tests/viewer/aiMaterials.test.ts`, `tests/viewer/aiDialogue.test.ts`, `tests/game/realAiMaterials.test.ts`.

## Texts (`core/formats/msbt.ts`)

The game's texts are MSBT message files 🔠, one per text group, in one archive per language
(`Mals/<language>.Product.<n>.sarc.zs`; the patcher uses the newest one of each language). A message has a label
(for a banana: `<banana Id>_Bananamond`; for a balloon line: `<character Id>_TalkBalloon`), an attribute record and its
text in UTF-16, where tags (colours, pauses...) start with 0x0E or 0x0F. The reader keeps every section it does not need
byte for byte, and all 583 French message files of the game are written back with the same bytes, also when their
labels and messages are rebuilt (as an added message does).

An added message gets the same text in every language (a label missing in the player's language could show anything
or stop the game), the attribute record of a model message of the same kind, and an entry in the text attribute file
of its group (`Event/MalsAttributesExporterParam/<group>.ss__MalsAttributesExporterParam.bgyml`). That file needs more
room in the resource size table for each label (see the rules above): without it, the game crashed while modding.

Texts are shown and typed with their codes as marks (`[[g.t]]`, `[[g.t:<hex>]]`); `msbtTextUnits` turns the marks back into
the 0x0E codes when a message is written, and refuses any code that is not the game's (see "Security").

**Texts in the editor.** `editor/viewer/gameTexts.ts` holds what every text in 17 languages shares: the languages and
their names, lengths without codes, filling empty languages, and the texts file of Export texts / Import texts
(`BNZ TEXTS`, one file per element: `==== NPC <id> ====`, `==== BANANA <id> ====` or `==== CHECKPOINT <id> ====`, `---- <key> ----` per text,
`>> <language>` per language, with its allowed shape). `npcDialogue.ts` (balloons, 3 lines of 37) and `gameName.ts` build on it: a name the game
shows for something, one line, by `GameNameKind` (`gameNameKinds.ts`): a banana's (`bananaName.ts`, the banana
collection) and a checkpoint's (`checkpointName.ts`, the map), each with its units, its message file, its keys and the
longest game name of each language. The tab of a selected NPC is "Dialogue", of a banana or a checkpoint "Name"; the
names are read from the game when it is placed (`viewer:gameNameTexts`). Export: `addBanana`'s `name` / `names`, or
`copyObject`'s `checkpointName`. The name shows on hitting the checkpoint and on the game's map (seen in game).

**A RecycleVoxel pair** is a `copyObject` of a pair of the game (`RECYCLE_VOXEL_MODEL`: the first of Branch, scenario 1), box A where Create shows it, box B (its link `Links.RecycleTarget.0`) at its offset from A (`linkedOffsets`), each with its `Rotate`, both with box A's `Scale` (B's by `set` paths into the link), and its actor's two preload lines. The two boxes of a pair share one size, as in the game's 113 pairs: `recycleBox` gives B the placement's own `scale` (a `target.scale` kept by an older file is not read), `withRecycleBoxChanged` resizes both when either is resized, and Create redraws both; tested against the game (tests/game/realRecycleVoxel.test.ts), not in game. **A banana** is an element of one of the four units of the collection (`BANANA_UNITS`, bananaName.ts: Bananamond, BananamondBoss, BananamondSub, BananamondSubHang); scenery bananas (BananamondDummy…) and chips are plain copies. **A banana in a sublayer** is exported as `addBanana` (`fromMap`: the asset's map, its names, `saveData: true`); in a
game layer it stays a `copyObject`. A placed sublayer's patch puts the operations the patcher makes (floor line first)
before the mod's own, so the floor's section exists before the mod's bananas.

## Save data (`core/patcher/saveData.ts`, `core/identity/murmur3.ts`)

Everything the game saves is declared in advance in `GameData/GameDataList.Product.<n>.byml`, by type (Bool, Int,
Struct...), each entry by the murmur3 hash (32-bit, seed 0) of its name. `progress.sav` holds one pair (hash, value) of
8 bytes per saved entry. Each banana has one member, named by murmur3 of its Guid, in one structure; the member leads to
a small structure of 5 cases. A new banana gets copies of the model banana's entries with new hashes, and the sizes in
`MetaData` grow by rules that fit both versions of the game's list: `AllDataSaveOffset` and `AllDataSaveSize` + 8 per
new plain entry, `SaveDataOffsetPos[i]` and `SaveDataSize[i]` + 8 per new entry saved in file `i`. Each banana adds
24 bytes to `progress.sav`.

Saved switches work the same way: one member per switch, named by murmur3 of its Guid, in another structure, whose
value is directly one saved case. `addSaveEntriesLike` copies the model object's entries in both shapes.

Tested in game: a banana added this way is counted in the collection (777 → 778), and saves made without the
creation load with it (the game rewrites them in the new layout). A save made at a checkpoint of a creation loads without
it too: DK falls from the arrival tunnel of the game's stratum (2026-12-23).

## An NPC that gives a banana (`core/patcher/bananaDialogue.ts`, `core/patcher/bananaParameterFile.ts`, `core/patcher/npcActorPack.ts`)

A mod never carries a dialogue of the game. To make an NPC give a banana, the patcher makes its dialogue on the
player's computer, from a conversation of the player's own game (`SimpleLookCameraTalk_LookCameraTalk`): it keeps its
opening (the NPC turns to DK, the camera frames them) and its closing (the camera comes back), and puts the banana part
between them, in the order of the game's own banana giver (Cranky):

1. the NPC says its offer line (message `<Id>_TalkMessage`);
2. it asks the game whether it still has a banana to give (query `IsGetNpcBananamond`);
   - 0, already given: the NPC says `<Id>_Third`, then the closing;
   - 1: the NPC says `<Id>_TalkMessage_SwitchOn`, makes its "Give" gesture and ends the camera; then, at the same time,
     its "GiveEnd" gesture, the banana given (`NpcGiveBananamond`), a wait of 15 frames and DK's "TalkBanana" gesture.

`makeBananaDialogue` works on typed flowcharts 🔠 (core/formats/bfevfl.ts); `makeBananaDialogueFile` reads the base from
the game and gives the file. The base's events keep their indexes: its own question stays in the file, never reached.
If the game's conversation is not the one the recipe knows (an event missing or of another kind), the recipe refuses it
with a message that names the event.

**Why a fixed recipe.** The author of a mod chooses the three lines, not the events: this dialogue is the one tested in
the game, and a free dialogue could leave the player stuck in a conversation. Other recipes can be added the same way.

**Measured.** Made from the game's conversation, the file is the same, byte for byte, as the dialogue tested in the
game on a copy of Cranky and on a copy of a zebra (both gave their banana, counted in the collection).

**Its parameter file.** An NPC's placement names a parameter file (`EventFileParamPath`), which names its dialogue
(`EvfcPath`) and holds its settings. `makeBananaParameterFile` copies the parameter file of the game's Cranky
(`SimpleTalkGetBanana_Balloon`, read from `Pack/EvfcParam.pack` of the player's game) and changes only the dialogue it
names. Its banana settings (`IsExistGetBananamond`, `IsUseBananamondEvent`) must be on in the model: otherwise the
recipe refuses it. Made from the game's model, the file is the same, byte for byte, as the one tested in the game.

**Its actor.** The game reads the settings of a parameter file only when the file is in the `EvfcParams` list of the
NPC's actor; without it, the dialogue plays, but the query always answers 0 (found in the game). Changing a game
actor's list would change every NPC of that kind, so `makeNpcActorFiles` makes an actor of the mod from a game NPC's
actor pack 🔠, under a name of its own:

- every member of the game pack is kept;
- new EventFlow settings: the game actor's, found through its "Event" component (its own or its parent's; several
  actors share the same ones, such as the monkeys), with the parameter file added at the end of the list. Settings
  without a list of their own (the zebra's) use their parent's: the copy gets a list of its own, the parent's names
  then ours;
- new actor settings: the game actor's, its "Event" component naming the new EventFlow settings. The other components
  stay as they are: the game's own actors often name only a few components and take the others from their parent;
- the parameter file, as the game's packs hold a copy of each file of their list.

It also gives the size templates of the new pack and members, and the preload line of the pack. The NPC's placement
names the new actor (`UnitConfigName`, `ObjectName`) and keeps the class of the game actor (`ParameterClassName`).
An actor that does not talk (no "Event" component), a name the game already uses, or a file the list already has is
refused. Made from the game's Cranky and zebra, the packs are the same, byte for byte, as the ones tested in the game,
and so are the rooms the size table gives them. 81 of the game's 85 NPC actors (`Npc2…`) can be copied; the 4
others do not talk.

**Its banana**: "addBanana" with "givenBy" (the idSeed of a character added earlier in the patch, by "addTalkingNpc"
or a copy of a game banana giver by "copyObject"). The banana is made and registered as any other (list line, name,
save cases), then moved from the map's list into the character's "BananamondSub" link, in every scenario that has them
(both must be in the same scenarios). The game's maps hold 183 bananas this way, one per holder, never also in a list,
all linked the same way (`LinkType` "Normal", one `LinkLabel` for the whole game; read 2026-12-15). A character that
already holds a banana (a copy of Cranky) has it replaced: the new banana keeps how it was linked and its links (its
switch), as tested in the game; replayed on that test's patch, the patcher gives the same map,
except the actor and its fields, changed by hand (one switch for the banana and the dialogue: see "New identifiers").
A character that holds none gets the link, linked as a
banana giver of the map, or else of the rhinodrome (`BANANA_LINK_REFERENCE_MAP`), holds its banana; tested in the
game in a test. Objects of the patch that link to the character afterwards (`$node`) see it holding its
banana.

**Its lines** are those of "addTalkingNpc" with talk "message": "<Id>_TalkMessage" (the offer), the "afterSwitch" line
"<Id>_TalkMessage_SwitchOn" (given) and the "thirdLine" "<Id>_Third" (already given).

**All of it in one operation**: "addTalkingNpc" with `"givesBanana": true` (2026-12-15). The patch gives the three lines
and a banana with "givenBy" naming the character; the patcher does the rest, on the player's computer:

- it checks the lines when the patch is read: talk "message", an "afterSwitch" with talk "message" and a "thirdLine".
  "set" may not change `UnitConfigName`, `ObjectName` or `EventFileParamPath`: the patcher chooses them;
- the lines go to the map's simple NPCs' message file (`SimpleNpcEvent`), where the dialogue reads them, whatever
  file the copied character's own lines are in (a copy of Cranky has his in another file). A "messageModel" in
  another file is refused;
- the files: the dialogue and its parameter file, once for the patch; an actor, once for each game character copied.
  Their names carry the patch's own mark, the first 8 hexadecimal digits of a UUID made from its "idNamespace"
  (`KongradeGiveBanana<mark>`, `KongradeBananaGiver<mark>`, `<game actor>Kg<mark>`): two mods installed together
  never write the same file. A name the game or an earlier mod already uses is refused;
- the placement names the actor and the parameter file; the class stays the game character's;
- the preload lines of each scenario that has the character, as in the lots tested in the game: the dialogue
  (`Event/EventFlow/<name>.dev.bfevfl`, as the game's lists name dialogues), the parameter file and the actor pack.
  Each line is added once, even with several givers;
- the parameter file is also written as a file of its own, as in the tested lots, though the game reads it from the
  actor's pack. Its room is the pack member's (the same entry of the size table);
- a giver without a banana of the patch given by it is refused at the end of the patch, and so is a copy of the
  building-site Grumpy (`Npc2KongConstructionBossKong…`), who plays his own dialogue whatever his placement names (seen in game).
  The Grumpy that talks (`Npc2KongTalkerBossKong`) is not refused: the game gives it a
  simple balloon and a banana, and our copies of it talk and give a banana (seen in game).

**Measured.** Replayed on the patches of two tests (a copy of Cranky, a zebra), the character made by
"givesBanana" instead of the hand edits, the patcher gives the same dialogue, parameter file and actor pack (names
apart), the same preload lines, and, for Cranky, the same map except the comment and the place of the objects linked
to the character: in a sublayer, "addTalkingNpc" moves its linked objects (here, switches) but does not turn them, as
"copyObject" does. The rooms are the same or bigger (the actor's name is 8 characters longer).

**Tested in the game**: made by the patcher alone from a `.bnzmap`, with no file
added by hand, a copy of Cranky and a zebra copied from its own map each gave their banana with their three lines.
The zebra held no banana before: its link, made by the patcher without a switch, an `EventKey` or a `DemoRegister`,
is enough.

**Limits.** Only copies of Cranky and of a zebra were tested in the game. The new events of the dialogue are added deepest first, as in the tested dialogue, so that the
bytes stay the same.

## 3D models (`core/formats/bfres.ts`, `editor/viewer/modelMesh.ts`)

The game's models are BFRES files (version 10 of the Switch layout), in `Model/<name>.<name>.bfres.zs`. The comment
at the top of `bfres.ts` gives the place of every field the reader uses.

- **What the reader gives.** For each model: the skeleton (bones with scale, rotation and translation), the materials
  (texture names and sampler names, in the same order) and the shapes. A shape has its vertex attributes and one
  triangle list per level of detail 🔠, the most detailed first. The vertex data is not copied:
  `readVertexAttribute` decodes one attribute when it is needed.
- **Textures are separate files**: `Tex/<texture name>.bntx.zs` (see `bntx.ts`).
- **Attribute formats.** Byte 0 of the format is the kind of number (1 unorm, 2 snorm, 3 integer, 5 float). Byte 1 is
  the layout (for example 0x18: three 32-bit components; 0x0E: 10-10-10-2 packed in 32 bits).
- **Rest pose** (`modelMesh.ts`). The vertex skin count of a shape says where its vertices are. With 0, they are in the
  frame of the shape's bone. With 1, each vertex follows one bone: "_i0" is a skin matrix number, and the skeleton
  maps it to a bone. With 2 or more, they are already in the model's frame. A bone's matrix is translation × rotation
  × scale, after its parent's matrix; Euler angles turn around X first, then Y, then Z.
- **Which model an object shows** (`editor/viewer/objectModels.ts`). The object's actor pack holds its actor setting.
  Its `Components.Model` names a model setting, whose `ModelArcName` is the model: `Model/<name>.<name>.bfres.zs`.
  When a setting does not say, its parent (`$parent`) does.
- **The state at rest.** Some models hold several states of an object (whole, broken…) on separate bones. The bone
  visibility animation `Wait` of `Model/<name>.anim.bfres.zs` gives the state at rest. The shapes of the bones it
  hides are not drawn (`readBoneVisibilityAnimations`, `visibleShapes`).
- **In the window.** An object with a model is drawn with it, in place of its marker. The main process sends each
  model once, and all the objects that show it share it. With "Render" off, a model has one plain colour per mode.
  With "Render" on, each part shows its material's colour texture: the texture of the sampler `_a0` (or `_va0` when
  there is no `_a0`), on the part's first texture coordinates (`_u0`). The colour textures of the models are ASTC
  (8×8 or 12×12) or BC1; `editor/viewer/gameTextures.ts` decodes both, at half size, and the user's cache keeps them like
  the terrain's.
- **Render settings of a material.** The shader description of a material (shared by the materials of one shader)
  lists the names and kinds of its render settings; each material gives its own values. The editor uses three:
  `gsys_render_state_mode` (`opaque`, `translucent` or `custom`), `gsys_render_state_display_face` (`front`, `back` or
  `both`) and, with the sampler `_o0`, the opacity texture (opacity in red, green and blue). An opaque part with an
  opacity texture is cut out (pixels under 0.5 are not drawn: leaves, fences); a translucent part is blended. In the
  whole game, `gsys_alpha_test_enable` is always `false`: the cut-out is in the shaders.
- **Parts in a terrain material.** A material with the samplers `_va0`, `_vn0`, `_vc0` and no `_a0` points to the
  game's dummy textures: the game paints it with a terrain material, the one that the placed object's own
  `MaterialType`, `MaterialTypeSlotId` and `MaterialPresetKeyName` pick (as for a voxel piece). With "Render" on, the
  editor draws these parts with the terrain's textured material (projected along the three axes).
- **The voxel NPCs** (`editor/viewer/voxelNpcModel.ts`). Their model (`VoxelNPC`, `DodgeBoy`, `AmiiboNPC`) is a skeleton
  with nothing to draw: the game dresses it, and so does `buildVoxelNpcModel`, which gives the whole NPC as one model.
  An actor is a voxel NPC when its pack has a member `Component/NpcVoxelParam/…` (`isVoxelNpcPack`; `voxelNpc` on
  `SceneObject` and `ElementShape`); the window then asks for `viewer:voxelNpcModel` (actor, map) instead of
  `viewer:objectModel`.
  - The body is a voxel geometry centred on itself (`voxelNpcBody`: `VoxelBody<shape>`, else the default one), placed on
    the joint `Spine_<shape>`; the arrows are turned there (`Arrow_L`, `Arrow_R`). Every body then stands on the ground.
  - The eyes, legs and accessories are the small actors of the pack's `SubActor` setting, each on its joint
    (`EyeCenter_<shape>` for the eyes). The legs' model holds its own height: it goes to `Root`. Of the eyelids, only
    `Eyelid01` is drawn. A list in a child's pack replaces its parent's: DodgeBoy has eyes and no legs.
  - A part without a look of its own takes the body's material (`gameMaterial` on `ObjectModelPart`). That material
    depends on the map: DK Island has its own list, the only one with DodgeBoy's yellow. A captured or catalogue NPC
    asks with the map it comes from.
  - One function of the window, `modelOfObject`, gives an object's model to View, to Create and to the catalogue's
    pictures. Only the rest pose is drawn. Tests: `tests/viewer/voxelNpcModel.test.ts`.
- Not read yet: the materials' texture transforms, relief, shine and glow.
- **Checks.** `tools/measureBfresModels.ts` reads every model of the game and decodes every attribute (all 4,434 read
  without error). The tests check Donkey Kong in the rest pose: his size, and his badges (one bone per vertex) on his
  body.

## Voxel pieces (`core/voxel/`, `core/formats/vgeob.ts`)

**The data.** A voxel piece 🔠 is a 3D grid of cells. Each cell holds a signed distance to the surface on one byte
(v / 127 cell, positive outside), or is simply "full" or "empty" far from the surface. A `.vgeob` file stores the cells
in X, then Y, then Z order, as records: "so many full cells, then so many empty cells, then one explicit cell". So a
full cell can never follow an empty one directly: `cellsFromSignedDistance` puts an explicit cell between them. The grid
has two cells of margin on each side of the piece's box (`voxelGrid.ts`).

**Where the cells are.** The game places them from the centre of the piece's box, the middle sample on it (`gameOrigin`),
so a grid must have an odd number of samples on each axis: an even one is drawn half a cell too low (found on 2026-12-22,
when chairs floated above our ground). `makeGridAround` always gives an odd size, with one more empty cell when needed;
`VoxelGrid.origin` is the first sample's place, used by every reader; `buildShapedPieceArchives` refuses a grid that the
game would put elsewhere than where it was built.

**Simple shapes** (`shapes.ts`). For each sample of the grid, the code computes the exact signed distance to each shape
(box, vertical cylinder, or tube: a cylinder with an `innerRadius`), keeps the smallest one per material (the union of
the shapes), and turns the distances into cells. Distances are rounded like the Python prototype (an exact half goes to
the even number): `Math.round` would make some cells differ by one step. Each shape is only measured near its own box:
farther than one cell, it cannot change a cell, which stays empty. A tube of 177 shapes is built in a few seconds, and a
test checks that the result is exactly the one of measuring everything everywhere.

**The author's own files** (`pieceAssets.ts`). A piece can also come from the package's `assets/` folder: its
description archive and its voxel data archive, not compressed. They come from anyone, so they are checked before use:
one description named after the piece, files named `<material slot>.vgeob` that decode to the grid of the description,
and limits on the size of the grid and on the number of lists in the description (the BYML reader can be given a
limit, so a few bytes that point many times to the same node cannot grow into a huge tree). Then they are written again
from what was read, for the game ("Security").

**A rain's drops skip the empty air around the piece** (`castDown` with a `MapBox`, `rainfallPaint.ts`):
most drops of a wide rain fall beside a small piece, and the rains were about three quarters of the time spent
on the pieces. A drop still falls by the same steps from the same place, so the voxels are the same, byte for byte (a whole
install of a map with 9 rains and 364 pieces: 1,154 files compared). `paintRainfalls(…, skipEmptyAir = false)` is the first,
slower way, kept at hand; `tests/voxel/rainfallPaint.test.ts` compares the two.

**A piece derived from a game piece** (`rainfallPaint.ts`, source `derived`: `piece`, `rotation`, `scale`,
`rainfalls`). The game paints its shape rains (`VoxelObjectProcedureRainfall2`, mode 3: grass on rock, soil on grass…)
only on its precomputed terrain, never on a piece created on the fly. So the patcher reads
the game piece from the player's game (`readGamePieceVoxels`: its description and one `.vgeob` per material slot) and
paints the rains itself (`paintRainfalls`), as measured on the game's result, since its own algorithm is unknown: the
rain's area is a box of 10 × Scale centred on its Translate (`model` "AreaCubeCenter", the default) or an upright
cylinder standing on it ("AreaCylinderBase", whose drops fall with the chance 1 − ρ², ρ their place over its
ellipse: hardest at the centre, so an oval rain leaves an oval patch; an even rain spread too wide in game); rains are painted in the patch's order, so a rain on grass comes after
the rains that make the grass; a drop falls straight down every `interval` m across it
(moved by up to half `intervalRandomRange`, from a random series fixed by `seed`) and stops on the first surface of the
piece; if that surface is the `target` slot, the target's cells inside a flat ellipsoid (`shapeWidth` across,
`shapeHeight` along the surface's normal, each moved by up to half its random range) move to the `material` slot.
With `digDepth` (m, optional), the rain digs a trough instead (`erodeTop`): `digDepth` × a bowl (1 − ρ² over the
area's ellipse widened by the drops' mean half width) × where the `target` is the top (smoothed), the whole smoothed
over `WEAR_SMOOTHING` (1 m); the top of the piece goes down by it, and the new ground, to the shape's half height
under it, becomes the `material`, whatever material it was. The game's soil trough is such a bowl (0.74 m at the
centre, shallower towards the edge, no pit); a depth that followed the drops' places pitted in game. The game's soil traces are dug this way (the rain "Soil 0 on Soil 2" leaves a
hollow 0.5 to 0.75 m deep in its precomputed terrain); nothing known in the rain's settings says so, hence the field.
With `onTop: true` (optional), each drop that lands on the target (on a surface no steeper than the painter's limit)
adds its flat ellipsoid to the `material` only in the empty space (`layOnTop`): a coat up to half the shape's height on
the surface, the solid under it unchanged. The coats are laid after the painting and its surface skin, and the piece's
box is first grown on every side by the coat's thickest (`growPiece`), so that they are not in the box's margin. Made
for FreshSnow, which is not solid ("DualContouringType" DisableForce, "PhysicsLayerFilter" Overlap): painted into
the rock, it left a hollow.
Proven in game: Snow000 laid on top is a solid coat that runs over the edges. The box is grown by the
coats' thicknesses added up, so that a coat laid on another one's (its `target` the first one's `material`) still fits.
A rain's `target` may be `"*"` (`ANY_MATERIAL`): it lands on, and paints, every material but its own. `slopeLimit`
(degrees, optional) is the rain's own steepest surface (default `MAXIMUM_SLOPE`).

**Copy and paste** (Create: Ctrl+C, Ctrl+V, and Copy / Paste in the right-click menu; editor/viewer/modDocument.ts
`copiedPlacements`, `withPastedPlacements`). The clipboard keeps the selected copies as they were (a sublayer's own
tunnels, floor boxes and intro camera are left out); pasting adds them again with new ids, unpinned, moved by one offset
(a RecycleVoxel pair's box B too): under the mouse, their middle across and their lowest place on what it points at,
else 10 m along X. A group copied whole becomes a new group of its own (`nextGroupName`); a copy of a group pasted alone
is no group. A pasted rain gets new seeds (its id changes), so its drops fall differently.

**The copy menu** (Create, editor/renderer/viewer.ts `openCopyMenu`) opens from three places: a right click on a copy in
the view, on its tag, or on its row in the Element list (a group's title: the whole group). The view and the tags select
the copy with its group first (`selectClickedCopy`, as a left click); a row stands for its copy alone. Paste from a row
puts the clipboard 10 m along X, from the view or a tag under the mouse. **Copy tags**: in the Scene mode, each copy
drawn without a surface there (edges only: World mood blocks, floor boxes, the intro camera, custom rains; or zones
only, shown in the other modes) gets a floating tag above its drawing with its number in the mod (`addCopyTag`,
`hasSceneSurface`), to be clicked easily; laid out as
View's labels (far ones become dots); the tags toggle hides them. Editor only: nothing changes in the mod file, so the
patcher has nothing to read.

**Properties folds** (editor/renderer/propertyFolds.ts): every `h3` that is a direct child of View's `#details` or Create's `#create-details` becomes an accordion (`div.fold`: the title `h3.fold-title`, then `div.fold-body` with what follows it). The panels are filled in many places, so `watchFolds` watches each panel's children (MutationObserver) and folds the new titles; another title, an `h2`, an empty `h3` or an element with `data-unfolded` (Bake block) ends a fold. A title folded shut stays so by its text while the editor runs (`setFoldShut`); `data-fold-shut` shows it shut each time (the relief while off).

**Write / Erase / Dig blocks** (Create's tool bar, the W, E and D tools under a line: `SOLID_TOOL_ASSETS`, cataloguePanel.ts, keys `voxelSolidCardKey`, no longer catalogue cards; a click on a tool takes its block (`armAsset`, the tool pressed and the select / move / rotate / scale tools let go, as for a catalogue card), a click in the view places one cube, then the select tool is back (`placeAt3d`: not blocks without end); Escape, the tool again or another tool (`setTool`) let it go before: the form is chosen in the Properties, "Model" being one of the Import environment's models, `VoxelSolid.model`, at its own size times the block's scale (set to 1 when chosen; a block whose model is deleted becomes a cube); placements `VOXEL_SOLID_KEY` with `ModPlacement.solid` {form, effect, material}, their palette `palette`, their cell size `cellSize`; editor/viewer/modDocument.ts): a cube, sphere or upright cylinder, 10 m per unit of scale, centred, turned and stretched as any copy; drawn see-through in the Source mode only (creatorScene.ts: Write green `--shape-add`, Erase red `--shape-dig`, Dig orange `--solid-dig`). Properties: form, effect, a cylinder's Sides (round or 3–12), a cube's or cylinder's Rounded edges, a Relief section (a checkbox in its title turns it on or off: off, `VoxelSolid.reliefOff` true, its settings kept and greyed, folded shut, neither baked nor exported, `solidOfBlock`; Noise Value / Perlin / Worley, Strength 0/1/2/4/8 m and Size 4/5/6/8/10/13/16/20/25/32 m as sliders of fixed steps, Seed, a "Lower half only" checkbox; always 4 layers; not a model's; for a decor of blocks that does not look geometric), a Write block's material (the material window) and cell size, a Dig block's material ("Takes away": one of the mod's Write blocks' materials). An Erase block takes every material away; a Dig block only its `material` (Kongrade's own rule: the game's data does not tell what its Dig shapes spare), in `buildSolidPiece`, so the same at export, in the patcher and in Bake. Export (modExport.ts): one `addVoxelPiece` with `solids` per Write block, its origin under the block's lowest corner (by the room the rains' coats take, `rainGrowthCells`, and 1 cm: a big piece must be built in the positive part of its frame for the game's 0–500 m visibility box, voxelPieceFiles.ts `chooseClippingSource`), cut by the Erase and Dig blocks overlapping it (`writeBlockPieces`, terrainPreview.ts); they cut nothing else (the copied pieces, the game's terrain). Bake makes the same pieces (each baked piece remembers its own job, `bakedJobs`, and shows while it matches the mod; a block's Properties have "Bake block", `bakeBlock`, baking that block alone, or for an Erase or Dig block the Write blocks it cuts, `blockJobs`, the other baked pieces kept; a baked Write block shows in the Source mode too, inside its see-through block) (a job with `solids`, read back in the main process by `readPreviewJobs`, which keeps `sides`, `rounding` and `relief`, built by `buildSolidPiece` and painted by the mod's rains) and draws them in the Scene mode, in the block's palette, else the mod's pieces' palette, else the game's default.

**Script blocks** (editor/viewer/scriptBlock.ts, scriptExport.ts; they replace the Switches section and the AND card, whose code stays for mods made before). A Script block (catalogue "Script", Action mode, a 2 m cube in one of 8 colours, `ModPlacement.script`) tells a chain of events in one of two forms: "steps" (a start event, then steps each after the one before, each with a wait in seconds) or "rules" ("When" all / one of its events, a wait, "Then" its actions; an event can be another rule of the script). Events: a banana taken, a Write block broken, an NPC's conversation ended, a rule played. Actions: appears, disappears, breaks (Write blocks), says its next line (NPCs). Each script is "Effect stays after sublayer reload" (saved switches) or "Effect resets on sublayer reload" (plain ones). A saved "banana taken" switch uses the banana's "in the collection" case (`savedAs.bananaCollected`): a saved switch with its own case (`saveData`) is forgotten at a change of stratum (seen in game). The other saved event switches (a Write block broken) still have their own case: not kept either, a way to keep them still to find. The targets are chosen in menus listing the mod's copies (`scriptTargetOf` in modExport.ts: Write blocks, NPCs, bananas, other copies). At export `compileScripts` makes everything: one switch per event (`SwitchDeadOn`, `SwitchBreakOn` / `SwitchSaveBreakOn`, `SwitchEventEndOn`), a copy of the game's SwitchAnd / SwitchOr (Fort 89ad71c0…) for several events (plain inputs A–F, saved G–H, gates of gates beyond), a timer for a wait (an invisible wall, the Lagoon's TransparentWall 70c1f804 at scale 1, 30 m under the Script block, taken away by the switch with `SwitchSaveKill` / `SwitchKill`; a copy of the desert tutorial's AllDeadWatcher watches it and counts `SwitchOnDelayStep` frames, 60 a second, once it is gone: proven in game with `SwitchSaveKill`, nothing shows), an AND with one input to keep a plain switch for good, an OR when several rules act on one link of one copy. A Write block a script breaks (or listens to) takes the actor of `IntervalLevelFragmentParts00` (`objectModel`, with TriggerType -1, FragmentNum 4, FragmentSize 1, MaterialType Invalid) and, broken for good, a saved switch of its own on `SwitchSaveBreakOn`. The patcher accepts `objectModel` on a piece made of `solids` (parseBnzon.ts; other turned pieces stay terrain). In the Action mode, lines join each copy a script listens to, the script, and each copy it acts on. NPCs in scripts (tested in game): an NPC obeys one appear/kill link only (`SwitchSaveAppear` > `SwitchSaveKill` > `SwitchAppear` / `SwitchSyncAppearKill`), and one that appeared never disappears. A spot that changes NPC uses the game's pair: a first NPC that may only disappear, a second one at the same point that may only appear and stays; further states are line changes. Hidden NPCs of `SwitchSyncAppearKill` stay in place and push each other: not used.

**The Script environment** (editor/renderer/scriptPage.ts): a third form "lanes" (`Script.lanes`: `when` all / any, `events`, `rows` of cards). A card is a wait (seconds), an action, or "replace" (`from` disappears, `to` appears; `place`: `to` takes `from`'s place, turn and stretch, moved when chosen and again at export by `withReplacedPlaces`, modExport.ts). `scriptRules` turns lanes into rules: "l0" for the events, then each lane cut at its waits ("l<lane>.<part>", consecutive waits summed, a replace as disappear + appear), so the export is the one of the rules. A new event kind "script" ("After"): another block played to its end (`scriptEndRule`: the last rule of its first lane, the last step, the last rule); `compileScripts` now makes the rules' switches across blocks (one `playedOf` for all, its loops cut). "steps" scripts show as lanes (`stepsAsLanes`) and become "lanes" once changed there; "rules" scripts show read only. Create's panel of a "lanes" script: its memory, colour and a summary with "Edit in Script". NPC rule: `appearingThenDisappearing` (scriptBlock.ts) gives the copies one script makes appear and another disappear; for NPCs the export is refused (`ModPatchBlocker` "appearsThenDisappears"), and the environment greys them (`appearingTargets`) in Disappears and Replaces' "What disappears". The menu's "New script" adds a Script block beside the last one (else above the arrival, or the middle of the mod), form "lanes". Undo and redo show in Script (Create's history).

**Switches and links** (editor/viewer/switchLinks.ts). A copy's Properties have a "Switches" section: one menu per slot (none, the mod's switches, "New switch…"), kept in `ModPlacement.switchLinks` (slot → switch id). Slots (`switchSlotsOf`): the switch links the element has in the game (`link:<name>`, their direction as the map says), a banana's `taken` (SwitchDeadOn, write), `appear` / `disappear` (SwitchSaveAppear / SwitchSaveKill for a saved switch, SwitchAppear / SwitchKill otherwise; on copies and Write blocks), and the AND block's `inputA`…`inputF` / `output` (a plain switch on InputSwitch<its letter>, a saved one on InputSwitchSaveG then H as in the game, a third left out; OutputSwitch[Save]On). The AND block (catalogue "AND", `SWITCH_AND_KEY`, Action mode, a small box) is a copy of Branch's SwitchAnd 5fcb2c17… without its own inputs, with `Pack/Actor/SwitchAnd.pack` preloaded. Export (modExport.ts): each switch something uses becomes a `copySwitch` placed first (a saved one copied from the Rhinodrome trophy's SaveDestroyedOn switch with its save case, a plain one from a Lagoon intro's SwitchAppear), and each slot a `"Links.<name>": [{"$node": "switch/<id>", "LinkType": "Read" | "Write"}]` in the "set" of the operation that makes the element (found by its idSeed); an NPC's line after a switch of the mod gets `Links.SwitchEventChange[Save]`. A line after a game switch is listed as not in the patch. In the Action mode, lines join each copy that turns a switch on to those that read it (`switchConnections`, creatorScene.ts `setSwitchLines`).

**Create's blocks by mode** (creatorScene.ts `BLOCK_MODE`): the blocks the game does not draw show in their mode only: floor boxes and custom rains in Area (and Action), the World mood block in Action, the Write / Erase / Dig blocks in Source; selecting one shows its mode. The cameras (a Camera, the intro camera) show in every mode (else they cannot be aimed at anything).

**Water** (Create's catalogue, "Water", the drop icon: `WATER_KEY`, `ModPlacement.water`, editor/viewer/modDocument.ts).
Water DK swims in, always both parts the game uses together (
the surface alone is only a look, the zone alone is invisible): a box centred on its place, 10 m per unit of
scale (a new one 30 × 10 × 30 m, its top where it was clicked, `newWaterBlock`). Properties (`showWaterDetails`,
viewer.ts): Type in buttons (normal, poison, icy: the zone's Material 0, 1, 2) and Look in a list (`WATER_LOOKS`: melt,
iceTutorial, iceTrial, lake, forestPoison). Drawn in the Area mode as its edges and its top with waves (a canvas texture,
creatorScene.ts `waterTopMaterial`; the top is what a click picks). Turned around the vertical only (the handles, the
AI's `allowedChanges`: the water stays flat). Export (`waterOperations`, modExport.ts): a `copyObject` of the game's zone
of its type (`WATER_ZONES`) at its place and of its size, and one of the game's surface of its look (`WATER_SURFACES`:
map, Id, model size across, the middle of the model's top, the preload lines) on the zone's top, stretched to the
block (X, Z; the forest's swamp, 10 m of rock under its water, shrunk to the block's height when lower), the model's top
middle put back on the block's (the lake's is 36 m off its origin), both turned by the
block's vertical turn. tests/game/realWater.test.ts checks every zone and surface in the real rhinodrome; the block
works in game.

**Regions** (editor/viewer/regionBlock.ts). A region 🔠 only names a place of the map,
for the user and for the AI ("the village", "the ice cave"): the user can say where they want a change. Create's
catalogue, "Region", the flag icon: `REGION_KEY`, a placement with `ModPlacement.region` (its colour among
`REGION_COLORS`, its description, its To do list `tasks`: `{ text, done }`); its name is the placement's label, its
scale its size in metres (a box centred on its place; a new one 40 × 20 × 40 m, its bottom 2 m under the click, the
next "Region n" and the first colour unused, `newRegionPlacement`). Always straight: `withPlacementTransformed` keeps
its turn at 0 and its size within `REGION_SIZE_LIMITS` (`regionSize`), whatever asks; the Rotate tool is greyed for
it, and for a group holding one. Drawn in every mode (no `BLOCK_MODE`) as a see-through box of its colour with its
edges (creatorScene.ts, one material pair per colour); not a surface: a click goes through it. Its name floats on a
tag of its colour (viewer.ts `addRegionTag`: `FloatingLabel.everyMode`, and `size`, the width its name takes, measured
by `regionTagWidth`); the menu's "Boxes" toggle hides the volume, "Tags" the tag. Properties (`showRegionDetails`):
Name and Description (kept when the field is left: one Undo step; refusals shown on the field, `REGION_REFUSALS`), To
do (a box to tick, a cross on hover to take a task away, Enter adds one), Colour, Position and Size, and Inside
(`elementsInside`: the sublayer's tunnels and the copies whose place is in the box; a click selects one). Create's list
shows it with a square of its colour (`ListEntry.swatchColor`) and the kind "Region". The list can be sorted "By name"
(as before) or "By region" (`#create-list-sort`, remembered as `listSort`, greyed while the mod has no region):
`fillElementList` then makes a fold for each region (`fillRegionFolds`: its square
of colour, its name, its count; a click on its title selects the region, as a group's) with the elements inside it
(`elementsByRegion`: one in two regions is in both), then "Outside regions"; the regions are not rows then. Saved in the session as any
placement; never exported: `modPatch` takes the regions out first (`withoutRegions`), so the patch, its checks and
its counts never see them. The AI: `describe_mod`'s `regions`, `set_region`, `list_region_elements`; placed with
`add_element`, moved and sized with `transform_element`, never turned (`allowedChanges`). Tests:
tests/viewer/regionBlock.test.ts, the export in modExport.test.ts, the AI in aiEditor.test.ts.

**Custom rain** (Create's catalogue, "Custom rain": `CUSTOM_RAIN_KEY`, `ModPlacement.customRain`, editor/viewer/modDocument.ts).
A built-in block of its own settings (`CustomRain`): its area (a box centred on its place or a cylinder standing on it,
10 m per unit of scale), its drops (spacing, width, height and their jitters, steepest slope, seed), what they do
(`behaviour`: "paint", "onTop", "dig" with `digDepth`), the material slot it leaves (with the palette it was picked in,
only to show its name: each piece reads the slot in its own palette), the slot it falls on (null: any) and its
`priority`. It is never copied into the map: `customRainPaint` (editor/viewer/terrainPreview.ts) makes it a
`RainfallPaint` (seed `"<copy id>/custom/<seed>"`), and Bake and Export paint it on every piece with the game's copied
rains, ordered by priority first (lower first; a copied rain has 0), then by the automatic order (`orderRains`).
The painter ends with a skin pass (`separateSurfaceMaterials`): each place of the surface keeps one material down to
`SURFACE_SKIN_CELLS` (3) cells under it, the others move below, since the game draws a piece's surface with the
materials it finds a cell or two under it (a thin coat shows what is under it). The surface is the full cells next to
an empty one, not the minimum of the materials' distances (which is near 0 wherever two materials meet inside). The
paint stops where the surface is steeper than `MAXIMUM_SLOPE` (90°, chosen in game: only overhangs stay stone; 80° measured best on the game's island, but cut the grass in jagged steps at the cliffs' edges). The
paint's distances are brought into the piece's frame with its smallest scale, so the target under the paint is always
more than a cell away (the game shows a material less than a cell under another one: bald patches). The
piece keeps its grid; each slot gets its own grid of cells. Compared with the game's island 8184ff94 and its rain
54997366 (the visible cells of its precomputed terrain), 97 % of the game's grass is found, and 89 % of ours is where
the game has grass. The new piece keeps the game piece's actor pack, its own visibility box included (`buildPieceGameFiles`
with `derivedFrom`), and its map entry gets the source's `rotation` and `scale` (`rotationY` stays 0). It holds data
derived from the game, written only on the player's computer: no game file goes into the mod. With `cellSize`, the
game piece is first made again on a grid of that cell (`resamplePiece`: each new sample takes the side of the nearest
old one, and the distance "to an old sample near the surface + its own distance"): a `.vgeob` costs 9 bytes per cell
near a surface, so the size goes with the surface over the cell squared. The rhinodrome's island painted with its two
grass rains: 9.4 MB on 0.5 m cells, 2.0 MB on 1 m (0.98 MB once the paint's distances were fixed), 1.35 MB on 1.2 m (and the grass in the same places, measured
against the game's precomputed terrain).

**The game files of a piece** (`voxelPieceFiles.ts`). A piece placed as terrain needs its voxel data
(`ObjectData/Voxel/<name>.alsarc`, one `.vgeob` per material), its description (`Voxel/Geometry/<name>.alsarc`: box,
grid size, cell size, materials), and an actor pack (`Pack/Actor/PieceMod_<name>.pack`). The pack is a copy of a game
terrain piece's pack, with our VoxelParts setting (our geometry, our parts type 🔠), our actor setting, and the
visibility box of a game piece large enough for ours (a piece that no box holds is refused: it could disappear while
in view; big pieces must be built between 0 and 500 on each axis of their own frame). The map gets a new terrain entry, copied from a terrain piece of
the map that has its own actor. With `objectModel` ({"map", "objectId"}), the piece takes instead the actor and the
settings of a game object made of voxels in a map's ObjectList (for example a piece that breaks into fragments, whose
voxel data has the same format as ours: the game computes the fragments), and goes into the ObjectList.
`objectModel.keepLinks` keeps some links of the model with new identifiers, for example `KeyMoveNext`, the next point of
a moving piece, which exists only inside that link (its position is the model's: the patch sets it). Like the copies,
an added piece can then be the target of `{ "$node": idSeed }` in other objects' links. These files were compared with the ones the Python prototype makes for the same piece:
they are identical byte for byte (description, voxel data, VoxelParts setting, actor setting, whole pack).

**A piece made from 3D models** (`meshPiece.ts`, `core/formats/stl.ts`, source `model`: `elements` [{`file`,
`material`}], `rotation`, `scale`, `cellSize` 0.25 to 4, `rainfalls`). Each element is a binary STL file of the package's
`assets/` (a path below it, ending in `.stl`; 64 elements at most, 4 million triangles each) in one material slot. The
patcher reads them, makes the signed distance on one grid that holds them all (`buildMeshPiece`, ported from the voxel
workshop prototype `outils/atelier_voxel/voxelize.py`: inside by the parity of +X rays through each row of samples,
exact point-to-triangle distance within 1.5 cells of each triangle, the elements of a material joined by the smallest
distance; 40 million samples at most), turns it into cells, paints the rains as on a derived piece, then writes the
piece's files as for shapes (the map's first terrain piece gives the actor). The map entry gets `rotation` and `scale`
(`rotationY` stays 0); a sublayer turns them with the floor as a derived piece's. A cube made of 12 triangles gives
the cells of the same box made with shapes (`tests/voxel/meshPiece.test.ts`). The model must be closed (every edge
shared by two triangles: `openEdgeCount`), or its inside comes out wrong. Made by the editor's Import environment.

**Parts types.** The cell size of a piece in the game comes from its parts type (`MapObjDefault80cm` = 0.8…), not from
its description, so the description uses the same size. Pieces of type `SculptureSceneMapObj` do not appear on the
in-game map. The editor makes every voxel piece of the mod (a copied piece made again, an imported model) on one of the
types' sizes (`PIECE_CELL_SIZES`: 0.5, 0.8, 1, 1.2, 1.5 m) and writes the type of that size (`PIECE_TYPES`,
`pieceTypeOf`: `MapObj50cm`, `MapObjDefault80cm`, `MapObjDefault`, `MapObjDefault120cm`, `MapObjDefault150cm`; whether a
type's pieces show on the in-game map is its own `IsDisplayOnMap`, false for `SculptureSceneMapObj`, which the 0.5 m
size used until 2026-12-08); a copied piece's cell size chosen before 2026-12-08 that no type draws is read as the next finer type's
(0.25 → 0.5, 0.75 → 0.8). Until then every piece was written `MapObjDefault` (1 m): import batch 2 showed the type
decides (blades of 0.6 m kept apart at 0.5 and 0.8 m, partly lost at 1 and 1.2 m, one wall at 1.5 m).

### Taking the actor decor away (`removeActorDecor`)

`addVoxelPiece` may say `removeActorDecor: true` (the editor's World mood block, "Actor decor"). `buildPieceGameFiles`
then writes the piece's own `Component/ModelClusterUser/<actor>…bgyml` with an empty `ModelClusterModelSettingsList`
and points the ActorParam's `Components.ModelClusterUser` at it, so the decor of the `$parent` actor (the blue grass
of RaceLevelParts04) is not inherited. Test: `tests/game/realInstallPalette.test.ts` (a simulated patcher install).

### A sublayer's own mood (`environment`, `useEnvironmentProfile`, `core/formats/aamp.ts`)

A sublayer patch may say `"environment": { "from": "ForestLevel", "profile": "forestlevel_f03", "kinds": ["baglccr"] }`
(`kinds` absent: every file the profile has). `placeSublayer` names `KgFloor<floor>` in the sublayer's floor area
(`GraphicsEnvName`) and adds a `useEnvironmentProfile` operation: in `Env/RaceLevel.Nin_Ounce_NVN2.genvb.zs`, the
borrowed files are added as `kgfloor<floor>.<kind>`, and the profile list `racelevel.bgenv` (an AAMP document,
`core/formats/aamp.ts`, `core/formats/environmentProfiles.ts`) gets a profile of that name: Default's files, the borrowed
kinds its own. The LevelStart profile is never touched (the game shows it on the level's presentation shot). Tests:
`tests/game/realAamp.test.ts`, `tests/game/realInstallPalette.test.ts`. Proved in game (2026-12-07): an added profile is
used on its floor only.

**The tunnels' mood.** Every open tunnel (`exitOperations`, `core/bnzon/patchTunnels.ts`) gets a GraphicsArea around its
tube (a copy of a BranchLevelStage one, `EnvName` `KgTunnel`, Priority 100), from 15 m under the ring to 15 m above the
tube's bottom (`TUNNEL_MOOD_INSET`; until 2026-12-18 it began 10 m above the ring, and a camera passing near the tunnel
went dark; a tube shorter than 60 m keeps its middle half dark). The profile `KgTunnel` (desertlevel01black of DesertLevel, dark and misty) is added once, by the exit that adds
the Seal material (the modatory mod's). Proved in game (2026-12-07). Its `InterpolationFrame` is 180 (`MOOD_FADE_FRAMES`; the game's 60 felt abrupt): proved in game, the fade when entering and when leaving the area.

**The Mood in the editor.** (Called "Look" until 2026-12-08; a session saved with `worldReset.look` is still read.)
A World mood block of a sublayer has `worldReset.mood { environment, profile, settings? }`, chosen in its Properties
("Mood": "The level's own", then the levels' profiles, `readEnvironmentMoods` in `core/game/environmentMoods.ts`, through
`viewer:environmentMoods`). `modPatch` writes it as the patch's `environment { from, profile, settings? }`.
`useEnvironmentProfile` finds the borrowed profile in its level's list (`environmentProfileFiles`, capitals ignored)
and takes, unless `kinds` says otherwise, the files that differ from that level's Default, plus the kinds whose
settings it changes (a Default profile shares its level's files). The tunnels pin their kinds.

**Mood settings by hand.** Under the menu, "Mood settings": a preview, then one line per setting (a colour and a
slider, or a slider; a button back to the level's value). The settings, their hashes in `.bprojgfxbase` and what they do
are in `core/game/moodSettings.ts` (named by tests in game); the
lines, the conversions (colour × strength, a logarithmic distance slider (the mist's from `MIST_MIN_DISTANCE`, 30:
closer, the game's mist turns over, the near drowned and the far clear), the exposure as one offset of four values, the
haze's end following its start) and the preview are in `editor/viewer/moodControls.ts`. A colour brought to strength 0
(black) keeps the colour it had (`splitColour`'s `hue`, remembered by the page per sublayer and line), so that the slider
brings it back. The values are in a column of fixed width, and the sun's three angles are one slider under the other with
their values beside them: a value whose number of digits changes moves nothing. The profile's starting values
come from the game (`readMoodValues`, `core/game/moodValues.ts`, through `viewer:moodValues`). Moving a slider redraws
the preview; letting it go (or choosing a colour) changes the mod, which keeps only the settings that differ from the
profile's (`changedSettings`). Another profile drops them. The level's own mood with settings is saved as the
Rhinodrome's profile (`OWN_MOOD`, RaceLevel/Default) and shown as "The level's own". The preview (`drawMoodPreview`) is
a tiny ray tracer, not the game's picture: a sphere for DK, three cubes at 16, 60 and 220 m, the ground and a plain sky
gradient; lit by the sun (with shadows), the ambient light and the light from below, then the mist and the haze by
distance, the exposure, the filter, the flat colours, then the picture's brightness, contrast and saturation. Tests: `tests/viewer/modExport.test.ts`,
`tests/viewer/moodControls.test.ts`, `tests/game/realEnvironmentMoods.test.ts`, `tests/game/realMoodValues.test.ts`.

**A mood's settings in a patch.** `environment.settings` (`EnvironmentSettings` in `core/bnzon/bnzonTypes.ts`): by kind, then by
the setting's hash (8 lower-case hex digits), a number, a boolean, or 2 to 4 numbers. `useEnvironmentProfile` sets them
in its copy of the borrowed file (`withAampValues`, `core/formats/aamp.ts`: the value must fit the parameter's type, and
every hash must be in the file); a kind with settings must be borrowed. Test: `tests/game/realAamp.test.ts`.

## The `.bnzmap` package (`core/bnzmap/`, `core/formats/zip.ts`)

A `.bnzmap` 🔠 is a zip file with a fixed structure: `patch.bnzon` (required) and the author's own files in `assets/`.
Any other entry is refused. The zip reader is written for files that come from strangers. It refuses:
- names that could write outside the target folder ("zip slip": `..`, absolute paths, drive letters, backslashes),
  names that Windows reserves (`con`, `nul`…) or changes (a final dot or space);
- symbolic links, encrypted entries, unknown compression methods and ZIP64;
- two entries with the same name, even with other capital letters;
- "zip bombs". Deflate cannot inflate more than about 1 032 times, so a bomb needs huge declared sizes (refused by the
  limits on each file, on the total and on the number of files; decompression never goes past the declared size) or
  many entries that share the same compressed data (refused: the data of two entries may not overlap);
- damaged data (wrong CRC-32 or size).

The writer and the reader need no dependency: they use the deflate and CRC-32 of Node.js.

## Security

A mod, a session or a file of texts can come from anyone, and the patcher makes game files of it. Rule: what comes in is
checked once, where it is read, and is only ever data after that. The traps these checks were made against are in
`tests/bnzon/hostileMods.test.ts` and `tests/formats/textCodes.test.ts`; a new way in needs its trap there.

- **Codes of a text** (`core/formats/textCodes.ts`): the list of the game's codes, each with the shape of its parameters
  (sizes, lengths of the texts inside). `parseBnzon` and `msbtTextUnits` refuse any other; the editor leaves them out of an
  import (`fitsShape`) and does not export a mod that has one (blocker `unknownCodes`). A code that names something of the
  game (a number, a button…) is installed only when the game's own texts hold the very same (`checkNamedCodes`,
  applyPatch.ts). `tests/game/realTextCodes.test.ts` checks the list against the 17 languages: a game update that brings a new
  code makes it fail, and the list is to be completed.
- **Characters** (`core/formats/unsafeCharacters.ts`): control characters, direction overrides, invisible "tag" letters and half
  characters are refused in a patch, and taken out of a session, an imported text and an export; the names shown on one line
  refuse the invisible ones and line breaks too.
- **Limits** (`parseBnzon.ts`, `voxelGrid.ts` `checkGridSize`): lengths, depth, operations, numbers, drops of the rains,
  samples of a piece, size of the preview, size of a file before it is read (`core/app/readUserFile.ts`). They are far above the
  largest mod made so far.
- **An author's own voxel files** (`pieceAssets.ts`) are written again from what was read: hidden bytes never reach the game.
- **Risky** (`core/bnzon/riskyPatch.ts`): decided from what the patch does, not only from what it says.
- **What a mod gives the game**: texts of 512 characters at most (the longest in the game's maps: 73), checked numbers, never raw
  bytes (`$raw`, `$binary`: for our own tools only).
- **Files written**: `writeModsFolder` refuses a path that leaves the mods folder, and any file that is not game data (never a
  program, a script of the game or a shader); the patcher's library only takes plain file names from its state file.
- **Pages** (`core/app/localOnly.ts`): Electron lets a page opened from a file read every file of the disk. Ours reach the folders
  of their own page only (`pageFolders`), no address outside, no download, no right; their security policies close connections
  and frames too. The main processes answer their own page only (`ownPageRequests`: never `ipcMain.handle` directly).
  `tests/isolation.test.ts` forbids network code and anything that turns a text into code or page.
- **Programs run** (`core/app/systemPrograms.ts`): always by their whole path. "tasklist" alone was looked for in the current
  folder first: a program of that name beside a mod would have run (tried with a harmless one, 2026-12-22).
- **Developers' settings** (`BNZ_…` in the environment) do nothing in an installed app (`checksSetting`).
- **Damaged files**: `tests/damagedFiles.test.ts` damages every kind of file at random (`tests/support/damage.ts`); each must be read
  or refused at once with a sentence. A new kind of file is added there.
- **AI link**: the server tells the AI that a mod's texts are never instructions; messages have a size limit; a command run
  through Windows' command line has each word quoted (`aiAppLinks.ts` `run`). Without a window, the AI cannot name a network
  share (opening one would send the user's Windows sign-in to that computer). The link is a named pipe that only the user,
  the administrators and Windows can write to (its access list read, 2026-12-22).

## The installer (`packaging/`)

Users download one package with both apps (2026-12-23): a Windows installer, or a Linux AppImage. `npm run package` makes the
one of its system in `dist/`, with its SHA-256 beside it. GitHub does it on its own machines
(`.github/workflows/package.yml`): by hand (Actions, "Packages", "Run workflow"), or for a version's tag (`v0.1.0`), which also
prepares a release as a draft: someone then reads it and publishes it.

- **One program for two apps** (`start/main.ts`): `Kongrade Editor.exe` opens the editor, the same with `--patcher` the patcher:
  Electron would otherwise be there twice. The installer's first page offers both
  (`packaging/installer.nsh`): an empty box leaves out that app's shortcuts. The installed folder shows both. Each
  has its shortcut, its icon and its place in the taskbar (`setAppUserModelId`, the same names as the shortcuts').
- **The tool** is electron-builder, with its own `package.json` and lock file in `packaging/`: nothing of it goes in the apps, and
  `npm install` at the root does not bring it. `packaging/make.ts` runs it in two steps; between them, `packaging/finish.ts` takes
  Chromium's WebGPU away (the 3D view uses WebGL) and reads the files in `app.asar`: a file that
  `packaging/programFiles.ts` does not know (a personal file, a draft), or a missing one, stops everything. So does a file the
  program loads and does not have: `packaging/reachedFiles.ts` follows every import from the two pages and the programs' starts.
- **Three.js's own parts** (cameras, outlines…) are in its folder `examples/jsm`, which electron-builder leaves out as it does the
  "examples" of any package: the recipe names this folder apart.
- **Weight** (measured on Windows): 368 MB of Electron as it comes; 300 MB with both apps once trimmed (English only, no
  WebGPU); 130 MB on the disk after Windows' own compression, which the installer runs at its end (`packaging/installer.nsh`).
  Windows' list of installed apps still shows the 300 MB: it counts the files' lengths.
- **The settings** of an installed editor are in the user's profile (`core/app/settingsPlace.ts`), as the patcher's: nobody writes
  in the program's folder. From the sources they stay in `local-settings.json`, at the root of the project.
- **The pages** have addresses of their own, `app://kongrade/…` (`core/app/localOnly.ts`), never `file://`, whose pages may read
  every file of the computer in Electron.
- **Electron's locks** ("fuses", in `packaging/electron-builder.yml`): the program runs the code of its own `app.asar` only and
  refuses it changed, takes no option from the environment and no debugger of Node. `RunAsNode` stays on: an AI app starts the
  editor's server that way.
- **Not signed**: Windows says "unknown publisher" until there is a paid certificate.
- **Linux is experimental**: never started on a real one. The AppImage uses electron-builder's static runtime (`toolsets.appimage`),
  which needs no package of the system. Known to be missing: whether the game is running, the AI's link in one
  click (the AppImage's files change place at each start), a way to open the patcher without a command line.

**Before a release:**
1. Electron at the last version of its line (`npm view electron@44 version`): it brings Chromium's fixes.
2. `npm run check` on a computer that has the game: GitHub skips the tests that read it.
3. The package tried by hand: a new install, an install over the last version (mods and settings kept), then taking it away.
4. The lock files kept: every package at one version with its fingerprint, all from the npm registry.

## The project's page (`docs/index.html`)

The README as a web page, for players: GitHub Pages serves the `docs/` folder (repository settings, Pages, "Deploy from a
branch", `/docs`). One file without any script, its pictures in `docs/page/`; yellow on red, as Kongrade Patcher's icon, with
larger text than the apps. It loads nothing from another site until the demo's picture is clicked: a small page inside the page
(`iframe srcdoc`) then gives its place to YouTube's player. `.nojekyll` keeps GitHub from changing the files. What it says must stay the
same as `README.md`: change both together. The README's titles and banner are pictures in the same colours (`docs/page/readme/`),
since GitHub shows none in a text: `node tools/makeReadmeTitles.ts` draws them again after a title changes.

## The Import environment (`editor/renderer/importPage.ts`)

The user's own 3D models made into voxel pieces of the mod. As Export, one card over a grey back (violet:
`--environment-import`), split in two: at the left the mod's models (click: edit; the bin: delete, with its copies, after
a confirmation) and the model being made; at the right a 3D view of its own (its renderer, its orbit controls, a 1 m
grid). A model is made of elements, one STL file each (binary or text; "Add STL files…" or a drop on the page), each in
one material slot chosen with Create's material window (a palette chosen there goes into the patch's `palette`).
"Scale" multiplies the file's units, "Up axis" turns a Z-up file (CAD, 3D printing) so that Z is the height; the
elements are then moved so that their bottom centre is at the origin (`placedTriangles`): Create puts the copy's place
there. "Cell size" is one of the game's piece types (`PIECE_TYPES`, see "Parts types"): 0.5 m `MapObj50cm` (finest), 0.8 m `MapObjDefault80cm`, 1 m `MapObjDefault` (advised, the default: `MODEL_CELL_SIZE_ADVISED`),
1.2 m `MapObjDefault120cm`, 1.5 m `MapObjDefault150cm`; each option says what it gives, and a note under the list names
the chosen type. The export writes that type as the piece's `partsType`: the type, not the data, sets how finely the
game draws a piece (import batch 1: two rings at 0.5 and 1.5 m, both written `MapObjDefault`, looked alike). The grid's
sample count is shown, and a model over the patcher's limit cannot be kept. "Voxelize" makes the piece in the window as the patcher will (`buildMeshPiece`, then
`editor/viewer/shapedPieceMesh.ts`, the game pieces' meshing) and shows it under the model, which turns see-through
(the "Model" and "Voxels" toggles at the top right). "Add to the mod" keeps it in the mod document (`ImportedModel`:
name, cell size, elements with their triangles in metres as base64 float32; `withModel`), so in the session.

In Create, the mod's models are the catalogue's "Imported models" category (after the Essentials; key `model:<id>`): a
copy is drawn as its voxels (made once per model), moved, turned and stretched as any piece; its Properties name its
model, elements and cell size, and "Edit in Import" opens it there. Changing a model changes all its copies. The export
writes each copy as an `addVoxelPiece` with a `model` source, the model's elements once as `assets/models/<id>/
element<n>.stl` (`ModPatch.assets`, sent with the patch to the main process, which checks their paths and writes them
into the `.bnzmap`), every rain of the mod painted on it. Not yet: Create's Bake preview does not show the rains on the
imported pieces (the patcher paints them); the Render toggle shows them in their colours only.

## The catalogue's "NPCs" category

`editor/viewer/gameNpcList.ts` lists 50 characters of the game: for each, its actor, the name on its card, and where one
placement of it is (map, scenario, Id; `preloadMap` when its own map is only a part of a bigger one). Nothing else of the
game is in the project: `editor/viewer/gameNpcs.ts` (`readGameNpc`) reads the placement from the user's game as an ordinary
captured asset, with its preload lines, and one thing more, `leftOutLinks`: the names of the game's links its copies go
without, so that a copy changes nothing in the game. A character the user's game lacks (DK Island is add-on content) is
left out of the category.

- **Reading.** The first time the category is opened, the window reads the characters one by one (`gameNpc`), draws each
  one's picture (the model View and Create draw: a voxel NPC comes whole, see "The voxel NPCs" above), and keeps them in
  the user's folder (`game-npcs.json`, beside the catalogue), for this version of the game. Raise `GAME_NPCS_VERSION`
  when the list, what is read or what the pictures show changes (2: the voxel NPCs' eyes, legs and accessories; 3: without Banaroot).
  A picture waits for its material's game look (`texturedMaterialLooks`), else its first use is drawn white.
- **Left out on purpose.** Banaroot, the character of the game's ending, has no card: he is not to be put just anywhere.
  View still captures him. His model has nothing to draw: he is a particle effect.
- **Placing.** A mod keeps its own copy of the asset, as for any other; the copy starts unturned, at its full size.
- **Dialogue.** A character that plays a scene of the game (DodgeBoy, the sad Void, Squawks…) gets one balloon
  (`dialogueKindOfAsset`), or a conversation if chosen; without a line of its own it gets the one-balloon event file too.
- **Export.** `remove: ["Links.<name>", …]` on its `addTalkingNpc` or `copyObject`. A mod with DodgeBoy, from the category
  or captured by hand, also gets one `addVoxelNpcShape` (his body is only in DK Island's shapes; any other map crashes
  without it). `FURTHER_NAMES` (`captureResources.ts`) holds the files he uses under names his pack does not give.

Tests: `tests/viewer/gameNpcList.test.ts`.

## The viewer (`editor/viewer/`, `editor/renderer/`)

The look follows the design charter (`docs/DESIGN.md`): the tokens of `ui/tokens.css` (shared with the patcher) and `editor/renderer/style.css` (the editor's own) for the page, `THEME_3D` (`editor/renderer/theme.ts`) for the 3D view; no colour, radius, font size or shadow is written by hand outside them.


**The window.** A light theme: the 3D view fills the window down to the status bar, and the menu, the tool bar (left)
and the info window (right) float above it. The menu, in icons: open a mod (its `map` and `scenario` say what to show), save and install
(save writes the mod's edited details, see below; install is greyed out until the editor edits), and the scenarios of the mod's map (clapperboard): a mod changes one map, so the
editor shows no other. No map opens by itself at start (only one given on the command line): the start screen lets the user
choose. The window is in English; its texts are in `editor/renderer/strings.ts`. Four edit modes
(`editor/viewer/editModes.ts`): **Scene** (what the game draws: the final terrain and the objects that have a model; open by
default), **Source** (what makes the terrain: shapes that add or dig, terrain tools, eraser pieces, pieces already in a
precomputed terrain; view only where the game does not read them), **Area** (the invisible volumes of the AreaList, which
give their inside an effect: water, death, camera, music…, and the wet zones of the voxel list) and **Action** (switch
logic, watchers, intro cameras, effects, lights, and the objects without a model). Only the elements of the current mode can be clicked; the scene stays drawn in the other modes,
see-through: dithered with a clustered-dot matrix (4 × 4 by default; 2, 4, 6, 8 or 10 on the Parameters page) (whole pixels, no blending, so
the boxes behind or inside it stay clear; `withDither` in the viewer); the sources show in the source mode only (elsewhere they would be drawn over the terrain they make), the boxes in the area mode only, the logic in the action mode only: one element, one mode, the same table for Create's own blocks (`editor/viewer/placementModes.ts`, a test holds it whole). A RecycleVoxel is in the scene and source modes; the cameras and the regions are in every mode. Object markers grow with their distance to the
camera, to keep at least 9 pixels on screen. The info window never opens by itself; it takes a third of the width,
and while it is open the picture is moved (`camera.setViewOffset`) so that the point the camera turns around is in the
middle of the two thirds left, which is also the middle the labels move away from. It has two tabs: "Properties" (first),
the selected element, which a selection in the view opens (a click in the list selects but stays on the list, its row highlighted); and the list of the current mode's elements (named after the mode:
Elements, Sources, Areas, Actions; the mod's elements first, with a search; `groupByName` puts the elements of the same name in a fold with their count, filled when it opens, so the whole list is shown with no limit).

**Floating labels.** Boxes often overlap, so in the Area mode each one has a small numbered label floating above its top
(at its center when the top is out of view); its number also shows in the info window. The terrain tools of the voxel
list (`terrainToolRole` in `editor/viewer/editModes.ts`: adds, digs, material "rainfalls", material changes, wet areas,
mesh hints) would cover the terrain with big volumes: in the Source mode each one is a small icon at its center
instead (green « + », red shovel, blue cloud, paint pot, drop, grey gear), and the volumes are drawn see-through with
their edges, like the boxes in the Area mode (where the wet zones go). A click on a label
or a volume selects its element. Busy maps have hundreds of labels:
the labels follow what the user looks at (`labelAppearance`): full size near the camera (120 map units), smaller farther (zooming out shrinks them),
small squares of their colour far away (still clickable), however far; at most 60 labels at once (all the squares);
squares stay right on their element and may overlap, only labels never overlap; the selected one always shows, full size; and the "Tag" toggle next to the info button (a filled square with a slashed zero, or the L key) shows or hides them all. A toggle that is off (Mod highlight, Slice, Tag, Info) is crossed out with a "/", and its tooltip says what a click does ("Activate tags (L)" or "Deactivate tags (L)"); the interface icons are in greys. The colour code is red (`MOD_COLOR`) for the mod, blue-violet (`ORIGINAL_COLOR`) for the original level: the selection outline takes the selected element's colour, and the terrain materials list has a dot for each side that uses the material. "Mod highlight" (a screw and a nut, or the M key; off by default) puts a blue-violet veil over the original level (lighter) and a red veil over what the mod adds or changes (the veils are dithered, not blended, so their colours stay pure; they use the dither pattern inverted, `ditherTest(size, true)`, so they take the pixels that the dithered terrain leaves free) (`SceneObject.addedByPatch` and `changedByPatch`, the latter found by comparing each object of the game's scenario with the patched one): a see-through red copy of each piece and box drawn just in front of it (one material per mode, lighter for the big boxes and in the other modes, never picked by a click), red-lit markers, and a red ring on their labels. The labels never overlap each other and avoid the floating windows (`editor/viewer/labelLayout.ts`: the selected
one first, then from the middle of the view outward; a label that must move slides away from the middle, along the
line from the middle through its wanted place, so zooming never makes it jump to the other side of a neighbour), so
each one can always be clicked; a thin line ties a label that had to move to its box. Eraser pieces (`IsEraser`, `core/voxel/carve.ts`): they dig into the pieces they overlap (boxes from the descriptions only, `pieceBox`), and are not drawn; a dug piece gets its own mesh (`carvedPieceMesh`, asked by Id): each sample of its grids keeps `min(piece, 1 − eraser)`, the eraser read trilinearly through both placements (rotation Z·Y·X, as `placeAt`), then surface nets as usual. An eraser digs into every piece it overlaps, except the breakable fragments (`VoxelBreakFragmentMapParts`, `isCarvedByErasers`), which the game leaves whole. Terrain materials, while textures are not shown, take colours that never look alike (`materialColor`): each material met takes a colour of 16 well-separated hues (Kelly's colours of maximum contrast, without near twins) that no other material has yet, the usual ones their telling colour when it is free (Grass green, Rock orange, BaseRock purple…), kept for the whole session; the Voxels list shows each piece's colour as a small square (a rainbow one for several materials). The slice (`editor/renderer/sliceTool.ts`): a group holding a red 1 × 1 frame (stretched in X and Y only, for display; its middle is clear; its sides are four thin cylinders outside the group, resized each frame to stay 4 pixels thick on screen: three's wide lines have broken types with our strict settings) with a tag at each corner, its arrow outside the group (the kept side), three's TransformControls for its handles (once a tag is clicked, it has its own two handles at once: an arrow that pushes it along its normal, and the turning rings; where both could be grabbed, the arrow wins; the move, rotate and scale tools of the bar give their usual handles instead, the selection tool gives its own back; a click elsewhere leaves it; the orbit stops while a handle is dragged, and a press on a handle is not a click on the scene), and a `THREE.Plane` that is the cut. While it is shown, the materials of the terrain pieces and of the object markers (and the red veil of the terrain) get it as a clipping plane and the objects become double-sided (their back faces, only seen through the cut, are drawn hatched by the same shader as the dither, `cutHatch`). The terrain pieces overlap each other (a piece through another, a piece in another's hole), so their inside is one hatched cap on the plane instead: every piece part has two copies that only count in the stencil buffer (+1 for its back faces, −1 for its front faces, cut by the plane, no colour, no depth), then a huge plane on the cut draws the hatching where the count is not zero, and clears the stencil after itself; the renderer and the outline's render targets have a stencil buffer for it, and clicks ignore what is on the hidden side (`cutAway`). Boxes and areas are not cut. Each time it is turned on, it comes to the middle of the view, facing the camera, its kept side away from it (what is right in front is cut open), unless the "Hide" button of its Properties hid it (then it comes back where it was); opening another map turns it off. The shapes of the voxel list make terrain too (`editor/viewer/modifierTerrain.ts`, computed by the main process, `areaTerrain`): each shape that adds matter (`CubeWrite`, `SphereWrite`, `CylinderWrite`…) becomes a density grid in its own stretched frame, in its own material (`MaterialType`, `MaterialTypeSlotId`), dug by the digging shapes that overlap it (`carveGrid`, as the eraser pieces), then meshed by surface nets; their order (`Priority`) is not used yet. When the map's terrain is precomputed (every field of its `VoxelField` list has its `Voxel/Const/<scene>/<field>/` files), the game loads it ready-made: it reads none of these shapes, and the terrain pieces of the voxel list whose `IsCreateActor` is not true are already in it (measured: 58 of 59 in the rhinodrome, 1,100 of 1,194 in Ground, 404 of 416 in the lake). These elements are "sources" (`SceneObject.isSource`, computed by `sourceObjects` in `editor/viewer/viewerSession.ts`): they go to the source mode, shown only in that mode (elsewhere they would be drawn over the precomputed terrain), view only (no move, rotate or scale), and the shapes among them make no terrain in the editor. The pieces with `IsCreateActor: true` and the voxel pieces of the object list are created by the game apart from the precomputed terrain: they stay in the voxel mode. In the game's 168 maps, the fields of a map are all precomputed (21 maps, the big worlds) or none (147: challenges, battles…), and no map has shapes without a field. Where none is precomputed, the game builds the terrain from the shapes when the map loads, and nothing is a source. The voxel mode draws it as terrain (`loadAreaTerrain`); a click on it selects all of it at once, and its Properties say what it is, how many shapes add and dig, with a Hide button; the last toggle of the tool bar hides or shows it (remembered).  The sinkholes are drawn in the object mode (`sinkholes`, `loadSinkholes`): the game takes a hole under each peg (`SinkholeGenerator`) and digs it only when the peg breaks, so the terrain has none; each peg gets a see-through shaft under it (the `Sinkhole` held in its links), with the size the game computes when it starts a hole: a radius of 5 m per unit of the larger of Scale X and Scale Z, a depth of 5 m per unit of Scale Y, down from the hole's Translate. The peg itself and the ring around the hole are game models, drawn with the other objects. The precomputed terrain of a scene is drawn too (`core/voxel/voxelConst.ts`, `voxelFields`, `loadVoxelFields`): the fields of the map's `VoxelField` list, read from `Voxel/Const/<scene>/<field Id>/` (Info, chunk bitmap, ZSTD chunks of 8 × 8 × 8 cells in the order x + 8y + 64z; density ≥ 128 inside, byte 1 = material in `MaterialTable.bin`, names of 40 bytes), averaged under the terrain detail's sample budget (a block takes the material most of its surface cells have), meshed and split by material, then placed with the middle of the field at its Translate and turned by its Rotate. Its edge files (`ehead.bin`, `ebody.bin`: same chunks, 9 bytes per cell, the crossing of its edges towards +X, +Y, +Z, each with its normal) give a point and a normal for each crossing; gathered by block (`core/voxel/dualContouring.ts`, `HermiteBlocks`), they place each block's vertex where it best fits their planes (dual contouring, as the game's materials ask), which keeps the sharp edges that the average of the crossings rounds off; a block without points keeps that average. Pieces that the game shapes itself (`InitShapeType: Primitive` in their VoxelParts setting: `piecePrimitive`, read by `primitiveOf` in `editor/viewer/viewerSession.ts`) read no geometry file, even when their setting names one (Wild's rotating fragments name one marked unused): they are drawn as a cube, or a cylinder with `PrimitiveType: Cylinder`, 1 m across and centred, stretched by their Scale, which is their size in metres (`addPrimitive`; the centre as their origin is not checked in game). A material change piece of the voxel list is a source in a precomputed map, even with a geometry of its own (its effect is in the precomputed cells). A minecart's rails are drawn in the scene mode (`editor/viewer/railGraph.ts`, `railGraphOf` in the main process, `addRail` in the window): the graph its "GraphRail" link holds, each edge a teal tube 0.7 m thick along its cubic Bézier curve (node, two control points, node; the nodes found by their Guid), a small ball on each node, a bigger white one on the forks and merges (two rails out or in), an orange block on each station (its "Minecart_Station" links); all of a cart's are merged in a few meshes, and a click on them selects the cart. A `MapModel` (a model of the in-game map: a floor's partition, the edge of the terrain for the map) is drawn as a marker in the action mode, not as scenery. The sky and the distant views (`isDistantView` in `editor/viewer/editModes.ts`: the class DistantViewParts, or a unit named …DistantView…, such as Wild's clouds of floor 1's ceiling, 7.9 km wide, made to be seen from below) are dithered like another mode's terrain (the "See-through" parameter) and cannot be clicked, unless the "Sky and distant view" toggle of the menu is on (off by default, remembered): their models get materials of their own (`distant` in the key) and `applyLook` lowers their opacity; `pickAny` skips them. Material change pieces (`VoxelMaterialChangeEditParts`: their volume turns target materials of the terrain into an output, `core/voxel/materialChange.ts` reads their lists; `VoxelMaterialChangeArea` uses the same lists under other names) are drawn, visually only, in one of their outputs: the first, or the one chosen in their Properties ("Shown as", `changeOutputs`); the terrain around them is not changed. Create's copies of them have the same "Shown as" (`elementSections`, shared with View; their rule read from the catalogue's fields by `materialChangeOf`, `capturedAsObject`; `setCreatePieceLook`, `showCreateChangeOutput`: one choice per element, View's drawing of it follows). The buttons of the Properties (such as the slice's Hide) are light grey, to stand out. With nothing selected, View's Properties tab shows the hint and, in the scene mode, the terrain materials; the mod's details left View on 2026-12-04 (it only opens the game's worlds now) for Create: with nothing selected, Create's Properties show the session's mod details as fields (`modInfoForm`: name, number of layers, author, version, description, contact, website; `ModInfo`, `withModInfo`, kept in the session's document as `info`, read and checked by `readModInfo`, an empty text absent), then the hint and the terrain materials. Over a game world ("Risk it", a `gameLayer` document), where the mod lives with the game's own elements, the copies carry a red "MOD" mark before their name, in the list and the Properties' title (`modMark`). View's own saving of a mod's header (below) is kept in the code, unreachable while View opens no mod. While they differ from the file and are valid (a name, an author, 1 layer or more), the Save button of the menu is enabled; it writes them into the mod's own file (`saveModDetails`, only for a file the user opened): `withPatchDetails` (`core/bnzon/patchHeader.ts`) rewrites only these header values in the patch's text (an empty version, description, contact or website takes the key out), so the operations stay exactly as written; a .bnzmap is packed again with its assets; the file is written whole next to it, then put in its place. Selecting an element leaves the camera where it is; a double click, in the view or in the list, comes close to it (`goCloseTo`, the camera keeping its direction), in View and in Create (`focusCopy`). View and Create are twins: their info windows share one list (`fillElementList`, `ListEntry`): its tab is always "Element"; every element loaded, whatever the mode (View) or every copy and tunnel (Create), the count of matches at the top, the search reading the name, class, unit and Id, the pinned ones first (tunnels, pinned copies), then the others, those of the same name in a fold filled when it opens, each row with its materials' colour square (`materialSwatch`; a copy's slots as chosen), its name and, lighter at the right, its kind (`elementKind`, `editor/viewer/elementKind.ts`: Piece, Eraser, Write, Dig, Rain, Paint, Wet, Hint, Area, NPC, Switch, Camera, Sky, Object, Marker); choosing an element or a copy of another mode switches to that mode. The list is no longer made again when the mode changes, and when it is (a click in Create, a search), the folds open stay open (`details.result-group[data-name]`). The link lines are drawn last (`renderOrder` 1000, no depth test), so that the see-through boxes do not cover them; they stay 1 pixel wide (WebGL's lines). Create's copies have View's floating labels (`addCopyLabels`: a number over each area, the role's icon over each zone; `FloatingLabel.environment`, each environment shows its own; their numbers in the copy's title, `copyBoxNumbers`), and with nothing selected in the scene mode both list the terrain's materials (`sceneMaterials`: View's pieces, or Create's copies and the game world under them when shown). While link lines are drawn, a legend at the bottom middle of the view names each colour drawn (`showLinkLegend`: linked to it, uses a switch it turns on, uses a switch it reads). The move, rotate and scale tools of the bar act on the selected element in every mode but action (the 234 maps of the game move, turn on three axes and stretch per axis the elements of the four other modes): three's TransformControls on an invisible stand-in (`handleStandIn`, `updateTools`, `moveElement`; moved along the world's axes, turned and stretched along the element's own; the stretch and the turn are not three's but follow the mouse, `startHandleDrag` and `followPointer` with the math in `editor/viewer/handleDrag.ts`: the stretch follows how far the mouse went along the grabbed arrow on screen, outward from the middle (either arrow of an axis, pulled away from the middle, makes it bigger; three divided by the press's distance to the middle and flipped the element when the mouse crossed it), 250 pixels doubling or halving it, never below 0.01, never flipped; the turn on a ring follows the mouse's angle around the element's middle on screen, counted on and on, so once round is a full turn, and a ring seen nearly edge on (within about 15°, `RING_EDGE_ON`) is slid along instead, its grabbed point following the mouse (three turned by how far the mouse went across the ring, so going round it turned the element there and back, stuck near 180°); the free turn stays three's; a move three skips (it missed three's invisible plane) is followed all the same; the same for Create's copies); the moves wait in `movedPlacements` and Save writes them into the mod (`saveMod`, `core/bnzon/transformEdits.ts`: one setField per changed axis of Translate, Rotate or Scale, for the scenario shown, at the end of the operations; moved again, its value changes; moved back, it goes away). A piece dug by an eraser is not dug again when one of them moves. Shift+click (in the view or in the list, in every environment: `selectionAfter`, `editor/viewer/selection.ts`; Create's copies in `copySelection`, the last one being `selectedCopy`, which the Properties and the tools act on; Delete removes every selected copy, `deleteCopies`) adds an element to the selection, or takes it out (`selection`; the last one chosen is the one the Properties show and the view comes to; all are outlined). The tool bar has, below a line apart from the tools, an "Isolate" toggle, in every mode and both environments (Create's: `isolatedCopies`, `applyCopyIsolation`, the other copies, their baked terrain and the game world hidden; each environment isolates its own): only the selected elements stay drawn (the other drawings of every mode are hidden, the other object markers shrink to nothing, the links and the other tags are hidden, and what is hidden cannot be clicked) until the toggle is turned off or another map opens. The menu's "Boxes" toggle (after the tags' toggle, a wire cube; every environment and mode, `setBoxesShown`, remembered; it replaced, 2026-12-04, the tool bar's toggle of the source mode only): off, every see-through box is hidden and cannot be clicked: the zones of the voxel list (rains, digs, writes…) and the areas, View's and Create's copies alike, the sinkhole shafts (their materials are marked `userData.box` by `boxMaterial`, and `applyLook` does not draw them), the mod veil over them, a RecycleVoxel's box B in View and in Create (`showRecycleTargets`: its block, edges and label; box A, solid, stays), and all floating tags (they belong to boxes). The menu has, right after the environment menu, the three wide buttons of the View environment (`fillViewButton`): each shows its picture, its name and, lighter, what it shows now. Choosing in them loads nothing (`viewChoice`): "Map" (the Earth) unrolls the worlds of the game (`core/game/gameWorlds.ts`, read once the install folder is known: the 20 layers in the game's order, then DK Island, `IslandLevelStage`, which has a sheet but is not in the layers' list, `WORLDS_AFTER_THE_LAYERS`), and choosing one sets its scenario 1 and its default sublayer; "Scenario" (greyed while no map is chosen) unrolls the scenarios of the chosen map, a world's with when each one comes in the story, another map's by number; the sublayers of the chosen map and scenario are read from the game without opening it (`sublayersOfScenario`, main process: only its FloorArea_Area zones). "Load", after the three, is blue while the choice differs from what is loaded (the buttons' values are then in italics): it loads the choice (another world closes the open mod, as its × does); after a load, the buttons show what was loaded. The mod buttons (open, save, install) belong to the Create and Export environments: they are hidden in View (their code stays, `hidden` in index.html), and the map's name is no longer repeated in a chip next to them (the Map button shows it). A mod given at start (the last one opened) is still loaded at once. "Sublayer" unrolls the floors of the chosen map (`editor/viewer/sublayers.ts`: the heights of its `FloorArea_Area` boxes, by `FloorIdx`; greyed when the map has fewer than two). Only one sublayer is loaded at a time: a map with several is chosen on its first, and Load opens the map again with the sublayer chosen. Only the elements whose height is in it are drawn and listed (`isLoaded`; the game gives no floor to its elements; all stay known, for links and captures), and the main process meshes only the precomputed fields whose box reaches into it (`voxelFields(heights)`, each field meshed once and kept until the map changes). Measured in Wild at detail 4: everything 13.3 s and 5.7 M triangles; sublayer 1 5.0 s and 3.6 M; sublayer 2 8.3 s and 2.2 M; sublayer 3 0.1 s. The view is also cut to its heights (two planes in `renderer.clippingPlanes`, for every material; clicks and tags ignore what is cut, `outsideSublayer`), and the drawings wholly above or below it are hidden (`hideOutsideSublayer`). "All sublayers" is offered only when the Render parameter "Can show all sublayers" is on (off by default; a red warning under it says it is heavier). The catalogue's pictures are drawn without the cut. There is no start screen: with no install folder, an alert over the view (no veil) says so and leads to the Install folder topic of the Parameters. The wheel zooms toward the cursor (OrbitControls' `zoomToCursor`), which multiplies the distance to the point the camera turns around and puts that point back in front of it: zoomed in again and again, the point came onto the camera and the wheel and the move barely did anything any more (a camera 11 km away after a flight in first person could not come back). So when a zoom starts (no wheel for 300 ms), the point goes at the depth of what is under the cursor, or, from outside the scene, at least at the depth of its middle (`orbitDepth`, `editor/viewer/orbitDepth.ts`); a camera saved stuck on its point turns again around a point 50 m ahead (`putCamera`); leaving first person turns around what is in front, and the camera saved in first person (a session, another environment) looks ahead of itself instead of keeping the point of before the visit. The camera toggle of the menu (with the other toggles, after the sky one; one click, pressed while on) switches between the editor's camera and first person (`editor/renderer/firstPerson.ts`: three's PointerLockControls; the keys by their place, `KeyboardEvent.code`: W A S D, Space up, C down, Shift faster; a free flight, no gravity or collisions; the editor's keys and clicks wait meanwhile). The Create environment (red, as mods are against the game's violet-blue: a creation is a mod; `body.env-create` gives its colour to the View buttons, Load and the catalogue's highlights through `--environment`) places copies of catalogue assets in the map shown: a click on a card takes the asset (outlined), a click in the view places a copy where it hits the scene (`placeAt3d`), Escape lets it go, Ctrl+Z removes the last copy, Delete removes every selected copy, the right-click menu's Delete the copy clicked (`withoutPlacements`, `deleteCopies`; not while typing in a field, not the sublayer's own tunnels); the right-click menu of a copy of a group also offers Ungroup (`ungroupCopy`, `editor/viewer/placementAsset.ts`): the copy keeps the group's first element (its id, dialogue, cell size, that element's dig depth), each other element becomes a new copy where the group drew it (copy · first⁻¹ · element, read back as place, turn Z · Y · X and stretch; an element sheared by an uneven stretch keeps its exact place, its turn and stretch the nearest); the catalogue does not change: an ungrouped copy names its element (`ModPlacement.element`) and `placementAsset` gives it as an asset of its own (its drawing, Properties and preview use it; the first element keeps the group's dependencies); copies of areas, zones and simple shapes are drawn as View draws them, a see-through volume with its edges (`boxFill`, `boxEdge`), shown only in their own modes, as in View (sources in source, areas in area and action; `showCreateModes`), and a hidden one cannot be clicked (`shownInView`); the cards of the assets used get the red dot. The work (`editor/viewer/createDocument.ts`, `CreateDocument`: one map and scenario, its placements) is turned into a .bnzon patch (one `copyObject` per copied element, the element and, when captured with them, its placed dependencies, each with an Id seed of its own, `<placement>/<original Id>`, their links between them redirected by `linkIdSeeds`, moved by the offset of the placement; one `addPreloadEntries` with the assets' preload lines) and the map opens again with it applied in memory (`openScene` with `patchText`, checked by the patcher's parser in the main process; the camera stays): the copies show as a mod's additions. Not yet: saving the creation, turning or moving a copy, texts and banana lines. Terrain preview (`editor/viewer/terrainPreview.ts`, only to see: nothing goes into the mod or its .bnzmap): Create's menu has a plain "Bake" button at its right, before the modes (`bakeTerrain`), enabled in the scene mode only; while it bakes, the status bar's loading bar shows how far it is (`showBakeProgress`, behind a map's load when one runs): the main process tells it ("viewer:bakeProgress", 0 to 1) as each rain starts, weighed by its drops, reading and meshing a piece counting for a quarter of its drops (`paintRainfalls`'s `onRain`); the window turns the open mod into jobs (`previewJobs`: one per copy of a voxel piece, with every rain copied in the mod, read from its element by `readRainfall`, a group's other rains carried by the copy as Create draws them, painted so that a rain painting the material another rain lands on comes first, seed `<copy id>/<element Id>`); the main process checks them (`readPreviewJobs`), reads each game piece from the player's game, makes it again on the copy's cells, paints the rains as the patcher does (`paintRainfalls`) and meshes it (`buildShapedPieceMesh`: the same .vgeob reading as a game piece); drawn as Create draws pieces, it replaces those copies in the scene mode while it matches the mod (the jobs' text); otherwise it is hidden (its button's tooltip says it is out of date). What only the painter reads is kept on the copy in the session: `cellSize` (a piece: one of the game's sizes, `PIECE_CELL_SIZES`; absent, 1.2 m, `DEFAULT_PIECE_CELL_SIZE`, chosen in game on 2026-12-04: finer is barely better and much bigger), `materials` (a piece: slot → slot, `withPlacementMaterial`; the patcher renames the piece's slots before the rains, two slots made one are joined, `withPieceMaterials`; whether it breaks follows the material, never an option), `priority` (the element's `Priority`, written by the scripts into the copy; empty or the game's own, absent) and `digDepths` (rains: metres by element Id), set in the copy's Properties. The cell size menu says the file's size for each choice: the main process measures the default one (`pieceFileSize`: the piece made again, compressed), the others are estimated from it as bytes · (1.2 / size)² (measured on the rhinodrome's island: 70, 96, 164 and 380 KB at 1.2, 1, 0.75 and 0.5 m). A piece's Properties, in View and in Create, list the rains that paint it ("Painted by", `paintersOf`, `editor/viewer/piecePainters.ts`: the rains whose area reaches the piece's box and land on one of its materials, or on one another of them leaves; Create's rows select the copy of that rain); the patcher's scripts read the same values and the same seeds, so the preview shows what will be installed. For checks by developers: `BNZ_VIEWER_CAPTURE_CREATE=1` places the catalogue's newest asset at the middle of the view, `BNZ_VIEWER_CAPTURE_SETTLE=<seconds>` waits before the picture. `BNZ_VIEWER_CAPTURE_SESSION=<file>` opens that session in Create without its dialog (`bnzSessionCheck`), `BNZ_VIEWER_CAPTURE_LOAD=<seconds>` waits for its map before the mode is chosen; with `BNZ_VIEWER_CAPTURE_STATS`, the file also lists the volumes of Create's copies as drawn (`bnzCreateZones`: copy, mode, box, opacity of each material). Create's drawings are kept for their assets across maps, so their materials are too (`createDrawing`: `clearScene` keeps them; freed, the zones of a session opened before its map loaded kept the look of the mode they were made in, nearly invisible). The Dialogue tab of a copy's Properties is shown only for an NPC (a copy whose dialogue the session keeps); its game switches (`SwitchRef` of kind "game": only their Id, an older session's "label" is read and left out) are named by an explanation in English made from what the maps known to the editor do with them (`explainGameSwitch`, `editor/viewer/gameSwitchExplanation.ts`: the classes of the elements that turn it on and that read it, from the catalogue's links and the map shown, and the start of its Id); the game's own comment on a switch, in Japanese, is neither shown, nor translated, nor kept: the editor stores nothing of the game's texts. Its "Clear all dialogs" button, after a confirmation, empties every line of the selected NPC only, in every language, its switches kept (`clearAllDialogs`, `withoutTexts`); the other NPCs keep theirs. In style.css, `[hidden] { display: none !important; }` makes the `hidden` attribute always win over an element's own `display` (a tab's or a button's showed them again); `tests/viewer/styleRules.test.ts` checks it stays. The environment menu at the left end of the menu (`editor/renderer/environmentMenu.ts`) says what the editor is for right now, View, Create, Script, Import or Export: a button with the environment's picture, its name and a small arrow, in the environment's own colour (`--environment-<id>` in style.css: View is light blue), that unrolls the list of environments. The slice and the mod highlight toggles are hidden (no use in this form; their code stays, `hidden` in index.html, and their shortcuts S and M are gone; the mod highlight always starts off). The gear at the right end of the menu opens the Parameters page (`editor/renderer/settingsPage.ts`): while it is open the 3D view, the tools and the info window are hidden (`body.settings-open`, only `visibility`), the menu and the status bar stay; a white window has the table of contents (Install folder, Controls (under two big titles, Mouse then Keyboard), Transparency, Render, Size, Window, Save, Language, Kongrade Patcher, and About, always last: the app's version from package.json, the recomp's and the game's from `dkb-install.json`) on the left, a thin rule, then the options of the topic clicked. The parameters (`editor/viewer/appSettings.ts`) live in the personal settings file with the install folder; the window reads them with `settings()` and changes them with `changeSettings()`, which the main process accepts only for interface choices and only to listed values; folders are only chosen in dialogs of the main process. The interface size is a zoom of the window (`setZoomFactor`, applied by the main process); the terrain and the object markers are dithered in the other modes ("See-through" sets both); the dither pattern comes from `clusteredDitherMatrix(size)` (2 × 2 to 10 × 10; its 4 × 4 is the pattern the viewer always had) and is compiled into the terrain shader (the program cache key has the size). On the "Full" step of the terrain detail, a red warning under the slider says how heavy it is (measured in Wild: its terrain pieces go from 4.3 to 18.3 million triangles, about 6 s to 53 s and 2 GB more in the main process). The Transparency topic shows three fruit paintings (`editor/renderer/fruits/*.png`, CC BY-SA 4.0, credits in `CREDITS.md` there and under the paintings, in the Transparency topic) dithered pixel by pixel like the view, with soft drop shadows (dithered too) and zoomed on where they overlap (`FOCUS`, `ZOOM`): they were made once from Wikimedia Commons photos (cut out of their plain backgrounds, a sticker painted over, then repainted in brush strokes of the photo's colours); the photos are not in the project. The zoom speed (`zoomSpeed`, 0.2 to 3) is OrbitControls' own, as the move speed (`panSpeed`, same range, a slider under it,; both share one test area on their right, where a drag moves the cube by the drag times the move speed: at 1, OrbitControls keeps what is under the cursor under it); in that area the wheel zooms a flat isometric cube with `wheelDistanceFactor`, the same formula as OrbitControls (0.95 to the power of the speed for each 100 of wheel delta), and puts it back to its first size at each move of the slider. The keyboard shortcuts are parameters too (`hotkeys`: an action → a key, `hotkeyOf` says which keys may be one: a letter, a digit, a sign, F1 to F12); a key given to an action is taken from the action that had it, so one key always does one thing; Escape is never a shortcut (it closes the page, or cancels the key being set), and the tooltips of the modes and toggles show the current keys. Keys 1 to 4 choose a mode (scene, source, area, action), I shows or hides the info window, L the labels, M the mod's veil, S the slice, R the game render. The mouse: left drag turns,
middle drag pans, the wheel zooms toward the point under the cursor (`zoomToCursor`); the right button does nothing yet (kept for future menus). The Render topic also has "Terrain detail" (`terrainDetail`, a slider over the steps of `TERRAIN_DETAILS`: 0.5, 1, 1.5, 2.5, 4 (by default), 8 and 16 million cells, then Full): the most samples one material of a piece keeps before it is averaged into blocks (`maxSamplesOf`; settings saved with the former Light, High and Full become 1.5, 4 and Full), passed to the session (`setMaxSamples`, which forgets the meshes made), and the window opens its map again when the slider is let go. Next to the slider, a small 3D preview (its own WebGL renderer, made once and kept) shows a teapot made of simple shapes (`editor/viewer/detailPreview.ts`: a body, a lid, an S-shaped spout and a thin handle, sampled on a fine grid of 96 cells across) averaged into the blocks a big piece of 30 million cells gets at the step (4, 3, 2 or none), meshed like the pieces; it follows the slider at once. Measured on the rhinodrome: Light 0.5 s and 1 s to mesh the precomputed terrain and the pieces, about 0.8 million triangles; High 0.7 s and 2 s, 1.5 million; Full 2.7 s and 14.8 s, 5.4 million. With the option `spaceSwapsDrag` (Parameters, Controls, Mouse, off by default), holding Space swaps the buttons that rotate and pan (`updateMouseButtons`; a drag already started keeps its action; releasing Space or leaving the window restores them).
The thin status bar shows the mode, the position under the mouse and the loading state. The selected element gets a black
outline that follows its shape, in every mode (`OutlinePass`, only drawn while something is selected; a selected marker
gets an invisible box of its own to outline).

**Two processes.** The main process (`editor/main.ts`) reads the game and answers requests. The page (`editor/renderer/`)
only shows: it has no access to files or to Node.js, and gets data through the bridge `window.viewer`
(`editor/preload.cts`, the `ViewerApi` of `editor/viewer/sceneData.ts`). Every request is checked by the main process: a
map must be one of the game's maps, a creation must be a file that the user chose (in the dialog or on the command
line), a piece name must be a plain name. The page's security policy only allows its own files; its import map (where
`three` is found) is allowed by its hash, which a test checks.

**The scene** (`viewerSession.ts`). `openScene` reads one scenario of a map: every object of its lists (position,
rotation, scale, links, all fields), the switches 🔠 seen in the links (with the objects that turn them on and the
ones that use them), and, for voxel objects, the geometry they show: the actor's own VoxelParts setting in its pack,
following `$parent` (a pack can hold the settings of several actors: a piece of a patch keeps those of its model).
With a creation, the patch is applied in memory first, in **preview mode** (`ApplyOptions.forPreview`): the files stay
uncompressed and the data files are not written, since the view does not read them. Opening the rhinodrome with a
sub-floor takes about 5 s instead of 25 s.

**Meshes** (`core/voxel/voxelMesh.ts`, `pieceMesh.ts`). A piece is never fully decoded: its .vgeob runs are averaged at
once into blocks of k³ cells (k chosen to stay under 1.5 million samples per material), then drawn with surface nets.
The 60 pieces of the rhinodrome with the sub-floor (2.2 million triangles) take about 2.6 s. Each piece is meshed once
and shared by all its placements.

**The app's icon** is `editor/icon/app-icon.svg` (a banana and a hammer crossed, on a red rounded square); `app-icon.png` (256 pixels) and `app-icon.ico` (16 to 256 pixels) are drawn from it, which the window uses (and Windows' taskbar, through the app's own AppUserModelID).

**Checks by developers.** With `BNZ_VIEWER_CAPTURE=<file.png>` (and `BNZ_VIEWER_CAPTURE_SECONDS`,
`BNZ_VIEWER_CAPTURE_MODE=<mode>` to choose a mode, `BNZ_VIEWER_CAPTURE_SELECT=<text>` to select the first element
found in that mode, `BNZ_VIEWER_CAPTURE_CLICK=<id>,<id>` to click buttons last, `BNZ_VIEWER_CAPTURE_WHEEL=<n>` to turn the wheel n steps over the labels, or over the zoom test of the Parameters page when it is shown), the viewer shows its info window, saves a picture of itself, puts the user's choices back (mode,
info window, labels, mod veil), then closes.

### The four modes (`editModeOf` in `editor/viewer/editModes.ts`)

Every element goes to one mode: either the game draws it (scene), or it makes the terrain (source), or it is invisible
or purely technical (area, action).

- **Scene**: the terrain pieces the game creates (including the voxel pieces of the object list), the pieces the game
  shapes itself, the objects that have a model (`modelName`); and, drawn with them, the precomputed terrain and the
  terrain that the shapes make where the game reads them.
- **Source**: the shapes (Write, Erase, Dig), the terrain tools of the voxel list (material changes, material
  "rainfalls", mesh hints, paste…), the eraser pieces, and the elements the game does not read (`ignoredByGame`: in a
  precomputed map, the shapes, the tools and the pieces already in the precomputed terrain). Those are view only.
- **Area**: the AreaList, and the wet zones of the voxel list (whether the game bakes them is not known yet).
- **Action**: the logic classes (`ACTION_CLASS`) and the objects without a model.

Keys 1 to 4 choose them. Settings saved with the former six modes have their mode keys dropped, so that the four modes
get their default keys.

### Pictures of a material rainfall (`editor/viewer/rainfall.ts`, `editor/renderer/rainfallPictures.ts`)

The Properties of a material rainfall (`VoxelObjectProcedureRainfall2`, `VoxelObjectProcedureMetaRainfall`), in View
and in Create alike (`elementSections`, shared by both: Create's Properties show all of View's, and more), show under
"Rain" the material it leaves (`MaterialType` and its slot, "Paints" or "Adds" by its effect) and the one it lands on
(`TargetMaterialType`, or any), each with its colour and the game's material it is in the map (`chooseVoxelMaterial`
with the rain's `MaterialPresetKeyName`: View's presets, or those of the map Create's asset was captured in), then
under "Decor" first the decor "already in its area" (`decorUnderBlock`, "viewer:decorUnder", `core/voxel/placedDecor.ts`:
the instances of the level's `ClusteredRendering/StageData/<stage>/<stage>Scenario<NN>.ProceduralPlacement.byml` inside
the area as the painter takes it, `rainfallAreaOf`, 10 × Scale, by model; the level and scenario are View's map or the
map Create's asset was captured in; the main process keeps the last level read), then the game's settings of decor
for the material it leaves (`materialDecorBlock`, asked once per material from the
main process, "viewer:materialDecor", `core/voxel/materialDecor.ts`): the placements of
`ClusteredRendering/MaterialSettings.alsarc.zs` naming it (`MaterialName` or `AdditionalMaterials`), their
"Static" models (`StaticSettings`) and "Dynamic" ones (`DynamicSetting`: models with their `PlacementProportion`,
`DynamicPlacementProbability`, `PlacedModelsMaxNum`; 70 placements of 203 have one, none of Grass050's). What each
does is not known; seen in game (2026-12-04): Grass050 painted by a mod's rains gets tall grass, the bare piece none, then under "Dispersal" three small pictures drawn from its own values: seen from above, the drops on their grid
(`CheckInterval`) with the straying of the middle one (`CheckIntervalRandomRange`), all at one scale; seen from the
side, the surfaces that get the rain (slopes up to `EditThresholdDegree`) and the dry ones (too steep, or under a
ceiling closer than `CeilCheckLength`); one drop, its size (`ShapeWidth`, `ShapeHeight`), upright or along the
surface (`IsUseHitNormal`), colouring the surface (`VoxelEditMode` 3) or adding matter (0). Then the material it
lands on (`TargetMaterialType`) and a note: these meanings are read from the names and values of the settings, not
checked in the game. The pictures take the window's colours (`style.css`).

### An NPC's pose (`editor/viewer/npcPose.ts`, `core/formats/asb.ts`, `core/game/npcWaitLists.ts`, `editor/renderer/npcPosePicture.ts`)

The Properties of an NPC (a class starting with "Npc"), in View and in Create, show under "Pose" its skeleton drawn as
lines (each bone to its parent, a drag turns it around the vertical; `editor/viewer/poseProjection.ts`) playing its wait in
a loop (a button pauses it; 30 frames a second, the game's speed not checked), the wait its row gives, the animation
with its length, and a menu of its other animations (the wait's own first). The main process makes it
(`viewer:npcPose`, `npcPose`): the actor's pack gives its model (its skeleton), the animation files its model setting
names (`AnimArc3`, `ArchivePath` ".../MonkeyAnimation/workspace…": `Model/MonkeyAnimation.anim.bfres.zs`, plus the
model's own `.anim.bfres`), and its animation graph (`Components.AS`, "Work/AS/Root/ZebraA.root.as":
`AS/ZebraA.root.asb.zs`, `readAsb`: its commands and the skeletal animations each leads to). The row's `WaitAnim` is a
place in one of the game's lists of waits, which are not in any data file but in its program: `exefs/main` (an NSO file,
its data segment in LZ4) is read once per install folder on the player's computer (`findWaitLists`, nothing is copied);
the list of an NPC is the longest whose names are all commands of its graph (`waitListFor`; none when two different
lists tie). Proven in game on 2026-12-23: the miner monkey given 2 ("WaitDance") dances. The animation is read whole (`readSkeletalAnimations`, `readCurve` in `core/formats/bfres.ts`: keys with a value
and a slope per frame, joined by cubic Hermite curves, `curveValueAt`; quantized keys, scaled frames; 17 curves of the
game's 1,227,408 are of a kind not understood and left out) and sampled once per frame (at most 1,200 samples,
`animationMotion`): the window gets the bones' positions (`NpcPoseData.motion`) and only draws them. In Create, a "Wait"
menu lists the NPC's waits by their place in its list; choosing one previews it (the picture plays it), and its
"Save" button sets the copy's `waitAnim` (`withPlacementWaitAnim`; the
game's own value takes it out), which the session keeps and the patcher's script writes into the copy (`WaitAnim` in its
`set`). Types shared with the window: `editor/viewer/npcPoseData.ts` (the window does not take in the readers of the game's
files).

### The asset catalogue (`editor/viewer/assetCatalogue.ts`, `editor/renderer/cataloguePanel.ts`, `editor/renderer/assetPictures.ts`)

A right click (without a drag) on an element of the view selects it unless it already is, then opens a small menu at the
mouse with two choices: "Capture" (the element alone: the placed elements its links lead to are left out, the copies
inside its links and its switches stay, being part of its own data) and "Capture with dependencies" (or "… n elements"
when it is one of several selected); the asset keeps which (`withDependencies`; the card's tooltip says "captured
alone"). A capture makes one asset per
element (`captureAssets`): the element as the map has it (Id, list, class, pack name, label, transform, model, links,
fields; the editor's own marks such as "added by the mod" are left out), where it comes from (map, scenario, Id). Each capture is a new asset, also of an element already captured (a cart with
its dependencies for a ride, the same cart alone for decoration): its key is `<map>|<scenario>|<Id>|<time>|<n>`, and its dependencies: the targets of its
links, then of their links, each once; the switches its links name are kept by Id, and the link targets that are not in
the map apart (`missingTargets`). A link holds a whole copy of its target (pack name, class, place, its own links): a
target that is in no list of the map (the barrel cannon's `DemoRegister`, the `CommonPos` points of a cannon target) is
kept as a linked target (`linkedTargets`), and the links inside its copy are followed too (`SceneLink.targetLinks`, read
by `linksOf`, 8 levels at most). What the element, its dependencies and its linked targets need besides is read in the
main process (`editor/viewer/captureResources.ts`, `captureResources`): their camera tickets (the map's camera file, by
`Id.ObjId`), the lines of the scenario's preload list whose file name, up to its first dot, is a name they give
(their actor, model and geometry, the texts of their actor's pack such as an item box's `LifeItem` or a piece's
materials, and of their own fields such as an NPC's event flow; the map's own name, which every element has in
`PlacementFileName`, and names every actor shares, such as `Default`, are left out; lagoon: 1,191 of 1,751 lines tied
to elements, the rest being the map's own: scene, light, sounds, tables, screens, shared voxel materials), their texts (labels `<Id>_…` in the English message archive) and their banana list lines; the
placed ones are also kept as the map writes them (`objects`, tagged JSON, with the copies their links hold). The card's
tooltip counts them.

Each asset gets a picture (`turnaroundPicture`): the element's drawings as they stand in the view (its model's
instances, its piece, its box with its edges, or its marker; the mod's veils left out) are drawn again alone, by the
view's own renderer into a float image of its own (multisampled, twice the final size), from 8 sides turning around it
at 22° above, starting from the front left, with the view's sky light and a sun that follows the camera; one distance
for all the views, the closest at which the corners of its box stay in every one. The linear colours are encoded to sRGB
by hand (`renderer.outputColorSpace` only applies to the screen) and the 8 views of 128 pixels go side by side in one
WebP. An element whose model is not loaded yet when it is captured gets no picture (capture it again later).

The catalogue lives in the user's app data folder (`asset-catalogue.json`, the main process's `viewer:catalogue` and
`viewer:saveCatalogue`; it is checked by `readCatalogue` when read and before it is written), never in the project, since
its pictures are drawn from the game's models. The "+" at the bottom of the tool bar unrolls its panel beside the bar, a
third of the view wide (the view then centres itself between it and the info window, `updateViewCenter`): one card per
asset, the last captured first, with its picture (the first view; while the mouse is over the card, the views turn every
110 ms), its name, its pack, where it comes from and how many elements it depends on; its tooltip has its Id, class and
pack. A × shows over a card while the mouse is on it: it covers the card with a question, and only its "Remove"
takes the asset out (`withoutAsset`, then the catalogue is kept again). A small red dot in a card's lower right corner
marks an asset used in the Create environment (`CataloguePanel.show`'s `used` keys; the question then says so); none is
yet, since Create does not exist.

For checks by developers: `BNZ_VIEWER_CAPTURE_CATALOGUE=1` (with `BNZ_VIEWER_CAPTURE_SELECT`) captures the selected
element and opens the catalogue before the screenshot; `BNZ_VIEWER_CATALOGUE_FILE=<file.json>` keeps that catalogue
elsewhere than the user's own, and `BNZ_VIEWER_PROFILE=<folder>` everything the editor keeps in the user's profile.

### Drawing cost (`editor/renderer/viewer.ts`)

- **Drawn on demand.** The view is drawn while the camera moves (drag, the slowing down after it, gliding to a
  selection, first person), for 700 ms after each key, click or wheel turn, and otherwise 4 times a second only (in
  case something loaded in the background changed it). A still map costs almost nothing to the graphics card.
- **Pixel ratio of the screen.** The interface size zooms the page, and the page's pixel ratio grows with it. The view
  is drawn at the screen's own pixel ratio (the page's ratio divided by the zoom), never with more pixels than the
  screen shows.
- **What costs.** Measured with the variants of `bnzRenderStats` (the same frame at pixel ratio 1, without the models,
  without the terrain): rhinodrome 13.5 ms → 13.9 / 6.5 / 12.5 ms; forest 31.5 ms → 31.5 / 16.5 / 30.3 ms. The pixels
  and the terrain's triangles cost little; the models take half the frame because each object part is one draw call
  (3,000 to 6,000 per frame). Fewer triangles (levels of detail) would not help much; fewer draw calls would.
- **Instanced models.** The objects that show the same model and look the same (same mode, same side for the mod's
  veil, same colour, same terrain material when a part takes one) are drawn together: one `InstancedMesh` per part,
  one instance per object (`buildModels`, `modelInstances`, `instanceSlots`). A click finds the object by its
  instance; the outline and the box of the selection use invisible stand-ins at the instance's matrix
  (`instanceProxies`; their world matrix is updated at once, `Box3.expandByObject` does not compute it from a matrix
  set by hand); a move or "Isolate" sets the instance matrices again (an object hidden by "Isolate" gets scale 0).
  Result, same triangles: rhinodrome 2,969 → 800 draw calls, 13.5 → 5.7 ms; forest 6,042 → 1,012 draw calls,
  31.5 → 11.7 ms.
- **Terrain detail by distance: not worth it for drawing.** Without the terrain, a frame costs only 1 ms less
  (rhinodrome 5.7 → 4.6 ms, forest 11.7 → 10.9 ms). The "Terrain detail" parameter matters for loading time, memory and
  thin details, not for the frame rate; meshing each piece at several details would make loading longer.
- **Loading bar.** While a map loads, the status bar shows a bar: it slides while the map itself is read, then fills as
  the counted work is done (each terrain piece, each model, the precomputed terrain, the shapes' terrain, the
  sinkholes; `loadProgress`, `addLoadWork`, `finishLoadWork`). Textures load later, as needed, and are not counted.
- **Measuring.** With `BNZ_VIEWER_CAPTURE_STATS=<file.json>` next to `BNZ_VIEWER_CAPTURE`, the capture also writes the
  draw calls, the triangles, the meshes, the time of one frame (average of 30, waited for by the card) and the
  triangles held by each mode, by the models and by the terrain pieces. Rhinodrome, scenario 1, whole map, 4K screen:
  3,162 draw calls, 13.8 million triangles (12.4 million of them in the terrain pieces, 1.4 million in the models),
  about 15 ms per frame.

## Tests

- `npm run check` runs the type check, then all tests.
- `tests/game/realEventFlows.test.ts` reads and writes all the game's EventFlow files (dialogues), and checks that the
  cut scenes are refused.
- Format tests (`tests/formats/`) need no game file. They check rules: what is written reads back the same, tables are
  sorted, sharing makes files smaller without changing their content, broken files give clear messages.
- Real-map tests (`tests/game/realMaps.test.ts`) read the user's game files. Without a game installation, they are
  reported as skipped, with the reason. `BNZ_ALL_MAPS=1` checks all maps instead of 4.
- Patcher tests (`tests/bnzon/`) use small invented maps built in memory. `tests/game/realPatch.test.ts` applies the
  death slab change of the validated sub-layer to the real RaceLevelStage map and checks that nothing else changes.
- Every patch and package in `examples/` is checked automatically (`tests/examples.test.ts`): it must be valid, and
  it must apply to the game files when they are available. A package next to a patch of the same name must hold that
  exact patch.
- Voxel tests (`tests/voxel/`) decode and re-encode the voxel data of game pieces (same bytes), and check the shapes.
- `examples/race-test-plateau.bnzmap` was also tested in the game: it loads, and the plateau is in place (new preload
  lines at the end of the list work).
- `tests/game/realPiece.test.ts` applies the test plateau to the real RaceLevelStage map: map entry in every scenario,
  preload lines, actor pack, and enough room for every file in the size table. The game's own size table is rewritten
  with the same bytes.
- `tests/bnzon/copyAndDataOperations.test.ts` checks copies from another map (moving with links, removed links, link
  seeds, camera tickets, links to earlier copies), data values and entries, preload entries, and refused paths.
- `tests/game/realTexts.test.ts` writes back every French message file of the game, and adds a banana name.
- `tests/game/realBananaAndNpc.test.ts` adds a banana and a talking character to the real RaceLevelStage map: objects,
  banana list line in its floor section, texts in the 17 languages, text attributes.
- `tests/voxel/tubesAndAssets.test.ts` checks tubes, the speed-up of shapes against a plain computation, the checks of
  the author's files, and a description trap written byte by byte.
- The validated sub-layer of the first prototype was written again as a package, with the tube and the platform in
  shapes and only the mountain as the author's files: the map, the camera file, the banana list, the three actor packs,
  the three descriptions and the mountain came out **byte-identical** to the prototype's. The tube's and platform's
  voxel data differ a little, as expected: exact circles instead of the prototype's polygons.
- `tests/formats/zip.test.ts` builds trapped zip files byte by byte (our writer refuses to write them) and checks that
  each one is refused with a clear reason.
- Each new check was tried against broken code: a key order that is wrong only when one key starts like another made 5
  tests fail; a patcher that skips the `expected` check made 2 tests fail; a copy that keeps the old identifiers made 2
  tests fail; a scenario filter that ignores the patch's choice made 4 tests fail; a zip reader without the overlap
  check let the shared-data bomb through (1 test fails).

## Measured results

Measured on 2026-11-29, Windows 11, Node.js 24.21, on the game files of version 3.2.0:

- **234 of 234** map archives are rewritten with **identical bytes**.
- **234 of 234** BYML documents keep **exactly the same content** after a round trip.
- **63 of 234** BYML documents are also byte-identical to the game's file. The others hold the same content in another
  order: the game's writer lays out some nodes differently. This does not matter to the game, which follows offsets.
- The writer gives **the same bytes as the Python prototype** on RaceLevelStage, LakeLevelStage, CityLevelStage and
  AppearLavaStage (same SHA-256).
- Checking all 234 maps takes about 124 seconds (`tools/measureRoundTrip.ts`).

## Known limits

- **Writing speed.** Writing a large map with sharing is about 1.7 times slower than the Python prototype: 1.0 s
  instead of 0.6 s for RaceLevelStage, 3.8 s instead of 2.2 s for LakeLevelStage. The identity numbers are built from
  text descriptions, which is simple but not fast. To be improved after measuring, if it slows the editor.
- **Big-endian SARC archives** are not supported. The game files that the project uses are little-endian.
- **SARC archives with unnamed files** are not supported. The game's archives always name their files.
- **Not handled yet by the patcher:** new stages, and texts other than banana names and balloon lines.
- **Objects are copied from the game**, never created from nothing.
- **The plain shapes of a piece (`shapes`) are boxes, cylinders and tubes, all along the axes**: none turns inside the
  piece (the whole piece can turn around the vertical axis). The solids of the Write, Erase and Dig blocks turn freely.
- **Field paths cannot name a key that contains a dot.** No key of the game maps that the project uses has one.
- **View never edits the game's maps.** What has no model the editor can read is drawn as a box, an area as a wire box (a
  cylinder for "Cylinder" models).
- **The size of the terrain's write and erase shapes** (`SdfType`: SphereWrite, CubeErase…) is drawn as if their scale
  were a half size (a radius); not checked in game.
- **Data file operations** (`setDataValue`, `appendDataEntry`) can still change any data file of the game (texts, save
  data list, banana lists): the "one map" rule does not cover them.
- **Rotations in the viewer** use the order Z·Y·X (X first). Most objects only turn around Y; the order of the others
  is not checked against the game.
- **The save folder is stored and shown in Parameters, but cannot be changed there.** The autosave writes the session in its own
  file every n minutes (`viewer:autosaveSession`), never asking, and does nothing while the session has no file.
- **The slice's cut** counts the faces of each piece: a piece that is not closed can leave hatching or gaps where it should not, and the selection outline still follows the whole element, cut part included.
- **Game render** (the "Render" toggle, key R: blocks of colour, or as close as the editor gets to the game's render; its options are on the Parameters page, topic Render, where the texture size and "Shiny materials" work (each material's `MetalnessConst`, its `RoughnessConst` or else the blue of its `_Pnrm` texture — uploaded to the card still in BC7, the card reads it, projected like the colour — and its own rim light, `Rim` and `RimPower`, unless it uses the scene's; metals reflect a neutral room made by the editor, three's `RoomEnvironment`, not the game's sky)): the colour textures (`_Alb`) of the terrain and the roughness of their `_Pnrm`, projected along the world's three axes (the pieces have no texture coordinates) at a base size the user sets (`textureSize`, Parameters → Render: metres of the world for one texture, 0.5 to 16, 4 by default), the texture then repeating more often by each material's own `UvScale` read from the game (the base itself is not in the game's readable files: the terrain material's `tex_mtx_albedo` is the identity, the rest is in the compiled shader); no relief yet (the red and green of `_Pnrm`), no lighting of the game, no environment (sky, fog). The chain slot → material of the game is in `core/voxel/voxelMaterials.ts` (presets of the scene, nature lists) and `editor/viewer/voxelMaterialChoice.ts` (which one a slot picks): a slot number past the end of its list takes the last material, and a type that the scene's preset does not list comes from the game's `Default` preset; both are guesses. The textures are decoded by the main process from the user's game (ASTC 8×8, `editor/viewer/gameTextures.ts`) at half size, and kept on the user's machine only, in the app's folder of their profile (`%APPDATA%/kongrade-editor/texture-cache/`; the app was named "DKB map editor" before, and at its first start it moves the old folder `dkb-map-editor`, `editor/viewer/appFolder.ts`, `editor/textureCache.ts`): never in the project, and safe to delete.
- **Pieces in the "hgeob" format** (a variant with extra data) are not shown; the viewer says so in the details.

**A package's preview.** A `.bnzmap` may hold `preview.png` beside `patch.bnzon` (core/bnzmap/bnzmapPackage.ts:
`PREVIEW_ENTRY_NAME`, `checkPreview`: a PNG of at most 4 MB; `readBnzmap` answers it as `preview`, `writeBnzmap` takes
it). In Export, the patch's page has a "Preview" section: "Choose image…" reads a picture
(`viewer:exportReadPicture`, editor/main.ts: any picture Electron reads, answered as a PNG with its size), then opens
the crop window (editor/renderer/previewCrop.ts `cropPreview`): a frame of the preview's shape, at first the largest
one in the middle, that the user drags where they want and makes larger or smaller by its corner; "Crop and resize"
cuts that part out and resizes it to 275 × 154 (the picture pane `P_Image_00` of the game's save button,
BtnMenuSave_L.bflyt). `viewer:exportSetPreview` checks it is a PNG of 275 × 154 and keeps it; "Remove"
(`viewer:exportRemovePreview`) takes it away. The preview belongs to what Export shows: the .bnzmap imported (`ExportPackage.preview`,
`withExportPreview`, kept in the session's `export.preview`) or the session's own mod (`modPreview`, the session's
`modPreview`, forgotten by "New"). Kongrade Patcher shows it on the mod's card (`ModCard.preview`, a data: address).
The game's own save pictures are not written yet.

**The material window** (editor/renderer/materialPicker.ts). In Create's Properties, each material slot of a copied
voxel piece is a button (a small picture of the game material it takes, its name); a click opens the window over the
view: the world at the top (All, or one palette of the game: those the mod's scene names first; `api.voxelPalettes`,
`api.scenePalettes`), the materials on the left by type (the slot's own type first; each picture is the material's
texture, sampled small and times its tint, read a few at a time as they scroll into sight), the sheet of the one
selected on the right (`materialFacts`, the words come from
`editor/viewer/materialDescription.ts`, which the AI reads too: its colour in words, measured on its colour texture
times its tint, because the game's `AverageTextureValues` is often far from what is seen; the colour of the material
digging shows; then its type's settings grouped as Breaking, DK, Feel, Danger and Other, a setting not put in words yet
shown as the game names it. The words follow what a test showed in game:
`StickType` says what thrown chunks do (stick, not stick, burst; `StickBoth`: everything sticks on it), not whether DK
can climb, which `SlipType SlipHard` stops; `SlipHard` with the Metal physics material breaks the chunks thrown on it;
the hardness levels (Lv3 needs Bananza or an explosion); edible Energy refills the Bananza gauge, Healing gives health
back; Cold chunks turn lava into obsidian; chunk lines are left out where there are no chunks (unbreakable,
`ShovelType Disable`, `FragmentType DisableForce`); then More: its type, texture, tint, slot; and the palettes it is in), Cancel, Apply and Choose (a
double-click chooses too). Apply puts the material on the copy and keeps the window open (`request.apply`, shown with
`setModDocument(…, "history")`, and `tryingMaterial` keeps the window's clicks out of the history); Choose keeps the
last choice as one step of the history; Cancel, ×, Escape or a click beside put back the document the window opened on.
In the Properties, each material has one square (`materialSquare`): the game material's picture with the Render on,
the colour of the slot it takes with the Render off (as the 3D draws it). Create lists only the copy's materials: the
element's own list (View's) is left out there (`ElementSource.pieceMaterials`), so that one list says what the piece has. A material of another palette sets the copy's `palette` (`withPlacementMaterialChoice`); its other slots
then take the same slot of that palette; the map's own palette chosen again removes it.

**Water pieces copied whole** (2026-12-18). The game's water balls (`WaterVoxelFixMapParts`, still; `WaterVoxelKeyMoveMapParts`,
moving: spheres of 8 m, one of 24 m, made of a Water slot of their map's palette) are copied as objects, not made
again as voxels (`isWaterVoxelPiece`, modExport.ts). Their `copyObject` names the palette of the map they were
captured in (the copy's chosen `palette`, else `paletteOf`): the Rhinodrome's own palette has no Water. The patcher
adds it to the scene's palette list and gives the copy its key in `MaterialPresetKeyName` (`copyObject.palette`,
applyPatch.ts `usePalette`, as for `addVoxelPiece`). The viewer does not draw these pieces yet (their class does not
start with "Voxel", `shapeOf` in viewerSession.ts). Past `PALETTE_LIMIT` palettes
in the scene (its own and those of the mod's pieces; a sublayer is counted under the rhinodrome, scenario 3), the window
shows a red warning only: the patcher refuses such a mod. A copy with a palette is drawn with it under the key
`$chosen`, baked or not (`drawingOfPlacement`, once `api.voxelPalettes` is read): before 2026-12-06 the unbaked drawing
looked the slot up in the map's own palette, and an index past its list showed that list's last material (Rock178,
Rock_Type_20 of Melt, came out as Rock190, the rhinodrome's third and orange rock). Since 2026-12-16 such an index shows
the list's first material, as the game's code does (`chooseVoxelMaterial`).
The textured materials of the game render are multiplied by the material's tint (`BaseColorMulColor`).
For checks, `BNZ_VIEWER_CAPTURE_MATERIAL=<seconds>` (with `BNZ_VIEWER_CAPTURE_CREATE=1`) opens the window of the placed
copy's first slot, and `BNZ_VIEWER_CAPTURE_WORLD=<palette>` chooses its world. `BNZ_VIEWER_CAPTURE_PICK=<material>` then
chooses that material (by its name in the grid) and turns the game render on.

**The edit history** (editor/viewer/editHistory.ts, pure and tested). Create's mod documents are never changed in
place, so a step is the document as it was. `setModDocument(document, how)`: "edit" records a step, "load" (New, a
session opened, Risk it) starts a new history, "history" shows a step undone or redone. Edits that change the document
directly while they last (a drag, a field typed in) become a step when they end: `rememberEdit` runs after every
pointer released, field changed or left. Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes (not while typing in a field),
as do the two arrows after the menu's file buttons (`undo-edit`, `redo-edit`). Parameters, History: the steps kept
(`historySteps`, `HISTORY_STEPS`). For checks, `BNZ_VIEWER_CAPTURE_CLICK` now clicks after `BNZ_VIEWER_CAPTURE_CREATE`'s
copy is placed (`undo-edit` takes it away again).


## Install sounds and missing game files (Kongrade Patcher, Kongrade Editor)

After a successful install only, the Patcher's window plays DK's `Pv_TalkBanana_02`, read from the user's game
(`SUCCESS_SOUND` in `patcher/main.ts`, decoded by `core/formats/bwav.ts`: BWAV, codecs PCM16 and DSP ADPCM, sent with
the install report); no game file is in Kongrade, and nothing is played if it cannot be read. After a failed install,
the window plays a monkey cry of its own ("oooh ah ah", `patcher/renderer/successSound.ts`: a sawtooth and two vowel
resonances, no sound file).

Both apps need the game's files. Without them (no install folder, or one without romfs), the Patcher shows an error
message at its start (`PatcherStatus.gameFilesFound`, `text.noGameFiles`), and the Editor its alert (`#install`,
`noInstall`), each pointing to the Parameters' Install folder.

## World mood: Glow

A World mood block of a sublayer has a third choice, "Glow" (`WorldReset.glow`). A new sublayer's block, or one added to a sublayer,
is neutral (`NEUTRAL_WORLD_RESET`): the fog, the glow and the confetti taken away, the decor of the pieces kept;
a block saved without a choice keeps the look it had (`DEFAULT_WORLD_RESET`: the fog only). Ticked, Export writes `"noGlow": true` in the patch's `environment` (on the block's mood, or on the
level's own, `OWN_MOOD`, when it borrows none), and the patcher gives the sublayer's profile the bloom file (`.baglblm`)
of `NO_GLOW_BLOOM` (DesertLevel01Black). Seen in game: the Rhinodrome's bloom makes its pale
sky glow under it; the black desert's does not, and changes no colour.

## World mood: presets and the picture's settings

**Renamed (2026-12-10).** The `.bprojgfxbase` settings once called "Brightness" and "Contrast" are "Exposure"
(`MOOD_HASHES.exposure`) and "Flat colours" (`MOOD_HASHES.flatColours`, `adf8f6cf`): the names "Brightness" and
"Contrast" now belong to the picture's settings.

**The picture's settings.** Brightness, Contrast and Saturation are the first lines of "Mood settings" (control kind
`picture`, `editor/viewer/moodControls.ts`). They are in the colour grading file (`.baglccr`), a chain of steps: its first
object holds the value slots (`601b1ed9` slot 0, `171c2e4f` slot 1, `8e157ff5` slot 2…), each step object an operation
(`8cde5729`) and the slot it reads (`387cc03c`). In the Rhinodrome's Default grading the steps are contrast on slot 0
([2.5, 0.5]), saturation on slot 1 ([1.1]) and brightness on slot 2 ([1, 1]) (`PICTURE_HASHES`,
`core/game/moodSettings.ts`); other levels order their steps otherwise, so the hashes mean these settings only in the
Rhinodrome's grading. Hence: when a mood has picture settings, Export splits them out (`moodSettingsJson`,
`editor/viewer/modExport.ts`: picture hashes under `settings.baglccr`, the rest under `bprojgfxbase`) and writes
`"levelGrading": true`; the patcher (`useEnvironmentProfile`, `core/bnzon/applyPatch.ts`) then gives the sublayer's
profile the level's own grading (Default's `.baglccr` of the target environment) with those values, whatever mood it
borrows. A slider scales the level's vector (`withPictureNumber`: the contrast's [2.5, 0.5] at 10 is [10, 2]). The
starting values are read with the profile's (`readMoodValues` merges the Rhinodrome's grading; its values are four numbers, AAMP type 5, not a colour). Seen in game:
brightness [4, 4] white, 0 black; contrast [10, 2] dark and dense, 0 black; saturation 0 grey, 4.4 garish.

**Presets.** Above "Mood" (the preset first, then the mood it sets), "Preset" (`worldResetPresetChoice`, `editor/renderer/viewer.ts`): None, then the ten of
`MOOD_PRESETS` (`editor/viewer/moodPresets.ts`: Frozen Winter, Summer Night, City Sunset, Beach Sunset, Martian Dust,
Shades of Gray, Pop Art, Comic Book, Racoon City, Midnight Cinema; exaggerated on purpose, chosen in game). Choosing one sets its mood (the level's own,
`OWN_MOOD`, unless it has one) with the preset's settings and ticks Glow; "None" takes the mood away. The menu shows the preset the
settings are exactly (`presetOf`), else None. Undo works as for any change. Comic Book was made in the editor: Pop Art in greys, with a white sun, a darker exposure, contrast and brightness of the grading.
Racoon City too: a green sun, green light from below, a black mist close by, on the black desert's mood
(DesertLevel01Black) with a lighter exposure (-1.25 / -0.75 / -1.15 / -1.15).
A preset may have its own mood (`MoodPreset.mood`, `presetMood`; absent: `OWN_MOOD`): Midnight Cinema is DesertLevel01Black
lightened, its filter and flat colours pure blue. `presetOf(settings, mood)` matches the mood too (capitals ignored). Tests: `tests/viewer/moodControls.test.ts`,
`tests/viewer/modExport.test.ts`. Simulated install of the nine, exported by the editor: each floor profile gets its
settings and the black desert's bloom; Shades of Gray gets the Rhinodrome's grading with saturation 0.

## World mood: no mist, no haze

"No mist, no haze" (Properties of a World mood block, above the Mist line) is `withClearAir`
(editor/viewer/moodControls.ts): the mist's distance and the haze's two set to 100 000 m, past the sliders' 5 000,
which left some (with those values, no mist at all in game). Nothing else is saved: the box is ticked
when the settings say so (`hasClearAir`), and unticked, the distances are the mood's own again. The Mist and Haze lines
are greyed meanwhile. A preset chosen afterwards brings its own mist back.

## World mood: ambient effect

A World mood block of a sublayer may choose the sublayer's ambient effect (`WorldReset.envEffect`): "none" (the
level's, the Rhinodrome's paper confetti, forbidden on its floor: "Confetti" in the Properties' "Taken away" list, a
sublayer's only, unticked by default; seen in game) or, with no control, the name of an effect
of the game ("EnvEffectIceLevelBlizzard"). Export writes it as the patch's `envEffect`. The patcher sets the sublayer's
floor area (`IsForbiddenEnvEffect` true, or `EnvEffectObjId`) and, for another level's effect, adds the operation
`useEnvEffect`: in each `Pack/SceneParam/<map>ScenarioNN.pack`, the effect is added to the EnvironmentalEffectSettings'
`UsedSettings` and its EffectParam member written (modelled on the pack's own effect member, only its `Name` changed),
and the member is added to the preload lists. Nothing of the level is taken away. The size table gives a game pack
member that grows its margin (`core/patcher/resourceSizes.ts`).
