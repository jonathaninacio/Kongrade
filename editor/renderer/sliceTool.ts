/**
 * The slice: a bright red frame that cuts the terrain pieces and the objects, to see inside them. What is on the side
 * its arrow points to is shown; what is on the other side is hidden (the cut faces show hatched, see viewer.ts). Its
 * middle is clear (only its thick frame is drawn), it has a tag at each corner, and handles to move it, turn it and
 * stretch it once it is selected; stretching only makes the frame bigger: the cut itself is an infinite plane.
 */

import { THEME_3D } from "./theme.ts";
import * as THREE from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

export type SliceHandle = "translate" | "rotate" | "scale";

const SLICE_RED = THEME_3D.slice;
/** The frame's width on screen, in pixels (ordinary lines are 1 pixel). */
const FRAME_WIDTH = 4;
/** The corners of the frame, in its own frame (a 1 × 1 square, stretched by the group's scale). */
const CORNERS: readonly THREE.Vector3[] = [
  new THREE.Vector3(-0.5, 0.5, 0),
  new THREE.Vector3(0.5, 0.5, 0),
  new THREE.Vector3(0.5, -0.5, 0),
  new THREE.Vector3(-0.5, -0.5, 0),
];

export interface SliceToolHost {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  readonly orbit: OrbitControls;
  /** A click on the slice's tag. */
  onTagClick(): void;
  /** The slice moved, turned or was stretched. */
  onChange(): void;
}

export class SliceTool {
  /** The cut, in world space: the side its normal points to is kept (three.js clips the negative side). */
  readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  /** The tags (small red labels with the slice icon), one at each corner, placed by `updateTag`. */
  readonly tags: readonly HTMLButtonElement[];
  /** The four sides of the frame: thin red bars, kept FRAME_WIDTH pixels thick on screen (see `updateTag`). */
  private readonly sides: readonly THREE.Mesh[];
  private readonly group = new THREE.Group();
  private readonly arrow: THREE.ArrowHelper;
  /** The handles of the tools on the left (move, turn, stretch), one tool at a time. */
  private readonly handles: TransformControls;
  /** Its own handles, both at once while it is selected with the selection tool: push along its normal, and turn. */
  private readonly push: TransformControls;
  private readonly turn: TransformControls;
  /** Which handles are used: its own (null), or a tool's. */
  private handle: SliceHandle | null = null;
  private shown = false;
  /** Hidden with "Hide": the next time it is shown, it comes back where it was. */
  private keepPlace = false;
  private selected = false;
  private readonly host: SliceToolHost;

