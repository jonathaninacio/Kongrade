/**
 * Opens the files that say what a material is. A file can have a parent: it then takes from it all that it does not say
 * itself.
 */

import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { referencedName } from "../../formats/byml/gameReferences.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";

/** The files of an archive, by name. */
export type ArchiveFiles = ReadonlyMap<string, Uint8Array>;
/** The settings of a file, by name. */
export type Settings = ReadonlyMap<string, BymlValue>;

const PARENT = "$parent";
/** No file of the game has as many parents. The limit protects from a broken file. */
const PARENT_LIMIT = 8;

export function rootOf(data: Uint8Array | undefined): BymlValue | undefined {
  return data === undefined ? undefined : (readByml(data).root ?? undefined);
}

/**
 * The settings of a file, with the ones that it takes from its parents. `kind` is the kind of all these files, such as
 * "al__VoxelMaterial".
 */
export function settingsOf(files: ArchiveFiles, name: string, kind: string): Settings {
  const settings = new Map<string, BymlValue>();
  let next: string | null = name;
  for (let step = 0; step < PARENT_LIMIT && next !== null; step++) {
    const root = rootOf(files.get(`${next}.${kind}.bgyml`));
    if (!isBymlHash(root)) {
      break;
    }
    root.entries.forEach((value, key) => {
      if (!settings.has(key)) {
        settings.set(key, value);
      }
    });
    next = referencedName(root.entries.get(PARENT));
  }
  settings.delete(PARENT);
  return settings;
}

/** The files of a material of the game. Null: the game does not have this material. */
export function openMaterial(source: GameFileSource, material: string): { readonly files: ArchiveFiles; readonly settings: Settings } | null {
  const path = `Voxel/VoxelMaterial/${material}.vmat.zs`;
  if (!source.has(path)) {
    return null;
  }
  const { files } = readSarc(source.readFile(path));
  return { files, settings: settingsOf(files, material, "al__VoxelMaterial") };
}
