/**
 * Makes the pieces that "Bake" shows in the 3D view, in the same way as the patcher makes them. Nothing is kept or
 * written.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { withPieceMaterials } from "../../../core/voxel/pieces/changePiece.ts";
import { readGamePieceVoxels } from "../../../core/voxel/pieces/gamePiece.ts";
import { resamplePiece } from "../../../core/voxel/pieces/resamplePiece.ts";
import { HALF_AREA, type RainfallPaint } from "../../../core/voxel/rain/rainfallAreas.ts";
import { paintRainfalls } from "../../../core/voxel/rain/rainfallPaint.ts";
import { buildSolidPiece } from "../../../core/voxel/solids/buildSolidPiece.ts";
import type { Solid } from "../../../core/voxel/solids/solidTypes.ts";
import type { VoxelPiece } from "../../../core/voxel/voxelPiece.ts";
import { decodeTriangles } from "../document/modelTriangles.ts";
import type { PreviewPieceMesh } from "../gameModels/modelTypes.ts";
import { buildShapedPieceMesh } from "../gameModels/shapedPieceMesh.ts";
import type { PreviewJob, PreviewSolid } from "./previewJobs.ts";

/** Reading a piece and drawing it takes about as long as a quarter of its drops. */
const WORK_WITHOUT_RAIN = 0.25;

interface PreviewOptions {
  /** The level of detail: the largest number of samples that a material can have. */
  readonly maxSamples: number;
  /** Told how much is done, from 0 to 1. */
  readonly onProgress?: ((share: number) => void) | undefined;
}

/** How long a job takes, counted in drops. */
interface JobWork {
  /** The drops of each of its rains. */
  readonly drops: readonly number[];
  /** All the rest. */
  readonly base: number;
}

/** A piece that cannot be made is empty, and says why. */
export function previewMeshes(game: GameFileSource, jobs: readonly PreviewJob[], { maxSamples, onProgress }: PreviewOptions): PreviewPieceMesh[] {
  const works = jobs.map(workOf);
  const total = Math.max(1, sumOf(works.map(totalOf)));
  let before = 0;
  return jobs.map((job, index) => {
    const work = works[index] ?? workOf(job);
    const tell = (done: number): void => onProgress?.(Math.min(1, (before + done) / total));
    const mesh = meshOf(game, job, { maxSamples, work, tell });
    before += totalOf(work);
    tell(0);
    return mesh;
  });
}

interface JobOptions {
  readonly maxSamples: number;
  readonly work: JobWork;
  /** Told how much of the job is done, in drops. */
  readonly tell: (done: number) => void;
}

function meshOf(game: GameFileSource, job: PreviewJob, { maxSamples, work, tell }: JobOptions): PreviewPieceMesh {
  const { placementId, piece: name, placement, rainfalls } = job;
  try {
    const dry = pieceOf(game, job);
    const { piece, report } = paintRainfalls(dry, placement, rainfalls, { onRain: (index) => tell(work.base / 2 + sumOf(work.drops.slice(0, index))) });
    return { ...buildShapedPieceMesh(name, piece, maxSamples), placementId, drops: report.drops, hits: report.hits };
  } catch (error: unknown) {
    return { geometry: name, materials: [], reduction: 1, problem: errorMessage(error), placementId, drops: 0, hits: 0 };
  }
}

/** The piece before its rains. */
function pieceOf(game: GameFileSource, { piece, cellSize, materials, solids }: PreviewJob): VoxelPiece {
  if (solids !== undefined && cellSize !== null) {
    return buildSolidPiece(solids.map(solidOfPreview), cellSize);
  }
  const gamePiece = readGamePieceVoxels(game, piece);
  return withPieceMaterials(cellSize === null ? gamePiece : resamplePiece(gamePiece, cellSize), materials);
}

/** The solid with the triangles of its model. */
export function solidOfPreview({ model, ...solid }: PreviewSolid): Solid {
  return model === undefined ? solid : { ...solid, mesh: model.map(({ triangles, material }) => ({ triangles: decodeTriangles(triangles), material })) };
}

function workOf({ rainfalls }: PreviewJob): JobWork {
  const drops = rainfalls.map(expectedDrops);
  return { drops, base: Math.max(1, WORK_WITHOUT_RAIN * sumOf(drops)) };
}

/** About how many drops a rain has: its area, with one drop in each square of its interval. */
function expectedDrops({ scale, interval }: RainfallPaint): number {
  const [width, , depth] = scale;
  return ((2 * HALF_AREA * Math.abs(width)) / interval) * ((2 * HALF_AREA * Math.abs(depth)) / interval);
}

function totalOf({ drops, base }: JobWork): number {
  return base + sumOf(drops);
}

function sumOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}
