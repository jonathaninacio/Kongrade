/**
 * Readers that several parts of a mod need.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, filledTextUpTo, readThreeNumbers, tableOf, textLike } from "../../../../core/formats/jsonReaders.ts";
import type { Placement } from "../../../../core/geometry/affine.ts";
import { MATERIAL_SLOT, PALETTE_NAME } from "../../blocks/pieceCells.ts";

/** The longest id of a thing of a mod. */
export const ID_MAX = 64;

export const readId = filledTextUpTo(ID_MAX);
export const readPalette = textLike(PALETTE_NAME, 'the name of a game palette, such as "MeltLevel00"');
export const readMaterial = textLike(MATERIAL_SLOT, 'a material slot, such as "Rock_Type_00"');
/** The new material of each slot of a piece. */
export const readMaterials = tableOf(readMaterial, readMaterial, "an object (material slot → material slot)");

export function readTransform(value: JsonValue | undefined, where: string): Placement {
  const { read } = fieldsOf(value, where);
  return { position: read("position", readThreeNumbers), rotation: read("rotation", readThreeNumbers), scale: read("scale", readThreeNumbers) };
}
