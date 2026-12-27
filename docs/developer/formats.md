# Formats of the game

The readers and the writers are in `core/formats/`. All the numbers of these files are little-endian.

**The rule of a writer.** A file that is read and written again keeps the same content, and the same bytes when possible. This is a
round trip 🔠. The patcher checks it on each data file before it changes the file.

## SARC archives (`sarc.ts`)

A SARC 🔠 holds named files. Its table has one entry per file: the hash of the name, where the name is, and where the data starts
and ends. The entries are sorted by hash, so that the game finds a file quickly.

The hash starts at zero. For each byte of the name, it is multiplied by a number that the archive gives (0x65 in the game), then
the byte is added. The byte is **a signed number**: a byte over 0x7F counts as negative.

The writer puts the data of each file on a multiple of a number of bytes, called the alignment. It is 0x80 for the archives of maps.

## BYML documents (`byml/`)

A BYML 🔠 document is a tree of lists, objects, texts and numbers. It has a header, a table of keys, a table of texts, then the
values.

**Numbers stay as bytes.** A scalar 🔠 keeps its type and its exact bytes (`BymlScalar`). A JavaScript number would lose some of
them: a 32-bit float would become a 64-bit one, and some special values would change.

**The tables are sorted by UTF-8 bytes.** The game looks for a name by halves, so another order would hide some names.
JavaScript sorts texts in another way. `utf8Order.ts` has the right one.

**Identical parts are written once.** The game does this too (sharing 🔠). Without it, the map of the Rhinodrome grows from 1.2 MB
to 3.9 MB. `sameContainers.ts` gives each value a number that depends on the numbers of its children. Two parts with the same
number are equal.

## Dialogues (`eventFlow/`)

A dialogue is a file `Event/EventFlow/<name>.bfevfl`. It has one event flow 🔠: events 🔠 that follow each other from an entry
point 🔠. "Talk" is the entry point when DK talks to a character.

An event is an action, a question whose answer chooses the next event, several branches at the same time, or a call to another
entry point. An action or a question uses an actor 🔠, such as `NpcCommon`.

**Names are in a tree.** Each entry of this tree tests one bit of the name, counted from its last byte. `nameDictionary.ts` builds
the same trees as the game.

**Every pointer is listed.** The end of the file lists the places of all its pointers, because the game changes them when it loads
the file.

`checkEventFlow.ts` checks a dialogue before it is written: every event exists, every action exists in its actor, and no name
is used twice.

Cut scenes are refused. They have timelines, which no dialogue of the game has.

## Texts (`texts/`)

The texts of a language are in one archive, `Mals/<language>.Product.<n>.sarc.zs`. It has one message file 🔠 per group of texts. A
message has a label, some attributes and a text of 16-bit characters.

A text can have codes: a colour, a pause, a button. In a file they start with 0x0E or 0x0F. Kongrade shows them as marks, such as
`[[0.4]]` or `[[2.1:00cd]]`. `textCodes.ts` lists the codes of the game and the shape of what each one holds.

The reader keeps every part that it does not know, byte for byte.

## 3D models (`bfres/`)

A model is a file `Model/<name>.<name>.bfres.zs`. `bfresLayout.ts` says where each field is. A model has bones, materials and
shapes. A shape has one list of triangles per level of detail 🔠, the most detailed first.

**Where a vertex is** depends on how many bones move it:

| Bones per vertex | The vertex is in the frame of |
|---|---|
| none | the bone of the shape |
| one | the bone that the vertex names |
| two or more | the model |

A bone turns around X first, then Y, then Z.

**A model can show several states**, such as whole and broken, each on its own bones. The animation "Wait" says which bones show
when the object is at rest (`boneVisibility.ts`).

**Animations** (`skeletalAnimations.ts`, `animationCurves.ts`) are curves. Each key has a value and a slope, and the curve between
two keys is a cubic. Of the 1,227,408 curves of the game, 17 are of an unknown kind and are left out.

## Textures (`textures/`, `astc/`)

A texture is a file `Tex/<name>.bntx.zs`. Its blocks are not in rows: `blockLinear.ts` puts them back. The project reads ASTC, BC1
and BC4. The graphics card reads BC7 by itself.

## Settings files (`aamp/`)

The moods of a level use the AAMP format. Each setting has the hash of its name instead of the name, so the project only knows the
settings whose effect was seen in the game.

## Voxels (`vgeob.ts`)

See [Voxels](voxels.md).

## The others

| File | What it reads |
|---|---|
| `resourceSizeTable.ts` | The memory that the game keeps for each file. See [Installing mods](installing.md). |
| `asb.ts` | The animations that a character can play. |
| `decodeBwav.ts` | A sound. |
| `nsoProgram.ts`, `lz4.ts` | The program of the game, to find the lists of what characters do while they wait. |
| `stl.ts` | The 3D models of an author. |
| `zip/` | The packages of the mods. See [Security](security.md). |
