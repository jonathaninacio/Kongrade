/**
 * A rain that digs into the ground, and covers the new ground with its material.
 *
 * It leaves one smooth hollow, as running water does. The hollow is deepest at the centre of the area and stops at its
 * edge. ⚠️ It does not follow each drop: one small pit for each drop looks like the ground was shot at.
 */

import { cellsFromSignedDistance, type VoxelCells } from "../../formats/vgeob.ts";
import { affineOf, applyAffine, invertAffine } from "../../geometry/affine.ts";
import { boxAround, cornersOf } from "../../geometry/box.ts";
import { storedDistances } from "../distances.ts";
import { sampleOfIndex, samplePosition } from "../voxelGrid.ts";
import { castDown, distanceToGround } from "./castDown.ts";
import type { LandedRain } from "./landedRain.ts";
import { areaSize, isOnMaterial, type Landing } from "./rainDrops.ts";
import { type MaterialCells, pieceMetres, type RainGround } from "./rainGround.ts";

/** The size of the squares of a plan, in metres. */
const SQUARE = 0.25;

/** The edges of a hollow are smooth over this length, in metres. */
const SMOOTH_LENGTH = 1;

/** A hollow less deep than this is left out, in metres. */
const SHALLOWEST = 0.01;

/** A part of the map seen from above, cut into squares. */
interface Plan {
  /** The place of the first square. */
  readonly x: number;
  readonly z: number;
  /** How many squares there are along each axis. */
  readonly sizeX: number;
  readonly sizeZ: number;
}

/** The hollow, in each square of the plan. */
interface Hollow {
  readonly plan: Plan;
  /** The height of the ground before the rain. It is NaN where there is no ground. */
  readonly tops: Float64Array;
  /** How deep the rain digs. */
  readonly depths: Float64Array;
}

/** How deep the rain digs at a place of the map: 1 is as deep as it can, 0 is not at all. */
type Bowl = (x: number, z: number) => number;

export function digGround(landed: LandedRain): MaterialCells {
  const { ground, cellsByMaterial, rain, landings } = landed;
  const liningDepth = largest(landings, ({ along }) => along);
  const newGround = distancesToNewGround(ground, hollowOf(landed), liningDepth);
  const materials = [...new Set([...cellsByMaterial.keys(), rain.material])];
  const distances = materials.map((material) => withoutHollow(ground, cellsByMaterial.get(material), newGround.toHollow));
  lineHollow(ground, distances, materials.indexOf(rain.material), newGround.toLining);
  return new Map(
    materials.map((material, index) => [material, cellsFromSignedDistance(distances[index] ?? new Float64Array(), ground.grid.cellSize)]),
  );
}

function largest(landings: readonly Landing[], sizeOf: (landing: Landing) => number): number {
  return landings.reduce((most, landing) => Math.max(most, sizeOf(landing)), 0);
}

function hollowOf(landed: LandedRain): Hollow {
  const plan = planAround(landed.landings);
  const bowl = bowlOf(landed);
  const { tops, targets } = topsOf(landed, plan, bowl);
  const isTarget = smoothed(targets, plan);
  const depths = new Float64Array(tops.length);
  forEachSquare(plan, (index, x, z) => {
    depths[index] = Math.max(0, landed.rain.digDepth ?? 0) * (isTarget[index] ?? 0) * bowl(x, z);
  });
  return { plan, tops, depths: smoothed(depths, plan) };
}

/** The plan has every drop, and a margin where the edge of the hollow becomes smooth. */
function planAround(landings: readonly Landing[]): Plan {
  const { low, high } = boxAround(landings.map(({ point }) => point));
  const margin = largest(landings, ({ across }) => across) + 2 * SMOOTH_LENGTH + SQUARE;
  const [x, z] = [low[0] - margin, low[2] - margin];
  return { x, z, sizeX: Math.ceil((high[0] + margin - x) / SQUARE) + 1, sizeZ: Math.ceil((high[2] + margin - z) / SQUARE) + 1 };
}

function forEachSquare({ x, z, sizeX, sizeZ }: Plan, visit: (index: number, x: number, z: number) => void): void {
  for (let row = 0; row < sizeZ; row++) {
    for (let column = 0; column < sizeX; column++) {
      visit(column + sizeX * row, x + column * SQUARE, z + row * SQUARE);
    }
  }
}

/** The bowl is as wide as the area, and a little more: the drops on its edge are half outside. */
function bowlOf({ rain, landings }: LandedRain): Bowl {
  const mapToArea = invertAffine(affineOf({ position: rain.center, rotation: rain.rotation, scale: [1, 1, 1] }));
  const { half } = areaSize(rain);
  const beside = landings.reduce((sum, { across }) => sum + across, 0) / landings.length;
  return (x, z) => {
    const [areaX, , areaZ] = applyAffine(mapToArea, [x, rain.center[1], z]);
    return Math.max(0, 1 - (areaX / (half[0] + beside)) ** 2 - (areaZ / (half[2] + beside)) ** 2);
  };
}

