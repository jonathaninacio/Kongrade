/**
 * The tools for what surrounds the player: the water, the limit of the world and its mood.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { withWaterChanged, withWorldLimitSet, withWorldMoodChanged } from "../aiActions/changeSurroundings.ts";
import type { AiHost } from "./aiHost.ts";
import {
  type AiTool,
  changeElement,
  choices,
  described,
  inputs,
  OTHERS_STAY,
  POINT,
  sentences,
  TEXT,
  YES_OR_NO,
} from "./aiTool.ts";

export const SURROUNDINGS_TOOLS: readonly AiTool[] = [
  {
    name: "set_water",
    description: sentences(
      "Changes the Properties of a Water block, which is water that DK can swim in.",
      OTHERS_STAY,
      "A Water block only turns around the vertical axis.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        type: described(TEXT, "What the water does. normal does nothing to DK. poison and icy take his health away."),
        look: described(
          TEXT,
          sentences(
            "How the water is drawn. It does not change what the water does. The looks are:",
            choices({
              melt: "clear water with bubbles",
              iceTutorial: "clear water",
              iceTrial: "clear water",
              lake: "the water of a lake",
              forestPoison: "the pink poison swamp of the forest",
            }),
          ),
        ),
      },
      ["id"],
    ),
    run: (host, input) => changeElement(host, input, withWaterChanged(host.session.mod(), input["id"], input)),
  },
  {
    name: "set_world_limit",
    description: sentences(
      "Changes how far the player can go in a sublayer.",
      "The world limit is a group of boxes that move and stretch together.",
      "The invisible wall stops DK. It always holds both tunnels.",
      "The death zone under it catches every fall.",
      "The other boxes are the World mood, the floor area and the map border.",
      "Make the invisible wall hold every place that the player can reach, even with a jump or a barrel.",
      "To change one box alone, use transform_element.",
      "To kill DK in another place, such as at the foot of a tower, add a Death zone with add_element.",
      "To keep him alive inside a death zone, such as on the stairs of this tower, add a Survive zone.",
    ),
    inputSchema: inputs({
      center: described(POINT, "The middle of the invisible wall."),
      size: described(POINT, "The size of the invisible wall in metres, from 50 to 20000 on each side. The other boxes are stretched as much."),
    }),
    run: setWorldLimit,
  },
  {
    name: "set_world_mood",
    description: sentences(
      "Changes the Properties of a World mood block, which sets the light, the colours and the mist of the mod.",
      OTHERS_STAY,
      "glow, confetti, noMist and preset are only for a sublayer. They change the whole sublayer.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        fog: described(YES_OR_NO, "true takes away the fog of the floor above, inside the box of the block. false keeps it."),
        actorDecor: described(
          YES_OR_NO,
          "true takes away the grass and the flowers that the game adds by itself on some pieces, for the whole mod. false keeps them.",
        ),
        glow: described(YES_OR_NO, "true takes away the strong glow of the sky under the Rhinodrome. false keeps it."),
        confetti: described(YES_OR_NO, "true takes away the paper confetti that falls from the Rhinodrome. false keeps it."),
        noMist: described(YES_OR_NO, "true takes away all the mist and all the haze. false gives back the ones of the mood."),
        preset: described(
          TEXT,
          sentences(
            "A ready-made mood: frozenWinter, summerNight, citySunset, beachSunset, martianDust, shadesOfGray, popArt, comicBook,",
            "racoonCity or midnightCinema.",
            "A preset also takes the glow away.",
            "none gives back the mood of the level.",
          ),
        ),
      },
      ["id"],
    ),
    run: (host, input) => changeElement(host, input, withWorldMoodChanged(host.session.mod(), input["id"], input)),
  },
];

function setWorldLimit({ session }: AiHost, input: JsonObject): JsonObject {
  const { document, told } = withWorldLimitSet(session.mod(), input);
  session.change(document);
  return told;
}
