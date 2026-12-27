/**
 * The shapes that the drops leave on the ground. Each one is a flat ball, lying on the ground.
 */

import { applyAffine } from "../../geometry/affine.ts";
import { boxAround, cornersOf } from "../../geometry/box.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import { cellCountOf, sampleIndex, samplePosition, type SampleRange, samplesAround } from "../voxelGrid.ts";
import type { Landing } from "./rainDrops.ts";
import type { RainGround } from "./rainGround.ts";

/**
 * The distance from each sample to the nearest shape, in metres of the map: less than 0 inside a shape.
 *
 * It is worked out near the shapes only, for the samples that `counts` accepts. It is Infinity everywhere else.
 */
export function distancesToShapes(ground: RainGround, landings: readonly Landing[], counts: (index: number) => boolean): Float32Array {
  const { grid, toMap } = ground;
  const distances = new Float32Array(cellCountOf(grid)).fill(Infinity);
  for (const landing of landings) {
    const { first, last } = samplesNear(ground, landing);
    for (let z = first[2]; z <= last[2]; z++) {
      for (let y = first[1]; y <= last[1]; y++) {
        for (let x = first[0]; x <= last[0]; x++) {
          const index = sampleIndex(grid, x, y, z);
          if (counts(index)) {
            const distance = distanceToShape(applyAffine(toMap, samplePosition(grid, x, y, z)), landing);
            distances[index] = Math.min(distances[index] ?? Infinity, distance);
          }
        }
      }
    }
  }
  return distances;
}

/** The metres around a shape where the distances are worked out too. */
const AROUND_SHAPE = 1;

function samplesNear({ grid, toPiece }: RainGround, { point, across }: Landing): SampleRange {
  const reach = across + AROUND_SHAPE;
  const box = { low: mapVector(point, (value) => value - reach), high: mapVector(point, (value) => value + reach) };
  return samplesAround(grid, boxAround(cornersOf(box).map((corner) => applyAffine(toPiece, corner))));
}

/** The distance from a point to the shape of a drop. It is not exact far from the shape, but its sign always is. */
function distanceToShape(point: Vector3, { point: center, normal, across, along }: Landing): number {
  const dx = point[0] - center[0];
  const dy = point[1] - center[1];
  const dz = point[2] - center[2];
  const upward = dx * normal[0] + dy * normal[1] + dz * normal[2];
  const sideways = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - upward * upward));
  return (Math.hypot(upward / along, sideways / across) - 1) * Math.min(along, across);
}
