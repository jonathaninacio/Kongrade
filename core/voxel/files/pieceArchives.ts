/**
 * The two voxel files of a piece. Both are archives:
 *
 *   - "Voxel/Geometry/<name>" describes the piece: its box, its grid and its materials.
 *   - "ObjectData/Voxel/<name>" has the cells of each material.
 */

import { booleanValue, float32Value, hashValue, int32Value, vectorValue } from "../../formats/byml/bymlNumbers.ts";
import type { BymlHash, BymlValue } from "../../formats/byml/bymlTypes.ts";
import { writeByml } from "../../formats/byml/bymlWriter.ts";
import { writeSarc } from "../../formats/sarc.ts";
import { encodeVgeob } from "../../formats/vgeob.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { gameOrigin, type VoxelGrid } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";

/** How the game writes these archives. */
const ARCHIVE_MULTIPLIER = 0x65;
const ARCHIVE_ALIGNMENT = 0x80;

const DESCRIPTION_VERSION = 5;
const BYML_VERSION = 7;

/**
 * What the names of a piece's materials are:
 *
 *   - "MaterialType": a slot of the palette of the map, such as "Rock_Type_00". The ground uses it.
 *   - "Material": a material of the game by its own name, such as "VoxelNPC000". Most characters use it.
 */
export type VoxelMaterialKind = "MaterialType" | "Material";

/** The two archives, not compressed, and the box of the piece. */
export interface PieceVoxelArchives {
  readonly geometryArchive: Uint8Array;
  readonly voxelDataArchive: Uint8Array;
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
}

/** The name of the description in its archive. */
export function descriptionFileOf(name: string): string {
  return `${name}.al__gen__VoxelGeometry.bgyml`;
}

/** Where the description says that the cells of a material come from. */
export function cellsFolderOf(name: string): string {
  return `Work/ActorData/Model/Voxel/${name}/`;
}

export function buildShapedPieceArchives(name: string, piece: VoxelPiece, materialKind: VoxelMaterialKind = "MaterialType"): PieceVoxelArchives {
  checkGridPlace(name, piece.grid);
  const description = writeByml(geometryDescription(name, piece, materialKind), { version: BYML_VERSION });
  const cells = [...piece.cellsByMaterial].map(([material, values]) => [`${material}.vgeob`, encodeVgeob(values)] as const);
  return {
    geometryArchive: writeSarc(new Map([[descriptionFileOf(name), description]]), ARCHIVE_MULTIPLIER, ARCHIVE_ALIGNMENT),
    voxelDataArchive: writeSarc(new Map(cells), ARCHIVE_MULTIPLIER, ARCHIVE_ALIGNMENT),
    aabbMin: piece.grid.aabbMin,
    aabbMax: piece.grid.aabbMax,
  };
}

/** The part of a cell that the game can move a sample by. It only covers the rounding of the numbers. */
const PLACE_TOLERANCE = 0.01;

/**
 * Refuses a grid that the game would put at another place than the one where it was built (core/voxel/voxelGrid.ts).
 */
function checkGridPlace(name: string, { aabbMin, aabbMax, size, cellSize, origin }: VoxelGrid): void {
  const inGame = gameOrigin(aabbMin, aabbMax, size, cellSize);
  if (inGame.some((value, axis) => Math.abs(value - (origin[axis] ?? 0)) > PLACE_TOLERANCE * cellSize)) {
    throw new Error(
      `the piece "${name}" (${size.join("×")} samples) would not be in game where it was built: its box and its grid do not have the same centre.`,
    );
  }
}

function geometryDescription(name: string, { grid, cellsByMaterial }: VoxelPiece, materialKind: VoxelMaterialKind): BymlHash {
  const materials = [...cellsByMaterial.keys()].sort();
  const boxAndSize: [string, BymlValue][] = [
    ["AABBMax", vectorValue(grid.aabbMax, float32Value)],
    ["AABBMin", vectorValue(grid.aabbMin, float32Value)],
    ["GridNum", vectorValue(grid.size, int32Value)],
  ];
  return hashValue([
    ...boxAndSize,
    ["ArchiveName", name],
    ["CellSize", float32Value(grid.cellSize)],
    ["ConnectJoint", booleanValue(false)],
    ["EnableHermite", booleanValue(false)],
    ["FileList", { kind: "array", items: materials.map((material) => `${cellsFolderOf(name)}${material}.vgeob`) }],
    ["MaterialList", { kind: "array", items: materials.map((material) => hashValue([...boxAndSize, ["Name", material], ["Type", materialKind]])) }],
    ["MaterialPriorityTable", ""],
    ["Version", int32Value(DESCRIPTION_VERSION)],
    ["VolumeType", "Sdf"],
  ]);
}
