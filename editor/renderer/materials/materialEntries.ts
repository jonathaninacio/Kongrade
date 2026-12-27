/**
 * The materials that the window lists, and where each one is taken from.
 *
 * A palette of the game gives a material to each of its slots. The same material can be in several palettes.
 */

import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { materialOfSlot, paletteSlots } from "../../viewer/materials/paletteSlots.ts";

/** A slot of a palette: where a material is taken from. */
export interface MaterialChoice {
  readonly slot: string;
  readonly palette: string;
}

export interface MaterialEntry {
  readonly material: string;
  readonly type: string;
  /** The slot of the material in the palette shown. Null when all the palettes show together. */
  readonly slot: string | null;
}

/** What an element of the mod takes its material from. */
export interface MaterialPlace {
  /** The slot chosen for it. */
  readonly chosenSlot: string;
  /** Null when the files of the game do not tell the palette. */
  readonly palette: string | null;
  /** The palettes that the mod uses already. */
  readonly scenePalettes: readonly string[];
}

/** The type of a slot: "Rock" for "Rock_Type_00". */
export function typeOfSlot(slot: string): string {
  return /^(.+)_Type_\d+$/.exec(slot)?.[1] ?? slot;
}

export function entryKey({ material, slot }: MaterialEntry): string {
  return `${material}|${slot ?? ""}`;
}

/** The materials of a palette, or those of all the palettes when `palette` is null. */
export function materialEntries(palettes: VoxelMaterialPresets, palette: string | null): MaterialEntry[] {
  if (palette !== null) {
    return paletteSlots(palettes, palette);
  }
  const entries = new Map<string, MaterialEntry>();
  for (const name of paletteNames(palettes)) {
    for (const { type, material } of paletteSlots(palettes, name)) {
      if (!entries.has(material)) {
        entries.set(material, { material, type, slot: null });
      }
    }
  }
  return [...entries.values()];
}

export function paletteNames(palettes: VoxelMaterialPresets): string[] {
  return Object.keys(palettes).sort((first, second) => first.localeCompare(second));
}

export interface MaterialType {
  readonly type: string;
  readonly entries: readonly MaterialEntry[];
}

/** The entries of each type. `firstType` comes first, then the other types by name. */
export function entriesByType(entries: readonly MaterialEntry[], firstType: string): MaterialType[] {
  const types = [...new Set(entries.map(({ type }) => type))].sort((first, second) => first.localeCompare(second));
  const ordered = types.includes(firstType) ? [firstType, ...types.filter((type) => type !== firstType)] : types;
  return ordered.map((type) => ({ type, entries: entries.filter((entry) => entry.type === type).sort(entryOrder) }));
}

/** By slot in a palette, by name when all the palettes show together. */
function entryOrder(first: MaterialEntry, second: MaterialEntry): number {
  return first.slot !== null && second.slot !== null ? first.slot.localeCompare(second.slot) : first.material.localeCompare(second.material);
}

/** For each material: the palettes that hold it, each with the first slot that has it. */
export type SlotsByMaterial = ReadonlyMap<string, ReadonlyMap<string, string>>;

export function slotsByMaterial(palettes: VoxelMaterialPresets): SlotsByMaterial {
  const slots = new Map<string, Map<string, string>>();
  for (const palette of paletteNames(palettes)) {
    for (const { slot, material } of paletteSlots(palettes, palette)) {
      const held = slots.get(material) ?? new Map<string, string>();
      if (!held.has(palette)) {
        held.set(palette, slot);
      }
      slots.set(material, held);
    }
  }
  return slots;
}

/**
 * Where a material is taken from when several palettes hold it. The palette of the element comes first, then those that
 * the mod uses already, so that the mod uses as few palettes as possible.
 */
export function choiceOfMaterial(slots: SlotsByMaterial, material: string, { palette, scenePalettes }: MaterialPlace): MaterialChoice | null {
  const held = slots.get(material);
  if (held === undefined) {
    return null;
  }
  const preferred = [...(palette === null ? [] : [palette]), ...scenePalettes, ...held.keys()].find((name) => held.has(name));
  const slot = preferred === undefined ? undefined : held.get(preferred);
  return preferred === undefined || slot === undefined ? null : { palette: preferred, slot };
}

/** The entry of the material that the element has now, if the palette shown holds it. */
export function currentEntry(
  palettes: VoxelMaterialPresets,
  entries: readonly MaterialEntry[],
  shownPalette: string | null,
  { palette, chosenSlot }: MaterialPlace,
): MaterialEntry | undefined {
  if (palette === null) {
    return undefined;
  }
  if (shownPalette === null) {
    const current = materialOfSlot(palettes, palette, chosenSlot);
    return entries.find(({ material }) => material === current);
  }
  return shownPalette === palette ? entries.find(({ slot }) => slot === chosenSlot) : undefined;
}
