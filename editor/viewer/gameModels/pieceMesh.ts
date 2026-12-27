/**
 * Reads a voxel piece of the game, and makes the triangles that the window draws.
 */

import { type BymlValue, isBymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../../core/formats/sarc.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { remember } from "../../../core/remember.ts";
import { voxelDataPathOf } from "../../../core/voxel/files/voxelPieceFiles.ts";
import type { ArchiveFiles } from "../../../core/voxel/materials/materialFiles.ts";
import { carveGrid, type Eraser } from "../../../core/voxel/mesh/carveGrid.ts";
import { type DensityGrid, reductionFor } from "../../../core/voxel/mesh/densityGrid.ts";
import { reduceVgeob } from "../../../core/voxel/mesh/reduceVgeob.ts";
import { buildSurfaceNet } from "../../../core/voxel/mesh/surfaceNet.ts";
import { textIn } from "../gameMap/objectFields.ts";
import type { PieceMeshData } from "./modelTypes.ts";
import { gridOfMaterial, readPieceDescription, slotOfFile, VOXEL_FILE } from "./pieceDescription.ts";

/**
 * How much detail a piece has when the user did not choose: enough to know the piece, and little enough to open a map
 * in a few seconds.
 */
export const DEFAULT_MAX_SAMPLES = 1_500_000;

/** The ground of a piece, before its triangles are made. */
export interface PieceDensities {
  readonly geometry: string;
  readonly materials: readonly MaterialDensity[];
  /** How many voxels were made into one, on each axis. */
  readonly reduction: number;
  /** What could not be read. Null: all of it was read. */
  readonly problem: string | null;
}

interface MaterialDensity {
  readonly name: string;
  readonly grid: DensityGrid;
}

/**
 * `maxSamples` is the largest number of samples that a material can have. A piece with more of them loses its smallest
 * details.
 */
export function buildPieceMesh(source: GameFileSource, piece: string, maxSamples = DEFAULT_MAX_SAMPLES): PieceMeshData {
  return meshOf(readPieceDensities(source, piece, maxSamples));
}

/** The mesh of a piece without the ground that some erasers dig. `placement` is the place of the piece in the map. */
export function buildCarvedPieceMesh(piece: PieceDensities, placement: Placement, erasers: readonly Eraser[]): PieceMeshData {
  return meshOf({ ...piece, materials: piece.materials.map(({ name, grid }) => ({ name, grid: carveGrid(grid, placement, erasers) })) });
}

function meshOf({ geometry, materials, reduction, problem }: PieceDensities): PieceMeshData {
  return { geometry, materials: materials.map(({ name, grid }) => ({ name, ...buildSurfaceNet(grid) })), reduction, problem };
}

/** A material that cannot be read is left out, and `problem` says why. */
export function readPieceDensities(source: GameFileSource, piece: string, maxSamples = DEFAULT_MAX_SAMPLES): PieceDensities {
  const description = readPieceDescription(source, piece);
  if (description === null) {
    return { geometry: piece, materials: [], reduction: 1, problem: "its description has no cell size, files or materials." };
  }
  const { files, materials, cellSize } = description;
  const openVoxels = voxelArchives(source);
  const read = files.map((file, index) => readMaterial({ file, material: materials[index], index, piece, cellSize, maxSamples }, openVoxels));
  const problems = read.filter((result) => typeof result === "string");
  const found = read.filter((result) => typeof result !== "string");
  return {
    geometry: piece,
    materials: found.map(({ name, grid }) => ({ name, grid })),
    reduction: Math.max(1, ...found.map(({ reduction }) => reduction)),
    problem: problems.length > 0 ? problems.join(" ") : null,
  };
}

/** Opens the archives of voxels. Several materials can be in the same one, so each is read once. */
function voxelArchives(source: GameFileSource): (path: string) => ArchiveFiles | null {
  const opened = new Map<string, ArchiveFiles | null>();
  return (path) => remember(opened, path, () => (source.has(path) ? readSarc(source.readFile(path)).files : null));
}

/** What a piece says of one of its materials. */
interface DescribedMaterial {
  readonly file: BymlValue;
  readonly material: BymlValue | undefined;
  /** Its place in the lists of the piece. */
  readonly index: number;
  readonly piece: string;
  readonly cellSize: number;
  readonly maxSamples: number;
}

/** Gives the reason, in words, when the material cannot be read. */
function readMaterial(
  described: DescribedMaterial,
  openVoxels: (path: string) => ArchiveFiles | null,
): (MaterialDensity & { readonly reduction: number }) | string {
  const { file, material, index, piece, cellSize, maxSamples } = described;
  if (typeof file !== "string" || !isBymlHash(material)) {
    return `material ${index} is not described.`;
  }
  const slot = slotOfFile(file);
  if (!file.endsWith(VOXEL_FILE)) {
    return `${slot}: the format "${file.split(".").at(-1)}" is not read.`;
  }
  const grid = gridOfMaterial(material, cellSize);
  if (grid === null) {
    return `${slot}: no grid size or box.`;
  }
  const folders = file.split("/");
  const fileName = folders.pop() ?? file;
  const path = voxelDataPathOf(folders.at(-1) ?? piece);
  const files = openVoxels(path);
  if (files === null) {
    return `the voxel data "${path}" is missing.`;
  }
  const voxels = files.get(fileName);
  if (voxels === undefined) {
    return `${slot}: "${fileName}" is missing from the voxel data.`;
  }
  const reduction = reductionFor(grid.size, maxSamples);
  return { name: textIn(material, "Name") ?? slot, grid: reduceVgeob(voxels, grid, reduction), reduction };
}
