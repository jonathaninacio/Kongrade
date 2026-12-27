/**
 * Moves, turns and stretches the elements of a group together, around the middle of the group.
 */

import { dataNumber } from "../../../core/formats/numbers.ts";
import { type Affine, affineOf, chainAffine, invertAffine, type Placement } from "../../../core/geometry/affine.ts";
import { nearestTurn, placementOf } from "../../../core/geometry/placementOf.ts";
import { mapVector } from "../../../core/geometry/vector3.ts";

/** What moves a thing from one place to another. */
export function moveBetween(from: Placement, to: Placement): Affine {
  return chainAffine(invertAffine(affineOf(from)), affineOf(to));
}

/** Where an element of the group is, after the move of the group. Its numbers are rounded. */
export function movedWithGroup(element: Placement, move: Affine): Placement {
  const { position, rotation, scale } = placementOf(chainAffine(affineOf(element), move));
  return {
    position: mapVector(position, dataNumber),
    rotation: mapVector(nearestTurn(rotation, element.rotation), dataNumber),
    scale: mapVector(scale, dataNumber),
  };
}
