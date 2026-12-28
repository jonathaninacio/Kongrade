/**
 * The tools of the catalogue: what can be placed, what it looks like, and what is kept in it.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { cardList } from "../aiActions/describe/cardList.ts";
import { buildToAdd } from "../aiActions/groups.ts";
import { askedPictures, cardPictures } from "../aiActions/pictures.ts";
import { type AiHost, windowOf } from "./aiHost.ts";
import { type AiTool, described, inputs, listOf, NEEDS_WINDOW, sentences, TEXT } from "./aiTool.ts";

export const CATALOGUE_TOOLS: readonly AiTool[] = [
  {
    name: "list_catalogue",
    description: sentences(
      "Lists the cards that you can place with add_element. Each card has a key.",
      "It has the blocks of the editor, and the characters of the game.",
      "It also has what the user keeps: elements captured from the maps of the game, groups of their own, named My builds, and 3D models made in Voxelize, named My models.",
      "A build marked baked is one piece.",
    ),
    inputSchema: inputs({ search: described(TEXT, "Part of the name of a card. Optional.") }),
    run: async (host, input) => ({ cards: cardList(await host.cards(), input["search"]) }),
  },
  {
    name: "show_pictures",
    description: sentences(
      "Shows pictures, so that you can choose with your eyes.",
      "Give cards or elements, or both: up to 12 in all.",
      "Each picture shows 8 views, all around.",
      "Small and big elements fill the picture the same way. So read the size in metres that comes with it.",
    ),
    inputSchema: inputs({
      cards: described(listOf(TEXT), "Keys of cards, from list_catalogue."),
      elements: described(listOf(TEXT), "Ids of list_map_elements, to look at elements of the open map before you capture them."),
    }),
    run: showPictures,
  },
  {
    name: "add_to_catalogue",
    description: sentences(
      "Keeps a whole group of the mod in the catalogue of the user, under My builds.",
      "Add to catalogue does the same in the right-click menu of Create.",
      "You can then place it again with add_element, in this mod or in another one.",
      "It keeps its scripts, its models and its switches.",
      "The card takes the name of the group. If this name says little, rename the group first.",
      "Each call makes a new card, and only the user can remove one. So look at list_catalogue first.",
      NEEDS_WINDOW,
    ),
    inputSchema: inputs({ group: described(TEXT, "The name of the group.") }, ["group"]),
    run: addToCatalogue,
  },
];

async function showPictures(host: AiHost, input: JsonObject): Promise<JsonObject> {
  const { cards, elements } = askedPictures(input);
  return {
    pictures: [
      ...(cards.length === 0 ? [] : cardPictures(await host.cards(), cards)),
      ...(elements.length === 0 ? [] : await windowOf(host).picturesOfElements(elements)),
    ],
  };
}

async function addToCatalogue(host: AiHost, input: JsonObject): Promise<JsonObject> {
  const window = windowOf(host);
  const { key, name, placements, picture } = await window.keepBuild(buildToAdd(host.session.mod(), input["group"], new Date().toISOString()));
  return { card: key, name, elements: placements.length, pictures: [{ of: key, name, image: picture?.image ?? null }] };
}
