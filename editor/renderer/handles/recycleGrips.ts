/**
 * The grips on the six faces of a Recycle voxel box. Dragging a face makes the box larger or smaller, and the opposite
 * face stays where it is.
 */

import * as THREE from "three";
import type { Placement } from "../../../core/geometry/affine.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import { AXIS_INDEXES } from "../../../core/geometry/vector3.ts";
import { isRecyclePair, recycleBox, type RecyclePair, recycleSize, withRecycleBoxChanged } from "../../viewer/blocks/recycleVoxel.ts";
import { selectedGroup, selectedPlacement } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { drawingOf } from "../creator/findDrawing.ts";
import { aim, raycaster } from "../scene/picking.ts";
import { placeRecycleBoxes } from "../scene/recycleDrawing.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { windowState } from "../window/windowState.ts";
import { copyHandleRoot } from "./copyHandles.ts";
import { listenToGrips, makeGrip, sizeGrip } from "./grips.ts";
import { placePointGrip, sizePointGrip } from "./pointGrip.ts";

/** A face of the box: the axis that goes through it (0 for X, 1 for Y, 2 for Z), and on which side it is. */
interface Face {
  readonly axis: 0 | 1 | 2;
  readonly side: 1 | -1;
  readonly grip: THREE.Mesh;
}

/** When the camera looks almost along the line of the drag, the place of the mouse on this line is unknown. */
const SMALLEST_ANGLE_SHARE = 1e-4;

const faces: readonly Face[] = AXIS_INDEXES.flatMap((axis) => ([1, -1] as const).map((side) => ({ axis, side, grip: makeGrip() })));
const gripRoot = new THREE.Group();
gripRoot.visible = false;

/** Runs once, when the window opens. */
export function setUpRecycleGrips(): void {
  gripRoot.add(...faces.map(({ grip }) => grip));
  copyHandleRoot.add(gripRoot);
  listenToGrips({
    balls: faces.map(({ grip }) => grip),
    areShown: () => gripRoot.visible,
    grab: (ball, event) => {
      const face = faces.find(({ grip }) => grip === ball);
      return face === undefined ? null : grabFace(face, event);
    },
  });
}

function selectedPair(): RecyclePair | undefined {
  const placement = selectedPlacement();
  return placement !== undefined && isRecyclePair(placement) ? placement : undefined;
}

/** Shows the grips of the selected element with the tool "select" only. The other tools have their own handles. */
export function placeGrips(): void {
  placePointGrip();
  const pair = selectedPair();
  gripRoot.visible = windowState.environment === "create" && windowState.currentTool === "select" && pair !== undefined && selectedGroup() === null;
  if (pair === undefined) {
    return;
  }
  const box = recycleBox(pair, modState.editedBox);
  gripRoot.position.set(...box.position);
  gripRoot.rotation.copy(turnOf(box));
  for (const { axis, side, grip } of faces) {
    // The position of the box is the middle of its base.
    grip.position.set(0, box.scale[1] / 2, 0);
    grip.position.setComponent(axis, grip.position.getComponent(axis) + (side * box.scale[axis]) / 2);
  }
  sizeGrips();
}

export function sizeGrips(): void {
  sizePointGrip();
  if (gripRoot.visible) {
    gripRoot.updateMatrixWorld(true);
    faces.forEach(({ grip }) => sizeGrip(grip));
    gripRoot.updateMatrixWorld(true);
  }
}

/** Draws the selected pair again where the mod says. Both boxes have the same size, so both are drawn. */
export function redrawRecycleBox(): void {
  const pair = selectedPair();
  const drawing = pair === undefined ? undefined : drawingOf(pair.id);
  if (pair !== undefined && drawing !== undefined) {
    placeRecycleBoxes(drawing, pair);
  }
  placeGrips();
}

function grabFace({ axis, side }: Face, event: PointerEvent): ((event: PointerEvent) => void) | null {
  const pair = selectedPair();
  if (pair === undefined) {
    return null;
  }
  const start = recycleBox(pair, modState.editedBox);
  const direction = new THREE.Vector3().setComponent(axis, side).applyEuler(turnOf(start));
  const grabbedAt = mouseAlong(event, middleOf(start), direction);
  return grabbedAt === null ? null : (moved) => moveFace({ id: pair.id, axis, start, direction, grabbedAt }, moved);
}

interface FaceDrag {
  readonly id: string;
  readonly axis: Face["axis"];
  /** The box when the drag started. */
  readonly start: Placement;
  readonly direction: THREE.Vector3;
  /** How far along the direction the mouse was, in metres. */
  readonly grabbedAt: number;
}

function moveFace({ id, axis, start, direction, grabbedAt }: FaceDrag, event: PointerEvent): void {
  const along = mouseAlong(event, middleOf(start), direction);
  if (along === null || modState.modDocument === null) {
    return;
  }
  const wanted: [number, number, number] = [...start.scale];
  wanted[axis] += along - grabbedAt;
  const scale = recycleSize(wanted);
  // The opposite face stays in place when the middle moves half as far as the dragged face.
  const middle = middleOf(start).addScaledVector(direction, (scale[axis] - start.scale[axis]) / 2);
  const base = middle.addScaledVector(upOf(start), -scale[1] / 2);
  modState.modDocument = withRecycleBoxChanged(modState.modDocument, id, modState.editedBox, { position: base.toArray(), scale });
  redrawRecycleBox();
  requestRender();
}

function turnOf({ rotation: [x, y, z] }: Placement): THREE.Euler {
  return new THREE.Euler(x * DEGREES, y * DEGREES, z * DEGREES, "ZYX");
}

function upOf(box: Placement): THREE.Vector3 {
  return new THREE.Vector3(0, 1, 0).applyEuler(turnOf(box));
}

function middleOf(box: Placement): THREE.Vector3 {
  return new THREE.Vector3(...box.position).addScaledVector(upOf(box), box.scale[1] / 2);
}

/** How far the mouse points along a line that starts at `origin`. Null when the camera looks along this line. */
function mouseAlong(event: MouseEvent, origin: THREE.Vector3, direction: THREE.Vector3): number | null {
  aim(event);
  const { origin: eye, direction: look } = raycaster.ray;
  const fromOrigin = eye.clone().sub(origin);
  const cosine = look.dot(direction);
  const angleShare = 1 - cosine * cosine;
  return angleShare < SMALLEST_ANGLE_SHARE ? null : (direction.dot(fromOrigin) - cosine * look.dot(fromOrigin)) / angleShare;
}
