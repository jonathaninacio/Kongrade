/**
 * The grips: small white balls that the user drags to move a point or a face. They are drawn over everything, and keep
 * the same size on the screen.
 */

import * as THREE from "three";
import { aim, raycaster } from "../scene/picking.ts";
import { camera, controls, renderer } from "../scene/scene3d.ts";
import { showModItems } from "../window/actions.ts";

/** Moves what the grip holds to where the mouse points. */
type GripDrag = (event: PointerEvent) => void;

interface Grips {
  readonly balls: readonly THREE.Mesh[];
  readonly areShown: () => boolean;
  /** Called when the user presses the mouse on a grip. Null when it cannot be dragged from there. */
  readonly grab: (ball: THREE.Object3D, event: PointerEvent) => GripDrag | null;
}

/** The size of a grip for each metre between it and the camera: about 9 pixels wide in a view 1000 pixels high. */
const SIZE_BY_DISTANCE = 0.005;
const SMALLEST_SIZE = 0.05;
/** The grips are drawn after everything else. */
const DRAWN_LAST = 10;
const LEFT_BUTTON = 0;

const BALL = new THREE.SphereGeometry(1, 16, 12);
const BALL_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });

/** What the user is dragging with a grip, or null. */
let drag: GripDrag | null = null;

export function isDraggingGrip(): boolean {
  return drag !== null;
}

export function makeGrip(): THREE.Mesh {
  const ball = new THREE.Mesh(BALL, BALL_MATERIAL);
  ball.renderOrder = DRAWN_LAST;
  return ball;
}

/** Keeps a grip the same size on the screen, wherever the camera is. */
export function sizeGrip(ball: THREE.Object3D): void {
  const distance = ball.getWorldPosition(new THREE.Vector3()).distanceTo(camera.position);
  ball.scale.setScalar(Math.max(SMALLEST_SIZE, distance * SIZE_BY_DISTANCE));
}

/** Lets the user drag these grips. */
export function listenToGrips(grips: Grips): void {
  const view = renderer.domElement;
  // This listener runs before the one of the camera, which stays still during the drag.
  view.addEventListener("pointerdown", (event) => grabGrip(grips, event), { capture: true });
  view.addEventListener("pointermove", (event) => showCanGrab(grips, event));
}

/** Runs once, when the window opens. */
export function setUpGrips(): void {
  const view = renderer.domElement;
  view.addEventListener("pointermove", (event) => drag?.(event));
  view.addEventListener("pointerup", letGo);
  view.addEventListener("pointercancel", letGo);
}

function gripUnderMouse({ balls, areShown }: Grips, event: PointerEvent): THREE.Object3D | undefined {
  if (!areShown()) {
    return undefined;
  }
  aim(event);
  return raycaster.intersectObjects([...balls], false)[0]?.object;
}

function grabGrip(grips: Grips, event: PointerEvent): void {
  const ball = event.button === LEFT_BUTTON ? gripUnderMouse(grips, event) : undefined;
  const started = ball === undefined ? null : grips.grab(ball, event);
  if (started !== null) {
    drag = started;
    controls.enabled = false;
    renderer.domElement.setPointerCapture(event.pointerId);
  }
}

function showCanGrab(grips: Grips, event: PointerEvent): void {
  if (drag === null && event.buttons === 0 && grips.areShown()) {
    renderer.domElement.style.cursor = gripUnderMouse(grips, event) === undefined ? "" : "grab";
  }
}

function letGo({ pointerId }: PointerEvent): void {
  if (drag !== null) {
    drag = null;
    controls.enabled = true;
    renderer.domElement.releasePointerCapture(pointerId);
    // The Properties show the new values once the grip is let go.
    showModItems();
  }
}
