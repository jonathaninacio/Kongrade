# Test and share

Choose **Export** in the menu at the top left. This page has all that you need to finish your map.

## Fill in the details

**Name** and **Author** are needed. The others help the players: **Version**, **Description**, **What's new**. Give the version a
higher number each time that you share your map again, such as 1.1 after 1.0.

**Preview** is the picture on the card of your map in the patcher. Take a screenshot of your map in the game, then click **Choose
image…**.

## Check

**Checks** says what is wrong with the map, and how to repair it. An error stops the export. A warning does not.

**Left out of the export** lists the parts of your mod that will not be in the file, if there are some.

## Test

- **Test install** does the whole install, but writes nothing in your game. It takes about half a minute. It finds most problems.
- **Test in game** installs your map alone and starts the game. When you close the game, your own mods come back. Close the game
  before you start a test.

Your saves are copied before each test in the game. But what you do in the game during a test is saved as usual. To get your old
saves back, open Kongrade Patcher, then **Parameters**, **Saves**.

Before you share your map, play it from start to end. Check these points:

- DK can reach every banana.
- The return cannon sends DK back up to the floor above.
- DK dies when he falls. He does not stay stuck under the map.
- The exit is easy to find, and nothing stands on it.

## Share

Click **Export bnzmap**. The file that you get is your mod. Send it to your friends, or put it on a web page. They install it with
[Kongrade Patcher](playing-mods.md).

The file is small, because it holds no file of the game. It only says how to make the map from the player's own game. Keep it this
way: do not add a picture, a model or a sound that comes from the game's files.

Keep your `.bnzsession` file too. It is the one that you open to go on with your work.

Your mod keeps its identity in this file. You can change the name of your mod, and the players who update it keep their bananas.

To make another map, make a new mod with **New**. Do not start from a copy of your `.bnzsession` file: for the patcher, the copy is
the same mod, even with another name. A player then has one or the other, but not both.

## Start from the map of someone else

To change the map of someone else, you need its `.bnzsession` file. Ask its author for it, then open it in the editor.

A `.bnzmap` file is only for playing. The editor cannot open it, because it does not hold the groups, the names and the scripts of
the map.

To let other people change your own map, share your `.bnzsession` with your `.bnzmap`.
