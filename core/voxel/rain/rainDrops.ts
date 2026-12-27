/**
 * The drops of a rain: where they start, and where they land on a piece of ground.
 *
 * The drops start from the top of the area, one at each `interval` metres, and fall straight down in the map. A random
 * series moves each one a little and gives it its size. It starts from the seed of the rain.
 */

import { cellsFromSignedDistance, type VoxelCells } from "../../formats/vgeob.ts";
import { affineOf, applyAffine, type Placement } from "../../geometry/affine.ts";
import { boxAround, cornersOf, grownBox } from "../../geometry/box.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { murmur3Text } from "../../identity/murmur3.ts";
import { joinedDistances, sampleMetres } from "../distances.ts";
import type { VoxelGrid } from "../voxelGrid.ts";
import { castDown, distanceToGround, type Hit } from "./castDown.ts";
import { ANY_MATERIAL, HALF_AREA, type RainfallPaint } from "./rainfallAreas.ts";
import type { MaterialCells, RainGround } from "./rainGround.ts";

/** The smallest space between two drops, and the smallest size of a drop, in metres. */
const SMALLEST = 0.1;

/** A drop that has landed. It changes a flat round shape around the point. */
export interface Landing extends Hit {
  /** Half the width of the shape, along the ground. */
  readonly across: number;
  /** Half the height of the shape, along the normal. */
  readonly along: number;
}

/** A drop that starts to fall, in the frame of the map. */
interface Drop {
  readonly from: Vector3;
  readonly across: number;
  readonly along: number;
}

/** Half the size of the area on each axis, and the height of its top above its centre. */
export function areaSize({ scale, model }: RainfallPaint): { readonly half: Vector3; readonly top: number } {
  const half: Vector3 = [HALF_AREA * scale[0], HALF_AREA * scale[1], HALF_AREA * scale[2]];
  return { half, top: model === "AreaCylinderBase" ? 2 * half[1] : half[1] };
}

/** The middle of each interval, from `-half` to `half`. */
function intervalMiddles(half: number, { interval }: RainfallPaint): number[] {
  const step = Math.max(SMALLEST, interval);
  const middles: number[] = [];
  for (let middle = -half + step / 2; middle < half; middle += step) {
    middles.push(middle);
  }
  return middles;
}

/** How many drops a rain has. */
export function dropCount(rain: RainfallPaint): number {
  const { half } = areaSize(rain);
  return intervalMiddles(half[0], rain).length * intervalMiddles(half[2], rain).length;
}

function* fallingDrops(rain: RainfallPaint): Generator<Drop> {
  const { half, top } = areaSize(rain);
  const isCylinder = rain.model === "AreaCylinderBase";
  const areaToMap = affineOf({ position: rain.center, rotation: rain.rotation, scale: [1, 1, 1] });
  const random = randomSeries(rain.seed);
  /** A size that is changed by up to half of `range`. */
  const around = (size: number, range: number): number => size + (random() - 0.5) * range;
  // ⚠️ Each drop takes the same numbers of the series in the same order. Another order would change every mod.
  for (const middleX of intervalMiddles(half[0], rain)) {
    for (const middleZ of intervalMiddles(half[2], rain)) {
      const x = around(middleX, rain.intervalRandomRange);
      const z = around(middleZ, rain.intervalRandomRange);
      const width = Math.max(SMALLEST, around(rain.shapeWidth, rain.shapeWidthRandomRange));
      const height = Math.max(SMALLEST, around(rain.shapeHeight, rain.shapeHeightRandomRange));
      if (!isCylinder || random() <= chanceInCylinder(x / half[0], z / half[2])) {
        yield { from: applyAffine(areaToMap, [x, top, z]), across: width / 2, along: height / 2 };
      }
    }
  }
}

/** A cylinder rains hardest at its centre, and not at all on its edge. `x` and `z` go from -1 to 1 across the area. */
function chanceInCylinder(x: number, z: number): number {
  return 1 - (x ** 2 + z ** 2);
}

/**
 * A series of numbers from 0 to 1. The same text always gives the same series. The algorithm is "mulberry32", which
 * fixes the numbers below.
 */
function randomSeries(seed: string): () => number {
  let state = murmur3Text(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * The drops that land on the target of the rain.
 *
 * `surface` is what stops the drops. `target` is the material that they change: a drop that lands on another one is
 * lost.
 */
export function landingsOf({ grid, toPiece, box }: RainGround, rain: RainfallPaint, surface: MaterialCells, target: VoxelCells): Landing[] {
  const height = 2 * areaSize(rain).half[1];
  const distanceAt = distanceToGround({ grid, cellsByMaterial: surface }, toPiece);
  const landings: Landing[] = [];
  for (const { from, across, along } of fallingDrops(rain)) {
    const hit = castDown(distanceAt, from, height, box);
    if (hit !== null && isOnMaterial(grid, target, applyAffine(toPiece, hit.point))) {
      landings.push({ ...hit, across, along });
    }
  }
  return landings;
}

/** Whether a point of the surface belongs to this material. */
export function isOnMaterial(grid: VoxelGrid, cells: VoxelCells, point: Vector3): boolean {
  return sampleMetres(grid, cells, point) <= grid.cellSize * 0.5;
}

/** The cells that a rain changes. Undefined when the piece has none. */
export function targetCellsOf(grid: VoxelGrid, cellsByMaterial: MaterialCells, rain: RainfallPaint): VoxelCells | undefined {
  if (rain.target !== ANY_MATERIAL) {
    return cellsByMaterial.get(rain.target);
  }
  const others = [...cellsByMaterial].filter(([material]) => material !== rain.material).map(([, cells]) => cells);
  return others.length <= 1 ? others[0] : cellsFromSignedDistance(joinedDistances(grid, others), grid.cellSize);
}

/** The cells around the piece that count as the piece, for a rain that falls near it. */
const PIECE_MARGIN = 3;

/**
 * Whether no drop of the rain can touch the piece.
 *
 * A large map has many rains and many pieces, and most of them are far from each other. This check is fast, and trying
 * each drop is slow.
 */
export function fallsElsewhere(grid: VoxelGrid, placement: Placement, rain: RainfallPaint): boolean {
  const toMap = affineOf(placement);
  const pieceBox = grownBox({ low: grid.aabbMin, high: grid.aabbMax }, PIECE_MARGIN * grid.cellSize);
  const piece = boxAround(cornersOf(pieceBox).map((corner) => applyAffine(toMap, corner)));
  const { half, top } = areaSize(rain);
  const areaToMap = affineOf({ position: rain.center, rotation: rain.rotation, scale: [1, 1, 1] });
  // The drops start from the top of the area, or a little beside it.
  const beside = Math.abs(rain.intervalRandomRange) / 2 + 1;
  const topOfArea = { low: [-half[0] - beside, top, -half[2] - beside], high: [half[0] + beside, top, half[2] + beside] } as const;
  const start = boxAround(cornersOf(topOfArea).map((corner) => applyAffine(areaToMap, corner)));
  const lowest = start.low[1] - 2 * half[1] - 1;
  return (
    start.high[0] < piece.low[0] ||
    start.low[0] > piece.high[0] ||
    start.high[2] < piece.low[2] ||
    start.low[2] > piece.high[2] ||
    start.high[1] < piece.low[1] ||
    lowest > piece.high[1]
  );
}
