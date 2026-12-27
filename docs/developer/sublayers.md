# Sublayers

A sublayer is a new floor. Its author does not choose where it goes: the patcher puts it under the last floor of the list
(`core/bnzon/placeSublayer.ts`). The first floor of all is the Rhinodrome, changed by the modatory mod that comes with Kongrade.

## Its place

All the positions of a sublayer start from its arrival tunnel. The patcher:

1. turns the sublayer, so that its arrival faces the same way as the exit above it;
2. moves it, so that its arrival is at the bottom of that exit.

An object of the game turns around X, then Y, then Z. `turnAround.ts` adds the turn of the sublayer to the one of the object.

## What makes it a floor

The game needs four things for each floor (`sublayer/floorPieces.ts`). Without one of them, the game stops, or DK stays on the floor
above for the game:

- a floor area, which gives the music and the mood;
- a border for the map;
- a line in the banana list 🔠;
- an intro, which starts when DK lands.

The author sees them as boxes in the editor. The header of the patch gives them in `floorBoxes`.

## The tunnels (`core/bnzon/tunnels/`)

A patch only says where a tunnel opens and which way it faces. The patcher makes it.

The exit is a hollow tube of stone. It depends on the list:

- **A mod follows.** A peg stands on the hole. DK breaks it, and it digs through the ground of the mod. In the tube, one area
  protects DK from the death zones, a second one keeps DK in the middle, and a third one makes it dark.
- **No mod follows.** A plug of stone closes the tube.
- **A mod follows, but there is no ground on the hole.** A disc of stone is added, and the peg digs through it. It is only for this
  case, because it spoils the look of an entrance that has ground.

The tube is empty. Stone inside it gave the hole ugly edges in the game.

Only the exit of the Rhinodrome and those of the sublayers can be made. Any other tunnel is refused.

## What stops DK (`sublayer/worldLimits.ts`)

A sublayer has two boxes that its author can size: an invisible wall, and a death zone. The patcher also adds:

- **a passage** in the wall, around the tunnel that comes from the floor above;
- **a net** at the bottom of the wall, where the wall is wider than the death zone. Without it, DK would stay stuck there, alive.

The Rhinodrome has a border of its own, 650 m around its middle, that also goes through the floors under it. A sublayer that has no
wall makes this border wider.

## The fog (`sublayer/fogZones.ts`)

A zone can take the height fog away. The game uses one zone at a time: the one whose middle is the nearest. So a place could get
the zone of another floor. The patcher then adds a copy of the right zone, over the middle of the other one.

The game takes the fog away inside a ball, even when the zone is a box. So the editor writes the ball that goes around the box of
the author.

## The intro and the return (`sublayer/introRail.ts`)

Two cameras show the floor: the intro, when DK lands, and the return, when a save starts again at a checkpoint of the floor. Each
goes from one view to another in a given time. The patcher makes them from a camera of the game that follows a rail.

## The way back

The return cannon is a copy of a cannon of the Lagoon. It lands DK on the edge of the exit above, behind its arrow
(`sublayer/returnCannon.ts`).

## The mood

A floor can take the mood of another level of the game: its light, its mist, its colours.

A mood is a set of files, one for each kind of setting. The patcher adds a mood to the level, named after the floor. It starts from
the default mood of the level, and takes some files from the borrowed one (`core/bnzon/apply/environmentProfile.ts`). Only the
floor area of the sublayer shows it.

**The settings by hand.** `core/game/moodSettings.ts` lists the settings whose effect is known. A file names a setting by a hash.
`core/formats/aamp/aampValues.ts` checks that a new value has the right type.

**Brightness, contrast and saturation** are steps of a chain, and each level has its own order. Their place is only known for the
Rhinodrome. So a mood that changes them keeps the colour file of the level (`levelGrading`).

**Glow** comes from the bloom file of the Rhinodrome. With `noGlow`, the mood takes the one of a dark desert, where nothing glows.

**The ambient effect** is what falls or floats in the air. The Rhinodrome has paper confetti. A floor can forbid it, or load
another effect of the game (`core/bnzon/apply/envEffect.ts`).

**No mist, no haze.** The editor puts their distances at 100 km (`withClearAir`, in `editor/viewer/mood/`).

## No stack

A mod that changes the Rhinodrome can have no exit. Then no sublayer can go under it. The patcher shows "No stack" on its card, and
refuses a sublayer after it.
