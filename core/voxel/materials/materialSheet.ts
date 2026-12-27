/**
 * Reads how a material behaves in the game: how hard it is, whether DK can hold it or eat it, and what is under it.
 */

import { booleanOf, numberOf } from "../../formats/byml/bymlNumbers.ts";
import type { BymlValue } from "../../formats/byml/bymlTypes.ts";
import { referencedName } from "../../formats/byml/gameReferences.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { openMaterial, settingsOf } from "./materialFiles.ts";
import type { VoxelMaterialSheet } from "./materialTypes.ts";

const TYPE_ARCHIVE = "Voxel/VoxelMaterialType.alsarc.zs";
/** The settings of a type that do not say how it behaves: its pictures, its sounds and its effects. */
const OTHER_SETTINGS: ReadonlySet<string> = new Set([
  "Color",
  "DisplayOrder",
  "DummyTexture",
  "EffectType",
  "SoundType",
  "Label",
  "IsChangeDestructionLabel",
]);

export function readVoxelMaterialSheet(source: GameFileSource, material: string): VoxelMaterialSheet {
  const opened = openMaterial(source, material);
  if (opened === null) {
    return { material, type: null, innerMaterial: null, behaviour: {}, edible: false };
  }
  const type = referencedName(opened.settings.get("MaterialType"));
  return {
    material,
    type,
    innerMaterial: referencedName(opened.settings.get("InnerMaterial")),
    behaviour: type === null ? {} : readBehaviour(source, type),
    edible: booleanOf(opened.settings.get("IsEatable")) === true,
  };
}

/** The settings of a type of material. The ones that are objects or lists are left out. */
function readBehaviour(source: GameFileSource, type: string): VoxelMaterialSheet["behaviour"] {
  const settings = settingsOf(readSarc(source.readFile(TYPE_ARCHIVE)).files, type, "al__VoxelMaterialType");
  return Object.fromEntries(
    [...settings].flatMap(([name, value]) => {
      const shown = OTHER_SETTINGS.has(name) ? undefined : shownValue(value);
      return shown === undefined ? [] : [[name, shown] as const];
    }),
  );
}

/** A text, a number, or true or false. The name of another file becomes its short name. */
function shownValue(value: BymlValue): string | number | boolean | undefined {
  return typeof value === "string" ? (referencedName(value) ?? value) : (booleanOf(value) ?? numberOf(value));
}

/** The materials that DK eats when he breaks them. */
export function readEdibleMaterials(source: GameFileSource, materials: Iterable<string>): string[] {
  return [...new Set(materials)].filter((material) => readVoxelMaterialSheet(source, material).edible);
}
