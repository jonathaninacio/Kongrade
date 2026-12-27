/**
 * The palettes of the game. A palette says which materials the ground of a map has.
 *
 * A piece does not name its material. It says a type and a number, such as "Rock_Type_03". The palette has a list of
 * materials for each type, and the number is a place in this list.
 *
 * A map is loaded with a scene, and the scene has a list of palettes. Each palette has a key there, such as "Default",
 * and a piece names its palette by this key.
 */

import { getAtPath } from "../../bnzon/fieldPath.ts";
import { fieldOf, itemsOf } from "../../formats/byml/bymlEdits.ts";
import { type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { referencedMember, referencedName } from "../../formats/byml/gameReferences.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { type ArchiveFiles, rootOf, settingsOf } from "./materialFiles.ts";
import type { MaterialsByType, VoxelMaterialPresets } from "./materialTypes.ts";

/** The archive that has every palette of the game. */
export const PALETTE_ARCHIVE = "Voxel/VoxelMaterialPreset.alsarc.zs";
/** The field of a scene that has the list of its palettes. */
export const PALETTE_LIST_FIELD = "VoxelMaterialPresetList";
const PALETTE_KIND = "al__VoxelMaterialPreset";
/** The key of the palette that the game uses for the types that a palette does not have. */
const USUAL_KEY = "*";
const USUAL_PALETTE = "Default";
const MATERIAL_LIST_ARCHIVE = "Voxel/VoxelMaterialNatureList.alsarc.zs";

/** The name of a palette in the archive of the palettes. */
export function paletteMember(palette: string): string {
  return `${palette}.${PALETTE_KIND}.bgyml`;
}

/** How the list of a scene names a palette. */
export function presetReference(palette: string): string {
  return `Work/Voxel/VoxelMaterialPreset/${palette}.${PALETTE_KIND}.gyml`;
}

/** The scene of a scenario of a map. The scenarios are numbered from 1. Null: the game has none. */
export function sceneOf(source: GameFileSource, stage: string, scenario: number): string | null {
  const path = `Stage/StageParam/${stage}.al__StageParam.bgyml`;
  const root = source.has(path) ? rootOf(source.readFile(path)) : undefined;
  return root === undefined ? null : referencedName(getAtPath(root, ["Scenario", scenario - 1, "Scene"]));
}

/** Where a scene has the list of its palettes: a file of the game, and the member of this archive. */
export interface ScenePaletteFile {
  readonly file: string;
  readonly member: string;
}

/** Null: the scene has no list of palettes. */
export function scenePaletteFile(source: GameFileSource, scene: string): ScenePaletteFile | null {
  const file = `Pack/SceneParam/${scene}.pack.zs`;
  if (!source.has(file)) {
    return null;
  }
  const settings = rootOf(readSarc(source.readFile(file)).files.get(`Stage/SceneParam/${scene}.al__SceneParam.bgyml`));
  const member = referencedMember(fieldOf(fieldOf(settings, "Components"), "VoxelMaterialPreset"));
  return member === null ? null : { file, member };
}

/**
 * The palettes that a scenario of a map can use. It gives the name of each palette by its key: { Default: "RaceLevel00"
 * }.
 */
export function readScenePaletteKeys(source: GameFileSource, stage: string, scenario: number): Record<string, string> {
  const scene = sceneOf(source, stage, scenario);
  const where = scene === null ? null : scenePaletteFile(source, scene);
  const list = where === null ? undefined : fieldOf(rootOf(readSarc(source.readFile(where.file)).files.get(where.member)), PALETTE_LIST_FIELD);
  const palettes = [...(isBymlHash(list) ? list.entries : [])].flatMap(([key, reference]) => {
    const palette = referencedName(reference);
    return palette === null ? [] : [[key, palette] as const];
  });
  return Object.fromEntries(palettes);
}

/**
 * The materials of the palettes that a scenario of a map can use. The usual palette of the game is always there, under
 * the key "*".
 */
export function readVoxelMaterialPresets(source: GameFileSource, stage: string, scenario: number): VoxelMaterialPresets {
  const { materialsOf } = openPalettes(source);
  const palettes = Object.entries(readScenePaletteKeys(source, stage, scenario));
  return Object.fromEntries([[USUAL_KEY, USUAL_PALETTE] as const, ...palettes].map(([key, palette]) => [key, materialsOf(palette)]));
}

/** The materials of every palette of the game, by the name of the palette. */
export function readAllVoxelMaterialPresets(source: GameFileSource): VoxelMaterialPresets {
  const { names, materialsOf } = openPalettes(source);
  const palettes = names.map((name) => [name, materialsOf(name)] as const);
  return Object.fromEntries(palettes.filter(([, materials]) => Object.keys(materials).length > 0));
}

/** The materials of a list of the game. "VoxelNpcDefault" is the list of the characters that are made of voxels. */
export function readMaterialList(source: GameFileSource, list: string): string[] {
  return materialsOfList(readSarc(source.readFile(MATERIAL_LIST_ARCHIVE)).files, list);
}

function materialsOfList(lists: ArchiveFiles, list: string): string[] {
  const materials = settingsOf(lists, list, "al__VoxelMaterialNatureList").get("MaterialList");
  return itemsOf(materials).flatMap((reference) => referencedName(reference) ?? []);
}

/** Opens the palettes of the game. Reading an archive takes time, so it is done once for all of them. */
function openPalettes(source: GameFileSource): { readonly names: readonly string[]; readonly materialsOf: (palette: string) => MaterialsByType } {
  const palettes = readSarc(source.readFile(PALETTE_ARCHIVE)).files;
  const lists = readSarc(source.readFile(MATERIAL_LIST_ARCHIVE)).files;
  const suffix = paletteMember("");
  const names = [...palettes.keys()].filter((member) => member.endsWith(suffix) && member !== suffix).map((member) => member.slice(0, -suffix.length));
  const materialsOfType = (reference: BymlValue): string[] => {
    const list = referencedName(reference);
    return list === null ? [] : materialsOfList(lists, list);
  };
  const materialsOf = (palette: string): MaterialsByType => {
    const types = [...settingsOf(palettes, palette, PALETTE_KIND)].map(([type, reference]) => [type, materialsOfType(reference)] as const);
    return Object.fromEntries(types.filter(([, materials]) => materials.length > 0));
  };
  return { names: names.sort((a, b) => a.localeCompare(b)), materialsOf };
}
