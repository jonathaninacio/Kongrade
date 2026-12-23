/**
 * Write blocks nothing is left of: the Erase and Dig blocks take them away whole, or they are too small for their cells
 * (no cell has its centre inside them: a ball of 0.55 m on cells of 0.5 m). The
 * patcher leaves such a piece out and says why (core/bnzon/applyPatch.ts), as an empty piece that breaks crashes the
 * game while the map loads (seen in game); Export's checks say it before (editor/viewer/exportChecks.ts).
 */

import { readStl } from "../formats/stl.ts";
import { EMPTY_CELL, FULL_CELL } from "../formats/vgeob.ts";
import type { ShapedPiece } from "./shapes.ts";
import { buildSolidPiece, distanceToSolid, solidBounds, type Solid } from "./solids.ts";
import { CELL_SIZE_BY_PARTS_TYPE } from "./voxelPieceFiles.ts";
import { mapVector, type Vector3 } from "./voxelGrid.ts";

/** A solid as a patch gives it: a model by its elements' STL files in the package. */
type GivenSolid = Omit<Solid, "mesh"> & { readonly model?: readonly { readonly file: string; readonly material: string }[] };

/** The solids of a patch with their models' triangles, read from the package's files. */
export function solidsWithMeshes(given: readonly GivenSolid[], assets: ReadonlyMap<string, Uint8Array>, pieceName: string): Solid[] {
  return given.map(({ model, ...solid }): Solid =>
    model === undefined
      ? solid
      : {
          ...solid,
          mesh: model.map(({ file, material }) => {
            const bytes = assets.get(file);
            if (bytes === undefined) {
              throw new Error(`the package has no asset "${file}" for piece "${pieceName}".`);
            }
            return { triangles: readStl(bytes), material };
          }),
        },
  );
}

/** No cell of the piece is solid. */
export function holdsNothing(piece: ShapedPiece): boolean {
  return ![...piece.cellsByMaterial.values()].some((cells) => cells.some((cell) => cell !== EMPTY_CELL && (cell === FULL_CELL || cell < 0)));
}

/** How many points a side of the quick look (`isWhollyErased`) takes. */
const LOOK_POINTS = 9;

/** Whether the cuts take the Write solids away whole: a quick look first (a point left is enough), then the piece itself. */
export function isWhollyErased(solids: readonly Solid[], cellSize: number): boolean {
  const cuts = solids.filter((solid) => solid.effect !== "write");
  if (cuts.length === 0) {
    return false;
  }
  if (solids.every((solid) => solid.form !== "model")) {
    for (const write of solids.filter((solid) => solid.effect === "write")) {
      const { minimum, maximum } = solidBounds(write);
      const against = cuts.filter((cut) => cut.effect === "erase" || cut.material === write.material);
      const at = (axis: 0 | 1 | 2, step: number): number => minimum[axis] + ((maximum[axis] - minimum[axis]) * (step + 0.5)) / LOOK_POINTS;
      for (let step = 0; step < LOOK_POINTS ** 3; step++) {
        const point: Vector3 = [at(0, step % LOOK_POINTS), at(1, Math.floor(step / LOOK_POINTS) % LOOK_POINTS), at(2, Math.floor(step / LOOK_POINTS ** 2))];
        // A whole cell inside, so that the piece's own grid has a solid cell there too.
        if (distanceToSolid(point, write) < -cellSize && against.every((cut) => distanceToSolid(point, cut) > cellSize)) {
          return false;
        }
      }
    }
  }
  return holdsNothing(buildSolidPiece(solids, cellSize));
}

/**
 * Whether the Write solids hold no cell even before any cut: too small for the piece's cells, no cell has its centre
 * inside them (the centres are every `cellSize` metres from the piece's origin, `buildSolidPiece`). A quick look first
 * (the centre nearest a solid's middle, well inside it, is enough), then the Write solids alone are built.
 */
export function writesHoldNoCell(solids: readonly Solid[], cellSize: number): boolean {
  const writes = solids.filter((solid) => solid.effect === "write");
  if (writes.length === 0) {
    return false;
  }
  for (const write of writes) {
    if (write.form === "model") {
      continue;
    }
    const nearest = mapVector(write.center, (value) => Math.round(value / cellSize) * cellSize);
    // Inside by a 127th of a cell: twice what the piece's cells need to keep it (vgeob.ts `cellsFromSignedDistance`).
    if (distanceToSolid(nearest, write) < -cellSize / 127) {
      return false;
    }
  }
  return holdsNothing(buildSolidPiece(writes, cellSize));
}

/** How many cells wide, every way, a Write model must be for `emptyPieceReason` to take it as holding a cell unmeasured. */
const BROAD_MODEL_CELLS = 2;

/**
 * Why nothing is left of a piece made of solids, or null when something is (too small first: cuts change nothing then).
 * For Export's checks, which run at every change: a Write model at least two cells wide every way is taken to hold a
 * cell without measuring its triangles (a good part of a second each); the patcher measures it anyway.
 */
export function emptyPieceReason(solids: readonly Solid[], cellSize: number): "tooSmall" | "erased" | null {
  const broadModel = solids.some((solid) => {
    if (solid.effect !== "write" || solid.form !== "model") {
      return false;
    }
    const { minimum, maximum } = solidBounds(solid);
    return ([0, 1, 2] as const).every((axis) => maximum[axis] - minimum[axis] >= BROAD_MODEL_CELLS * cellSize);
  });
  if (!broadModel && writesHoldNoCell(solids, cellSize)) {
    return "tooSmall";
  }
  return isWhollyErased(solids, cellSize) ? "erased" : null;
}

/**
 * How wide a ball must be to always hold a cell's centre, whatever its place: every point is at most √3 × cell / 2 from
 * a centre, so a ball wider than √3 × cell holds one; and a 127th of a cell more, for the cells' rounding (metres,
 * rounded up to 10 cm: 0.9 m for cells of 0.5 m).
 */
export function safeBallSize(cellSize: number): number {
  return Math.ceil(Math.round((Math.sqrt(3) + 1 / 127) * cellSize * 1000) / 100) / 10;
}

/** No voxel piece of the game has smaller cells than these. */
export function hasSmallestCells(cellSize: number): boolean {
  return Object.values(CELL_SIZE_BY_PARTS_TYPE).every((size) => size >= cellSize);
}
