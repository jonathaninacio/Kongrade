/** A model in the shape of a box, for the tests of the pieces made from triangles. */

import type { Vector3 } from "../../core/geometry/vector3.ts";

/**
 * The corners of the 12 triangles, two for each face. They turn counter-clockwise when they are seen from outside. A
 * corner is a number: 1 stands for the high X, 2 for the high Y and 4 for the high Z, added together.
 */
const TRIANGLE_CORNERS = [
  0, 4, 6, 0, 6, 2, // low X
  1, 3, 7, 1, 7, 5, // high X
  0, 1, 5, 0, 5, 4, // low Y
  2, 6, 7, 2, 7, 3, // high Y
  0, 2, 3, 0, 3, 1, // low Z
  4, 5, 7, 4, 7, 6, // high Z
];

/** The triangles of a box, in metres. */
export function boxTriangles(low: Vector3, high: Vector3): Float32Array {
  return new Float32Array(TRIANGLE_CORNERS.flatMap((corner) => [
    corner & 1 ? high[0] : low[0],
    corner & 2 ? high[1] : low[1],
    corner & 4 ? high[2] : low[2],
  ]));
}
