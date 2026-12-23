/**
 * Which material of the game a piece's material slot shows, once placed (see core/voxel/voxelMaterials.ts for where the
 * presets come from).
 *
 * A slot is named by type and number ("Rock_Type_03"): the number picks in the type's list of the object's preset
 * ("MaterialPresetKeyName", "Default" when it has none). A placed piece whose "UseMaterialFromVoxelBinary" is false
 * picks with its own "MaterialType" and "MaterialTypeSlotId" instead. A type that the preset does not list comes from
 * the game's default preset; a number past the end of the list takes the list's first material, as the game's code does.
 */

import type { VoxelMaterialPresets } from "./sceneData.ts";

const SLOT_NAME = /^(.+)_Type_(\d+)$/;
const GAME_DEFAULT_PRESET = "*";
/** The game's own default palette, by its name in the list of all palettes. */
const GAME_DEFAULT_PALETTE = "Default";

/**
 * Every palette of the game, with one of them under a key of its own: how a block of a chosen palette finds its
 * materials. A type that palette does not have (2DStage04 has no Snow) then comes from the game's default palette, as
 * in the game.
 */
export function presetsOfChosenPalette(palettes: VoxelMaterialPresets, palette: string, key: string): VoxelMaterialPresets {
  return { ...palettes, [GAME_DEFAULT_PRESET]: palettes[GAME_DEFAULT_PALETTE] ?? {}, [key]: palettes[palette] ?? {} };
}

/** A field of an object, as tagged JSON ({ "$i32": 1 }, { "$bool": false }) or plain. */
function untagged(value: unknown): unknown {
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    const [key, inner] = entries[0] ?? [];
    if (entries.length === 1 && typeof key === "string" && key.startsWith("$")) {
      return inner;
    }
  }
  return value;
}

export function chooseVoxelMaterial(
  presets: VoxelMaterialPresets,
  fields: Readonly<Record<string, unknown>>,
  slot: string,
): string | null {
  const match = SLOT_NAME.exec(slot);
  let type = match?.[1] ?? slot;
  let index = Number(match?.[2] ?? 0);
  const fromBinary = untagged(fields["UseMaterialFromVoxelBinary"]);
  const ownType = untagged(fields["MaterialType"]);
  const ownIndex = untagged(fields["MaterialTypeSlotId"]);
  if (fromBinary === false && typeof ownType === "string" && ownType !== "" && ownType !== "Invalid") {
    type = ownType;
    index = typeof ownIndex === "number" ? ownIndex : 0;
  }
  const key = untagged(fields["MaterialPresetKeyName"]);
  const preset = presets[typeof key === "string" && key !== "" ? key : "Default"] ?? presets["Default"];
  const list = preset?.[type] ?? presets[GAME_DEFAULT_PRESET]?.[type];
  if (list === undefined || list.length === 0) {
    return null;
  }
  return list[index] ?? list[0] ?? null;
}
