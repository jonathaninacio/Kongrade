/**
 * Reads the voxels of a piece of the game.
 */

import { objectsOf } from "../../formats/byml/bymlEdits.ts";
import { float32Of, int32Of, requireNumber, requireVector } from "../../formats/byml/bymlNumbers.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlHash, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { readSarc } from "../../formats/sarc.ts";
import { decodeVgeob, type VoxelCells } from "../../formats/vgeob.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { cellCountOf, gameOrigin, type VoxelGrid } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";

export function readGamePieceVoxels(source: GameFileSource, piece: string): VoxelPiece {
  const geometryPath = `Voxel/Geometry/${piece}.alsarc.zs`;
  const voxelPath = `ObjectData/Voxel/${piece}.alsarc.zs`;
  if (!source.has(geometryPath) || !source.has(voxelPath)) {
    throw new Error(`the game has no voxel piece "${piece}".`);
  }
  const geometry = readSarc(source.readFile(geometryPath)).files.get(`${piece}.al__gen__VoxelGeometry.bgyml`);
  const description = geometry === undefined ? undefined : (readByml(geometry).root ?? undefined);
  if (!isBymlHash(description)) {
    throw new Error(`the piece "${piece}" has no geometry description.`);
  }
  const grid = readGrid(piece, description);
  const cellsByMaterial = readCells(piece, description, readSarc(source.readFile(voxelPath)).files, cellCountOf(grid));
  return { grid, cellsByMaterial };
}

function readGrid(piece: string, { entries }: BymlHash): VoxelGrid {
  const cellSize = requireNumber(entries.get("CellSize"), float32Of, `${piece} CellSize`);
  const aabbMin = requireVector(entries.get("AABBMin"), float32Of, `${piece} AABBMin`);
  const aabbMax = requireVector(entries.get("AABBMax"), float32Of, `${piece} AABBMax`);
  const size = requireVector(entries.get("GridNum"), int32Of, `${piece} GridNum`);
  return { cellSize, aabbMin, aabbMax, size, origin: gameOrigin(aabbMin, aabbMax, size, cellSize) };
}

/** The cells of each material. The archive has one file for each. */
function readCells(piece: string, { entries }: BymlHash, files: ReadonlyMap<string, Uint8Array>, cellCount: number): Map<string, VoxelCells> {
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const material of objectsOf(entries.get("MaterialList"))) {
    const name = material.entries.get("Name");
    if (typeof name === "string") {
      const data = files.get(`${name}.vgeob`);
      if (data === undefined) {
        throw new Error(`the piece "${piece}" lists the material ${name}, but has no ${name}.vgeob.`);
      }
      cellsByMaterial.set(name, decodeVgeob(data, cellCount));
    }
  }
  if (cellsByMaterial.size === 0) {
    throw new Error(`the piece "${piece}" has no material.`);
  }
  return cellsByMaterial;
}
