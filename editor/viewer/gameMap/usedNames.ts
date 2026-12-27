/**
 * Finds the names of the files that an object of the game uses.
 *
 * The game loads the files of a map from a list, the preload list. An object that is copied into another map needs its
 * files in the list of that map. The game does not say which lines are for which object. So the lines are found by
 * their name: "Model/CannonBarrel.CannonBarrel.bfres" is for an object that has the name "CannonBarrel" somewhere, in
 * its fields or in the pack of its actor.
 */

import { itemsOf } from "../../../core/formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { rootOf } from "../../../core/voxel/materials/materialFiles.ts";
import { readActorPack } from "../gameModels/actorSettings.ts";

/** Too many objects have these names, so they do not say what an object uses. */
const SHARED_NAMES: ReadonlySet<string> = new Set(["Default", "Invalid", "Undefined", "Base", "Common", "None", "Null"]);
const SHORTEST_NAME = 3;
/** The fields that say where an object is, and not what it uses. */
const PLACE_FIELDS: ReadonlySet<string> = new Set(["Id", "Guid", "PreviousIds", "PlacementFileName", "PlacementPrefabId", "Links", "comment", "DisplayName"]);
/**
 * Some names that a pack does not have, but that its actor needs. DodgeBoy has the eyes of another actor, and its
 * material comes from the palette of its map. The game also writes "VoxelNPC" in the names of the animations, where the
 * packs say "VoxelNpc".
 */
const OTHER_NAMES: ReadonlyMap<string, readonly string[]> = new Map([["Npc2DodgeBoy", ["DodgeBoyEyeCenter", "VoxelNPC", "VoxelNPC015"]]]);

/** The name of a file, without its folders and up to its first dot. */
function shortNameOf(path: string): string {
  const file = path.slice(path.lastIndexOf("/") + 1);
  const dot = file.indexOf(".");
  return dot < 0 ? file : file.slice(0, dot);
}

/** All the texts of a value, whatever their depth. */
function textsIn(value: BymlValue | undefined): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (isBymlArray(value)) {
    return value.items.flatMap(textsIn);
  }
  return isBymlHash(value) ? [...value.entries.values()].flatMap(textsIn) : [];
}

/** The names in the fields of an object. */
export function namesInFields(object: BymlHash): string[] {
  const fields = [...object.entries].filter(([field]) => !PLACE_FIELDS.has(field));
  return [...new Set(fields.flatMap(([, value]) => textsIn(value)).map(shortNameOf))];
}

/** The names in the pack of an actor: the ones of its files, and the ones that its settings have. */
export function namesInPack(source: GameFileSource, actor: string): string[] {
  const files = readActorPack(source, actor);
  if (files === null) {
    return [];
  }
  const texts = [...files].flatMap(([member, data]) => [member, ...textsInFile(member, data)]);
  return [...new Set([...(OTHER_NAMES.get(actor) ?? []), ...texts.map(shortNameOf)])];
}

/** Some files with this end cannot be read. They only give their name. */
function textsInFile(member: string, data: Uint8Array): string[] {
  if (!/\.bg?yml$/.test(member)) {
    return [];
  }
  try {
    return textsIn(rootOf(data));
  } catch {
    return [];
  }
}

/** The preload list of a scenario of a map. It is empty when the map has none. */
export function readPreloadList(source: GameFileSource, stage: string, scenario: number): string[] {
  const path = `SystemData/PreLoadList/${stage}_${scenario}.byml.zs`;
  const lines = source.has(path) ? itemsOf(rootOf(source.readFile(path))) : [];
  return lines.filter((line) => typeof line === "string");
}

/**
 * The lines of a list that have one of these names. The name of the map itself does not count, because all its objects
 * have it.
 */
export function linesWithNames(lines: readonly string[], names: Iterable<string>, stage: string): string[] {
  const wanted = new Set([...names].filter((name) => name.length >= SHORTEST_NAME && name !== stage && !SHARED_NAMES.has(name)));
  return lines.filter((line) => wanted.has(shortNameOf(line)));
}

/** Some lists of the game name files that the game does not have. The patcher refuses such a line. */
export function existingLines(source: GameFileSource, lines: readonly string[]): string[] {
  return lines.filter((path) => source.has(path) || source.has(`${path}.zs`));
}
