# Make your first map

On this page you make a small floating floor with a banana, and you play it. Have Kongrade Editor open beside this page.

## 1. Start

1. Open Kongrade Editor. If it does not find the game, open the **Parameters** (the gear, top right). In **Install folder**,
   choose the folder of the recomp.
2. The button at the top left says what you are doing now. Click it, and choose **Create**.
3. Click **New** beside it, then **Sublayer**.

The new map is empty, but some elements are there already. The list on the right, **Element**, shows them:

| Element | What it is for |
|---|---|
| **Arrival tunnel** | DK falls into the map from here. |
| **Exit tunnel** | It leads to the next map. |
| **Landing** | The box where DK lands. |
| **Return cannon** | It sends DK back up to the floor above. |
| **World limit** | A group of boxes. They say how far DK can go, and what the light is. |
| **Intro camera** and **Return camera** | What the player sees on arrival, and when a save starts again here. |

## 2. Move around

- Drag with the left button of the mouse to turn the view.
- Drag with the middle button to move the view.
- Turn the wheel to come closer or go away.
- Double-click an element to go to it.

Click an element to select it, in the view or in the list. The tab **Properties** then shows what it is and where it is. A
position has three numbers: the second one is the height. All of them are in metres.

The four buttons at the top choose what the view shows: **Scene**, **Source**, **Area** and **Action**. If you do not see an
element, click its name in the list. The view then changes to the right one.

## 3. Make the ground

1. Double-click **Landing** in the list, to go near it.
2. Click **Source** at the top. The blocks of ground show in this mode, and you can see through them.
3. Click the tool **W** on the left. This is the tool that adds ground.
4. Click in the view. A block of 6 metres appears. Click it to select it.
5. Click the Scale tool on the left, and drag its handles. The ground must be under the landing and around the exit tunnel. In
   **Properties**, a scale of 1 is 10 metres. For this first map, about 22, 2 and 10 is a good size.
6. Click the Move tool, and drag the arrows. The top of the ground must be level with the ring of the exit tunnel. In a new map
   the ring is at the height -100. So a block that is 20 metres thick goes to about 0, -110, 0.

You do not need to make a hole for the exit. The patcher opens it.

## 4. Put the return cannon in its place

⚠️ The cannon shoots straight up. It must stand on the ground, exactly under the arrival tunnel. If it does not, nobody can go
back up.

1. Click **Return cannon** in the list.
2. Move it with the arrows. Its first and third numbers must be the same as those of the arrival tunnel. In a new map, it goes to
   60, -100, 0.

## 5. Choose the look of the ground

1. Click your block.
2. In **Properties**, click its material. A window opens, with every material of the game, world by world.
3. Click a material, then **Choose**.

To see the ground as in the game, click **Scene** at the top, then **Bake preview** beside it. Bake it again after a change.

## 6. Add a banana

You take objects from the game's own maps. You do this once: the catalogue keeps them for all your maps.

1. In the menu at the top left, choose **View**.
2. Click **Map**, choose a layer, and click **Load**.
3. Find a banana. Right-click it, and choose **Capture**.
4. Go back to **Create**. Click the book on the left: it opens the **Asset catalogue**.
5. Drag the banana into your map.

You can do the same with trees, rocks, enemies, and almost everything that you see.

## 7. Save

Click the disk at the top. The first time, choose a name and a folder. Your map is now a `.bnzsession` file.

Made a mistake? Ctrl+Z goes back one step.

## 8. Play your map

1. In the menu at the top left, choose **Export**.
2. In **Details**, write a name for the map, and your name as the author.
3. Look at **Checks**. It must say **No problem found.**
4. Close the game if it is open, then click **Test in game**. The editor installs your map and starts the game.
5. In the game, go to the bottom of the Rhinodrome, break the peg of the new tunnel, and let DK fall.

When you close the game, your own mods come back as they were.

## What next?

- [Build a map](building.md) shows every tool and every block.
- [Scripts](scripts.md) make things happen: a door that opens, an enemy that appears.
- [Test and share](sharing.md) says how to give your map to other players.

A good map has more than one block. Turn some of them, put several together at different heights, and give them relief. Add things
to break, things to find, and a secret or two.
