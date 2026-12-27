/**
 * Moves, turns and stretches one element of a mod by its handles.
 */

import * as THREE from "three";
import { dataNumber } from "../../../core/formats/numbers.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isBarrel, withBarrelPartMoved } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { turnedAim } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { hasCameras, withCameraPartMoved, withCameraViewAim } from "../../viewer/blocks/cameras/cameraViews.ts";
import { isRecyclePair, withRecycleBoxChanged } from "../../viewer/blocks/recycleVoxel.ts";
import { withTunnelMoved } from "../../viewer/blocks/sublayer/tunnels.ts";
import type { ModDocument, ModPlacement, TunnelName } from "../../viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../viewer/document/movePlacements.ts";
import { editedCamera, isTunnel, selectedPlacement, staysFlat, tunnelOf } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { drawingOf, tunnelRing, tunnelTube } from "../creator/findDrawing.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { copyStandIn } from "./copyHandles.ts";
import type { DragTool } from "./copyTools.ts";
import { redrawAimed } from "./pointGrip.ts";
import { redrawRecycleBox } from "./recycleGrips.ts";

/** Moves the selected element with the stand-in, then draws it again. */
export function moveSelected(tool: DragTool): void {
  const { modDocument: mod, selectedCopy } = modState;
  const placement = selectedPlacement();
  if (mod === null) {
    return;
  }
  if (isTunnel(selectedCopy)) {
    moveTunnel(mod, selectedCopy, tool);
  } else if (placement !== undefined && hasCameras(placement)) {
    modState.modDocument = withCameraMoved(mod, placement, tool);
    redrawAimed(placement.id);
  } else if (placement !== undefined && isBarrel(placement)) {
    if (tool === "move") {
      modState.modDocument = withBarrelPartMoved(mod, placement.id, modState.editedBarrelPart, standInPlace());
      redrawAimed(placement.id);
    }
  } else if (placement !== undefined && isRecyclePair(placement)) {
    modState.modDocument = withRecycleBoxChanged(mod, placement.id, modState.editedBox, changeBy(tool, false));
    redrawRecycleBox();
  } else if (placement !== undefined) {
    modState.modDocument = withPlacementTransformed(mod, placement.id, changeBy(tool, staysFlat(placement)));
    redrawElement();
  }
}

/** What the drag has changed: the place, the turn or the size. A flat element only turns around the vertical. */
function changeBy(tool: DragTool, isFlat: boolean): Partial<Placement> {
  if (tool === "move") {
    return { position: standInPlace() };
  }
  if (tool === "scale") {
    return { scale: copyStandIn.scale.toArray() };
  }
  const { x, y, z } = copyStandIn.rotation;
  return { rotation: isFlat ? [0, turnAroundVertical(copyStandIn), 0] : [x / DEGREES, y / DEGREES, z / DEGREES] };
}

function standInPlace(): Vector3 {
  return copyStandIn.position.toArray();
}

function redrawElement(): void {
  const placement = selectedPlacement();
  const drawing = placement === undefined ? undefined : drawingOf(placement.id);
  if (placement !== undefined && drawing !== undefined) {
    placeCopy(drawing, placement);
  }
}

function moveTunnel(mod: ModDocument, name: TunnelName, tool: DragTool): void {
  modState.modDocument = withTunnelMoved(mod, name, tool === "move" ? { position: standInPlace() } : { direction: turnAroundVertical(copyStandIn) });
  const tunnel = tunnelOf(name);
  if (tunnel !== undefined) {
    const ring = tunnelRing(name);
    ring?.position.set(...tunnel.position);
    ring?.rotation.set(0, tunnel.direction * DEGREES, 0);
    tunnelTube(name)?.position.set(...tunnel.position);
  }
}

/**
 * The camera and the point that it looks at move apart from each other. When the camera turns, its point goes around
 * it. An intro camera can also be moved whole, with its two views.
 */
function withCameraMoved(mod: ModDocument, placement: ModPlacement, tool: DragTool): ModDocument {
  const edited = editedCamera(placement);
  if (edited === null) {
    return tool === "move" ? withPlacementTransformed(mod, placement.id, { position: standInPlace() }) : mod;
  }
  if (tool === "move") {
    return withCameraPartMoved(mod, placement.id, edited.view, edited.part, standInPlace());
  }
  if (tool === "rotate" && edited.part === "camera") {
    return withCameraViewAim(mod, placement.id, edited.view, turnedAim(edited.aim, frontOf(copyStandIn).toArray()));
  }
  return mod;
}

function frontOf(object: THREE.Object3D): THREE.Vector3 {
  return new THREE.Vector3(0, 0, 1).applyQuaternion(object.quaternion);
}

/**
 * How far an object is turned around the vertical, in degrees from 0 to 360. The angle is read from where the object
 * faces, because the angle Y of three.js only covers half a turn.
 */
function turnAroundVertical(object: THREE.Object3D): number {
  const { x, z } = frontOf(object);
  const degrees = Math.atan2(x, z) / DEGREES;
  return dataNumber((degrees + 360) % 360);
}
