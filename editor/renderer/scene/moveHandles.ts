/**
 * The arrows, rings and cubes that move, turn and stretch an element of the map.
 */

import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import type { Placement } from "../../../core/geometry/affine.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { RING_EDGE_ON, stretchArrow, stretched, stretchFactor, turnAlong, type TurnDrag, turnFurther, turnStart } from "../../viewer/screen/handleDrag.ts";
import type { ScreenPoint } from "../../viewer/screen/screenTypes.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { placedDrawings } from "../map/mapDrawings.ts";
import { mapState } from "../map/mapState.ts";
import { resizeMarkers } from "../map/markers.ts";
import { movedPlacements, openedPlacements, placementOf, TOOL_FIELDS, updateSaveButton } from "../map/modEdits.ts";
import { placeInstancesOf } from "../map/modelInstances.ts";
import { placeShapeGround } from "../map/shapeGround.ts";
import { showDetails } from "../window/actions.ts";
import { windowState } from "../window/windowState.ts";
import { camera, controls, mapRoot, renderer } from "./scene3d.ts";

export const handleStandIn = new THREE.Object3D();
/**
 * The handles of three.js have two faults, so the editor computes the stretch and the turn itself:
 * - Stretch: near the middle of an element, a tiny move made it huge, or turned it inside out. The stretch now follows
 *   how far the mouse goes along the arrow on the screen.
 * - Turn: an element turned there and back when the mouse went round the ring. The turn now follows the angle of the
 *   mouse around the middle of the element. The ball inside the rings still works as in three.js.
 * The handles of three.js also stop when the mouse goes past the horizon. The drag here goes on.
 */
const pointerNow = { x: 0, y: 0 };

/** What a drag of the handles starts from: the stretch or the turn of the element, and the place of the mouse. */
interface HandleDrag {
  readonly scale: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  readonly pointer: ScreenPoint;
  /**
   * To stretch: the arrow held, on the screen, away from the middle. Null: the cube in the middle, or an arrow seen
   * from its end.
   */
  readonly arrow: ScreenPoint | null;
  /**
   * To turn: the axis of the turn, and which way the mouse turns it. A ring seen from its side is slid along: then it
   * also has the way that its front goes on the screen, and its radius in pixels. Null for the other tools.
   */
  readonly ring: {
    readonly axis: THREE.Vector3;
    readonly own: boolean;
    readonly way: 1 | -1;
    readonly slide: { readonly tangent: ScreenPoint; readonly radius: number } | null;
  } | null;
  turn: TurnDrag;
}
export const handleDrags = new WeakMap<TransformControls, HandleDrag>();

/** Where a point of the map is on the screen, in pixels. */
function onScreen(point: THREE.Vector3): ScreenPoint {
  const rect = renderer.domElement.getBoundingClientRect();
  const projected = point.clone().project(camera);
  return { x: rect.left + ((projected.x + 1) / 2) * rect.width, y: rect.top + ((1 - projected.y) / 2) * rect.height };
}

/**
 * The sizes of the handles in three.js: the radius of the rings, and how the handles grow with the distance of the
 * camera.
 */
const RING_RADIUS = 0.5;
const HANDLE_SPREAD = 1.9;
const HANDLE_SPREAD_MAX = 7;

/** The radius of the rings X, Y and Z in the map, at `distance` from the camera. three.js draws them with this size. */
function ringRadius(handles: TransformControls, distance: number): number {
  const spread = Math.min((HANDLE_SPREAD * Math.tan((Math.PI * camera.fov) / 360)) / camera.zoom, HANDLE_SPREAD_MAX);
  return (RING_RADIUS * distance * spread * handles.size) / 4;
}

/**
 * The axes that a handle of three.js moves. Its name says them: "X", "XY", "XYZ"… Each axis is 1 when the handle moves
 * it, and 0 when it does not.
 */
function axesOf(axis: string): THREE.Vector3 {
  return new THREE.Vector3(axis.includes("X") ? 1 : 0, axis.includes("Y") ? 1 : 0, axis.includes("Z") ? 1 : 0);
}

/**
 * Remembers the start of a drag, and forgets it at its end.
 * Only the handles that stretch and the rings that turn need it. three.js does the moves and the free turns well by
 * itself.
 */
