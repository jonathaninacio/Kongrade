/**
 * Which material of the game a part of a piece shows.
 *
 * A piece names its materials by a type and a number, such as "Rock_Type_03". Its element has a palette, and the number
 * chooses in the list that this palette has for the type.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { numberOfField, plainValue, textOfField } from "../../../core/formats/plainFields.ts";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";

const SLOT_NAME = /^(.+)_Type_(\d+)$/;
/** The key, in the palettes of a map, of the one that the game uses for the types that a palette does not have. */
const FALLBACK_KEY = "*";
/** The name of this palette in the list of all the palettes of the game. */
const FALLBACK_PALETTE = "Default";

/**
 * The palettes of the game, with one of them under a key of its own. An element with this key takes its materials
 * there.
 */
export function presetsOfChosenPalette(palettes: VoxelMaterialPresets, palette: string, key: string): VoxelMaterialPresets {
  return { ...palettes, [FALLBACK_KEY]: palettes[FALLBACK_PALETTE] ?? {}, [key]: palettes[palette] ?? {} };
}

/**
 * The material that an element shows for a slot. Null when no palette has the type.
 *
 * An element may choose its own material, whatever the slot says. A number that is too large gives the first material
 * of the list, as in the game.
 */
export function chooseVoxelMaterial(presets: VoxelMaterialPresets, fields: JsonObject, slot: string): string | null {
  const { type, index } = ownChoiceOf(fields) ?? typeAndIndexOf(slot);
  const palette = presets[textOfField(fields, "MaterialPresetKeyName") ?? "Default"] ?? presets["Default"];
  const materials = palette?.[type] ?? presets[FALLBACK_KEY]?.[type];
  return materials?.[index] ?? materials?.[0] ?? null;
}

/** The material of a slot in the palette of an element, even when the element chose its own material. */
export function materialInPaletteOf(presets: VoxelMaterialPresets, fields: JsonObject, slot: string): string | null {
  return chooseVoxelMaterial(presets, { MaterialPresetKeyName: fields["MaterialPresetKeyName"] }, slot);
}

interface TypeAndIndex {
  readonly type: string;
  readonly index: number;
}

function ownChoiceOf(fields: JsonObject): TypeAndIndex | null {
  const type = textOfField(fields, "MaterialType");
  const isChosen = plainValue(fields["UseMaterialFromVoxelBinary"]) === false && type !== null && type !== "Invalid";
  return isChosen ? { type, index: numberOfField(fields, "MaterialTypeSlotId") ?? 0 } : null;
}

function typeAndIndexOf(slot: string): TypeAndIndex {
  const [, type = slot, index = 0] = SLOT_NAME.exec(slot) ?? [];
  return { type, index: Number(index) };
}
