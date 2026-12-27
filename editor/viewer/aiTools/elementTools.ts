/**
 * The tools for any element of the mod: placed, moved, named, copied, deleted.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { clipboardOf, withClipboardPasted } from "../aiActions/clipboard.ts";
import { withCardPlaced, withElementPinned, withElementsRemoved, withRenamed } from "../aiActions/elementList.ts";
import { withElementMoved } from "../aiActions/moveElement.ts";
import type { AiHost } from "./aiHost.ts";
import {
  type AiTool,
  changeElement,
  choices,
  described,
  inputs,
  listOf,
  OTHERS_STAY,
  POINT,
  sentences,
  TEXT,
  YES_OR_NO,
} from "./aiTool.ts";

export const ELEMENT_TOOLS: readonly AiTool[] = [
  {
    name: "add_element",
    description: sentences(
      "Places a copy of a card of the catalogue at a point, as a click in the view does.",
      "A card of My builds comes as a new group. If the build was baked together, it still is.",
      "Its lowest place is put on the point, and its middle over it.",
      "Its scripts and its scenes may use an element that was not in the group. Choose another one in its place.",
    ),
    inputSchema: inputs({
      card: described(TEXT, "The key of a card, from list_catalogue."),
      position: described(POINT, "The point where to place it."),
    }, ["card", "position"]),
    run: addElement,
  },
  {
    name: "transform_element",
    description: sentences(
      "Moves, turns or stretches an element, as the fields of its Properties do.",
      OTHERS_STAY,
      "describe_mod says which of the three each element allows.",
      "The ids arrival and exit are the two tunnels of the sublayer.",
      "A tunnel can be moved, and turned around the vertical axis. Its radius is always 15 m.",
      "The player lands facing the direction of the tunnel, which is its rotation [0, y, 0].",
      "A Tunnel IN, a Tunnel OUT and the return cannon also move and turn this way.",
    ),
    inputSchema: inputs({
      id: TEXT,
      position: described(POINT, "In metres, in the frame of the mod."),
      rotation: described(POINT, "In degrees."),
      scale: described(
        POINT,
        sentences(
          "What 1 means depends on the element:",
          choices({
            "a Write, Erase or Dig block, a water, a rain, a World mood": "10 m",
            "a block with the form of a model": "the size of the model",
            "a box of the sublayer (floor area, map border, landing, invisible wall, death zone)": "10 m",
            "a Trigger area": "1 m, from 1 to 1000",
            "a Region": "1 m, from 1 to 5000",
            "a Death zone or a Survive zone that you placed": "1 m, from 1 to 20000",
            "any other copy": "its size in the game",
          }),
        ),
      ),
    }, ["id"]),
    run: (host, input) => changeElement(host, input, withElementMoved(host.session.mod(), input["id"], input)),
  },
  {
    name: "remove_elements",
    description: "Deletes elements. A sublayer always keeps its floor boxes and its intro camera, so these cannot be deleted.",
    inputSchema: inputs({ ids: listOf(TEXT) }, ["ids"]),
    run: removeElements,
  },
  {
    name: "rename",
    description: sentences(
      "Gives a new name to an element or to a group, as Rename… does in the right-click menu of Create.",
      "Give either id or group.",
      "Choose a name that says what it is and where it is: \"Snowman near the fisher\", never \"Object 3\".",
    ),
    inputSchema: inputs({
      id: described(TEXT, "An element. The tunnels, the floor boxes, the intro camera and the return camera cannot be renamed."),
      group: described(TEXT, "A group, by the name that it has now."),
      name: described(TEXT, "The new name, of 1 to 60 characters. A script can have up to 200. The name of another group is refused."),
    }, ["name"]),
    run: rename,
  },
  {
    name: "pin_element",
    description: "Puts an element at the top of the list of Create, as the pin of its Properties does.",
    inputSchema: inputs({
      id: TEXT,
      pinned: described(YES_OR_NO, "true puts it at the top. false puts it back in its place."),
    }, ["id", "pinned"]),
    run: pinElement,
  },
  {
    name: "copy_elements",
    description: sentences(
      "Copies elements as they are now, as Ctrl+C does.",
      "The tunnels, the floor boxes and the intro camera cannot be copied.",
      "With the editor open, this replaces what the user copied before.",
    ),
    inputSchema: inputs({ ids: listOf(TEXT) }, ["ids"]),
    run: copyElements,
  },
  {
    name: "paste",
    description: sentences(
      "Pastes the copied elements, as Ctrl+V does.",
      "A group that was copied whole becomes a new group.",
    ),
    inputSchema: inputs({
      offset: described(POINT, "How far from the first ones to put them, in metres. Without it: 10 m along X."),
    }),
    run: paste,
  },
];

async function addElement(host: AiHost, input: JsonObject): Promise<JsonObject> {
  const cards = await host.cards();
  const placed = withCardPlaced(host.session.mod(), cards, input["card"], input["position"]);
  host.session.change(placed.document, { did: "placed", name: placed.name });
  return { ...placed.made, elements: placed.document.placements.length };
}

function removeElements({ session }: AiHost, input: JsonObject): JsonObject {
  const before = session.mod();
  const next = withElementsRemoved(before, input["ids"]);
  session.change(next, { did: "deleted", count: before.placements.length - next.placements.length });
  return { removed: input["ids"], elements: next.placements.length };
}

function rename({ session }: AiHost, input: JsonObject): JsonObject {
  const { document, from, name } = withRenamed(session.mod(), input);
  session.change(document, { did: "renamed", from, name });
  return { renamed: from, name };
}

function pinElement({ session }: AiHost, input: JsonObject): JsonObject {
  session.change(withElementPinned(session.mod(), input["id"], input["pinned"]));
  return { pinned: input["pinned"] };
}

function copyElements({ session, clipboard }: AiHost, input: JsonObject): JsonObject {
  const copied = clipboardOf(session.mod(), input["ids"]);
  clipboard.copy(copied);
  return { copied: copied.placements.map((placement) => placement.id) };
}

function paste({ session, clipboard }: AiHost, input: JsonObject): JsonObject {
  const { document, ids } = withClipboardPasted(session.mod(), clipboard.copied(), input["offset"]);
  session.change(document, { did: "pasted", ids });
  return { pasted: ids };
}
