/**
 * Reads the settings of a Water block.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, oneOf } from "../../../../core/formats/jsonReaders.ts";
import { type Water, WATER_LOOKS, WATER_TYPES } from "../../blocks/waterBlock.ts";

export function readWater(value: JsonValue | undefined, where: string): Water {
  const { read } = fieldsOf(value, where);
  return { type: read("type", oneOf(WATER_TYPES)), look: read("look", oneOf(WATER_LOOKS)) };
}
