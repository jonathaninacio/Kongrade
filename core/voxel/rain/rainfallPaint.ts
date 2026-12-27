/**
 * Makes the rains of a map fall on a piece.
 *
 * The game has rains that change its ground: grass on stone, snow on grass. It does it only once, for its own terrain.
 * So the patcher makes the rains fall itself on each piece it adds, and gives the game a piece that is already changed.
 *
 * The way the game does it is not known. This way was adjusted to give the same grass as on an island of the game:
 *
 *   1. The drops fall straight down from the top of an area, and each one lands on the first surface it meets.
 *   2. When this surface is the target of the rain, the drop changes a flat round shape around that point.
 *
 * So the tops and the slopes change, and the ceilings do not.
 */

import { EMPTY_CELL, FULL_CELL } from "../../formats/vgeob.ts";
import type { Placement } from "../../geometry/affine.ts";
import { growPiece } from "../pieces/changePiece.ts";
import type { VoxelPiece } from "../voxelPiece.ts";
import { coatGround } from "./coatGround.ts";
import { digGround } from "./digGround.ts";
import type { RainEffect } from "./landedRain.ts";
import { paintGround } from "./paintGround.ts";
import { dropCount, fallsElsewhere, landingsOf, targetCellsOf } from "./rainDrops.ts";
import { ANY_MATERIAL, type RainfallPaint, rainGrowthCells } from "./rainfallAreas.ts";
import { groundOf, type MaterialCells } from "./rainGround.ts";
import { isSteeper, MAXIMUM_SLOPE } from "./steepGround.ts";
import { separateSurfaceMaterials } from "./surfaceSkin.ts";

export interface PaintReport {
  /** How many drops fell, on the piece or beside it. */
  readonly drops: number;
  /** How many drops changed the piece. */
  readonly hits: number;
}

export interface PaintOptions {
  /** The steepest ground that a rain changes when it does not say its own limit, in degrees. */
  readonly maximumSlope?: number;
  /** Told when each rain starts, with its number. At the end, it is told the number of rains. */
  readonly onRain?: (index: number) => void;
  /** False makes the drops fall through all the air. It gives the same piece, but slowly: the tests compare the two. */
  readonly skipsAir?: boolean;
}

/** The rains fall one after the other, in the order of the list. Then come the rains that add their material on top. */
export function paintRainfalls(
  gamePiece: VoxelPiece,
  placement: Placement,
  rains: readonly RainfallPaint[],
  { maximumSlope = MAXIMUM_SLOPE, onRain, skipsAir = true }: PaintOptions = {},
): { piece: VoxelPiece; report: PaintReport } {
  const { grid, cellsByMaterial: cellsBefore } = growPiece(gamePiece, rainGrowthCells(rains, gamePiece.grid.cellSize, placement.scale));
  const ground = groundOf(grid, placement, skipsAir);
  let cells: MaterialCells = cellsBefore;
  let drops = 0;
  let hits = 0;
  /** `surface` is what stops the drops of the rain. */
  const letFall = (rain: RainfallPaint, surface: MaterialCells, effect: RainEffect): void => {
    if (rain.target !== ANY_MATERIAL && !cells.has(rain.target)) {
      return;
    }
    drops += dropCount(rain);
    const target = fallsElsewhere(grid, placement, rain) ? undefined : targetCellsOf(grid, cells, rain);
    if (target === undefined) {
      return;
    }
    const slopeLimit = rain.slopeLimit ?? maximumSlope;
    const landed = landingsOf(ground, rain, surface, target);
    // A coat stays only where its drops land. The other rains look at the slope of each cell instead.
    const landings = rain.onTop === true ? landed.filter(({ normal }) => !isSteeper(normal[1], slopeLimit)) : landed;
    if (landings.length > 0) {
      hits += landings.length;
      cells = effect({ rain, ground, cellsByMaterial: cells, target, landings, slopeLimit });
    }
  };
  rains.forEach((rain, index) => {
    onRain?.(index);
    if (rain.onTop !== true) {
      letFall(rain, cellsBefore, (rain.digDepth ?? 0) > 0 ? digGround : paintGround);
    }
  });
  onRain?.(rains.length);
  if (hits > 0) {
    cells = separateSurfaceMaterials(grid, cells);
  }
  // ⚠️ The coats come after the skin. Before it, the skin would mix their material with the ground.
  for (const rain of rains.filter(({ onTop }) => onTop === true)) {
    letFall(rain, cells, coatGround);
  }
  return { piece: { grid, cellsByMaterial: withoutEmptyMaterials(cells) }, report: { drops, hits } };
}

/** The pieces of the game list only the materials that they have. */
function withoutEmptyMaterials(cellsByMaterial: MaterialCells): Map<string, Int16Array> {
  return new Map([...cellsByMaterial].filter(([, cells]) => cells.some((cell) => cell === FULL_CELL || (cell !== EMPTY_CELL && cell < 0))));
}
