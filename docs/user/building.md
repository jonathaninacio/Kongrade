# Build a map

You build in **Create**. The tools are on the left. The list of the elements and their settings are on the right.

## What the view shows

The four buttons at the top are the modes. Each one shows other elements of your map:

| Mode | What you see |
|---|---|
| **Scene** | The objects, and the ground after a bake. |
| **Source** | Your blocks of ground and your rains, see-through. |
| **Area** | The invisible boxes: limits, water, death zones, trigger areas. |
| **Action** | The scripts, and what makes things happen. |

If you do not see an element, click its name in the list. The view then changes to its mode.

## The tools

| Tool | What it does |
|---|---|
| Select | Click an element to select it. Shift+click adds another one. Ctrl+drag draws a box, and selects what is inside. |
| Move, Rotate, Scale | Drag the handles of the selected element. |
| **W**, **E**, **D** | Place a block that adds ground, takes it away, or digs. |
| Isolate | Shows only the selected elements. Click it again to show all. |
| Catalogue | Opens the **Asset catalogue**. |

A right click on an element opens its menu: **Copy**, **Paste**, **Rename…**, **Delete**, and what you can do with a group.

Give clear names to your elements. "Scaffold, second floor" is easier to find in a script than "Cube Write". The game never shows
these names.

## The ground is made of blocks

There are three kinds of blocks:

- **Write** adds ground.
- **Erase** takes away all the ground of the Write blocks that it touches.
- **Dig** takes away one material only. The other materials stay.

Erase and Dig only cut your own Write blocks. They never cut a piece that you copied from the game.

In **Properties**, each block has these settings:

- **Form**: **Cube**, **Sphere**, **Cylinder**, **Cone**, **Pyramid**, **Wedge** (a ramp), **Ring**, or **Model** (one of your 3D
  models).
- **Rounded edges**: how round its edges are.
- **Relief**: bumps on its surface. **Perlin** gives soft hills, **Worley** gives broken stone, and **Value** gives round bumps.
- **Material**: what it is made of. The window of the materials says if DK can eat it, and if it is dangerous.
- **Cell size**: small cells show more detail, but they make a heavier file. Relief smaller than a cell does not show.
  Blocks of all the sizes show on the map that the player opens in the game.

In the mode **Scene**, **Bake preview** at the top shows the ground as the game will make it. **Bake block** does it for one block
only. Do it again after a change.

## Groups

Select several elements, right-click one of them, and choose **Group**. One click then selects them all, and they move together.

**Bake together** goes further: the blocks of the group make one piece in the game. The seams between them disappear, and the map
is lighter. The blocks must have the same material and the same cell size. You can still change each block, and **Bake apart**
undoes it.

**Add to catalogue** keeps a group under **My builds**, for your other maps.

## Grass, sand and snow: the custom rain

A **Custom rain** covers the ground with a material. Its drops fall from the top of its box. They can:

- **Paint**: change the material of the surface, such as grass on rock;
- **Lay on top**: put a layer on it, such as snow;
- **Dig**: make a trough and fill it.

**Steepest slope** keeps the grass off the walls. **Falls on** chooses one material that the rain touches. If one block must stay
as it is, tick **Not affected by rain** in its **Properties**.

## Water

A **Water** block is water that DK swims in. **Normal** does nothing to him. **Poison** and **Icy** hurt him. **Look** only
changes how the water looks.

## Barrels

A **Barrel** shoots DK to a place that you choose. Drag the ring to move the landing.

- **With its base**: it stands on the ground, and DK climbs on it. It shoots straight, and always up.
- **Barrel alone**: it floats in the air, and DK jumps into it.

**Shoot to** has three choices:

- **A place**: DK lands on the ring.
- **A barrel**: DK flies into another barrel. This is how you make a chain. The game hides the next barrel until DK takes the
  first one. Tick **Visible without taking the first barrel** if DK must be able to take it alone.
- **An element**: DK lands on top of it. If you move the element, the landing follows.

How high can DK reach a barrel that floats above the ground? We measured it in the game:

| What the player does | Height of the barrel |
|---|---|
| A jump | 13 m |
| A jump, then a dive | 16 m |
| A jump from a piece of rock that DK tore out of the ground | 20 m |
| The same, then a dive at the top | 25 m |

## How far DK can go

The group **World limit** has five boxes, which you can move and stretch. The first four are always there: you cannot delete them.

- **Invisible wall**: DK cannot go past its sides.
- **Death zone**: it catches DK when he falls. Make it at least as wide as the wall.
- **Floor area**: inside it, the game plays the music and the light of your map.
- **Map border**: what the map of the game shows.
- **World mood**: the light and the mist. See below.

You can add more boxes from the catalogue. A **Death zone** kills DK as soon as he enters it. In a **Survive zone**, no death zone
can kill him.

## Light and colours

Click **World mood**. Then choose one of these:

- a **Preset**, such as **Frozen Winter** or **Beach Sunset**;
- a **Mood**, which is the light of another layer of the game;
- your own **Mood settings**: the sun, the mist, the colours. A small picture shows an idea of the result.

**Taken away** removes what comes from the Rhinodrome: its fog, its glow, its confetti.

## Cameras

The **Intro camera** shows your map when DK arrives. The **Return camera** shows it when a save starts again here.

A **Camera** from the catalogue shows a place during a script or a conversation. **See through it** puts you behind it. **Put it
at my view** brings it to where you look from.

## Regions

A **Region** is a box that gives a name to a place of your map, with a list of things to do. It is only for you, and for an AI app
that helps you. It is never in the game. In the list of the elements, **By region** puts the elements in order by place.