export function startHandleDrag(handles: TransformControls, standIn: THREE.Object3D, dragging: boolean): void {
  handleDrags.delete(handles);
  const axis = handles.axis;
  if (!dragging || axis === null) {
    return;
  }
  standIn.updateMatrixWorld();
  const middle = standIn.getWorldPosition(new THREE.Vector3());
  const turned = standIn.getWorldQuaternion(new THREE.Quaternion());
  const towardCamera = camera.getWorldPosition(new THREE.Vector3()).sub(middle);
  const distance = towardCamera.length();
  // A point of the axis. It is near the element, so it stays in front of the camera.
  const reach = Math.max(distance * 0.1, 1e-3);
  const eye = towardCamera.normalize();
  const pointer = { ...pointerNow };
  const middleOnScreen = onScreen(middle);
  const start = { scale: standIn.scale.clone(), quaternion: standIn.quaternion.clone(), pointer, turn: turnStart(middleOnScreen, pointer) };
  if (handles.mode === "scale") {
    // The direction of the arrow on the screen. The square of a plane has the one of its diagonal.
    const along = axesOf(axis).normalize().applyQuaternion(turned).multiplyScalar(reach).add(middle);
    handleDrags.set(handles, { ...start, arrow: axis === "XYZ" ? null : stretchArrow(middleOnScreen, onScreen(along), pointer), ring: null });
  } else if (handles.mode === "rotate" && (axis === "X" || axis === "Y" || axis === "Z")) {
    const own = axesOf(axis);
    const worldAxis = own.clone().applyQuaternion(turned);
    const facing = worldAxis.dot(eye);
    // The ring is seen from the side. When it turns forward, its front moves along the axis × the view.
    let slide: { tangent: ScreenPoint; radius: number } | null = null;
    if (Math.abs(facing) < RING_EDGE_ON) {
      const side = onScreen(worldAxis.clone().cross(eye).normalize().multiplyScalar(ringRadius(handles, distance)).add(middle));
      const radius = Math.hypot(side.x - middleOnScreen.x, side.y - middleOnScreen.y);
      slide = radius < 1 ? null : { tangent: { x: (side.x - middleOnScreen.x) / radius, y: (side.y - middleOnScreen.y) / radius }, radius };
    }
    handleDrags.set(handles, { ...start, arrow: null, ring: { axis: own, own: true, way: facing < 0 ? -1 : 1, slide } });
  } else if (handles.mode === "rotate" && axis === "E") {
    const parent = standIn.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
    handleDrags.set(handles, { ...start, arrow: null, ring: { axis: eye.clone().applyQuaternion(parent.invert()), own: false, way: 1, slide: null } });
  }
}

/** Changes the stretch or the turn for the place where the mouse is now. three.js would do it in another way. */
export function followPointer(handles: TransformControls, standIn: THREE.Object3D): void {
  const drag = handleDrags.get(handles);
  const axis = handles.axis;
  if (drag === undefined || axis === null) {
    return;
  }
  windowState.pointerFollowed = true;
  if (drag.ring === null) {
    const factor = stretchFactor(drag.pointer, pointerNow, drag.arrow);
    const axes = axesOf(axis);
    standIn.scale.set(
      axes.x === 1 ? stretched(drag.scale.x, factor) : drag.scale.x,
      axes.y === 1 ? stretched(drag.scale.y, factor) : drag.scale.y,
      axes.z === 1 ? stretched(drag.scale.z, factor) : drag.scale.z,
    );
  } else {
    drag.turn = turnFurther(drag.turn, pointerNow);
    const slide = drag.ring.slide;
    const angle = slide === null ? drag.ring.way * drag.turn.total : turnAlong(drag.pointer, pointerNow, slide.tangent, slide.radius);
    const turn = new THREE.Quaternion().setFromAxisAngle(drag.ring.axis, angle);
    if (drag.ring.own) {
      standIn.quaternion.copy(drag.quaternion).multiply(turn);
    } else {
      standIn.quaternion.copy(turn).multiply(drag.quaternion);
    }
    standIn.quaternion.normalize();
  }
  standIn.updateMatrixWorld();
}

export const elementHandles = new TransformControls(camera, renderer.domElement);

/** Less than this is an error of the calculations: in degrees, and in metres. */
const BARELY_TURNED = 1e-3;
const BARELY_MOVED = 1e-4;

/** Takes the value of the handles for one field. An axis that barely moved keeps the value that it had in the map. */
function moveElement(object: SceneObject, field: keyof Placement): void {
  const opened = openedPlacements.get(object.id) ?? placementOf(object);
  openedPlacements.set(object.id, opened);
  const vector: Vector3 =
    field === "position"
      ? handleStandIn.position.toArray()
      : field === "scale"
        ? handleStandIn.scale.toArray()
        : [handleStandIn.rotation.x / DEGREES, handleStandIn.rotation.y / DEGREES, handleStandIn.rotation.z / DEGREES];
  const tolerance = field === "rotation" ? BARELY_TURNED : BARELY_MOVED;
  const value = mapVector(vector, (axis, index) => (Math.abs(axis - opened[field][index]) < tolerance ? opened[field][index] : axis));
  const moved = { ...placementOf(object), [field]: value };
  Object.assign(object, moved);
  movedPlacements.set(object.id, moved);
  const drawing = placedDrawings.get(object);
  if (drawing !== undefined) {
    placeCopy(drawing, object);
  }
  placeInstancesOf(object);
  placeShapeGround(object);
  resizeMarkers();
  updateLabels();
  updateSaveButton();
}

/** Runs once, when the window opens. */
export function setUpMoveHandles(): void {
  mapRoot.add(handleStandIn);
  for (const type of ["pointerdown", "pointermove"] as const) {
    window.addEventListener(type, (event) => {
      pointerNow.x = event.clientX;
      pointerNow.y = event.clientY;
      windowState.pointerFollowed = false;
    }, { capture: true });
  }
  elementHandles.addEventListener("dragging-changed", (event) => {
    controls.enabled = event.value !== true;
    startHandleDrag(elementHandles, handleStandIn, event.value === true);
    if (event.value !== true && mapState.selected !== null) {
      // The Properties show the new values at the end of the drag.
      showDetails(mapState.selected);
    }
  });
  elementHandles.addEventListener("objectChange", () => {
    followPointer(elementHandles, handleStandIn);
    if (mapState.selected !== null && windowState.currentTool !== "select") {
      moveElement(mapState.selected, TOOL_FIELDS[windowState.currentTool]);
    }
  });
  mapRoot.add(elementHandles.getHelper());
}
