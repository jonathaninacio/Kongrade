/**
 * The mesh of a voxel piece, read from the game files (or from files that a patch added): its description
 * ("Voxel/Geometry/<name>.alsarc") gives the cell size and, for each material, its grid and box; its voxel data
 * ("ObjectData/Voxel/<archive>.alsarc") holds one .vgeob file per material.
 */

import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, isBymlScalar, type BymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import type { PieceMeshData } from "./sceneData.ts";
import { carveGrid, type Eraser, type Placement } from "../../core/voxel/carve.ts";

import { buildSurfaceNet, reduceVgeob, reductionFor, type DensityGrid } from "../../core/voxel/voxelMesh.ts";
import { gameOrigin, type Vector3 } from "../../core/voxel/voxelGrid.ts";

/** Samples per material for the viewer: enough to recognize a piece, small enough to load a map in seconds. */
export const DEFAULT_MAX_SAMPLES = 1_500_000;

function scalarNumber(value: BymlValue | undefined): number | null {
  if (!isBymlScalar(value) || value.bytes.length < 4) {
    return null;
  }
  const view = new DataView(value.bytes.buffer, value.bytes.byteOffset, 4);
  if (value.typeCode === BymlTypeCode.float32) {
    return view.getFloat32(0, true);
  }
  if (value.typeCode === BymlTypeCode.int32) {
    return view.getInt32(0, true);
  }
  return null;
}

function vectorOf(value: BymlValue | undefined): Vector3 | null {
  if (!isBymlHash(value)) {
    return null;
  }
  const x = scalarNumber(value.entries.get("X"));
  const y = scalarNumber(value.entries.get("Y"));
  const z = scalarNumber(value.entries.get("Z"));
  return x === null || y === null || z === null ? null : [x, y, z];
}

function readDescription(source: GameFileSource, geometry: string): BymlHash {
  const path = `Voxel/Geometry/${geometry}.alsarc.zs`;
  const archive = readSarc(source.readFile(path));
  const data = archive.files.get(`${geometry}.al__gen__VoxelGeometry.bgyml`) ?? [...archive.files.values()][0];
  const root = data === undefined ? undefined : (readByml(data).root ?? undefined);
  if (!isBymlHash(root)) {
    throw new Error(`"${path}" has no piece description.`);
  }
  return root;
}

/**
 * A piece's material slots ("Rock_Type_00"…), from its description alone: the slots of the files it reads, as its
 * meshed parts are named (`readPieceDensities`), without reading its voxels.
 */
export function pieceSlotNames(source: GameFileSource, geometry: string): string[] {
  const files = readDescription(source, geometry).entries.get("FileList");
  return (isBymlArray(files) ? files.items : []).flatMap((file) =>
    typeof file === "string" && file.endsWith(".vgeob") ? [(file.split("/").at(-1) ?? "").replace(/\.[^.]+$/, "")] : [],
  );
}

/** True when the game (or the patch) has a description for this piece. */
export function hasPieceGeometry(source: GameFileSource, geometry: string): boolean {
  return source.has(`Voxel/Geometry/${geometry}.alsarc.zs`);
}

/** The grids of a piece's materials (inside amounts, not meshed yet), and what could not be read. */
export interface PieceDensities {
  readonly geometry: string;
  readonly materials: readonly { readonly name: string; readonly grid: DensityGrid }[];
  readonly reduction: number;
  readonly problem: string | null;
}

/** Reads a piece and meshes each of its materials, with at most `maxSamples` samples each. */
export function buildPieceMesh(source: GameFileSource, geometry: string, maxSamples = DEFAULT_MAX_SAMPLES): PieceMeshData {
  return meshOf(readPieceDensities(source, geometry, maxSamples));
}

/** A piece with the matter of erasers taken away (see core/voxel/carve.ts), meshed. */
export function buildCarvedPieceMesh(piece: PieceDensities, placement: Placement, erasers: readonly Eraser[]): PieceMeshData {
  return meshOf({
    ...piece,
    materials: piece.materials.map(({ name, grid }) => ({ name, grid: carveGrid(grid, placement, erasers) })),
  });
}

/** A piece made in memory, meshed (editor/viewer/shapedPieceMesh.ts, which the window uses too). */
export { buildShapedPieceMesh } from "./shapedPieceMesh.ts";

function meshOf(piece: PieceDensities): PieceMeshData {
  return {
    geometry: piece.geometry,
    materials: piece.materials.map(({ name, grid }) => {
      const mesh = buildSurfaceNet(grid);
      return { name, positions: mesh.positions, indices: mesh.indices };
    }),
    reduction: piece.reduction,
    problem: piece.problem,
  };
}

