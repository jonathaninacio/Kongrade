/**
 * The Recycle voxel block: two boxes. The game takes the ground of the box A and puts it in the box B.
 *
 * The box A is the element itself, and the box B is its `target`. The place of a box is the middle of its bottom, and
 * its scale is its size in metres. The two boxes always have the same size, because the box B gets exactly what was in
 * the box A.
 */

import type { Placement } from "../../../core/geometry/affine.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../document/modDocument.ts";
import { withPlacementChanged } from "../document/placementList.ts";
import { RECYCLE_VOXEL_KEY, RECYCLE_VOXEL_NAME } from "./blockKeys.ts";
import { sizeWithin } from "./blockSizes.ts";

/** "source" is the box A, and "target" is the box B. */
export type RecycleBoxName = "source" | "target";

export type RecyclePair = ModPlacement & { readonly target: Placement };

/** The size of the boxes of a new block, and the space between them, in metres. */
export const RECYCLE_DEFAULT_SIZE: Vector3 = [5, 2, 5];
const NEW_SPACE = 2;
/** The smallest and the largest side of a box, in metres. */
export const RECYCLE_SIZE_LIMITS = [0.5, 2000] as const;

export function isRecyclePair(placement: ModPlacement): placement is RecyclePair {
  return placement.target !== undefined;
}

/** The box A is on the point where the user clicked, and the box B is beside it. */
export function newRecyclePair([x, y, z]: Vector3): NewPlacement {
  const box = { rotation: [0, 0, 0], scale: RECYCLE_DEFAULT_SIZE } as const;
  return {
    assetKey: RECYCLE_VOXEL_KEY,
    label: RECYCLE_VOXEL_NAME,
    position: [x, y, z],
    ...box,
    target: { position: [x + RECYCLE_DEFAULT_SIZE[0] + NEW_SPACE, y, z], ...box },
  };
}

/** One of the two boxes. An older session can have another size for the box B, which nothing uses. */
export function recycleBox({ position, rotation, scale, target }: ModPlacement, name: RecycleBoxName): Placement {
  return name === "target" && target !== undefined ? { ...target, scale } : { position, rotation, scale };
}

export function recycleSize(size: Vector3): Vector3 {
  return sizeWithin(size, RECYCLE_SIZE_LIMITS);
}

/** The mod with one box moved, turned or stretched. When it is stretched, the other box is stretched too. */
export function withRecycleBoxChanged(document: ModDocument, id: string, name: RecycleBoxName, { scale, ...moved }: Partial<Placement>): ModDocument {
  return withPlacementChanged(document, id, (placement) => {
    if (!isRecyclePair(placement)) {
      return placement;
    }
    const size = scale === undefined ? placement.scale : recycleSize(scale);
    const target = { ...placement.target, scale: size };
    return name === "source" ? { ...placement, ...moved, scale: size, target } : { ...placement, scale: size, target: { ...target, ...moved } };
  });
}
