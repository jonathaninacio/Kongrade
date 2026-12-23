/**
 * Moving, turning and stretching a group of copies in Create: the handles are on
 * a stand-in at the group's centre; what the stand-in went through since the drag started (`delta`) is applied to each
 * copy as it was then, around that centre. A copy's turn is read and written as the game's Rotate (degrees, the "ZYX"
 * order Create draws copies with: editor/renderer/creatorScene.ts, `placeCopy`).
 *
 * Plain data, without dependencies (as the rest of editor/viewer/): a matrix is 16 numbers by columns, as three's
 * `Matrix4.elements`, so the window passes its stand-in's matrix as it is.
 */

import type { PlacementTransform } from "./modDocument.ts";

/** A 4×4 matrix of place, turn and stretch: 16 numbers, column after column (three's `Matrix4.elements`). */
export type Matrix = readonly number[];

const DEGREES = Math.PI / 180;

/** The number at row `row`, column `column` (from 0). */
function at(matrix: Matrix, row: number, column: number): number {
  return matrix[column * 4 + row] ?? 0;
}

/** a × b. */
function multiplied(a: Matrix, b: Matrix): number[] {
  const result: number[] = [];
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += at(a, row, k) * at(b, k, column);
      }
      result.push(sum);
    }
  }
  return result;
}

/** The inverse of a matrix of place, turn and stretch (its last row 0, 0, 0, 1); a flat one (a stretch of 0) stays itself. */
function inverted(matrix: Matrix): number[] {
  const [a, b, c] = [at(matrix, 0, 0), at(matrix, 0, 1), at(matrix, 0, 2)];
  const [d, e, f] = [at(matrix, 1, 0), at(matrix, 1, 1), at(matrix, 1, 2)];
  const [g, h, i] = [at(matrix, 2, 0), at(matrix, 2, 1), at(matrix, 2, 2)];
  const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (determinant === 0) {
    return [...matrix];
  }
  // The 3×3 part inverted (by rows), then the place taken back through it.
  const rows = [
    [(e * i - f * h) / determinant, (c * h - b * i) / determinant, (b * f - c * e) / determinant],
    [(f * g - d * i) / determinant, (a * i - c * g) / determinant, (c * d - a * f) / determinant],
    [(d * h - e * g) / determinant, (b * g - a * h) / determinant, (a * e - b * d) / determinant],
  ];
  const place = [at(matrix, 0, 3), at(matrix, 1, 3), at(matrix, 2, 3)];
  const back = rows.map((row) => -row.reduce((sum, value, index) => sum + value * (place[index] ?? 0), 0));
  const cell = (row: number, column: number): number => rows[row]?.[column] ?? 0;
  return [cell(0, 0), cell(1, 0), cell(2, 0), 0, cell(0, 1), cell(1, 1), cell(2, 1), 0, cell(0, 2), cell(1, 2), cell(2, 2), 0, back[0] ?? 0, back[1] ?? 0, back[2] ?? 0, 1];
}