/** Where the game puts the first sample of a material's grid (core/voxel/voxelGrid.ts); null without its box. */
function firstSampleOf(material: BymlHash, gridSize: Vector3, cellSize: number): Vector3 | null {
  const aabbMin = vectorOf(material.entries.get("AABBMin"));
  const aabbMax = vectorOf(material.entries.get("AABBMax"));
  return aabbMin === null || aabbMax === null ? null : gameOrigin(aabbMin, aabbMax, gridSize, cellSize);
}

/**
 * The box of a piece's grids, from its description only (no voxel data read): enough to know which erasers can touch
 * it. Null when the description says no size.
 */
export function pieceBox(source: GameFileSource, geometry: string): Pick<DensityGrid, "origin" | "size" | "step"> | null {
  const description = readDescription(source, geometry);
  const cellSize = scalarNumber(description.entries.get("CellSize"));
  const materials = description.entries.get("MaterialList");
  if (cellSize === null || !isBymlArray(materials)) {
    return null;
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const material of materials.items) {
    const gridSize = isBymlHash(material) ? vectorOf(material.entries.get("GridNum")) : null;
    const first = isBymlHash(material) && gridSize !== null ? firstSampleOf(material, gridSize, cellSize) : null;
    if (gridSize === null || first === null) {
      continue;
    }
    for (let axis = 0; axis < 3; axis++) {
      const start = first[axis as 0 | 1 | 2];
      min[axis] = Math.min(min[axis] ?? Infinity, start);
      max[axis] = Math.max(max[axis] ?? -Infinity, start + ((gridSize[axis] ?? 1) - 1) * cellSize);
    }
  }
  if (!Number.isFinite(min[0])) {
    return null;
  }
  const step = cellSize;
  const origin = min as unknown as Vector3;
  const size = [0, 1, 2].map((axis) => Math.round(((max[axis] ?? 0) - (min[axis] ?? 0)) / step) + 1) as unknown as Vector3;
  return { origin, size, step };
}

/** Reads the grids of a piece's materials, with at most `maxSamples` samples each. */
export function readPieceDensities(source: GameFileSource, geometry: string, maxSamples = DEFAULT_MAX_SAMPLES): PieceDensities {
  const description = readDescription(source, geometry);
  const cellSize = scalarNumber(description.entries.get("CellSize"));
  const files = description.entries.get("FileList");
  const materials = description.entries.get("MaterialList");
  if (cellSize === null || !isBymlArray(files) || !isBymlArray(materials)) {
    return { geometry, materials: [], reduction: 1, problem: "its description has no cell size, files or materials." };
  }
  const problems: string[] = [];
  const grids: { name: string; grid: DensityGrid }[] = [];
  const archives = new Map<string, ReadonlyMap<string, Uint8Array>>();
  let largestReduction = 1;
  files.items.forEach((file, position) => {
    const material = materials.items[position];
    if (typeof file !== "string" || !isBymlHash(material)) {
      problems.push(`material ${position} is not described.`);
      return;
    }
    const parts = file.split("/");
    const fileName = parts.at(-1) ?? "";
    const archiveName = parts.at(-2) ?? geometry;
    const slot = fileName.replace(/\.[^.]+$/, "");
    if (!fileName.endsWith(".vgeob")) {
      problems.push(`${slot}: the format "${fileName.split(".").at(-1) ?? "?"}" is not read yet.`);
      return;
    }
    const gridSize = vectorOf(material.entries.get("GridNum"));
    const first = gridSize === null ? null : firstSampleOf(material, gridSize, cellSize);
    if (gridSize === null || first === null) {
      problems.push(`${slot}: no grid size or box.`);
      return;
    }
    let archive = archives.get(archiveName);
    if (archive === undefined) {
      const path = `ObjectData/Voxel/${archiveName}.alsarc.zs`;
      if (!source.has(path)) {
        problems.push(`the voxel data "${path}" is missing.`);
        return;
      }
      archive = readSarc(source.readFile(path)).files;
      archives.set(archiveName, archive);
    }
    const data = archive.get(fileName);
    if (data === undefined) {
      problems.push(`${slot}: "${fileName}" is missing from the voxel data.`);
      return;
    }
    const reduction = reductionFor(gridSize, maxSamples);
    largestReduction = Math.max(largestReduction, reduction);
    const name = material.entries.get("Name");
    grids.push({ name: typeof name === "string" ? name : slot, grid: reduceVgeob(data, gridSize, first, cellSize, reduction) });
  });
  return { geometry, materials: grids, reduction: largestReduction, problem: problems.length > 0 ? problems.join(" ") : null };
}
