/**
 * Adds shapes to the ground that the game computed in advance.
 *
 * A piece of a mod is normally put on the ground by the game itself, when the level loads. The place where the two meet
 * is not always clean, for example around the walls of a tunnel. A shape that is baked is a part of the ground itself,
 * so it has no such mark.
 *
 * A shape only adds ground. A cell that is already as full as the shape does not change.
 */

import { boxAroundBoxes } from "../../geometry/box.ts";
import { AXIS_INDEXES, type AxisIndex, mapVector, type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import { boundsOf, distanceToShape, type Shape } from "../shapes.ts";
import type { SampleRange } from "../voxelGrid.ts";
import { FULLEST_DENSITY, SURFACE_DENSITY } from "./fieldFiles.ts";
import type { GroundField } from "./GroundField.ts";
import { NO_CROSSING } from "./surfaceEdges.ts";

export interface BakedShape {
  readonly shape: Shape;
  /** The position of its material in the list of the materials of the scene. */
  readonly material: number;
}

/**
 * How much the density changes from one cell to the next, near the surface. It is the same in the ground of the game.
 */
const DENSITY_PER_CELL = 230;
/** The cells that are measured around the shapes. */
const MARGIN_CELLS = 2;
/** The direction of a surface is measured between two points that are this far from it, in cells. */
const DIRECTION_STEP = 1 / 100;

/** What a bake works on. */
interface Bake {
  readonly field: GroundField;
  readonly shapes: readonly BakedShape[];
  /** The corner of the field in the map. */
  readonly corner: Vector3;
  readonly range: SampleRange;
}

/**
 * Adds the shapes to a field, whose corner is at `corner` in the map. The parts of the shapes that are out of the field
 * are left out. The result is how many cells changed.
 */
export function bakeShapes(field: GroundField, shapes: readonly BakedShape[], corner: Vector3): number {
  const range = cellsAround(field, shapes, corner);
  if (AXIS_INDEXES.some((axis) => range.first[axis] > range.last[axis])) {
    return 0;
  }
  const bake: Bake = { field, shapes, corner, range };
  const changed = new CellMarks(range);
  fillCells(bake, changed);
  if (changed.count > 0) {
    measureEdges(bake, changed);
  }
  return changed.count;
}

/** The cells of the field that are near the shapes. */
function cellsAround({ shape: { cells, cellSize } }: GroundField, shapes: readonly BakedShape[], corner: Vector3): SampleRange {
  const { low, high } = boxAroundBoxes(shapes.map(({ shape }) => boundsOf(shape)));
  const margin = MARGIN_CELLS * cellSize;
  return {
    first: vectorFrom((axis) => {
      const lowest = low[axis] - margin;
      return Math.max(0, Math.floor((lowest - corner[axis]) / cellSize - 0.5));
    }),
    last: vectorFrom((axis) => {
      const highest = high[axis] + margin;
      return Math.min(cells[axis] - 1, Math.ceil((highest - corner[axis]) / cellSize - 0.5));
    }),
  };
}

function forEachCell({ first, last }: SampleRange, visit: (cell: Vector3) => void): void {
  for (let z = first[2]; z <= last[2]; z++) {
    for (let y = first[1]; y <= last[1]; y++) {
      for (let x = first[0]; x <= last[0]; x++) {
        visit([x, y, z]);
      }
    }
  }
}

/** The cells that a bake changed. */
class CellMarks {
  count = 0;
  readonly #range: SampleRange;
  readonly #size: Vector3;
  readonly #marks: Uint8Array;

  constructor(range: SampleRange) {
    this.#range = range;
    this.#size = vectorFrom((axis) => range.last[axis] - range.first[axis] + 1);
    this.#marks = new Uint8Array(this.#size[0] * this.#size[1] * this.#size[2]);
  }

  /** Marks a cell of the range. Each cell is marked once. */
  add(cell: Vector3): void {
    this.#marks[this.#placeOf(cell)] = 1;
    this.count += 1;
  }

  /** A cell out of the range has no mark. */
  has(cell: Vector3): boolean {
    const { first, last } = this.#range;
    const isInRange = cell[0] >= first[0] && cell[1] >= first[1] && cell[2] >= first[2] && cell[0] <= last[0] && cell[1] <= last[1] && cell[2] <= last[2];
    return isInRange && this.#marks[this.#placeOf(cell)] === 1;
  }

  #placeOf(cell: Vector3): number {
    const { first } = this.#range;
    return cell[0] - first[0] + this.#size[0] * (cell[1] - first[1] + this.#size[1] * (cell[2] - first[2]));
  }
}

