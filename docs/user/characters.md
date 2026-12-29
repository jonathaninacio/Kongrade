# Characters and texts

## Make a character talk

1. Open the catalogue in **Create**, and drag a character from **NPCs** into your map.
2. Select it, and open the tab **Dialogue** on the right.
3. Choose its **Type**:

| Type | What happens |
|---|---|
| **One balloon** | A balloon shows over the character when DK passes by. |
| **Two balloons**, **Three balloons** | The same, with other lines that come later. |
| **Conversation** | DK talks to the character, page by page. |
| **Shows a scene** | DK talks to the character, then the camera shows something while a script plays. |
| **Gives a banana** | The character gives a banana to DK. |

4. Write the lines. A balloon has two short lines. In a conversation, an empty line starts a new page. The numbers beside the text
   say how much space is left.

A character can say something else after an event. A script does this, with the card **Says its next line**. See
[Scripts](scripts.md).

When a script plays with the scene of a character, the camera shows it only once. DK can then talk to the character again, and the
camera stays on him. The script says if the scene can play again when DK leaves the sublayer and comes back:

- **Effect stays after sublayer reload**: the scene never plays again. What the script brought is still there.
- **Effect resets on sublayer reload**: what the script brought is gone. DK talks to the character, and the scene plays once more.

Your character is a copy, with its own lines. What you write never changes the characters of the game's own maps.

## Name a banana or a checkpoint

Select a banana. In its **Dialogue** tab, write the name that the game shows in the collection. A checkpoint has a name too, which
the map of the game shows.

## Translate your texts

The game has 17 languages. Write your texts in one language first. A language that you leave empty is shown as **Missing**.

To translate a whole element at once:

1. Click **Export texts**. The editor writes a text file, with a short guide inside.
2. Give this file to a friend who speaks the language, or to an AI. They fill the empty lines.
3. Click **Import texts** and choose the file that comes back. The editor says if a text is too long.
