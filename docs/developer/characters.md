# Characters and texts

## The texts of the game

The texts are in groups. A group is a message file 🔠, such as the lines of the characters of one map. Each language has one
archive with all the groups, and each text has a label. `core/formats/texts/` reads and writes them.

A new text goes in every language. It takes its settings from a text of the game of the same group, which is its model
(`core/bnzon/apply/messages.ts`).

**The codes.** A text of the game can have codes: a colour, a pause, a button. Kongrade shows them between double brackets:
`[[group.type]]`. A code goes to the game as it is, so a mod can only use the codes that the game has
(`core/formats/texts/gameTextCodes.ts`).

**The lengths.** The game does not cut its lines. Each kind of text has a shape: how many lines, and how many characters in a
line. The limits are the longest texts of the game itself (`editor/viewer/texts/textShape.ts`, `core/bnzon/balloonLength.ts`).

**The 17 languages.** A text is typed in one language first. The other languages can be filled by hand, or by a person or an AI
outside the editor: "Export texts" writes a file with a guide, and "Import texts" reads it back. Only its marker lines count, and
the texts under them (`editor/viewer/texts/textsFile/`).

## What a character can say

`dialogueKinds.ts` lists the ways to talk that an author can choose:

- one, two or three balloons, which show when DK passes by. Two of them can follow a switch. ⚠️ `SwitchHigh` then follows the link
  `NewSwitchEventChange`, and `SwitchLow` the link `NewSwitchEventChange2`. When both are on, the game says `SwitchHigh`;
- a conversation, in pages, when DK talks to the character;
- a conversation that shows a scene, or that gives a banana.

`addTalkingNpc` adds the character. It is a copy of a character of the game, with its own lines.

## The dialogues that the patcher makes (`core/patcher/dialogues/`)

A dialogue of the game is an event flow 🔠: a graph where each event says which one comes next. A mod never carries one. The
patcher makes it from a dialogue of the player's game, where a character turns to DK and says a line. It keeps the start and the
end, and puts other events between them.

There are two recipes, and an author does not choose the events. A dialogue made freely could leave the player stuck in a
conversation.

### Giving a banana (`bananaDialogue.ts`)

1. The character says what it offers.
2. If DK already has the banana, the character says another line, and the talk ends.
3. If not, it says that it gives the banana, and gives it. DK shows the banana.

The banana itself is an `addBanana` with `givenBy`. As in the game, it is not in the map: it is in a link of the character.

### Showing a scene (`sceneDialogue.ts`)

1. The character says its line.
2. A second camera goes to the scene.
3. The switch of the character turns on, and a script of the mod plays.
4. The camera stays as long as the author said, then comes back.

The second line of the character shows the scene too, because DK may never have heard the first one.

**A scene plays once**, as the script that plays with it. The patch then has `playsOnce`, and the character has two switches, as some
characters of the game do: `NewSwitchEventChange` for its second line, and `NewSwitchEventChange2` for the scene that has played. The
dialogue asks for each one apart: `IsOnStageSwitch` with the name of the link for the scene, and `IsOnNpcEventChangeSwitch` for the
line. Once the scene has played, the line ends the conversation without the camera. The save keeps this switch when it keeps the
script. A scene without a script plays each time.

⚠️ `IsOnNpcEventChangeSwitch3Way` cannot replace them. It answers 0 as soon as `NewSwitchEventChange` is on, 1 when only
`NewSwitchEventChange2` is on, and 2 when both are off. It never says that both are on.

### The actor

The game reads the settings of a dialogue only when the actor of the character lists them. ⚠️ Without that, the dialogue plays, but
the character has no banana to give.

All the objects with the same actor change together. So the patcher never changes an actor of the game. It makes a copy with
another name, and changes the copy (`core/patcher/actors/`).

81 of the 85 character actors of the game can be copied this way. The 4 other ones do not talk. The Grumpy of the building site
always plays his own dialogue, so he is refused (`core/bnzon/bananaGivers.ts`).

## The characters of the catalogue

`editor/viewer/characters/gameNpcList.ts` only says where each character is in the game. The editor then reads it from the
user's game, the first time that the category "NPCs" is opened.

- **A copy has no link of its original.** Otherwise it could change the original, or the story of the game.
- **Three characters are not in the list.** `gameNpcList.ts` says which ones, and why.
- **Raise `GAME_NPCS_VERSION`** when the list changes, or what is read, or what the pictures show.

## The characters made of voxels

Some characters, such as DodgeBoy and the rock friends, have a body made of voxels. The game keeps their bodies in one actor. DK
Island has one body more than the other maps: the one of DodgeBoy. ⚠️ The game stops when a character needs a body that the map
does not have. So the export adds an `addVoxelNpcShape`, and the patcher copies that body into the actor of the other maps
(`core/patcher/voxelNpcShapes.ts`).

**A body made by the author** is possible in a patch, with the `silhouette` field. The editor does not offer it.
`core/patcher/silhouette/silhouetteTypes.ts` explains the parts that it is made of.

## What a character does while it waits

A character has a number that says how it waits: it stands, dances, digs… The number is a place in a list of names. These lists are
only in the program of the game. `core/game/npcWaitLists.ts` finds them there, on the user's computer.

The Properties of a character show its skeleton while it plays its wait (`editor/renderer/poses/`). In Create, a menu gives another
wait to a copy.
