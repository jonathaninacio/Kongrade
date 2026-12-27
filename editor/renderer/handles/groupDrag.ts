/**
 * Moves, turns and stretches a whole group by its handles, around the middle of the group.
 */

import type { Affine, Placement } from "../../../core/geometry/affine.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isBarrel, withBarrelPartMoved } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { barrelOf } from "../../viewer/blocks/barrel/barrelShot.ts";
import { cameraAimOf, isCamera } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { hasCameras, withCameraPartMoved } from "../../viewer/blocks/cameras/cameraViews.ts";
import { isRecyclePair, recycleBox, withRecycleBoxChanged } from "../../viewer/blocks/recycleVoxel.ts";
import { withWorldLimitCovered } from "../../viewer/blocks/sublayer/worldLimit.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../viewer/document/movePlacements.ts";
import { moveBetween, movedWithGroup } from "../../viewer/document/moveWithGroup.ts";
import { selectedGroup } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { drawingOf } from "../creator/findDrawing.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { updateFollowingLabels } from "../labels/followingLabels.ts";
import { placeBarrel } from "../scene/barrelDrawing.ts";
import { placeCameras } from "../scene/cameraDrawing.ts";
import { placeRecycleBoxes } from "../scene/recycleDrawing.ts";
import { copyStandIn } from "./copyHandles.ts";

/** An element of the group as it was when the drag started. */
interface ElementAtStart {
  readonly element: Placement;
  /** The second box of a Recycle voxel. */
  readonly target: Placement | null;
  /** Where a barrel shoots. A barrel that shoots at an element follows this element instead. */
  readonly landing: Vector3 | null;
  /** What a camera looks at. */
  readonly lookAt: Vector3 | null;
}

interface GroupDrag {
  /** Where the stand-in of the handles was. */
  readonly standIn: Placement;
  readonly elements: ReadonlyMap<string, ElementAtStart>;
}

/** The group that is being dragged, or null. */
let drag: GroupDrag | null = null;

/** Keeps the group as it is now. Does nothing when the selected elements are not a whole group. */
export function startGroupDrag(): void {
  const mod = modState.modDocument;
  if (mod === null || selectedGroup() === null) {
    drag = null;
    return;
  }
  const members = mod.placements.filter(({ id }) => modState.copySelection.includes(id));
  drag = { standIn: standInPlacement(), elements: new Map(members.map((placement) => [placement.id, elementAtStart(placement)])) };
}

export function endGroupDrag(): void {
  drag = null;
}

function standInPlacement(): Placement {
  const { position, rotation, scale } = copyStandIn;
  const [x, y, z] = [rotation.x, rotation.y, rotation.z];
  return { position: position.toArray(), rotation: [x / DEGREES, y / DEGREES, z / DEGREES], scale: scale.toArray() };
}

function elementAtStart(placement: ModPlacement): ElementAtStart {
  const { position, rotation, scale } = placement;
  return {
    element: { position, rotation, scale },
    target: placement.target === undefined ? null : recycleBox(placement, "target"),
    landing: isBarrel(placement) && barrelOf(placement).to === undefined ? barrelOf(placement).landing : null,
    lookAt: isCamera(placement) ? cameraAimOf(placement).lookAt : null,
  };
}

/** Moves the group with the stand-in. Returns false when no group is being dragged. */
export function moveGroup(): boolean {
  if (drag === null || modState.modDocument === null) {
    return false;
  }
  // Each element is moved from where it was at the start, so that the small errors of a long drag never add up.
  const move = moveBetween(drag.standIn, standInPlacement());
  const moved = [...drag.elements].reduce((mod, [id, start]) => withElementMoved(mod, id, start, move), modState.modDocument);
  modState.modDocument = withWorldLimitCovered(moved, new Map([...drag.elements].map(([id, { element }]) => [id, element])));
  modState.modDocument.placements.filter(({ id }) => drag?.elements.has(id)).forEach(redraw);
  return true;
}

function withElementMoved(mod: ModDocument, id: string, { element, target, landing, lookAt }: ElementAtStart, move: Affine): ModDocument {
  const place = movedWithGroup(element, move);
  if (target !== null) {
    return withRecycleBoxChanged(withRecycleBoxChanged(mod, id, "source", place), id, "target", movedWithGroup(target, move));
  }
  const moved = withPlacementTransformed(mod, id, place);
  if (landing !== null) {
    return withBarrelPartMoved(moved, id, "landing", pointMoved(landing, move));
  }
  return lookAt === null ? moved : withCameraPartMoved(moved, id, "shot", "lookAt", pointMoved(lookAt, move));
}

function pointMoved(point: Vector3, move: Affine): Vector3 {
  return movedWithGroup({ position: point, rotation: [0, 0, 0], scale: [1, 1, 1] }, move).position;
}

function redraw(placement: ModPlacement): void {
  const drawing = drawingOf(placement.id);
  if (drawing === undefined) {
    return;
  }
  if (isRecyclePair(placement)) {
    placeRecycleBoxes(drawing, placement);
  } else if (isBarrel(placement)) {
    placeBarrel(drawing, placement);
    updateFollowingLabels(placement);
  } else if (hasCameras(placement)) {
    placeCameras(drawing, placement);
    updateFollowingLabels(placement);
  } else {
    placeCopy(drawing, placement);
  }
}
