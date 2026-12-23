# Glossary

Words of the project that are not obvious. The documentation uses them with this meaning only. They are in
alphabetical order.

**Actor (EventFlow)** — what the events of a flowchart use to act or to ask (`NpcCommon`, `Player`…), with the
names of the actions and queries the flowchart calls. Not the same as the actor of an actor pack.

**Actor pack** — a SARC archive in `Pack/Actor/` that holds the settings of one kind of game object (its "actor"):
which model or voxel data it uses, its visibility box, its physics. A new voxel piece gets its own actor pack.

**Asset** — a file of the author's own, carried in a package's `assets/` folder, for example the voxel data of a
sculpted mountain that simple shapes cannot describe.

**bnzmap** — the project's package format: a zip file with the extension `.bnzmap`, made to share a map creation
(for example a new sub-layer). It holds `patch.bnzon` and the author's own files in `assets/`. While a project is
edited, it can also be a plain folder with the same structure.

**bnzon** — the project's patch format: a JSON file with the extension `.bnzon`. It holds a list of changes to apply to
the game files, never a piece of an original file.

**Banana list** — `BananamondInfoList.alsarc`: for each layer, its bananas (identifier, label of its name, message file)
in sections, one section per floor (a line "Floor" with the floor number, then the bananas of that floor).

**BYML** — "binary YAML": the game's format for structured data (maps, settings, lists). A tree of hashes, arrays,
strings and numbers. See `core/formats/byml/`.

**Camera ticket** — the camera settings of one object of a map, in the map's camera file
(`Stage/Component/Camera/<map>.CameraParam.byml`), keyed by the object's identifier.

**Data file** — a game file that is not a map and that a patch changes: a BYML file, or a BYML file inside a SARC
archive (for example a material preset or a list of bananas).

**Entry point** — a named place where the game starts a flowchart: `Talk` when DK talks to the NPC, `Wait` while
the NPC waits.

**Event (EventFlow)** — one step of a flowchart: an action (do something), a switch (ask a query; its answer chooses
the next event), a fork and its join (branches at the same time), or a subflow (run another entry point).

**Field path** — the place of a value inside an object, written with dots: `Translate.Y`, `Links.SwitchAreaOn.0.Id`
(a number is a list position).

**Flowchart** — the content of an EventFlow file (`Event/EventFlow/<name>.bfevfl`): the program of an NPC's dialogue,
a graph of events that start at entry points.

**Game path** — the path of a file inside the game's file system, for example `StageData/RaceLevelStage.alsarc.zs`.

**Hash (BYML)** — a BYML container that maps keys (text) to values. The keys are stored once, in the key table.

**Id namespace** — the text of a patch (`idNamespace`) from which the identifiers of its new objects are computed.
Different texts never give the same identifiers.

**Install folder** — the folder where the recomp installed the game: the recomp itself uses this name. It holds
`romfs` (the game files), `exefs` (the game program), `mods` (loose files that replace or add game files) and
`dkb-install.json` (the recomp's record of its own version and of the game version). Its real name and place depend on
each user's computer: the project never expects a fixed name or path.

**Key table, string table** — two sorted lists at the start of a BYML document. Hash entries and string values only
store a number that points into them.

**Level of detail** — one of the versions of a 3D shape, from the most detailed to the simplest. The game draws a
simpler one when the shape is far away. A BFRES shape has one, two or three of them.

**Map** — the BYML document that places everything in a level: objects, invisible areas, voxel pieces. It is inside a
SARC archive in `StageData/`.

**Message file (MSBT)** — a file of texts of the game, one per text group and language, in the archives
`Mals/<language>.Product.<n>.sarc`. Each message has a label, attributes and its text.

**Mods folder** — the `mods` folder of the install folder. Each file there, at its game path below `mods`, replaces the
game file with the same path, or adds a new file.

**Operation** — one step of a patch: `setField`, `addObject`, `copyObject` or `removeObject`.

**Parts type** — the kind of a voxel piece (`Voxel/VoxelPartsType`), for example `MapObjDefault80cm`. It sets the
piece's cell size in the game, and whether the piece appears on the in-game map.

**Patch** — a list of changes to the game files. Saved as a `.bnzon` file. The patcher (Kongrade Patcher) applies it to the user's own
game files.

**Patcher** — the code that applies a patch to the user's game files and returns the changed files.

**Preload list** — a list of files that the game loads with a map, one per scenario
(`SystemData/PreLoadList/<map>_<scenario number>`). The files of a new piece must be in it.

**Recomp version** — the version of the PC recomp, for example `0.5.1+44ba6b1`. A patch records the one it was made
with (`recompVersion`, near the top of the file), because a newer recomp may read files differently. A different
version gives a warning, not a refusal.

**Region** — in Kongrade Editor's Create, a named box of the map (its name, colour, description and To do list) that
tells the places apart while a map is built, for the author and for the AI ("make the village snowy"). Only for
building: nothing of it is exported.

**Resource size table** — the game file `System/Resource/ResourceSizeTable.Product.rsizetable.zs`: for each game
file, the memory the game reserves before loading it. A file bigger than its room, or a new file without room, crashes
the game.

**RomFS** — the game's file system. The recomp packs it into `romfs/romfs.bin`, with a list of the files in
`romfs/index.json`.

**Round trip** — reading a file and writing it back. A correct round trip gives the same content, and when possible the
same bytes.

**SARC** — the game's archive format: one file that holds several named files.

**Scalar (BYML)** — a number, a boolean or null in a BYML document. The project keeps its exact type code and bytes.

**Scenario** — one version of a map for a step of the story. A map document holds one or more scenarios, numbered from
1 in the order of the map. RaceLevelStage has three: 1 = before the layer is cleared, 2 = after it is cleared,
3 = after the ending (post-game). An operation changes all scenarios, or only the ones in its `scenarios` list.

**Shape** — a box, a vertical cylinder or a tube (a hollow cylinder) written in a patch, from which the patcher builds a voxel piece on the
player's computer.

**Sharing (BYML)** — writing identical sub-trees only once and pointing all their uses to the same place, as the
game's own writer does for big maps.

**Tagged value** — a value written in a patch with its type, such as `{ "$f32": -97.8 }`, because the game needs the
exact number type.

**Text attributes** — the file `Event/MalsAttributesExporterParam/<group>...bgyml` that gives settings for each
message label of a text group. Its room in the resource size table grows with its number of labels.

**Surface net** — the way the viewer draws a voxel piece: one vertex inside each small cube of samples that the surface
crosses, and one quad for each edge between a full and an empty sample.

**Switch** — an on/off signal of a map (`StageSwitch`, or `StageSwitchSave` when the game saves it). It exists only in
the links of objects: some turn it on ("Write"), others use it ("Read"), for example to appear.

**Viewer** — the window of the project that shows a map in 3D, with or without a creation applied in memory
(`npm run editor`).

**Voxel piece** — a part of the scenery made of voxels: a 3D grid of cells that the player can break. Its data is in
`.vgeob` files.

**Zstandard (zstd)** — the compression of most game files. Their game path ends with `.zs`.
