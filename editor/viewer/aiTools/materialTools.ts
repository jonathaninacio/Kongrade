/**
 * The tools for what the ground is made of, and for the rains that are painted on it.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { withRainChoice } from "../aiActions/bakeBlocks.ts";
import { withMaterialChosen } from "../aiActions/chooseMaterial.ts";
import { materialList } from "../aiActions/describe/materialList.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import type { AiHost } from "./aiHost.ts";
import { type AiTool, choices, described, inputs, listOf, sentences, TEXT, WHOLE_NUMBER, YES_OR_NO } from "./aiTool.ts";

export const MATERIAL_TOOLS: readonly AiTool[] = [
  {
    name: "list_materials",
    description: sentences(
      "Lists the palettes of the game, or the materials of one palette.",
      "A palette is the set of materials of a map. The palettes that the mod already uses come first, in inScene.",
      "A palette has slots, such as \"Rock_Type_00\". Each slot holds one material.",
      "The answer describes each material in words: its colour, its colour when dug, how it breaks, what DK can do on it,",
      "what it is made of and what hurts him.",
    ),
    inputSchema: inputs({
      palette: described(TEXT, "The palette to open. Without it, the answer lists the palettes."),
      type: described(TEXT, "With palette: only the materials of this type, such as Rock, Grass or Soil."),
    }),
    run: listMaterials,
  },
  {
    name: "set_material",
    description: sentences(
      "Gives a material to an element, as Choose does in the window of the materials.",
      "It works on these elements:",
      choices({
        "a Write block": "its material. When it has the form of a model, also give element. The other blocks do not change",
        "a custom rain": "the material that it leaves",
        "a copy of a voxel piece": "one of its slots, given in pieceSlot. Its palette changes too, so its other slots take the materials of this palette",
        "a copy of a 3D model made in Voxelize": "the material of one element of the model, given in element. All the copies of the model change",
      }),
      "An Erase block has no material. For a Dig block, use set_block.",
      "A mod can only use a limited number of palettes. Past the limit, the answer warns you, and the patcher refuses the mod.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        palette: described(TEXT, "A palette of list_materials."),
        materialSlot: described(TEXT, "A slot of this palette, such as \"Rock_Type_00\"."),
        pieceSlot: described(TEXT, "For a copy of a voxel piece: the slot of the piece to change."),
        element: described(WHOLE_NUMBER, "For a model: the number of the element of the model to change."),
      },
      ["id", "palette", "materialSlot"],
    ),
    run: setMaterial,
  },
  {
    name: "set_not_affected_by_rain",
    description: sentences(
      "Keeps the rains of the mod (snow, grass, petals…) off some elements, as the checkbox Not affected by rain does.",
      "Use it for what must stay clean, such as the gifts and the bows of a snowy island.",
      "The ground under these elements still gets the rains.",
      "It works on Write blocks, on copies of voxel pieces and on copies of 3D models made in Voxelize.",
      "Blocks baked together have one choice for the whole piece.",
      "The other objects of the game never get any rain, so they need nothing.",
    ),
    inputSchema: inputs({
      ids: listOf(TEXT),
      notAffected: described(YES_OR_NO, "true: the rains leave nothing on them. false: they do."),
    }, ["ids", "notAffected"]),
    run: setNotAffectedByRain,
  },
];

async function listMaterials({ session, game }: AiHost, input: JsonObject): Promise<JsonObject> {
  const inScene = session.isOpen() ? await game.scenePalettes(session.mod()) : [];
  return await materialList(game.materials, input, inScene);
}

async function setMaterial({ session, game }: AiHost, input: JsonObject): Promise<JsonObject> {
  const palettes = await game.materials.palettes();
  const scene = await game.scenePalettes(session.mod());
  const { document, changed, material, warning } = withMaterialChosen(session.mod(), input["id"], input, {
    palettes,
    scene,
    finder: game,
    pieceSlotsOf: (placement) => game.pieceSlotsOf(placement),
  });
  session.change(document);
  return { changed, material, ...(warning === null ? {} : { warning }) };
}

function setNotAffectedByRain({ session, game }: AiHost, input: JsonObject): JsonObject {
  const isPiece = (placement: ModPlacement): boolean => game.assetOf(placement)?.element.list === "VoxelObjList" && game.pieceSlotsOf(placement) !== null;
  const { document, changed } = withRainChoice(session.mod(), input, isPiece);
  session.change(document);
  return { changed, notAffected: input["notAffected"] };
}
