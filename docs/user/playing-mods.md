# Play mods

A mod is one file, with the extension `.bnzmap`. Kongrade Patcher puts it in your game.

## The first time

1. Open Kongrade Patcher. If it does not find the game, open the **Parameters** (the gear, top right). In **Install folder**,
   choose the folder of the recomp. It is the one that holds `romfs`.
2. In the **Parameters**, read the **Disclaimer**. Then click **I have read and I accept**. The patcher installs nothing before
   that.

## Add a mod and install it

1. Close the game.
2. Click **Import mod** and choose the `.bnzmap` file. A window says what the mod adds and what it changes.
3. Click **Add**. The mod is now a card in your list.
4. Click **Install**, and wait for the message at the end.
5. Start the game.

An install can take several minutes. The patcher makes the maps again from your own game files.

## Find the new map in the game

Go to the Rhinodrome, the layer of the races. At its bottom, a new tunnel leads down. Break the peg that stands on the tunnel, and
let DK fall.

Your mods follow each other like the floors of a building. The exit of the first one leads to the second one, and so on. The last
exit is closed. A cannon on each floor sends DK back up.

## Your list of mods

- To change the order, drag a card by the grip on its left. The order of the cards is the order of the floors.
- To take a mod out, click the bin of its card. Then click **Install** again: the mod stays in the game until this new install.
- To update a mod, import its new file. The patcher sees that it is the same mod, and asks if you want to **Update** it. Then
  click **Install**.

The first card is always there, and it cannot move. It is the mod that opens the tunnel at the bottom of the Rhinodrome.

A card can have these labels:

| Label | What it means |
|---|---|
| **Installed** | This version of the mod is in your game. |
| **Not installed** | The mod is in your list, but not in your game yet. Click **Install**. |
| **Mandatory** | The mod comes with the patcher, and it is always installed. |
| **Risky** | The mod changes the game's own maps. See below. |
| **No stack** | The mod has no exit, so no other map can go under it. |

## Your saves

The patcher copies your saves before each install. It keeps the ten latest copies, and the very first one.

To put a copy back:

1. Close the game.
2. Open the **Parameters**, then **Saves**.
3. Click **Restore** beside the copy that you want. Your saves of today are copied first, so you can come back to them.

A save made with a mod may not work the same way without the mod.

## Risky mods

Most mods add a floor, and leave the game's own maps as they are. A risky mod changes the game's own maps. It can block your
progress in the game.

The patcher refuses risky mods until you turn on the **Risky mode**, in the **Parameters**, at **About**.

## If something goes wrong

- *The game crashes.* Take the last mod out of your list, click **Install**, and start the game again.
- *The game was updated.* Click **Install** again. The patcher makes the maps from the new files. A mod made for another version
  may not work.
- *You had your own `mods` folder.* The patcher does not delete it. It gives it another name, and tells you which one.
