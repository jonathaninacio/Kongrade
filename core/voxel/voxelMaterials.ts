/**
 * Which material of the game each piece of terrain shows, read from the user's game files (nothing is stored here).
 *
 * The chain, as the game files have it:
 * - a scene ("Pack/SceneParam/<scene>.pack.zs") names its material presets ("Components.VoxelMaterialPreset"), by key:
 *   "Default", "Challenge"…;
 * - a preset ("Voxel/VoxelMaterialPreset.alsarc.zs") gives, for each material type (Rock, Grass…), a nature list
 *   ("Voxel/VoxelMaterialNatureList.alsarc.zs"), which lists the type's materials in order (Rock131, Rock189…);
 * - a piece names its materials by type and number ("Rock_Type_03"): the number picks in that list. A placed piece
 *   whose "UseMaterialFromVoxelBinary" is false picks with its own "MaterialType" and "MaterialTypeSlotId" instead;
 * - a material ("Voxel/VoxelMaterial/<name>.vmat.zs") names its colour texture ("Tex/<texture>.bntx.zs").
 */

import { getAtPath } from "../bnzon/fieldPath.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, isBymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { VoxelMaterialLook, VoxelMaterialPresets, VoxelMaterialSheet, VoxelMaterialShine } from "./voxelMaterialTypes.ts";

const PRESET_ARCHIVE = "Voxel/VoxelMaterialPreset.alsarc.zs";
const NATURE_LIST_ARCHIVE = "Voxel/VoxelMaterialNatureList.alsarc.zs";
const WORK_PATH = /^Work\/(.+)\.gyml$/;
const PRESET_MEMBER = /^(.+)\.al__VoxelMaterialPreset\.bgyml$/;
/** The last part of a game reference, without its kind: "Work/Voxel/VoxelMaterial/Rock131.al__VoxelMaterial.gyml" → Rock131. */
const REFERENCE_NAME = /([^/]+?)\.[A-Za-z_]+\.gyml$/;
/** "Work/…/textures/Rock189_Alb.ftxb" → Rock189_Alb. */
const TEXTURE_NAME = /([^/]+)\.ftxb$/;
/** Enough steps to follow a file's parents; the game's chains are short. */
const MAX_PARENT_STEPS = 8;

function rootOf(data: Uint8Array | undefined): BymlValue | undefined {
  return data === undefined ? undefined : (readByml(data).root ?? undefined);
}

function nameOfReference(reference: BymlValue | undefined): string | null {
  return typeof reference === "string" ? (REFERENCE_NAME.exec(reference)?.[1] ?? null) : null;
}

