/**
 * The tools that find elements in the game's own maps, and keep them in the catalogue. They need the open window.
 */

import { MAP_KINDS } from "../../../core/game/gameWorldTypes.ts";
import { windowOf } from "./aiHost.ts";
import {
  type AiTool,
  choices,
  described,
  inputs,
  listOf,
  NEEDS_WINDOW,
  oneOf,
  sentences,
  TEXT,
  WHOLE_NUMBER,
  YES_OR_NO,
} from "./aiTool.ts";

export const GAME_MAP_TOOLS: readonly AiTool[] = [
  {
    name: "list_maps",
    description: sentences("Lists the maps of the game of one kind, with their scenarios.", NEEDS_WINDOW),
    inputSchema: inputs({
      kind: described(
        oneOf(MAP_KINDS),
        sentences(
          "The kinds of maps are:",
          choices({
            layers: "the worlds. This is the kind when you give none",
            challenges: "the challenges",
            trials: "the Bananza trials",
            battles: "the battles",
            bonus: "the bonus rooms",
            between: "the maps between two layers",
          }),
        ),
      ),
    }),
    run: (host, input) => windowOf(host).listMaps(input),
  },
  {
    name: "open_map",
    description: sentences(
      "Opens a map of the game in View, as Load does. You can then capture its elements.",
      "It takes the place of the map that was open in View. The mod in Create does not change.",
      "It can take a minute.",
      "The map shows one sublayer at a time. You can only list and capture the elements of this one.",
      "The answer gives all the sublayers of the map. To see another one, open the map again with its number.",
    ),
    inputSchema: inputs(
      {
        map: described(TEXT, "The map or the stage that list_maps gives."),
        scenario: described(WHOLE_NUMBER, "The number of the scenario. Without it: 1."),
        sublayer: described(WHOLE_NUMBER, "The number of the sublayer to show. 1 is the top one."),
      },
      ["map"],
    ),
    run: (host, input) => windowOf(host).openMap(input),
  },
  {
    name: "list_map_elements",
    description: sentences(
      "Lists the elements of the map that is open in View.",
      "When there are few of them, each one comes with its id, its place and its size.",
      "When there are many, they are counted by name, and each name comes with the id of one of them.",
      "To get these one by one, search again with their unit.",
    ),
    inputSchema: inputs({
      search: described(TEXT, "Part of a name, of a class, of a unit or of an id. Optional."),
      kind: described(
        TEXT,
        sentences(
          "Only the elements of this kind. Optional.",
          "Object is a 3D model, so most of the decor. Piece is a piece of voxel terrain.",
          "The others are NPC, Area, Switch, Camera, Sky, Marker, Write, Dig, Rain, Paint, Wet, Hint and Eraser.",
        ),
      ),
    }),
    run: (host, input) => windowOf(host).listMapElements(input),
  },
  {
    name: "capture_elements",
    description: sentences(
      "Keeps elements of the open map in the catalogue of the user, as Capture does in the right-click menu of View.",
      "They become one new card, that you place with add_element.",
      "With several ids, the card is a group that keeps their places. So take elements that stand together.",
      "The place of the group is the place of its first element.",
      "Before you capture, look at the elements with show_pictures.",
      "Also look in list_catalogue: the card may be there already.",
      "The characters of the game (kind NPC) are refused, because they all have a card already.",
    ),
    inputSchema: inputs({
      ids: listOf(TEXT),
      withDependencies: described(
        YES_OR_NO,
        "true also takes the elements that they are linked to. Use it for an object that must work, not only decorate.",
      ),
    }, ["ids"]),
    run: (host, input) => windowOf(host).captureElements(input),
  },
];
