/**
 * Turns the numbers of the files of a 3D model into metres, and back.
 *
 * A quarter turn around the X axis stands a model up when its file has Z up, as most 3D programs write it. The game has
 * Y up.
 */

import { AXIS_INDEXES, type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import type { FileFrame } from "./importedModel.ts";

/** The turns that bring a model back to where it was. */
export const FULL_TURN = 4;
/** A new model stands on the axis Z of its files. */
export const NEW_MODEL_TURNS = 1;
/**
 * The lowest and the highest likely size of a new model, in metres. Out of these, its file was in another unit, such as
 * millimetres.
 */
const LIKELY_SIZES = { low: 1, high: 100 } as const;
/** The largest side of a new model whose file was in another unit, in metres. */
const USUAL_SIZE = 10;

/** The numbers of a file: three for each corner of a triangle. */
type Triangles = Float32Array;
type Placing = Pick<FileFrame, "turns" | "scale">;

/** The parts of a model in metres. `shift` is what was taken away to centre them. */
export interface PlacedParts {
  readonly parts: readonly Triangles[];
  readonly shift: Vector3;
}

/** Turns and scales the files together, then puts the middle of their bottom at the origin. */
export function placedParts(files: readonly Triangles[], { turns, scale }: Placing): PlacedParts {
  const turned = files.map((file) => movedCorners(file, (corner) => vectorFrom((axis) => turnedCorner(corner, turns)[axis] * scale)));
  const [low, high] = boundsOf(turned);
  const shift: Vector3 = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2];
  return { parts: turned.map((part) => movedCorners(part, (corner) => vectorFrom((axis) => corner[axis] - shift[axis]))), shift };
}

/** The numbers of the files again, from the parts in metres. */
export function filesOfParts(parts: readonly Triangles[], { turns, scale, shift }: FileFrame): Triangles[] {
  const turnsBack = (FULL_TURN - turns) % FULL_TURN;
  return parts.map((part) => movedCorners(part, (corner) => turnedCorner(vectorFrom((axis) => (corner[axis] + shift[axis]) / scale), turnsBack)));
}

/** The width, the height and the depth of the whole model. All are 0 when it has no triangle. */
export function sizeOfParts(parts: readonly Triangles[]): Vector3 {
  const [low, high] = boundsOf(parts);
  return vectorFrom((axis) => high[axis] - low[axis]);
}

/** How many metres one unit of new files is: 1, unless the model would then be tiny or huge. */
export function firstScale(files: readonly Triangles[]): number {
  const largest = Math.max(...sizeOfParts(files));
  return largest === 0 || (largest >= LIKELY_SIZES.low && largest <= LIKELY_SIZES.high) ? 1 : USUAL_SIZE / largest;
}

function movedCorners(triangles: Triangles, move: (corner: Vector3) => Vector3): Triangles {
  const moved = new Float32Array(triangles.length);
  for (let at = 0; at < triangles.length; at += 3) {
    moved.set(move(cornerAt(triangles, at)), at);
  }
  return moved;
}

function cornerAt(triangles: Triangles, at: number): Vector3 {
  return [triangles[at] ?? 0, triangles[at + 1] ?? 0, triangles[at + 2] ?? 0];
}

function turnedCorner([x, y, z]: Vector3, turns: number): Vector3 {
  switch (turns) {
    case 1:
      return [x, z, -y];
    case 2:
      return [x, -y, -z];
    case 3:
      return [x, -z, y];
    default:
      return [x, y, z];
  }
}

/** The lowest and the highest corner of the box around all the parts. */
function boundsOf(parts: readonly Triangles[]): readonly [low: Vector3, high: Vector3] {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const part of parts) {
    for (let at = 0; at < part.length; at++) {
      const value = part[at] ?? 0;
      low[at % 3] = Math.min(low[at % 3] ?? value, value);
      high[at % 3] = Math.max(high[at % 3] ?? value, value);
    }
  }
  const isEmpty = AXIS_INDEXES.some((axis) => (low[axis] ?? 0) > (high[axis] ?? 0));
  return isEmpty ? [[0, 0, 0], [0, 0, 0]] : [vectorFrom((axis) => low[axis] ?? 0), vectorFrom((axis) => high[axis] ?? 0)];
}