/** Where the middle of a cell is, in the map. */
function middleOf({ field, corner }: Bake, cell: Vector3): Vector3 {
  const { cellSize } = field.shape;
  return [corner[0] + (cell[0] + 0.5) * cellSize, corner[1] + (cell[1] + 0.5) * cellSize, corner[2] + (cell[2] + 0.5) * cellSize];
}

/** The nearest shape to a point of the map. The distance is less than 0 inside the shape. */
function nearestShape({ shapes }: Bake, point: Vector3): (BakedShape & { readonly distance: number }) | undefined {
  let nearest: BakedShape | undefined;
  let shortest = Infinity;
  for (const baked of shapes) {
    const distance = distanceToShape(point, baked.shape);
    if (distance < shortest) {
      shortest = distance;
      nearest = baked;
    }
  }
  return nearest === undefined ? undefined : { ...nearest, distance: shortest };
}

/** Fills the cells that the shapes make fuller. */
function fillCells(bake: Bake, changed: CellMarks): void {
  const { field, range } = bake;
  forEachCell(range, (cell) => {
    const nearest = nearestShape(bake, middleOf(bake, cell));
    if (nearest === undefined) {
      return;
    }
    const wanted = Math.round(SURFACE_DENSITY - (DENSITY_PER_CELL * nearest.distance) / field.shape.cellSize);
    const density = Math.max(0, Math.min(FULLEST_DENSITY, wanted));
    if (density > 0 && density > field.densityOf(cell)) {
      field.fillCell(cell, density, nearest.material);
      changed.add(cell);
    }
  });
}

/** Works out again where the surface crosses the edges of the cells that changed. */
function measureEdges(bake: Bake, changed: CellMarks): void {
  const { field, range } = bake;
  const { cells } = field.shape;
  // The edge that comes to a cell belongs to the cell before it.
  const withCellsBefore: SampleRange = { first: mapVector(range.first, (value) => Math.max(0, value - 1)), last: range.last };
  forEachCell(withCellsBefore, (cell) => {
    for (const axis of AXIS_INDEXES) {
      const next = mapVector(cell, (value, other) => (other === axis ? value + 1 : value));
      if (next[axis] < cells[axis] && (changed.has(cell) || changed.has(next))) {
        measureEdge(bake, cell, next, axis);
      }
    }
  });
}

/** Works out where the surface crosses the edge from a cell to the next one. */
function measureEdge(bake: Bake, cell: Vector3, next: Vector3, axis: AxisIndex): void {
  const { field } = bake;
  const { cellSize } = field.shape;
  const first = field.densityOf(cell);
  const second = field.densityOf(next);
  if (first > SURFACE_DENSITY === second > SURFACE_DENSITY) {
    field.removeCrossing(cell, axis);
    return;
  }
  const place = Math.max(0, Math.min(1, (SURFACE_DENSITY - first) / (second - first)));
  const point = mapVector(middleOf(bake, cell), (value, other) => value + (other === axis ? place * cellSize : 0));
  const nearest = nearestShape(bake, point);
  // Far from the shapes, it is still the surface of the game, so it keeps its direction.
  if (nearest === undefined || (Math.abs(nearest.distance) > cellSize && field.crossingOf(cell, axis) !== NO_CROSSING)) {
    field.moveCrossing(cell, axis, place);
  } else {
    field.setCrossing(cell, axis, place, directionOf(nearest.shape, point, cellSize * DIRECTION_STEP));
  }
}

/** The direction that the surface of a shape looks to, at a point. Its length is 1. */
function directionOf(shape: Shape, point: Vector3, step: number): Vector3 {
  const change = vectorFrom((axis) => {
    const movedBy = (distance: number): Vector3 => mapVector(point, (value, other) => value + (other === axis ? distance : 0));
    return distanceToShape(movedBy(step), shape) - distanceToShape(movedBy(-step), shape);
  });
  const length = Math.hypot(...change) || 1;
  return mapVector(change, (value) => value / length);
}
