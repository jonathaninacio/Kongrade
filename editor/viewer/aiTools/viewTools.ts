/**
 * The tools that look at the mod in Create's 3D view. They need the open window.
 */

import { MOST_LOOKS } from "../aiActions/look.ts";
import { EDIT_MODES } from "../gameMap/editModes.ts";
import { ENVIRONMENTS } from "../screen/environments.ts";
import { windowOf } from "./aiHost.ts";
import {
  type AiTool,
  described,
  inputs,
  listOf,
  NEEDS_WINDOW,
  NUMBER,
  oneOf,
  POINT,
  sentences,
  TEXT,
  YES_OR_NO,
} from "./aiTool.ts";

export const VIEW_TOOLS: readonly AiTool[] = [
  {
    name: "look_at",
    description: sentences(
      "Gives pictures of the mod, as the 3D view of Create shows it, with all that stands around.",
      "Look at each place that you build, from more than one side, before you say that it is done.",
      "Give one of these three: ids, group or at.",
      "The view of the user stays where it is, unless you ask for moveView.",
      "The editor must be open on Create: use go_to.",
      "The Write, Erase and Dig blocks only show after bake_preview.",
      "The textures only show when Render is on: use go_to with render.",
    ),
    inputSchema: inputs({
      ids: described(listOf(TEXT), "The elements to look at."),
      group: described(TEXT, "The name of a group to look at."),
      at: described(POINT, "A point to look at."),
      turns: described(
        { ...listOf(NUMBER), minItems: 1, maxItems: MOST_LOOKS },
        sentences(
          "From which sides to look, in degrees. Each one gives a picture, up to 4.",
          "0 is from the +Z side, 90 from the +X side, 180 from the -Z side and 270 from the -X side.",
          "Without it: [0].",
        ),
      ),
      height: described(NUMBER, "How high to look from, in degrees above the element. A negative number looks from below. Without it: 20."),
      distance: described(
        NUMBER,
        "How far to look from, in metres. Without it, the element fills the picture. Give more to see what is around it.",
      ),
      moveView: described(YES_OR_NO, "true also moves the view of the user to this place, to show it to them."),
    }),
    run: (host, input) => windowOf(host).look(host.session.mod(), input),
  },
  {
    name: "go_to",
    description: sentences(
      "Changes what the window shows, as the environment menu, the mode buttons and the Render button do.",
      "The user sees the window change, so only go where the work needs it.",
      NEEDS_WINDOW,
    ),
    inputSchema: inputs({
      environment: oneOf(ENVIRONMENTS),
      mode: described(oneOf(EDIT_MODES), "The mode of View or of Create."),
      render: described(YES_OR_NO, "true shows the textures of the game. false shows blocks of colour."),
    }),
    run: (host, input) => windowOf(host).goTo(input),
  },
  {
    name: "bake_preview",
    description: sentences(
      "Shows the ground as the game will make it, as the Bake button of Create does.",
      "Before that, the Write, Erase and Dig blocks do not show in the scene mode. They do not show in look_at either.",
      "When you change a block afterwards, bake it again.",
      "It is only a preview: nothing changes in the mod.",
      NEEDS_WINDOW,
    ),
    inputSchema: inputs({
      ids: described(
        listOf(TEXT),
        "Only bake these blocks, which takes a few seconds. Without it, the whole mod is baked. That takes minutes on a large map.",
      ),
    }),
    run: (host, input) => windowOf(host).bakePreview(host.session.mod(), input),
  },
];
