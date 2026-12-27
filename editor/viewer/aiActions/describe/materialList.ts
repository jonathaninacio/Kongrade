/**
 * The materials that the AI can choose, with what each one does. It reads the same words as the user.
 */

import type { JsonObject } from "../../../../core/formats/json.ts";
import { oneOf, orNull, ownFieldsOf, readText } from "../../../../core/formats/jsonReaders.ts";
import type { VoxelMaterialPresets } from "../../../../core/voxel/materials/materialTypes.ts";
import { describedMaterial, type MaterialDescription, type MaterialFiles, type MeasuredColours } from "../../materials/materialDescription.ts";
import { type PaletteSlot, paletteSlots } from "../../materials/paletteSlots.ts";

/** Reads the materials of the game. */
export interface MaterialReader extends MaterialFiles {
  palettes(): Promise<VoxelMaterialPresets>;
}

/**
 * Without `palette`, the names of all the palettes. With it, its materials. `type` keeps only the materials of a type,
 * such as "Rock". `inScene` has the palettes that the map of the mod already uses: they come first.
 */
export async function materialList(reader: MaterialReader, given: JsonObject, inScene: readonly string[]): Promise<JsonObject> {
  const { readIfGiven } = ownFieldsOf(given);
  const palettes = await reader.palettes();
  const names = Object.keys(palettes).sort((first, second) => first.localeCompare(second));
  const palette = readIfGiven("palette", orNull(readText)) ?? null;
  if (palette === null) {
    return {
      palettes: [...inScene.filter((name) => names.includes(name)), ...names.filter((name) => !inScene.includes(name))],
      inScene,
      note: "list_materials with a palette gives its slots and what each material does; set_material takes a slot of a palette.",
    };
  }
  if (!names.includes(palette)) {
    throw new Error(`The game has no palette ${palette}: list_materials without a palette lists them.`);
  }
  const slots = paletteSlots(palettes, palette);
  const type = readIfGiven("type", orNull(oneOf([...new Set(slots.map((entry) => entry.type))]))) ?? null;
  return { palette, materials: await materialViews(reader, type === null ? slots : slots.filter((entry) => entry.type === type)) };
}

/** Read one after the other: each material can need a large texture. */
async function materialViews(reader: MaterialReader, slots: readonly PaletteSlot[]): Promise<JsonObject[]> {
  const colours: MeasuredColours = new Map();
  const views: JsonObject[] = [];
  for (const { slot, type, material } of slots) {
    const view = await describedMaterial(reader, material, colours).then(
      ({ description }) => materialView(description, type),
      () => ({ type, sheet: "The game's files say nothing of it." }),
    );
    views.push({ slot, material, ...view });
  }
  return views;
}

function materialView({ type, colour, whenDug, edible, breaking, dk, feel, danger, other }: MaterialDescription, slotType: string): JsonObject {
  return {
    type: type ?? slotType,
    colour: colour?.name ?? null,
    whenDug: whenDugText(whenDug),
    edible,
    breaking: sentencesOf(breaking),
    dk: sentencesOf(dk),
    feel: sentencesOf(feel),
    danger: danger.length === 0 ? "None" : sentencesOf(danger),
    ...(other.length === 0 ? {} : { other: sentencesOf(other) }),
  };
}

function whenDugText(whenDug: MaterialDescription["whenDug"]): string {
  if (typeof whenDug === "string") {
    return whenDug;
  }
  return whenDug.colour === null ? whenDug.material : `${whenDug.colour.name} (${whenDug.material})`;
}

function sentencesOf(lines: readonly string[]): string {
  return lines.join(". ");
}