/** The matrix of a copy's place, turn (Z × Y × X, three's "ZYX") and stretch. */
export function matrixOf(transform: PlacementTransform): number[] {
  const [x, y, z] = transform.rotation.map((angle) => angle * DEGREES) as [number, number, number];
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  // Rz × Ry × Rx, by rows.
  const turn = [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
  const [width, height, depth] = transform.scale;
  const stretch = [width, height, depth];
  const result: number[] = [];
  for (let column = 0; column < 3; column++) {
    for (let row = 0; row < 3; row++) {
      result.push((turn[row]?.[column] ?? 0) * (stretch[column] ?? 1));
    }
    result.push(0);
  }
  result.push(...transform.position, 1);
  return result;
}

type Placed = Pick<PlacementTransform, "position" | "rotation" | "scale">;

/** A point of a copy's own frame (before its place, turn and stretch), in the mod's frame. */
export function pointOn(copy: Placed, point: readonly [number, number, number]): [number, number, number] {
  return throughMatrix(matrixOf(copy), point);
}

/** A point of the mod's frame, in a copy's own frame (a flat copy's, a stretch of 0: its middle). */
export function pointFrom(copy: Placed, point: readonly [number, number, number]): [number, number, number] {
  return copy.scale.includes(0) ? [0, 0, 0] : throughMatrix(inverted(matrixOf(copy)), point);
}

function throughMatrix(matrix: Matrix, [x, y, z]: readonly [number, number, number]): [number, number, number] {
  const row = (index: number): number => at(matrix, index, 0) * x + at(matrix, index, 1) * y + at(matrix, index, 2) * z + at(matrix, index, 3);
  return [row(0), row(1), row(2)];
}

/** A whole number of thousandths: what the matrices leave of a value (0.30000000000000004) is not written. */
function tidy(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** An angle in degrees brought into (-180, 180]. */
function wrapped(degrees: number): number {
  const turned = ((degrees % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
}

/** How far two angles are apart, in degrees (0 to 180). */
function apart(a: number, b: number): number {
  return Math.abs(wrapped(a - b));
}

/**
 * The turn (degrees, "ZYX") of a turn matrix (unstretched, by rows), of its two ways of writing it ((x, y, z) and
 * (x + 180, 180 - y, z + 180)) the one nearer `near`: a copy turned by 120° around the vertical reads (0, 120, 0), not
 * (180, 60, 180). The first way is three's (`Euler.setFromRotationMatrix`, order "ZYX").
 */
function turnOf(turn: readonly (readonly number[])[], near: readonly [number, number, number]): [number, number, number] {
  const cell = (row: number, column: number): number => turn[row]?.[column] ?? 0;
  const sine = Math.min(1, Math.max(-1, cell(2, 0)));
  const y = Math.asin(-sine);
  const [x, z] = Math.abs(sine) < 0.9999999 ? [Math.atan2(cell(2, 1), cell(2, 2)), Math.atan2(cell(1, 0), cell(0, 0))] : [0, Math.atan2(-cell(0, 1), cell(1, 1))];
  const first: [number, number, number] = [x / DEGREES, y / DEGREES, z / DEGREES];
  const second: [number, number, number] = [wrapped(first[0] + 180), wrapped(180 - first[1]), wrapped(first[2] + 180)];
  const distance = (angles: readonly number[]): number => angles.reduce((sum, angle, axis) => sum + apart(angle, near[axis] ?? 0), 0);
  return distance(second) < distance(first) ? second : first;
}

/** A copy's place, turn (degrees, "ZYX"; of its two ways of writing, the one nearer `near`) and stretch from a matrix. */
export function transformOf(matrix: Matrix, near: readonly [number, number, number] = [0, 0, 0]): PlacementTransform {
  const columns = [0, 1, 2].map((column) => [at(matrix, 0, column), at(matrix, 1, column), at(matrix, 2, column)]);
  const lengths = columns.map((column) => Math.hypot(...column));
  // A matrix turned inside out: the first stretch is the negative one (as three's `decompose`).
  const [first, second, third] = columns as [number[], number[], number[]];
  const determinant =
    (first[0] ?? 0) * ((second[1] ?? 0) * (third[2] ?? 0) - (second[2] ?? 0) * (third[1] ?? 0)) -
    (second[0] ?? 0) * ((first[1] ?? 0) * (third[2] ?? 0) - (first[2] ?? 0) * (third[1] ?? 0)) +
    (third[0] ?? 0) * ((first[1] ?? 0) * (second[2] ?? 0) - (first[2] ?? 0) * (second[1] ?? 0));
  if (determinant < 0) {
    lengths[0] = -(lengths[0] ?? 0);
  }
  const turn = [0, 1, 2].map((row) => [0, 1, 2].map((column) => (lengths[column] === 0 ? 0 : (columns[column]?.[row] ?? 0) / (lengths[column] ?? 1))));
  const rotation = turnOf(turn, near);
  return {
    position: [tidy(at(matrix, 0, 3)), tidy(at(matrix, 1, 3)), tidy(at(matrix, 2, 3))],
    rotation: [tidy(rotation[0]), tidy(rotation[1]), tidy(rotation[2])],
    scale: [tidy(lengths[0] ?? 0), tidy(lengths[1] ?? 0), tidy(lengths[2] ?? 0)],
  };
}

/** What a stand-in went through from `start` to `now` (both its matrices): now × start⁻¹. */
export function deltaBetween(start: Matrix, now: Matrix): number[] {
  return multiplied(now, inverted(start));
}

/** A copy of the group as it was when the drag started, after the group went through `delta`. */
export function movedWithGroup(start: PlacementTransform, delta: Matrix): PlacementTransform {
  return transformOf(multiplied(delta, matrixOf(start)), start.rotation);
}
