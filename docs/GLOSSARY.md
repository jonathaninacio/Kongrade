# Glossary

These are the words of the project that are not obvious, in alphabetical order. The documentation and the code always use them with
this meaning.

**Actor** — what an object of the game is: its model, its movements, what it bumps into. Many objects of a map can have the same
actor.

**Actor (in an event flow)** — who does the events of a dialogue, such as the character or DK. It is not the actor of an object.

**Actor pack** — the archive with the files of one actor, in `Pack/Actor/`.

**Asset** — in the editor, an element of the game that the catalogue keeps, ready to be copied. In a package, a file of the author,
in the `assets/` folder.

**Banana list** — the bananas of each level (`BananamondInfoList.alsarc`), floor by floor. A banana that is not in it is not in the
collection of DK.

**.bnzmap** — a mod in one file, ready to share. It is a zip file with the patch and the files of the author.

**.bnzon** — the file of a patch. It is a JSON text.

**.bnzsession** — the file where the editor saves a mod while its author works on it.

**BYML** — the format of the game for its maps, its settings and its lists. It is like JSON, in binary.

**Camera ticket** — the settings of the camera of one object, in the camera file of the map.

**Data file** — a file of the game that a patch changes and that is not a map, such as a banana list.

**Entry point** — a named start in an event flow. A character has one for when DK talks to it, for example.

**Event** — one step of an event flow. It does something, asks a question, does several things at once, or starts another entry
point.

**Event flow** — a dialogue of the game, in a `.bfevfl` file. It is a graph: each event says which one comes next. It is also called
a flowchart.

**Field** — a box of ground that the game computed in advance. The game loads it as it is.

**Field path** — where a value is inside an object, with dots: `Translate.Y`, or `Links.SwitchAreaOn.0.Id`.

**Floor** — see "Sublayer".

**Game path** — where a file is in the game, such as `StageData/RaceLevelStage.alsarc.zs`.

**Hash** — in a BYML file, a list of values that each have a name. Elsewhere, a number computed from a name, which the game uses in
place of the name.

**Id namespace** — the text of a patch that the Ids of its new objects are computed from (`idNamespace`). Two mods with two texts
never have the same Ids. The editor writes the identity of the mod in it.

**Install folder** — the folder where the recomp has installed the game. Its place depends on each computer.

**Layer** — a level of the game, such as the Lagoon.

**Level of detail** — one version of a 3D shape. The game draws a simpler one when the shape is far away.

**Map** — the file that places everything in a level: the objects, the areas, the pieces of ground.

**Message file (MSBT)** — a group of texts of the game in one language. Each text has a label.

**Modatory mod** — the mod that comes with the patcher. It opens a tunnel at the bottom of the Rhinodrome, for the sublayers. The
name is a play on words: a mod that is mandatory.

**Model Context Protocol (MCP)** — how an AI app talks to another program and uses its tools.

**Mods folder** — the `mods` folder of the install folder. A file there takes the place of the file of the game with the same path.

**Mood** — the light, the mist and the colours of a place.

**Operation** — one step of a patch, such as "copy this object" or "change this value".

**Palette** — the list of the materials that the ground of a map can have.

**Parts type** — the kind of a voxel piece, such as `MapObjDefault80cm`. It sets the size of its cells, and says if the piece
shows on the map that the player opens in the game.

**Patch** — the list of the changes that a mod makes to the game.

**Patcher** — the code that applies patches to the game of the player. Kongrade Patcher is the app that uses it.

**Placement** — an element of a mod in the editor: what it is a copy of, where it is, and its settings.

**Preload list** — the files that the game loads with a map. There is one list for each scenario.

**Rain** — an area that changes the ground under it, such as grass on rock. The drops fall straight down.

**Recomp** — the version of the game that runs on a PC.

**Region** — in the editor, a box that gives a name to a place of the map. It is not in the game.

**Resource size table** — the file that says how much memory each file of the game takes. The game stops when a file needs more.

**Risky** — said of a mod that changes what the game already has.

**RomFS** — all the files of the game. The recomp keeps them in one large file, `romfs.bin`.

**Round trip** — to read a file and write it back. It is right when nothing has changed.

**SARC** — the archive format of the game: several files in one.

**Scalar** — in a BYML file, a value that is a number, true, false, or nothing.

**Scenario** — a version of a map for one moment of the story. The Rhinodrome has three: before the layer is finished, after it, and
after the end of the game.

**Sharing** — in a BYML file, to write a part once when several places have the same one.

**Sublayer** — a floor of a layer. A mod of the kind "sublayer" adds a new one under the others.

**Surface net** — a way to draw the surface of the ground from its cells, with triangles.

**Switch** — an object of the game that is on or off. Some objects turn it on, and others wait for it. It only exists in the links
of these objects.

**Tagged value** — a number in a patch with its type, such as `{ "$f32": -97.8 }`. The game needs the exact type.

**Text attributes** — a file with the settings of each text of a group.

**Tunnel IN, tunnel OUT** — where DK arrives in a sublayer, and where he leaves it. The code calls them the arrival and the exit.

**Voxel piece** — a piece of ground made of small cells, which DK can break.

**Zstandard** — how most files of the game are compressed. Their names end with `.zs`.
