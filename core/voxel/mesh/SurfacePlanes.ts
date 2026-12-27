/**
 * The planes of the surface of the ground, block by block. A plane is a point of the surface and the direction that the
 * surface looks to.
 *
 * The planes of a block tell where its vertex goes: at the place that is the nearest to all of them. On a corner of the
 * ground, it is the corner itself, so the corner stays sharp. This method is called "dual contouring".
 */

import type { Box } from "../../geometry/box.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import { solveNearest, type SymmetricMatrix } from "./symmetricMatrix.ts";

/**
 * What is kept for each block. The nearest place to some planes needs only sums over these planes:
 * the products of the directions, the products of the directions and the distances, the points, and how many there are.
 */
const SUMS = { size: 13, directions: 0, distances: 6, points: 9, count: 12 } as const;
const FIRST_BLOCK_COUNT = 1024;

export class SurfacePlanes {
  /** The place of each block that has planes. */
  readonly #blocks = new Map<number, number>();
  #sums = new Float64Array(FIRST_BLOCK_COUNT * SUMS.size);

  /** Adds a plane to a block. The length of `direction` is 1. */
  addPlane(block: number, point: Vector3, direction: Vector3): void {
    const at = this.#blocks.get(block) ?? this.#addBlock(block);
    const [x, y, z] = direction;
    const distance = x * point[0] + y * point[1] + z * point[2];
    this.#add(at + SUMS.directions, x * x);
    this.#add(at + SUMS.directions + 1, x * y);
    this.#add(at + SUMS.directions + 2, x * z);
    this.#add(at + SUMS.directions + 3, y * y);
    this.#add(at + SUMS.directions + 4, y * z);
    this.#add(at + SUMS.directions + 5, z * z);
    this.#add(at + SUMS.distances, x * distance);
    this.#add(at + SUMS.distances + 1, y * distance);
    this.#add(at + SUMS.distances + 2, z * distance);
    this.#add(at + SUMS.points, point[0]);
    this.#add(at + SUMS.points + 1, point[1]);
    this.#add(at + SUMS.points + 2, point[2]);
    this.#add(at + SUMS.count, 1);
  }

  /**
   * The place that is the nearest to all the planes of a block. It stays in `box`, the box of the block. A block
   * without planes has none.
   */
  meetingPoint(block: number, { low, high }: Box): Vector3 | undefined {
    const at = this.#blocks.get(block);
    if (at === undefined) {
      return undefined;
    }
    const count = this.#sumAt(at + SUMS.count);
    const middle = mapVector(this.#vectorAt(at + SUMS.points), (sum) => sum / count);
    const matrix: SymmetricMatrix = [...this.#vectorAt(at + SUMS.directions), ...this.#vectorAt(at + SUMS.directions + 3)];
    const [xx, xy, xz, yy, yz, zz] = matrix;
    const distances = this.#vectorAt(at + SUMS.distances);
    // The place is looked for from the middle of the points. So when many places are as near, the one next to the
    // middle is chosen.
    const step = solveNearest(matrix, [
      distances[0] - (xx * middle[0] + xy * middle[1] + xz * middle[2]),
      distances[1] - (xy * middle[0] + yy * middle[1] + yz * middle[2]),
      distances[2] - (xz * middle[0] + yz * middle[1] + zz * middle[2]),
    ]);
    return mapVector(middle, (value, axis) => Math.min(high[axis], Math.max(low[axis], value + step[axis])));
  }

  #addBlock(block: number): number {
    const at = this.#blocks.size * SUMS.size;
    this.#blocks.set(block, at);
    if (at + SUMS.size > this.#sums.length) {
      const larger = new Float64Array(this.#sums.length * 2);
      larger.set(this.#sums);
      this.#sums = larger;
    }
    return at;
  }

  #add(at: number, value: number): void {
    this.#sums[at] = this.#sumAt(at) + value;
  }

  #sumAt(at: number): number {
    return this.#sums[at] ?? 0;
  }

  #vectorAt(at: number): Vector3 {
    return [this.#sumAt(at), this.#sumAt(at + 1), this.#sumAt(at + 2)];
  }
}
