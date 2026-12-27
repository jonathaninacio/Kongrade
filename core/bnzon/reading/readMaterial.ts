/**
 * Reads the names of the materials that a piece is made of.
 */

import type { JsonObject } from "../../formats/json.ts";
import { ifGiven, requireText } from "./readField.ts";

/** A place for a material in a palette of the game: a name, "_Type_" and two digits ("Rock_Type_00"). */
const MATERIAL_SLOT_PATTERN = /^[A-Za-z]+_Type_\d{2}$/;
/** A material of the ground that a map loads with it ("BaseRock026"). */
const GROUND_MATERIAL_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
/** A palette of the game ("MeltLevel00", "2DStage00"). */
const PALETTE_NAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

export function requireMaterialSlot(object: JsonObject, key: string, where: string): string {
  const slot = requireText(object, key, where);
  if (!MATERIAL_SLOT_PATTERN.test(slot)) {
    throw new Error(`${where}.${key} must be a material slot such as "Rock_Type_00".`);
  }
  return slot;
}

export function requireGroundMaterial(object: JsonObject, key: string, where: string): string {
  const material = requireText(object, key, where);
  if (!GROUND_MATERIAL_PATTERN.test(material)) {
    throw new Error(`${where}.${key} must be a material name of the scene's terrain, such as "BaseRock026".`);
  }
  return material;
}

/** The slot that replaces each slot of a piece. */
export function readMaterialChanges(object: JsonObject, where: string): Record<string, string> {
  const changes = Object.keys(object).map((slot) => {
    if (!MATERIAL_SLOT_PATTERN.test(slot)) {
      throw new Error(`${where}.${slot} must be a material slot, such as "Grass_Type_00".`);
    }
    return [slot, requireMaterialSlot(object, slot, where)] as const;
  });
  return Object.fromEntries(changes);
}

export function readPalette(object: JsonObject, where: string): string | undefined {
  return ifGiven(object, "palette", (palette) => {
    if (typeof palette !== "string" || !PALETTE_NAME_PATTERN.test(palette)) {
      throw new Error(`${where}.palette must be the name of a game palette (a material preset), such as "LakeLevel00".`);
    }
    return palette;
  });
}
