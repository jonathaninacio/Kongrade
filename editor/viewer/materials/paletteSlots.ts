/**
 * The materials of a palette of the game. Each material has a slot: its type and its number, such as "Rock_Type_00".
 */

import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";

/** The game takes from this palette the types that another one does not have. */
export const FALLBACK_PALETTE = "Default";
/** What a palette writes in a slot that it leaves empty. */
const EMPTY_SLOT = "Dummy000";

export interface PaletteSlot {
  readonly slot: string;
  readonly type: string;
  readonly material: string;
}

export function paletteSlots(palettes: VoxelMaterialPresets, palette: string): PaletteSlot[] {
  const types = Object.entries({ ...palettes[FALLBACK_PALETTE], ...palettes[palette] });
  return types
    .sort(([first], [second]) => first.localeCompare(second))
    .flatMap(([type, materials]) => materials.map((material, index) => ({ slot: `${type}_Type_${String(index).padStart(2, "0")}`, type, material })));
}

/** The material that a palette has in a slot. Null when it has none. */
export function materialOfSlot(palettes: VoxelMaterialPresets, palette: string, slot: string): string | null {
  return paletteSlots(palettes, palette).find((entry) => entry.slot === slot)?.material ?? null;
}

/** Whether a palette has a real material in a slot. */
export function hasMaterialIn(palettes: VoxelMaterialPresets, palette: string, slot: string): boolean {
  const material = materialOfSlot(palettes, palette, slot);
  return material !== null && material !== EMPTY_SLOT;
}