/** The height of the ground in each square, and whether it is the target of the rain (1) or not (0). */
function topsOf({ ground, cellsByMaterial, target }: LandedRain, plan: Plan, bowl: Bowl): { readonly tops: Float64Array; readonly targets: Float64Array } {
  const { grid, toMap, toPiece, box } = ground;
  const { low, high } = boxAround(cornersOf({ low: grid.aabbMin, high: grid.aabbMax }).map((corner) => applyAffine(toMap, corner)));
  const [highest, lowest] = [high[1] + 1, low[1] - 1];
  const distanceAt = distanceToGround({ grid, cellsByMaterial }, toPiece);
  const tops = new Float64Array(plan.sizeX * plan.sizeZ).fill(Number.NaN);
  const targets = new Float64Array(tops.length);
  forEachSquare(plan, (index, x, z) => {
    const hit = bowl(x, z) > 0 ? castDown(distanceAt, [x, highest, z], highest - lowest, box) : null;
    if (hit !== null) {
      tops[index] = hit.point[1];
      targets[index] = isOnMaterial(grid, target, applyAffine(toPiece, hit.point)) ? 1 : 0;
    }
  });
  return { tops, targets };
}

/** The lines of a plan along one axis, in the list of its squares. */
interface PlanLines {
  readonly count: number;
  /** How many squares a line has. */
  readonly length: number;
  /** From one line to the next one, in the list. */
  readonly nextLine: number;
  /** From one square of a line to the next one, in the list. */
  readonly nextSquare: number;
}

/** Each square takes the mean of the squares around it. It is done twice, for a rounder result. */
function smoothed(values: Float64Array, { sizeX, sizeZ }: Plan): Float64Array {
  const alongX: PlanLines = { count: sizeZ, length: sizeX, nextLine: sizeX, nextSquare: 1 };
  const alongZ: PlanLines = { count: sizeX, length: sizeZ, nextLine: 1, nextSquare: sizeX };
  return [alongX, alongZ, alongX, alongZ].reduce(smoothedAlong, values);
}

const SMOOTH_SQUARES = Math.round(SMOOTH_LENGTH / SQUARE / 2);

function smoothedAlong(values: Float64Array, { count, length, nextLine, nextSquare }: PlanLines): Float64Array {
  const result = new Float64Array(values.length);
  for (let line = 0; line < count; line++) {
    for (let square = 0; square < length; square++) {
      let sum = 0;
      for (let step = -SMOOTH_SQUARES; step <= SMOOTH_SQUARES; step++) {
        // Past an end of the line, its last square counts again.
        const near = Math.min(length - 1, Math.max(0, square + step));
        sum += values[line * nextLine + near * nextSquare] ?? 0;
      }
      result[line * nextLine + square * nextSquare] = sum / (2 * SMOOTH_SQUARES + 1);
    }
  }
  return result;
}

/** The distances from each sample to the new ground, in metres of the map. They are Infinity far from the hollow. */
interface NewGround {
  /** Less than 0 in the hollow, above the new ground. */
  readonly toHollow: Float32Array;
  /** Less than 0 in the hollow and in the new ground that the material of the rain covers. */
  readonly toLining: Float32Array;
}

function distancesToNewGround({ grid, toMap }: RainGround, { plan, tops, depths }: Hollow, liningDepth: number): NewGround {
  const count = grid.size[0] * grid.size[1] * grid.size[2];
  const toHollow = new Float32Array(count).fill(Infinity);
  const toLining = new Float32Array(count).fill(Infinity);
  for (let index = 0; index < count; index++) {
    const [x, height, z] = applyAffine(toMap, samplePosition(grid, ...sampleOfIndex(grid, index)));
    const column = Math.round((x - plan.x) / SQUARE);
    const row = Math.round((z - plan.z) / SQUARE);
    if (column < 0 || row < 0 || column >= plan.sizeX || row >= plan.sizeZ) {
      continue;
    }
    const top = tops[column + plan.sizeX * row] ?? Number.NaN;
    const depth = depths[column + plan.sizeX * row] ?? 0;
    const isNear = height <= top + 1 && height >= top - depth - 2 * liningDepth;
    if (depth >= SHALLOWEST && isNear) {
      toHollow[index] = top - depth - height;
      toLining[index] = top - depth - height - liningDepth;
    }
  }
  return { toHollow, toLining };
}

/** The distances of a material without its part that is in the hollow. */
function withoutHollow(ground: RainGround, cells: VoxelCells | undefined, toHollow: Float32Array): Float64Array {
  return storedDistances(ground.grid, cells).map((distance, index) => Math.max(distance, -pieceMetres(ground, toHollow[index] ?? Infinity)));
}

/** Changes the ground under the hollow into one material. `distances` has the distances of each material. */
function lineHollow(ground: RainGround, distances: readonly Float64Array[], liningMaterial: number, toLining: Float32Array): void {
  const farthest = 2 * ground.grid.cellSize;
  for (let index = 0; index < toLining.length; index++) {
    const lining = pieceMetres(ground, toLining[index] ?? Infinity);
    if (lining >= farthest) {
      continue;
    }
    const toGround = distances.reduce((nearest, material) => Math.min(nearest, material[index] ?? Infinity), Infinity);
    distances.forEach((material, at) => {
      const before = material[index] ?? Infinity;
      material[index] = at === liningMaterial ? Math.min(before, Math.max(toGround, lining)) : Math.max(before, -lining);
    });
  }
}
