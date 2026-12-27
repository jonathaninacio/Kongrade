/**
 * The tools for groups: elements that move together, and Write blocks baked in one piece.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { withBlocksApart, withBlocksBaked } from "../aiActions/bakeBlocks.ts";
import { withElementsAdded, withElementsGrouped, withGroupEnded } from "../aiActions/groups.ts";
import type { AiHost } from "./aiHost.ts";
import { type AiTool, described, inputs, listOf, sentences, TEXT } from "./aiTool.ts";

export const GROUP_TOOLS: readonly AiTool[] = [
  {
    name: "group_elements",
    description: sentences(
      "Puts two elements or more in one new group, as Group does in the right-click menu of Create.",
      "In the window, the elements of a group move together.",
      "When an element is already in a group, its whole group joins the new one.",
    ),
    inputSchema: inputs({ ids: listOf(TEXT) }, ["ids"]),
    run: groupElements,
  },
  {
    name: "add_to_group",
    description: sentences(
      "Adds elements to a group that exists, as Add to group… does in the right-click menu of Create.",
      "Only the elements that you give change group. The others of their old group stay in it.",
    ),
    inputSchema: inputs({ group: described(TEXT, "The name of the group to join."), ids: listOf(TEXT) }, ["group", "ids"]),
    run: addToGroup,
  },
  {
    name: "ungroup",
    description: "Ends a group, as Ungroup does in the right-click menu of Create. Its elements stay where they are.",
    inputSchema: inputs({ group: described(TEXT, "The name of the group.") }, ["group"]),
    run: ungroup,
  },
  {
    name: "bake_together",
    description: sentences(
      "Makes one piece of the game with several Write blocks, as Bake together does in the right-click menu of Create.",
      "Use it for anything that you build with several blocks of one material, such as a bow, a statue or an arch.",
      "No seam shows between the blocks, and the mod is far lighter than with a 3D model made in Voxelize.",
      "For the scripts, the blocks are one object: when it breaks, it breaks whole.",
      "The blocks must have the same material, the same palette and the same cell size. If they do not fit, the answer says why.",
      "They become a group, or stay in theirs. You can still move, turn and reshape each block.",
      "Some settings belong to the whole piece: the material, the cell size, the priority, the switches and Not affected by rain.",
      "When you change one of them on a block, it changes on all of them.",
    ),
    inputSchema: inputs({
      ids: described(listOf(TEXT), "Two Write blocks or more. Give either ids or group."),
      group: described(TEXT, "The name of a group of Write blocks, to bake all of it."),
    }),
    run: bakeTogether,
  },
  {
    name: "bake_apart",
    description: sentences(
      "Makes each block of a baked group a piece of its own again, as Bake apart does in the right-click menu of Create.",
      "The blocks stay in their group.",
      "A script that used the whole piece then only uses its first block.",
    ),
    inputSchema: inputs({ group: described(TEXT, "The name of the group.") }, ["group"]),
    run: bakeApart,
  },
];

function groupElements({ session }: AiHost, input: JsonObject): JsonObject {
  const { document, name, members } = withElementsGrouped(session.mod(), input["ids"]);
  session.change(document, { did: "grouped", name, members });
  return { group: name, members };
}

function addToGroup({ session }: AiHost, input: JsonObject): JsonObject {
  const { document, name, members, added } = withElementsAdded(session.mod(), input["ids"], input["group"]);
  session.change(document, { did: "joinedGroup", name, members, added });
  return { group: name, members };
}

function ungroup({ session }: AiHost, input: JsonObject): JsonObject {
  const { document, name } = withGroupEnded(session.mod(), input["group"]);
  session.change(document, { did: "ungrouped", name });
  return { ungrouped: name };
}

function bakeTogether({ session }: AiHost, input: JsonObject): JsonObject {
  const { document, name, members } = withBlocksBaked(session.mod(), input);
  session.change(document, { did: "bakedTogether", name, members });
  return { group: name, members, pieces: 1 };
}

function bakeApart({ session }: AiHost, input: JsonObject): JsonObject {
  const { document, name, members, scripts } = withBlocksApart(session.mod(), input["group"]);
  session.change(document, { did: "bakedApart", name, members, scripts });
  return {
    bakedApart: name,
    ...(scripts === 0
      ? {}
      : { note: `${scripts} script${scripts === 1 ? "" : "s"} used the piece: now only its first block, ${members[0] ?? ""}.` }),
  };
}
