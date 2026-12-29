# Scripts

A script says: when this happens, do that. When DK takes the three bananas, the door breaks.

Choose **Script** in the menu at the top left. Each script is a line of cards, which you read from left to right.

## Make a script

1. Click **New script**.
2. Click **When…** on the new line, and choose what starts the script.
3. Click the + at the end of the line, and choose what happens. Do it again for each new card.
4. Click a card to set it, on the right.

Before you start, give clear names to the elements that you use, in **Create**. They are much easier to find here.

## What can start a script

- **A banana is taken**, or **Several bananas are taken**.
- **DK enters an area**. First place a **Trigger area** in your map. It is an invisible box.
- **An enemy is beaten**.
- **A block is broken**, or **An object is broken**. Crates and barrels cannot start a script.
- **A conversation ends**.
- **Another script has played**.

A script can have several of them. **ALL OF THESE** waits for all of them. **ONE OF THESE** starts at the first one. Click these
words to change from one to the other.

## What a script can do

| Card | What it does |
|---|---|
| **Wait** | Waits a few seconds before the next card. |
| **Appears** | The element is hidden at first. It appears now. |
| **Disappears** | The element goes away. |
| **Breaks** | A Write block breaks into pieces. |
| **Replaces** | One element goes away, and another one appears in its place. |
| **Says its next line** | A character changes what it says. |
| **Camera** | The view goes to one of your cameras, then comes back to DK. |

Choose **Do something else at the same time** for two things at once. A second line of cards then starts with the first one.

A script can play once, or again and again:

- **Effect stays after sublayer reload** plays the script once, and the save remembers it. A statue that the script built stays.
- **Effect resets on sublayer reload** starts from the beginning each time that DK comes back. The statue is gone, and the script can
  build it again.

## An example: the door and the three bananas

1. In **Create**, place three bananas and a Write block. Name the block "Door".
2. In **Script**, click **New script**.
3. Click **When…**, then **Several bananas are taken**. On the right, choose **All**.
4. Click the + at the end of the line, then **Breaks**. On the right, choose "Door".

To show the door to the player while it breaks, place a **Camera** in **Create** that looks at the door. Then add the card
**Camera** to the script. The editor puts it first, because the other cards play while the view is there.

## Good to know

- A block of gold breaks all at once. DK digs a block of stone little by little, and it is only broken when nothing is left of it.
- A block that a script makes appear also shows on the map that the player opens in the game.
- A character that a script makes appear stays there for good. No script can make it go away.
- Some enemies can only be there from the start. The list of **Appears** shows those that a script can bring.
- If you delete an element that a script uses, the **Checks** in **Export** tell you.
