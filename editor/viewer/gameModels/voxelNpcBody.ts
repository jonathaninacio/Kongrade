/**
 * Finds the body of the characters that are made of voxels.
 *
 * The 3D model of such a character is only a skeleton. Its pack says the name of a shape, such as "Sad", and its body
 * is the voxel piece "VoxelBodySad".
 */

import { fieldOf } from "../../../core/formats/byml/bymlEdits.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { type ArchiveFiles, rootOf } from "../../../core/voxel/materials/materialFiles.ts";
import { readMaterialList } from "../../../core/voxel/materials/palettes.ts";
import type { NpcBody } from "../characters/gameNpcList.ts";
import { chooseVoxelMaterial } from "../materials/voxelMaterialChoice.ts";
import { hasPiece, pieceMaterialNames } from "./pieceDescription.ts";

/** The folder, in the pack of an actor, of the settings that only these characters have. */
const SHAPE_SETTINGS = "Component/NpcVoxelParam/";
/** The body of a shape that has no piece of its own. */
export const DEFAULT_SHAPE = "Default";
/** The four arrows share a body. The body of the amiibo has a name of its own. */
const BODIES = [
  { shapes: /^Amiibo$/, piece: "AmiiboNPCBody" },
  { shapes: /^Arrow/, piece: "VoxelBodyArrow" },
] as const;

export function isVoxelNpcPack(files: ArchiveFiles): boolean {
  return [...files.keys()].some((member) => member.startsWith(SHAPE_SETTINGS));
}

/** The shape of a character, such as "Sad". Empty: its pack does not say one. */
export function shapeOfNpc(files: ArchiveFiles): string {
  const settings = [...files].filter(([member]) => member.startsWith(SHAPE_SETTINGS));
  const shapes = settings.map(([, data]) => fieldOf(rootOf(data), "VoxelShape"));
  return shapes.filter((shape) => typeof shape === "string").find((shape) => shape !== "") ?? "";
}

/** The body of a character in a map. Null: the game has no piece for it. */
export function voxelNpcBody(source: GameFileSource, files: ArchiveFiles, stage: string): NpcBody | null {
  const shape = shapeOfNpc(files);
  const own = BODIES.find(({ shapes }) => shapes.test(shape))?.piece ?? `VoxelBody${shape}`;
  const geometry = [own, `VoxelBody${DEFAULT_SHAPE}`].find((piece) => hasPiece(source, piece));
  return geometry === undefined ? null : { geometry, material: bodyMaterial(source, stage, geometry) };
}

/** DK Island has its own materials for these characters. */
export function isOnIsland(stage: string): boolean {
  return stage.startsWith("IslandLevel");
}

/**
 * The material of a body. The piece says its name, such as "VoxelNPC002", or a place in a list of the game, such as
 * "VoxelNpc_Type_07".
 */
function bodyMaterial(source: GameFileSource, stage: string, piece: string): string | null {
  const [name] = pieceMaterialNames(source, piece);
  if (name === undefined || !name.includes("_Type_")) {
    return name ?? null;
  }
  const list = readMaterialList(source, isOnIsland(stage) ? "VoxelNpcIslandLevel00" : "VoxelNpcDefault");
  return chooseVoxelMaterial({ Default: { VoxelNpc: list } }, {}, name);
}
