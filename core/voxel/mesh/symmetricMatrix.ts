/**
 * Solves three equations with three unknowns, when the matrix of the equations is symmetric.
 *
 * The matrix is turned until only its diagonal is left (the method of Jacobi). Then each direction is solved alone.
 */

import { AXIS_INDEXES, type AxisIndex, type Vector3 } from "../../geometry/vector3.ts";

/** A symmetric matrix of three rows: xx, xy, xz, yy, yz, zz. */
export type SymmetricMatrix = readonly [number, number, number, number, number, number];

/** Enough to leave nothing but the diagonal. */
const TURN_ROUNDS = 12;
/** A number that is not on the diagonal counts as 0 below this. */
const NEARLY_ZERO = 1e-12;
/**
 * A direction counts only when it is at least this part of the strongest one. Without it, a flat surface would send the
 * result far away.
 */
const WEAKEST_DIRECTION = 0.1;

const SIDE = 3;
/** The numbers above the diagonal, by row and column. */
const PAIRS = [[0, 1], [0, 2], [1, 2]] as const;

/**
 * Finds `x` in `matrix` · `x` = `result`. When many places are as good, it gives the smallest one. The directions that
 * are too weak are left out.
 */
export function solveNearest(matrix: SymmetricMatrix, result: Vector3): Vector3 {
  const { strengths, directions } = mainDirections(matrix);
  const strongest = Math.max(...strengths.map(Math.abs));
  const solution: [number, number, number] = [0, 0, 0];
  if (strongest <= 0) {
    return solution;
  }
  strengths.forEach((strength, column) => {
    if (Math.abs(strength) < WEAKEST_DIRECTION * strongest) {
      return;
    }
    const along = (axis: AxisIndex): number => directions[axis * SIDE + column] ?? 0;
    const amount = (along(0) * result[0] + along(1) * result[1] + along(2) * result[2]) / strength;
    for (const axis of AXIS_INDEXES) {
      solution[axis] += along(axis) * amount;
    }
  });
  return solution;
}

/**
 * The three directions that the matrix only makes longer or shorter, and how much. Each direction is a column of
 * `directions`.
 */
function mainDirections([xx, xy, xz, yy, yz, zz]: SymmetricMatrix): { strengths: Vector3; directions: Float64Array } {
  const matrix = Float64Array.of(xx, xy, xz, xy, yy, yz, xz, yz, zz);
  const directions = Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
  const at = (row: number, column: number): number => matrix[row * SIDE + column] ?? 0;
  for (let round = 0; round < TURN_ROUNDS; round++) {
    for (const [row, column] of PAIRS) {
      const value = at(row, column);
      if (Math.abs(value) >= NEARLY_ZERO) {
        const { cosine, sine } = turnThatClears(value, at(row, row), at(column, column));
        turnColumns(matrix, row, column, cosine, sine);
        turnRows(matrix, row, column, cosine, sine);
        turnColumns(directions, row, column, cosine, sine);
      }
    }
  }
  return { strengths: [at(0, 0), at(1, 1), at(2, 2)], directions };
}

/**
 * The turn that makes a number of the matrix 0. `first` and `second` are the numbers of the diagonal on its row and on
 * its column.
 */
function turnThatClears(value: number, first: number, second: number): { cosine: number; sine: number } {
  const ratio = (second - first) / (2 * value);
  const tangent = Math.sign(ratio || 1) / (Math.abs(ratio) + Math.sqrt(ratio * ratio + 1));
  const cosine = 1 / Math.sqrt(tangent * tangent + 1);
  return { cosine, sine: tangent * cosine };
}

function turnColumns(matrix: Float64Array, first: number, second: number, cosine: number, sine: number): void {
  for (let row = 0; row < SIDE; row++) {
    turnPair(matrix, row * SIDE + first, row * SIDE + second, cosine, sine);
  }
}

function turnRows(matrix: Float64Array, first: number, second: number, cosine: number, sine: number): void {
  for (let column = 0; column < SIDE; column++) {
    turnPair(matrix, first * SIDE + column, second * SIDE + column, cosine, sine);
  }
}

function turnPair(matrix: Float64Array, first: number, second: number, cosine: number, sine: number): void {
  const a = matrix[first] ?? 0;
  const b = matrix[second] ?? 0;
  matrix[first] = cosine * a - sine * b;
  matrix[second] = sine * a + cosine * b;
}
