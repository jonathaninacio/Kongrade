/**
 * A voxel piece made from the author's own files (for a shape that simple shapes cannot describe, such as a sculpted
 * mountain). The files come in the package's "assets/" folder, from anyone, so everything is checked before use:
 *   - the description archive holds exactly "<name>.al__gen__VoxelGeometry.bgyml", whose ArchiveName is the piece's
 *     name and whose files are "Work/ActorData/Model/Voxel/<name>/<material slot>.vgeob";
 *   - the voxel data archive holds exactly one "<material slot>.vgeob" per listed file, and each one decodes to the
 *     grid size of the description;
 *   - sizes are limited, so a small file cannot make the patcher use huge amounts of memory.
 * The game never gets these files: its own are written again from what was read and checked, as for every other piece, so
 * nothing else that a file may hold (more bytes, more fields, two files of one name) ever reaches the game.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, type BymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";

import { decodeVgeob, type VoxelCells } from "../formats/vgeob.ts";
import { buildShapedPieceArchives, type PieceVoxelArchives, type VoxelMaterialKind } from "./voxelPieceFiles.ts";
import { gameOrigin, type Vector3 } from "./voxelGrid.ts";

/** Limits for one piece: the description is a few hundred bytes in the game, and big pieces have about 40 million cells. */
const MAX_DESCRIPTION_CONTAINERS = 200;
const MAX_MATERIALS = 16;
const MAX_CELLS = 40_000_000;
const MATERIAL_SLOT_PATTERN = /^[A-Za-z]+_Type_\d{2}$/;

function vectorOf(value: BymlValue | undefined, typeCode: number, where: string): Vector3 {
  if (!isBymlHash(value)) {
    throw new Error(`${where} is not an object { X, Y, Z }.`);
  }
  const read = (axis: string): number => numberOf(value.entries.get(axis), typeCode, `${where}.${axis}`);
  return [read("X"), read("Y"), read("Z")];
}

function numberOf(item: BymlValue | undefined, typeCode: number, where: string): number {
  if (item === undefined || typeof item === "string" || item.kind !== "scalar" || item.typeCode !== typeCode) {
    throw new Error(`${where} is missing or has the wrong type.`);
  }
  const view = new DataView(item.bytes.buffer, item.bytes.byteOffset, 4);
  return typeCode === BymlTypeCode.float32 ? view.getFloat32(0, true) : view.getInt32(0, true);
}

function describe(name: string, where: string, problem: string): Error {
  return new Error(`the asset ${where} of piece "${name}" ${problem}`);
}

/** Checks a piece's own files and returns them with the box of the piece. */
export function readPieceAssets(name: string, geometryArchive: Uint8Array, voxelDataArchive: Uint8Array): PieceVoxelArchives {
  let geometryFiles: ReadonlyMap<string, Uint8Array>;
  let voxelFiles: ReadonlyMap<string, Uint8Array>;
  try {
    geometryFiles = readSarc(geometryArchive).files;
    voxelFiles = readSarc(voxelDataArchive).files;
  } catch (error: unknown) {
    throw new Error(`an asset of piece "${name}" is not a valid archive: ${error instanceof Error ? error.message : String(error)}`);
  }
  const descriptionName = `${name}.al__gen__VoxelGeometry.bgyml`;
  const descriptionData = geometryFiles.get(descriptionName);
  if (geometryFiles.size !== 1 || descriptionData === undefined) {
    throw describe(name, "geometry", `must hold exactly one file, "${descriptionName}".`);
  }
  let description: BymlHash;
  try {
    const root = readByml(descriptionData, { maxContainers: MAX_DESCRIPTION_CONTAINERS }).root ?? undefined;
    if (!isBymlHash(root)) {
      throw new Error("it is not an object.");
    }
    description = root;
  } catch (error: unknown) {
    throw describe(name, "geometry", `has a broken description: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (description.entries.get("ArchiveName") !== name) {
    throw describe(name, "geometry", `must have the ArchiveName "${name}".`);
  }
  const aabbMin = vectorOf(description.entries.get("AABBMin"), BymlTypeCode.float32, "AABBMin");
  const aabbMax = vectorOf(description.entries.get("AABBMax"), BymlTypeCode.float32, "AABBMax");
  const gridSize = vectorOf(description.entries.get("GridNum"), BymlTypeCode.int32, "GridNum");
  if (gridSize.some((count) => count < 1)) {
    throw describe(name, "geometry", "has a grid size below 1.");
  }
  const cellCount = gridSize[0] * gridSize[1] * gridSize[2];
  if (cellCount > MAX_CELLS) {
    throw describe(name, "geometry", `has ${cellCount} cells; the limit is ${MAX_CELLS}.`);
  }
  const fileList = description.entries.get("FileList");
  if (!isBymlArray(fileList) || fileList.items.length === 0 || fileList.items.length > MAX_MATERIALS) {
    throw describe(name, "geometry", `must list from 1 to ${MAX_MATERIALS} .vgeob files.`);
  }
  const prefix = `Work/ActorData/Model/Voxel/${name}/`;
  const materials = fileList.items.map((item) => {
    const material = typeof item === "string" && item.startsWith(prefix) && item.endsWith(".vgeob")
      ? item.slice(prefix.length, -".vgeob".length)
      : "";
    if (!MATERIAL_SLOT_PATTERN.test(material)) {
      throw describe(name, "geometry", `lists "${typeof item === "string" ? item : "?"}", not "${prefix}<material slot>.vgeob".`);
    }
    return material;
  });
  if (voxelFiles.size !== materials.length) {
    throw describe(name, "voxelData", `must hold exactly the ${materials.length} .vgeob files of the description.`);
  }
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const material of materials) {
    const data = voxelFiles.get(`${material}.vgeob`);
    if (data === undefined) {
      throw describe(name, "voxelData", `has no "${material}.vgeob".`);
    }
    try {
      cellsByMaterial.set(material, decodeVgeob(data, cellCount));
    } catch (error: unknown) {
      throw describe(name, "voxelData", `has a broken "${material}.vgeob": ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const cellSize = numberOf(description.entries.get("CellSize"), BymlTypeCode.float32, "CellSize");
  if (![...aabbMin, ...aabbMax].every(Number.isFinite) || !(cellSize > 0) || aabbMin.some((low, axis) => low >= (aabbMax[axis] ?? low))) {
    throw describe(name, "geometry", "has a box or a cell size that is not a size.");
  }
  const grid = { cellSize, aabbMin, aabbMax, size: gridSize, origin: gameOrigin(aabbMin, aabbMax, gridSize, cellSize) };
  return buildShapedPieceArchives(name, { grid, cellsByMaterial }, materialKindOf(description, name));
}

/** The kind of materials the description says (its MaterialList's "Type"): one of the game's two. */
function materialKindOf(description: BymlHash, name: string): VoxelMaterialKind {
  const list = description.entries.get("MaterialList");
  const kinds = new Set((isBymlArray(list) ? list.items : []).map((item) => (isBymlHash(item) ? item.entries.get("Type") : undefined)));
  const [kind] = kinds;
  if (kinds.size !== 1 || (kind !== "MaterialType" && kind !== "Material")) {
    throw describe(name, "geometry", 'must give its materials the "Type" "MaterialType" or "Material".');
  }
  return kind;
}