  /** `makeTag` gives a new tag button (it is put in the page by the caller); four are made, one per corner. */
  constructor(host: SliceToolHost, makeTag: () => HTMLButtonElement) {
    this.host = host;
    // Only the frame: the middle stays clear, so that the cut is easy to see. Its sides are outside the group (its
    // stretch would stretch their thickness too).
    const barGeometry = new THREE.CylinderGeometry(1, 1, 1, 8);
    const barMaterial = new THREE.MeshBasicMaterial({ color: SLICE_RED });
    this.sides = CORNERS.map(() => {
      const bar = new THREE.Mesh(barGeometry, barMaterial);
      bar.raycast = () => {};
      bar.visible = false;
      return bar;
    });
    host.scene.add(...this.sides);
    this.group.visible = false;
    // The arrow says which side is kept; it is outside the group, so that stretching the plane does not stretch it.
    this.arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, SLICE_RED);
    this.arrow.visible = false;
    this.arrow.traverse((part) => {
      part.raycast = () => {};
    });
    const makeHandles = (): TransformControls => {
      const handles = new TransformControls(host.camera, host.canvas);
      handles.setSpace("local");
      handles.addEventListener("dragging-changed", (event) => {
        host.orbit.enabled = event.value !== true;
      });
      handles.addEventListener("objectChange", () => {
        // Only the width and height of the plane can be stretched: its thickness means nothing.
        this.group.scale.z = 1;
        this.update();
        host.onChange();
      });
      host.scene.add(handles.getHelper());
      return handles;
    };
    this.handles = makeHandles();
    // Push: only the arrow along the normal (the X and Y arrows and the planes are hidden), a little longer than the
    // turning rings so that its tip stands out of them.
    this.push = makeHandles();
    this.push.setMode("translate");
    this.push.showX = false;
    this.push.showY = false;
    this.push.setSize(1.35);
    this.turn = makeHandles();
    this.turn.setMode("rotate");
    // Where both could be grabbed (near the middle), the arrow wins: the rings wait while the mouse is on the arrow.
    host.canvas.addEventListener(
      "pointerdown",
      () => {
        this.turn.enabled = this.push.axis === null;
      },
      { capture: true },
    );
    host.canvas.addEventListener("pointerup", () => {
      this.turn.enabled = true;
    });
    host.scene.add(this.group, this.arrow);
    this.tags = CORNERS.map(() => {
      const tag = makeTag();
      tag.addEventListener("click", () => host.onTagClick());
      tag.hidden = true;
      return tag;
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  get isSelected(): boolean {
    return this.selected;
  }

  /** Whether the mouse is on one of the handles (a click there is not a click on the scene). */
  get isHandling(): boolean {
    return this.selected && [this.handles, this.push, this.turn].some((handles) => handles.dragging || handles.axis !== null);
  }

  /**
   * Shows or hides the slice. Each time it is shown, it comes to the middle of the view, facing the camera, its kept
   * side away from it (what is right in front is cut open); unless it was hidden with `keepPlace`: then it comes back
   * where it was.
   */
  setShown(shown: boolean, target: THREE.Vector3, keepPlace = false): void {
    this.shown = shown;
    if (shown && !this.keepPlace) {
      this.placeAt(target);
    }
    this.keepPlace = !shown && keepPlace;
    this.group.visible = shown;
    for (const tag of this.tags) {
      tag.hidden = !shown;
    }
    if (!shown) {
      this.setSelected(false);
    }
    this.attachHandles();
    this.update();
  }

  setSelected(selected: boolean): void {
    this.selected = selected && this.shown;
    for (const tag of this.tags) {
      tag.classList.toggle("selected", this.selected);
    }
    this.attachHandles();
  }

  /** The handles to use while selected: its own (null: push and turn at once), or a tool's. */
  setHandle(handle: SliceHandle | null): void {
    this.handle = handle;
    if (handle !== null) {
      this.handles.setMode(handle);
      // Stretching: only the width and the height.
      this.handles.showZ = handle !== "scale";
    }
    this.attachHandles();
  }

  private attachHandles(): void {
    const own = this.selected && this.handle === null;
    for (const [handles, used] of [
      [this.handles, this.selected && this.handle !== null],
      [this.push, own],
      [this.turn, own],
    ] as const) {
      if (used) {
        handles.attach(this.group);
      } else {
        handles.detach();
      }
    }
    // Its own arrow (the kept side) would hide the push arrow: it shows only while the slice is not selected.
    this.arrow.visible = this.shown && !own;
  }

  /** Whether a point is on the hidden side (only while the slice is shown). */
  hides(point: THREE.Vector3): boolean {
    return this.shown && this.plane.distanceToPoint(point) < 0;
  }

  /** Its position, the direction of the kept side, and its size: for the Properties tab. */
  describe(): { position: THREE.Vector3; normal: THREE.Vector3; width: number; height: number } {
    return {
      position: this.group.position.clone(),
      normal: this.plane.normal.clone(),
      width: this.group.scale.x,
      height: this.group.scale.y,
    };
  }

  /**
   * Puts the sides of the frame between its corners, FRAME_WIDTH pixels thick on screen, and the tags at the corners
   * (a corner out of view hides its tag).
   */
  updateTag(width: number, height: number): void {
    for (const side of this.sides) {
      side.visible = this.shown;
    }
    if (!this.shown) {
      return;
    }
    this.group.updateMatrixWorld();
    const camera = this.host.camera;
    const worldPerPixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height);
    const corners = CORNERS.map((corner) => corner.clone().applyMatrix4(this.group.matrixWorld));
    const up = new THREE.Vector3(0, 1, 0);
    this.sides.forEach((side, index) => {
      const start = corners[index];
      const end = corners[(index + 1) % corners.length];
      if (start === undefined || end === undefined) {
        return;
      }
      const along = end.clone().sub(start);
      const nearest = Math.min(start.distanceTo(camera.position), end.distanceTo(camera.position));
      const radius = (nearest * worldPerPixel * FRAME_WIDTH) / 2;
      side.position.copy(start).add(end).multiplyScalar(0.5);
      side.quaternion.setFromUnitVectors(up, along.clone().normalize());
      side.scale.set(radius, along.length(), radius);
    });
    CORNERS.forEach((corner, index) => {
      const tag = this.tags[index];
      if (tag === undefined) {
        return;
      }
      const projected = (corners[index] ?? corner).clone().project(camera);
      const visible = projected.z < 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
      tag.style.visibility = visible ? "" : "hidden";
      tag.style.left = `${((projected.x + 1) / 2) * width}px`;
      tag.style.top = `${((1 - projected.y) / 2) * height}px`;
    });
  }

  private placeAt(target: THREE.Vector3): void {
    const away = target.clone().sub(this.host.camera.position);
    const distance = Math.max(10, away.length());
    if (away.lengthSq() < 1e-6) {
      this.host.camera.getWorldDirection(away);
    }
    this.group.position.copy(target);
    // Facing the camera, its kept side away from it: what is between the camera and the plane is hidden.
    this.group.lookAt(target.clone().add(away));
    const size = distance * 0.8;
    this.group.scale.set(size, size, 1);
  }

  private update(): void {
    this.group.updateMatrixWorld(true);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(this.group.quaternion).normalize();
    this.plane.setFromNormalAndCoplanarPoint(normal, this.group.position);
    this.arrow.position.copy(this.group.position);
    this.arrow.setDirection(normal);
    const length = Math.max(2, Math.min(this.group.scale.x, this.group.scale.y) * 0.18);
    this.arrow.setLength(length, length * 0.3, length * 0.18);
  }
}
