/**
 * Reads the description of a voxel piece: the size of its voxels, its materials, and the file of the voxels of each
 * material.
 *
 * The description is small, so it is read when the voxels themselves are not needed.
 */

import { itemsOf } from "../../../core/formats/byml/bymlEdits.ts";
import { numberOf, vectorOf } from "../../../core/formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../../core/formats/sarc.ts";
import { type Box, boxAroundBoxes } from "../../../core/geometry/box.ts";
import { mapVector } from "../../../core/geometry/vector3.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { descriptionFileOf } from "../../../core/voxel/files/pieceArchives.ts";
import { geometryPathOf } from "../../../core/voxel/files/voxelPieceFiles.ts";
import { rootOf } from "../../../core/voxel/materials/materialFiles.ts";
import { gameOrigin, type VoxelGrid } from "../../../core/voxel/voxelGrid.ts";
import { textIn } from "../gameMap/objectFields.ts";

/** The end of the files of voxels. */
export const VOXEL_FILE = ".vgeob";

/** The grid of the voxels of a material. */
export type MaterialGrid = Pick<VoxelGrid, "size" | "origin" | "cellSize">;

export interface PieceDescription {
  /** In metres. */
  readonly cellSize: number;
  /** The path of the voxels of each material, and what the piece says of the material, in the same order. */
  readonly files: readonly BymlValue[];
  readonly materials: readonly BymlValue[];
}

export function hasPiece(source: GameFileSource, piece: string): boolean {
  return source.has(geometryPathOf(piece));
}

function readRoot(source: GameFileSource, piece: string): BymlHash {
  const path = geometryPathOf(piece);
  const { files } = readSarc(source.readFile(path));
  const root = rootOf(files.get(descriptionFileOf(piece)) ?? [...files.values()][0]);
  if (!isBymlHash(root)) {
    throw new Error(`"${path}" has no piece description.`);
  }
  return root;
}

/** Null: the description does not say one of these things. */
export function readPieceDescription(source: GameFileSource, piece: string): PieceDescription | null {
  const { entries } = readRoot(source, piece);
  const cellSize = numberOf(entries.get("CellSize"));
  const files = entries.get("FileList");
  const materials = entries.get("MaterialList");
  return cellSize === undefined || !isBymlArray(files) || !isBymlArray(materials) ? null : { cellSize, files: files.items, materials: materials.items };
}

/** The materials of a piece, such as "Rock_Type_00". Each file of voxels has the name of its material. */
export function pieceSlots(source: GameFileSource, piece: string): string[] {
  const files = itemsOf(readRoot(source, piece).entries.get("FileList")).filter((file) => typeof file === "string");
  return files.filter((file) => file.endsWith(VOXEL_FILE)).map((file) => slotOfFile(file));
}

/** "Work/ActorData/Model/Voxel/Island/Rock_Type_00.vgeob" is the file of the material "Rock_Type_00". */
export function slotOfFile(file: string): string {
  return file.slice(file.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
}

/**
 * The names that a piece gives to its materials. The body of a character has the name of a material of the game there.
 */
export function pieceMaterialNames(source: GameFileSource, piece: string): string[] {
  const materials = itemsOf(readRoot(source, piece).entries.get("MaterialList"));
  return materials.flatMap((material) => (isBymlHash(material) ? (textIn(material, "Name") ?? []) : []));
}

/** Null: the piece does not say the size or the box of this material. */
export function gridOfMaterial(material: BymlValue, cellSize: number): MaterialGrid | null {
  if (!isBymlHash(material)) {
    return null;
  }
  const [size, low, high] = ["GridNum", "AABBMin", "AABBMax"].map((field) => vectorOf(material.entries.get(field)));
  return size === undefined || low === undefined || high === undefined ? null : { size, origin: gameOrigin(low, high, size, cellSize), cellSize };
}

/** The box of a piece, before it is placed. Null: the piece does not say it. */
export function pieceBox(source: GameFileSource, piece: string): Box | null {
  const { entries } = readRoot(source, piece);
  const cellSize = numberOf(entries.get("CellSize"));
  if (cellSize === undefined) {
    return null;
  }
  const grids = itemsOf(entries.get("MaterialList")).flatMap((material) => gridOfMaterial(material, cellSize) ?? []);
  const boxes = grids.map(({ size, origin }): Box => ({ low: origin, high: mapVector(size, (count, axis) => origin[axis] + (count - 1) * cellSize) }));
  return boxes.length === 0 ? null : boxAroundBoxes(boxes);
}