function floatOf(value: BymlValue | undefined): number | null {
  if (!isBymlScalar(value) || value.typeCode !== BymlTypeCode.float32) {
    return null;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getFloat32(0, true);
}

/** The keys of a file and of its parents ("$parent"), the file's own first. */
function withParents(files: ReadonlyMap<string, Uint8Array>, member: string, kind: string): Map<string, BymlValue> {
  const entries = new Map<string, BymlValue>();
  let next: string | undefined = member;
  for (let step = 0; step < MAX_PARENT_STEPS && next !== undefined; step++) {
    const root = rootOf(files.get(next));
    if (!isBymlHash(root)) {
      break;
    }
    for (const [key, value] of root.entries) {
      if (!entries.has(key)) {
        entries.set(key, value);
      }
    }
    const parent = nameOfReference(root.entries.get("$parent"));
    next = parent === null ? undefined : `${parent}.${kind}.bgyml`;
  }
  entries.delete("$parent");
  return entries;
}

/** The scene file of a scenario (numbered from 1), from the map's stage parameters; null when the game has none. */
export function sceneOf(source: GameFileSource, stage: string, scenario: number): string | null {
  const path = `Stage/StageParam/${stage}.al__StageParam.bgyml`;
  if (!source.has(path)) {
    return null;
  }
  const scene = getAtPath(rootOf(source.readFile(path)) ?? "", ["Scenario", scenario - 1, "Scene"]);
  return typeof scene === "string" ? (REFERENCE_NAME.exec(scene)?.[1] ?? null) : null;
}

/** The materials of a nature list of the game, in order (none when the game has no such list). */
function materialsOfList(natureLists: ReadonlyMap<string, Uint8Array>, list: string): string[] {
  const materials = withParents(natureLists, `${list}.al__VoxelMaterialNatureList.bgyml`, "al__VoxelMaterialNatureList").get("MaterialList");
  return isBymlArray(materials) ? materials.items.map(nameOfReference).filter((name) => name !== null) : [];
}

/** The materials of a nature list of the game by its name ("VoxelNpcDefault", the voxel people's), in order. */
export function readMaterialList(source: GameFileSource, list: string): string[] {
  return materialsOfList(readSarc(source.readFile(NATURE_LIST_ARCHIVE)).files, list);
}

/** Each preset's types and their materials in order, read from the game's preset and nature-list archives. */
function presetReader(source: GameFileSource): { readonly names: readonly string[]; typesOf(preset: string): Record<string, string[]> } {
  const presets = readSarc(source.readFile(PRESET_ARCHIVE)).files;
  const natureLists = readSarc(source.readFile(NATURE_LIST_ARCHIVE)).files;
  const names = [...presets.keys()].map((member) => PRESET_MEMBER.exec(member)?.[1]).filter((name) => name !== undefined);
  const typesOf = (preset: string): Record<string, string[]> => {
    const types: Record<string, string[]> = {};
    for (const [type, reference] of withParents(presets, `${preset}.al__VoxelMaterialPreset.bgyml`, "al__VoxelMaterialPreset")) {
      const list = nameOfReference(reference);
      if (list === null) {
        continue;
      }
      const found = materialsOfList(natureLists, list);
      if (found.length > 0) {
        types[type] = found;
      }
    }
    return types;
  };
  return { names: names.sort((a, b) => a.localeCompare(b)), typesOf };
}

/** Where a scene keeps its named palettes: the scene's pack and the member that holds "VoxelMaterialPresetList". */
export interface ScenePaletteFile {
  readonly file: string;
  readonly member: string;
}

/** The file and member of a scene's palette list; null when the scene has no pack or names no palette list. */
export function scenePaletteFile(source: GameFileSource, scene: string): ScenePaletteFile | null {
  const file = `Pack/SceneParam/${scene}.pack.zs`;
  if (!source.has(file)) {
    return null;
  }
  const pack = readSarc(source.readFile(file)).files;
  const component = getAtPath(rootOf(pack.get(`Stage/SceneParam/${scene}.al__SceneParam.bgyml`)) ?? "", ["Components", "VoxelMaterialPreset"]);
  const member = typeof component === "string" ? WORK_PATH.exec(component)?.[1] : undefined;
  return member === undefined ? null : { file, member: `${member}.bgyml` };
}

/** The reference a scene's palette list gives for a preset. */
export function presetReference(preset: string): string {
  return `Work/Voxel/VoxelMaterialPreset/${preset}.al__VoxelMaterialPreset.gyml`;
}

/** The preset a palette list's reference names ("…/ChallengeCourse00.al__VoxelMaterialPreset.gyml" → ChallengeCourse00). */
export function presetOfReference(reference: unknown): string | null {
  return typeof reference === "string" ? nameOfReference(reference) : null;
}

/**
 * The material presets of a scenario of a map: for each preset key, each type's materials in order. The game's
 * "Default" preset is always there too, under the key "*", for the types a scene's preset does not list.
 */
export function readVoxelMaterialPresets(source: GameFileSource, stage: string, scenario: number): VoxelMaterialPresets {
  const { typesOf } = presetReader(source);
  const result: Record<string, Record<string, string[]>> = { "*": typesOf("Default") };
  const scene = sceneOf(source, stage, scenario);
  const where = scene === null ? null : scenePaletteFile(source, scene);
  if (where === null) {
    return result;
  }
  const list = getAtPath(rootOf(readSarc(source.readFile(where.file)).files.get(where.member)) ?? "", ["VoxelMaterialPresetList"]);
  for (const [key, reference] of isBymlHash(list) ? list.entries : []) {
    const preset = nameOfReference(reference);
    if (preset !== null) {
      result[key] = typesOf(preset);
    }
  }
  return result;
}

/** Every preset of the game (a palette, by its game name), each type's materials in order. */
export function readAllVoxelMaterialPresets(source: GameFileSource): VoxelMaterialPresets {
  const { names, typesOf } = presetReader(source);
  const result: Record<string, Record<string, string[]>> = {};
  for (const name of names) {
    const types = typesOf(name);
    if (Object.keys(types).length > 0) {
      result[name] = types;
    }
  }
  return result;
}

/** The palettes a scenario's scene declares: preset key → the preset's game name ({ Default: "RaceLevel00" }). */
export function readScenePaletteKeys(source: GameFileSource, stage: string, scenario: number): Record<string, string> {
  const scene = sceneOf(source, stage, scenario);
  const where = scene === null ? null : scenePaletteFile(source, scene);
  if (where === null) {
    return {};
  }
  const list = getAtPath(rootOf(readSarc(source.readFile(where.file)).files.get(where.member)) ?? "", ["VoxelMaterialPresetList"]);
  const keys: Record<string, string> = {};
  for (const [key, reference] of isBymlHash(list) ? list.entries : []) {
    const preset = nameOfReference(reference);
    if (preset !== null) {
      keys[key] = preset;
    }
  }
  return keys;
}

/** How a material of the game looks: its colour texture and its average colour (sRGB, 0 to 1), from its .vmat. */
export function readVoxelMaterialLook(source: GameFileSource, material: string): VoxelMaterialLook {
  const path = `Voxel/VoxelMaterial/${material}.vmat.zs`;
  if (!source.has(path)) {
    return { material, texture: null, packedTexture: null, average: null, uvScale: [1, 1], shine: NO_SHINE, glass: false, tint: null };
  }
  const files = readSarc(source.readFile(path)).files;
  // The material names its shader type ("ShaderType"), which another material may share (Mud011 uses Mud012's);
  // the .vmat holds that file too. Without the reference, the shader type has the material's own name.
  const own = withParents(files, `${material}.al__VoxelMaterial.bgyml`, "al__VoxelMaterial");
  const shaderName = nameOfReference(own.get("ShaderType")) ?? material;
  const shader = withParents(files, `${shaderName}.al__VoxelMaterialShaderType.bgyml`, "al__VoxelMaterialShaderType");
  const textureReference = shader.get("BaseColorTextureName");
  const texture = typeof textureReference === "string" ? (TEXTURE_NAME.exec(textureReference)?.[1] ?? null) : null;
  const averageHash = shader.get("AverageTextureValues");
  const channels = ["R", "G", "B"].map((channel) => floatOf(isBymlHash(averageHash) ? averageHash.entries.get(channel) : undefined));
  const average = channels.every((value) => value !== null) ? (channels as [number, number, number]) : null;
  // "UvScale" (291 of the 815 materials): how many times more often the texture repeats; 1 when it is not given.
  const scaleHash = shader.get("UvScale");
  const scale = ["X", "Y"].map((axis) => floatOf(isBymlHash(scaleHash) ? scaleHash.entries.get(axis) : undefined) ?? 1);
  const uvScale: [number, number] = [scale[0] ?? 1, scale[1] ?? 1];
  const packedReference = shader.get("PackNRMTextureName");
  const packed = typeof packedReference === "string" ? (TEXTURE_NAME.exec(packedReference)?.[1] ?? null) : null;
  return {
    material,
    texture: texture !== null && source.has(`Tex/${texture}.bntx.zs`) ? texture : null,
    packedTexture: packed !== null && source.has(`Tex/${packed}.bntx.zs`) ? packed : null,
    average,
    uvScale,
    shine: shineOf(shader),
    glass: own.get("ModelMaterialResourceName") === GLASS_MODEL_MATERIAL,
    tint: colourOf(shader.get("BaseColorMulColor")),
  };
}

/** An R, G, B hash of floats (alpha left out), or null when it is not one. */
function colourOf(value: BymlValue | undefined): [number, number, number] | null {
  if (!isBymlHash(value)) {
    return null;
  }
  const channels = ["R", "G", "B"].map((channel) => floatOf(value.entries.get(channel)));
  return channels.every((channel) => channel !== null) ? (channels as [number, number, number]) : null;
}

const TYPE_ARCHIVE = "Voxel/VoxelMaterialType.alsarc.zs";
/** The settings of a material type that are not about how it behaves (pictures, sounds, effects, its editor colour). */
const NOT_BEHAVIOUR = new Set(["Color", "DisplayOrder", "DummyTexture", "EffectType", "SoundType", "Label", "IsChangeDestructionLabel"]);

/** What the game says of a material: its type, the type's behaviour settings, the material under it (see the type). */
export function readVoxelMaterialSheet(source: GameFileSource, material: string): VoxelMaterialSheet {
  const path = `Voxel/VoxelMaterial/${material}.vmat.zs`;
  if (!source.has(path)) {
    return { material, type: null, innerMaterial: null, behaviour: {}, edible: false };
  }
  const own = withParents(readSarc(source.readFile(path)).files, `${material}.al__VoxelMaterial.bgyml`, "al__VoxelMaterial");
  const type = nameOfReference(own.get("MaterialType"));
  const innerMaterial = nameOfReference(own.get("InnerMaterial"));
  const behaviour: Record<string, string | number | boolean> = {};
  if (type !== null) {
    const types = readSarc(source.readFile(TYPE_ARCHIVE)).files;
    for (const [key, value] of withParents(types, `${type}.al__VoxelMaterialType.bgyml`, "al__VoxelMaterialType")) {
      if (NOT_BEHAVIOUR.has(key)) {
        continue;
      }
      const plain = plainValue(value);
      if (plain !== null) {
        behaviour[key] = plain;
      }
    }
  }
  return { material, type, innerMaterial, behaviour, edible: plainValue(own.get("IsEatable") ?? "") === true };
}

/** The materials of `materials` that DK eats when he breaks them (`VoxelMaterialSheet.edible`), in their order. */
export function readEdibleMaterials(source: GameFileSource, materials: Iterable<string>): string[] {
  return [...new Set(materials)].filter((material) => readVoxelMaterialSheet(source, material).edible);
}

/** A setting as text, number or yes/no (a reference: its name); null for a hash or a list. */
function plainValue(value: BymlValue): string | number | boolean | null {
  if (typeof value === "string") {
    return nameOfReference(value) ?? value;
  }
  if (!isBymlScalar(value)) {
    return null;
  }
  if (value.typeCode === BymlTypeCode.boolean) {
    return value.bytes.some((byte) => byte !== 0);
  }
  if (value.typeCode === BymlTypeCode.float32) {
    return floatOf(value);
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, Math.min(4, value.bytes.byteLength)).getInt32(0, true);
}

/** The model material the game draws its glass with (4 of the 815 materials: Crystal001 to Crystal004). */
const GLASS_MODEL_MATERIAL = "GlassVoxelMaterial00";

const NO_SHINE: VoxelMaterialShine = { metalness: 0, roughness: null, rim: null };

/**
 * How a material shines: "MetalnessConst" for the whole material (0 when absent: the game has no metalness texture),
 * "RoughnessConst" (null when absent: the blue of its "_Pnrm" texture then), and its own rim light ("Rim": colour and
 * strength in A; "RimPower"), unless it uses the scene's rim ("UseSceneRim").
 */
function shineOf(shader: ReadonlyMap<string, BymlValue>): VoxelMaterialShine {
  const metalness = floatOf(shader.get("MetalnessConst")) ?? 0;
  const roughness = floatOf(shader.get("RoughnessConst"));
  const rimHash = shader.get("Rim");
  const sceneRim = shader.get("UseSceneRim");
  const usesSceneRim = isBymlScalar(sceneRim) && sceneRim.typeCode === BymlTypeCode.boolean && sceneRim.bytes.some((byte) => byte !== 0);
  let rim: VoxelMaterialShine["rim"] = null;
  if (isBymlHash(rimHash) && !usesSceneRim) {
    const [r, g, b, strength] = ["R", "G", "B", "A"].map((channel) => floatOf(rimHash.entries.get(channel)) ?? 0);
    rim = { color: [r ?? 0, g ?? 0, b ?? 0], strength: strength ?? 0, power: floatOf(shader.get("RimPower")) ?? 1 };
  }
  return { metalness, roughness, rim };
}
