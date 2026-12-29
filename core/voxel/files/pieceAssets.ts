/**
 * A piece whose voxel files come with the mod, for a shape that the blocks of the editor cannot make.
 *
 * ⚠️ These files can come from anyone. So they are read completely, with limits on their sizes, and the game never gets
 * them: it gets new files, written from what was read. Nothing else that was hidden in them reaches the game.
 */

import { errorMessage } from "../../errorMessage.ts";
import { float32Of, int32Of, requireNumber, requireVector } from "../../formats/byml/bymlNumbers.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlHash, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { readSarc } from "../../formats/sarc.ts";
import { decodeVgeob, type VoxelCells } from "../../formats/vgeob.ts";
import { cellCountOf, gameOrigin, GRID_SAMPLES_MAX, type VoxelGrid } from "../voxelGrid.ts";
import { buildShapedPieceArchives, cellsFolderOf, descriptionFileOf, type PieceVoxelArchives, type VoxelMaterialKind } from "./pieceArchives.ts";

/** The most lists and objects that a description can have. The ones of the game are far smaller. */
const MAX_DESCRIPTION_CONTAINERS = 200;
const MAX_MATERIALS = 16;
const MATERIAL_SLOT_PATTERN = /^[A-Za-z]+_Type_\d{2}$/;

/** The two files of the mod, as its patch names them. */
type AssetFile = "geometry" | "voxelData";

/** Makes the error that refuses a file of a piece. */
type Refusal = (file: AssetFile, problem: string) => Error;

/** Checks the files of a piece, and writes them again. `name` is its name in them, and `newName` the one that the game gets. */
export function readPieceAssets(name: string, geometryArchive: Uint8Array, voxelDataArchive: Uint8Array, newName = name): PieceVoxelArchives {
  const refusal: Refusal = (file, problem) => new Error(`the asset ${file} of piece "${name}" ${problem}`);
  const [geometryFiles, voxelFiles] = readArchives(name, [geometryArchive, voxelDataArchive]);
  const description = readDescription(name, geometryFiles, refusal);
  const grid = readGrid(description, refusal);
  const cellsByMaterial = readCells(readMaterials(name, description, refusal), voxelFiles, cellCountOf(grid), refusal);
  return buildShapedPieceArchives(newName, { grid, cellsByMaterial }, readMaterialKind(description, refusal));
}

type ArchiveFiles = ReadonlyMap<string, Uint8Array>;

function readArchives(name: string, [geometry, voxelData]: readonly [Uint8Array, Uint8Array]): [ArchiveFiles, ArchiveFiles] {
  try {
    return [readSarc(geometry).files, readSarc(voxelData).files];
  } catch (error: unknown) {
    throw new Error(`an asset of piece "${name}" is not a valid archive: ${errorMessage(error)}`);
  }
}

function readDescription(name: string, files: ArchiveFiles, refusal: Refusal): BymlHash {
  const file = descriptionFileOf(name);
  const data = files.get(file);
  if (files.size !== 1 || data === undefined) {
    throw refusal("geometry", `must hold exactly one file, "${file}".`);
  }
  const description = readObject(data, refusal);
  if (description.entries.get("ArchiveName") !== name) {
    throw refusal("geometry", `must have the ArchiveName "${name}".`);
  }
  return description;
}

function readObject(data: Uint8Array, refusal: Refusal): BymlHash {
  try {
    const { root } = readByml(data, { maxContainers: MAX_DESCRIPTION_CONTAINERS });
    if (root !== null && isBymlHash(root)) {
      return root;
    }
  } catch (error: unknown) {
    throw refusal("geometry", `has a broken description: ${errorMessage(error)}`);
  }
  throw refusal("geometry", "has a broken description: it is not an object.");
}

function readGrid({ entries }: BymlHash, refusal: Refusal): VoxelGrid {
  const aabbMin = requireVector(entries.get("AABBMin"), float32Of, "AABBMin");
  const aabbMax = requireVector(entries.get("AABBMax"), float32Of, "AABBMax");
  const size = requireVector(entries.get("GridNum"), int32Of, "GridNum");
  const cellSize = requireNumber(entries.get("CellSize"), float32Of, "CellSize");
  if (size.some((count) => count < 1)) {
    throw refusal("geometry", "has a grid size below 1.");
  }
  const isSize = [...aabbMin, ...aabbMax].every(Number.isFinite) && cellSize > 0 && aabbMin.every((low, axis) => low < (aabbMax[axis] ?? low));
  if (!isSize) {
    throw refusal("geometry", "has a box or a cell size that is not a size.");
  }
  const grid = { cellSize, aabbMin, aabbMax, size, origin: gameOrigin(aabbMin, aabbMax, size, cellSize) };
  if (cellCountOf(grid) > GRID_SAMPLES_MAX) {
    throw refusal("geometry", `has ${cellCountOf(grid)} cells; the limit is ${GRID_SAMPLES_MAX}.`);
  }
  return grid;
}

/** The materials that the description lists. */
function readMaterials(name: string, { entries }: BymlHash, refusal: Refusal): string[] {
  const list = entries.get("FileList");
  if (!isBymlArray(list) || list.items.length === 0 || list.items.length > MAX_MATERIALS) {
    throw refusal("geometry", `must list from 1 to ${MAX_MATERIALS} .vgeob files.`);
  }
  const folder = cellsFolderOf(name);
  return list.items.map((item) => {
    const file = typeof item === "string" ? item : "?";
    const material = file.startsWith(folder) && file.endsWith(".vgeob") ? file.slice(folder.length, -".vgeob".length) : "";
    if (!MATERIAL_SLOT_PATTERN.test(material)) {
      throw refusal("geometry", `lists "${file}", not "${folder}<material slot>.vgeob".`);
    }
    return material;
  });
}

function readCells(materials: readonly string[], files: ArchiveFiles, cellCount: number, refusal: Refusal): Map<string, VoxelCells> {
  if (files.size !== materials.length) {
    throw refusal("voxelData", `must hold exactly the ${materials.length} .vgeob files of the description.`);
  }
  return new Map(
    materials.map((material) => {
      const data = files.get(`${material}.vgeob`);
      if (data === undefined) {
        throw refusal("voxelData", `has no "${material}.vgeob".`);
      }
      try {
        return [material, decodeVgeob(data, cellCount)];
      } catch (error: unknown) {
        throw refusal("voxelData", `has a broken "${material}.vgeob": ${errorMessage(error)}`);
      }
    }),
  );
}

/** All the materials of a piece must be of the same kind. */
function readMaterialKind({ entries }: BymlHash, refusal: Refusal): VoxelMaterialKind {
  const list = entries.get("MaterialList");
  const kinds = new Set((isBymlArray(list) ? list.items : []).map((item) => (isBymlHash(item) ? item.entries.get("Type") : undefined)));
  const [kind] = kinds;
  if (kinds.size !== 1 || (kind !== "MaterialType" && kind !== "Material")) {
    throw refusal("geometry", 'must give its materials the "Type" "MaterialType" or "Material".');
  }
  return kind;
}
