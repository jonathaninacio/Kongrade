/**
 * The tools of the mod as a whole: its file, its details, and the steps back.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { withDetailsChanged } from "../aiActions/changeDetails.ts";
import { modView, presentInView } from "../aiActions/describe/modView.ts";
import type { AiHost } from "./aiHost.ts";
import { type AiTool, described, inputs, listOf, OTHERS_STAY, sentences, TEXT, WHOLE_NUMBER } from "./aiTool.ts";
import { QUALITY_GUIDE } from "./qualityGuide.ts";

export const MOD_TOOLS: readonly AiTool[] = [
  {
    name: "status",
    description: sentences(
      "Says how the editor is now.",
      "It gives the install folder of the recomp, the version of the game, the risky mode, the size of the catalogue and the open session.",
      "Its mode is \"window\" when the editor is open, and \"file\" when you work on a session file.",
    ),
    inputSchema: inputs(),
    run: (host) => host.status(),
  },
  {
    name: "new_mod",
    description: sentences(
      "Makes a new sublayer mod, as New does in Create.",
      "It already has its tunnels, its floor boxes, its intro camera and its return cannon.",
      "It also has a World mood that takes away the fog, the glow and the confetti of the level above.",
    ),
    inputSchema: inputs({
      path: described(
        TEXT,
        sentences(
          "In file mode: the new session file, ending in .bnzsession. It is saved at once. A file that exists is never replaced.",
          "In window mode, leave it out: the editor asks the user for a file at the first Save.",
        ),
      ),
    }),
    run: newMod,
  },
  {
    name: "open_mod",
    description: "Opens a session file (.bnzsession) with the mod that it holds.",
    inputSchema: inputs({
      path: described(
        TEXT,
        "In file mode: the session file. In window mode, leave it out: the editor shows its Open dialog to the user.",
      ),
    }),
    run: openMod,
  },
  {
    name: "describe_mod",
    description: sentences(
      "Describes the open mod: its details, its tunnels, its regions and its elements.",
      "A region is a place that the user named. It has an id, a name, a colour, a description and a box { min, max } in metres.",
      "It also has a To do list, whose tasks are numbered from 0.",
      "An element has an id, a name, a card, a place, a turn, a size and a group.",
      "The answer also says what you can do with each element: move, rotate, scale or delete.",
    ),
    inputSchema: inputs(),
    run: describeMod,
  },
  {
    name: "set_details",
    description: sentences(
      "Changes the details of the mod, as the Export page does.",
      OTHERS_STAY,
      "A mod needs a name and an author to be exported.",
    ),
    inputSchema: inputs({
      name: TEXT,
      author: TEXT,
      version: TEXT,
      description: TEXT,
      contact: TEXT,
      website: TEXT,
      releaseNotes: TEXT,
      presentIn: described(
        listOf(WHOLE_NUMBER),
        sentences(
          "Only for a mod that changes a map of the game: the numbers of the scenarios that the mod is in, as the \"Present in\" boxes.",
          "The scenario that the mod was opened from must be in the list.",
          "describe_mod shows the scenarios.",
        ),
      ),
    }),
    run: setDetails,
  },
  {
    name: "undo",
    description: "Undoes the last change, as Ctrl+Z does.",
    inputSchema: inputs(),
    run: undo,
  },
  {
    name: "redo",
    description: "Does again the last change that was undone, as Ctrl+Y does.",
    inputSchema: inputs(),
    run: redo,
  },
  {
    name: "save",
    description: "Saves the session in its own file.",
    inputSchema: inputs(),
    run: ({ session }) => session.save(),
  },
];

function newMod(host: AiHost, input: JsonObject): JsonObject {
  host.session.create(input["path"]);
  return { ...describeMod(host), expected: QUALITY_GUIDE };
}

function openMod(host: AiHost, input: JsonObject): JsonObject {
  if (host.session.open(input["path"]) === "asked") {
    return { asked: "The editor's Open dialog is shown: the user chooses the session.", expected: QUALITY_GUIDE };
  }
  return { ...describeMod(host), expected: QUALITY_GUIDE };
}

function describeMod({ session, game }: AiHost): JsonObject {
  return { ...session.about(), ...modView(session.mod(), (placement) => game.assetOf(placement)), ...session.history() };
}

async function setDetails({ session, game }: AiHost, input: JsonObject): Promise<JsonObject> {
  const mod = session.mod();
  const scenarios = input["presentIn"] !== undefined && mod.kind === "gameLayer" ? await game.scenariosOf(mod) : [];
  const next = withDetailsChanged(session.mod(), input, scenarios);
  session.change(next);
  return { details: next.info, ...presentInView(next) };
}

function undo({ session }: AiHost): JsonObject {
  if (!session.history().canUndo) {
    throw new Error("Nothing to undo.");
  }
  session.undo();
  return { undone: true };
}

function redo({ session }: AiHost): JsonObject {
  if (!session.history().canRedo) {
    throw new Error("Nothing to redo.");
  }
  session.redo();
  return { redone: true };
}
