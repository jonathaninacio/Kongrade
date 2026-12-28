# Patches and packages

## The idea

A mod must be shareable without any piece of the original game. So a patch 🔠 does not hold changed files. It holds
**operations** 🔠, such as "copy object X of map Y here". The patcher 🔠 applies them to the game of each player.

## The `.bnzon` file (`core/bnzon/`)

A `.bnzon` file is a JSON text. `parseBnzon.ts` reads it once and checks every field. An error says where the problem is, such as
`operations[3].expected`. After that, the patch has its real types, in `patchTypes.ts` and `bnzonTypes.ts`. The comments of
these two files explain each field.

What the file says first:

| Field | What it means |
|---|---|
| `format`, `formatVersion` | `"bnzon"` and 1. |
| `recompVersion`, `gameVersion` | What the mod was made with. |
| `tool`, `name`, `author` | Who made it, and with what. |
| `version`, `description`, `contact`, `website`, `releaseNotes` | What the author says of it. All are optional. |
| `idNamespace` | The text that the Ids of the new objects are computed from. |
| `kind` | `"map"`: the mod changes a map of the game. `"sublayer"`: it is a new floor. |
| `map`, `scenario` | The one map that it changes, and the scenarios 🔠 where it can be played. |
| `arrival`, `exit` | The tunnels that the patcher must make. |
| `layerCount`, `sublayerNames` | How many layers it makes, and their names. |
| `risky` | True when it changes something that the game already has. |

**One map for each patch.** A patch can read any map, to copy its objects. It can only change its own map. This is checked when
the file is read, and again before the map is written.

**The scenarios.** `"scenario": [3, 1, 2]` means that the mod can be played in these three scenarios, and that the editor opens
scenario 3. A plain number, such as `"scenario": 3`, means that scenario only.

**A sublayer names no map.** The patcher chooses its place. All its positions start from its arrival tunnel. See
[Sublayers](sublayers.md).

## The operations

| Operation | What it does |
|---|---|
| `setField` | Changes one value of an object. The value must be `expected` before the change. |
| `addObject` | Adds an object that the patch writes whole. |
| `copyObject` | Copies an object of the game. |
| `removeObject` | Removes an object. |
| `copySwitch` | Copies a switch 🔠, for several objects of the mod to share. |
| `addBanana` | Adds a banana, with its name and its line in the banana list 🔠. |
| `addTalkingNpc` | Adds a character that talks. See [Characters and texts](characters.md). |
| `addVoxelPiece` | Adds a voxel piece 🔠. See [Voxels](voxels.md). |
| `bakeVoxelShapes` | Adds shapes to the ground that the game has computed in advance. It has not been tested in the game. |
| `addVoxelNpcShape` | Makes the body of a character of DK Island available in every map. |
| `addReturnCannon` | Adds the cannon that sends DK back to the floor above. |
| `addPreloadEntries` | Makes a map load more files of the game. |
| `setDataValue`, `appendDataEntry` | Changes a value of a data file 🔠, or adds an entry to one of its lists. |
| `useEnvironmentProfile`, `useEnvEffect` | Adds a mood, or an ambient effect, to a level. |

An operation changes the scenarios of the patch. It can also name its own with `scenarios`.

### Copies

Most of what a mod adds is a copy. Only the game knows the many settings of its objects, and the patch only says what to change.
The patcher copies an object in this order:

1. It takes the fields of `remove` out of the copy.
2. It gives new Ids to the copy and to the objects held in its links.
3. It moves the copy to `moveTo`. The objects held in its links move with it.
4. It changes the fields of `set`.
5. It turns the whole copy by `turnY`.

**Objects copied together stay linked.** When a link holds an object that the patch has already copied, the link leads to that
copy.

**A copy of a piece of the map has its own `GuidUInt64`.** The game finds the collision of a piece with this number. Two copies
with the same number have no collision.

### Shared objects

The game keeps a switch inside the links of every object that uses it. In a patch, `{ "$node": "<idSeed>" }` stands for an object
that the patch made earlier. The other keys next to `"$node"` change that use only, such as `"LinkType": "Read"`.

### Typed values

The game reads a number with the wrong type as nonsense. So every number says its type: `{ "$f32": -97.8 }`, `{ "$i32": 3 }`.
This is a tagged value 🔠, read by `taggedValue.ts`. A number without a type is refused.

## The `.bnzmap` package (`core/bnzmap/`)

A `.bnzmap` 🔠 is a zip file. It has:

- `patch.bnzon`, always;
- `assets/`, the author's own files, such as 3D models;
- `preview.png`, the picture that the patcher shows on the card of the mod.

Any other file is refused. [Security](security.md) says what is checked.

## What the editor writes

`core/bnzon/writtenPatch.ts` and `writtenOperations.ts` have the types of what Kongrade writes itself. The editor makes a patch in
`editor/viewer/export/modPatch.ts`. Its text goes through `parseBnzon` as any other patch does.

**A mod keeps its Ids.** The save of a player knows a banana by its Id. The Ids are computed from `idNamespace`, which only holds
the identity of the mod. This identity is a UUID: a long random text that no other mod has. The editor gives it when the mod is
made (`document/newMod.ts`), and the session keeps it (`ModDocument.id`). So:

- an author can rename a mod, and the players keep what they have found;
- two mods of one author with the same name are still two mods;
- a copy of a session is the same mod as the first one.

A session made before the UUIDs gets one when it is opened (`document/read/readModDocument.ts`), and keeps it once it is saved.
