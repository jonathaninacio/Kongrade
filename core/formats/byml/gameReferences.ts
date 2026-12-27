/**
 * The names that the settings of the game give to other files.
 *
 * A setting names another file as "Work/Voxel/VoxelMaterial/Rock131.al__VoxelMaterial.gyml". This file is in an archive
 * of the game, where it is called "Voxel/VoxelMaterial/Rock131.al__VoxelMaterial.bgyml". Its short name is "Rock131",
 * and "al__VoxelMaterial" says what kind of file it is.
 */

import type { BymlValue } from "./bymlTypes.ts";

const SHORT_NAME = /([^/]+?)\.[A-Za-z_]+\.gyml$/;

/** The short name of the file that a value names. Null: the value names no file. */
export function referencedName(value: BymlValue | undefined): string | null {
  return typeof value === "string" ? (SHORT_NAME.exec(value)?.[1] ?? null) : null;
}

/** The name that a file has in its archive. */
export function memberOfReference(reference: string): string {
  return reference.replace(/^Work\//, "").replace(/\.gyml$/, ".bgyml");
}

/** The name in the archive of the file that a value names. Null: the value names no file. */
export function referencedMember(value: BymlValue | undefined): string | null {
  return typeof value === "string" && /^Work\/.+\.gyml$/.test(value) ? memberOfReference(value) : null;
}
