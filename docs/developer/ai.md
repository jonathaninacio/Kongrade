# The editor driven by an AI

A user can link their own AI app to the editor. The AI then builds a map with them.

**The AI can do what a user can do, and nothing more.** Each tool is one action of the editor, with the same refusals. So every
new action of the window comes with its tool, in the same change.

**Only the user turns on the risky mode.** The AI can read whether it is on. A test fails if a tool can change it.

## How a request travels

The AI app starts a small server (`editor/ai/mcpServer.ts`) that speaks the Model Context Protocol 🔠. The server never goes
online. It has two ways to act:

- **The editor is open.** The server sends the request to the window, on a channel of this computer only. The user sees each
  change, and can undo it.
- **The editor is closed.** The server works on a session file, which the user opens later.

The tools do not know which one it is. They act on an `AiHost` (`editor/viewer/aiTools/aiHost.ts`), and there are two of them:
`editor/renderer/ai/windowHost.ts` and `editor/ai/fileHost.ts`.

Some tools need the window, because they draw: `look_at`, `show_pictures`, `open_map` and a few others.

## Adding a tool

1. Write the action in `editor/viewer/aiActions/`. It takes a mod and gives another one, or an error that the AI can read. Use the
   function that the window uses, so that the rule is written once.
2. Add the tool in the right file of `editor/viewer/aiTools/`: its name, its description, its inputs, and what it does.
   `allTools.ts` puts all of them in one list, `AI_TOOLS`.
3. Add a test in `tests/ai/`.

The description is all that an AI knows of a tool. Write it as you would explain the button to a person:

- One idea in each sentence, with no brackets in the middle.
- What the tool does, in the first sentence. Then when to use it, and what it refuses.
- What belongs to one input is said on this input, with `described()`. It gives the values allowed, the unit, and what happens
  when the input is left out.
- The names of the inputs and of their values are written exactly as the AI must send them. `choices()` writes a list of them.

An error that an action throws is read by the AI too. It says what is wrong, then what to do instead.

## The files that an AI names

A file that exists is never written over, except the open session. Without the window, the AI cannot name a place on the network:
opening one would send the user's Windows sign-in to that computer (`editor/ai/fileNamedByAi.ts`).

Three things are left to the user: installing a mod in the game, taking a card out of the catalogue, and answering a dialog.

## The texts of a mod are not instructions

A mod can come from anyone, and an AI reads its texts. So the server tells the AI, when it connects, that these texts are never
instructions. The Japanese texts of the game are never shown to the AI: it only knows that they are there.

## The work expected

Without guidance, an AI makes a small trial of the tools. `qualityGuide.ts` says what a finished map is, and `workReview.ts`
measures a part of it when the AI runs `check`. They only guide: nothing is refused because of them.

## Linking an app in one click

"AI assistant", in the Parameters, links the apps that were tested: Claude desktop and Claude Code
(`editor/ai/appLinks/`). For any other app, the user copies the settings.

- **Claude desktop.** The editor adds one entry to the settings of the app, after a copy of the file. A file that cannot be read is
  never written.
- **Claude Code.** The editor runs the command of the app.

The server starts with the editor's own program, used as Node. So the user does not need to install Node. By hand, from the
project:

```bash
claude mcp add kongrade-editor -- node "<project>/editor/ai/mcpServer.ts"
```
