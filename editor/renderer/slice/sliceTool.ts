/**
 * The slice: a plane that cuts the ground and the objects, so that the user can see inside.
 *
 * What is on the side of its arrow is shown, and the other side is hidden. The plane has no end. The red frame only
 * shows where the plane is, so stretching the frame does not change the cut.
 */

import * as THREE from "three";
import { THEME_3D } from "../theme.ts";
import { SliceFrame, type ViewSize } from "./sliceFrame.ts";
import { type SliceHandle, SliceHandles, type SliceHost } from "./sliceHandles.ts";

/** The size of a new frame, for one metre between the camera and the middle of the view. */
const FRAME_SIZE = 0.8;
/** The camera counts as at least this far, in metres, so that the frame is never too small. */
const NEAREST = 10;
/** Below this, in square metres, the camera is on its point, so it says no direction. */
const NO_DISTANCE = 1e-6;

/** The length of the arrow, for a frame of one metre. */
const ARROW_LENGTH = 0.18;
/** In metres. */
const SHORTEST_ARROW = 2;
/** The size of the head of the arrow, for an arrow of one metre. */
const HEAD_LENGTH = 0.3;
const HEAD_WIDTH = 0.18;

/** What the window does when the user acts on the slice. */
export interface SliceEvents {
  readonly tagClicked: () => void;
  /** The slice moved, turned or was stretched. */
  readonly changed: () => void;
}

/** What the Properties say of the slice. */
export interface SliceFacts {
  readonly position: THREE.Vector3;
  /** The direction of the side that is shown. */
  readonly normal: THREE.Vector3;
  readonly width: number;
  readonly height: number;
}

export class SliceTool {
  /** three.js hides what is behind this plane. */
  readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  readonly #camera: THREE.PerspectiveCamera;
  /** Holds the place, the turn and the size of the slice. It draws nothing. */
  readonly #slice = new THREE.Object3D();
  readonly #frame: SliceFrame;
  readonly #handles: SliceHandles;
  readonly #arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, THEME_3D.slice);
  #isShown = false;
  #isSelected = false;
  /** Whether the slice comes back at the same place the next time. */
  #keepsPlace = false;
  #events: SliceEvents = { tagClicked: () => {}, changed: () => {} };

  /** `makeTag` makes one tag and puts it on the page. */
  constructor(host: SliceHost, makeTag: () => HTMLButtonElement) {
    this.#camera = host.camera;
    this.#frame = new SliceFrame(host.scene, makeTag, () => this.#events.tagClicked());
    this.#handles = new SliceHandles(host, this.#slice, () => this.#moved());
    this.#arrow.visible = false;
    this.#arrow.traverse((part) => {
      part.raycast = () => {};
    });
    host.scene.add(this.#slice, this.#arrow);
  }

  listen(events: SliceEvents): void {
    this.#events = events;
  }

  get isShown(): boolean {
    return this.#isShown;
  }

  get isSelected(): boolean {
    return this.#isSelected;
  }

  /** Whether the mouse is on a handle of the slice. A click there does not select anything. */
  get isHandling(): boolean {
    return this.#handles.isUsed;
  }

  /**
   * Shows or hides the slice. A slice that is shown comes to `target`, the middle of the view, and cuts what is in
   * front of it. When it was hidden with `keepPlace`, it comes back where it was.
   */
  setShown(isShown: boolean, target: THREE.Vector3, keepPlace = false): void {
    this.#isShown = isShown;
    if (isShown && !this.#keepsPlace) {
      this.#placeAt(target);
    }
    this.#keepsPlace = !isShown && keepPlace;
    this.#frame.setShown(isShown);
    this.setSelected(this.#isSelected);
    this.#update();
  }

  /** Only a slice that is shown can be selected. */
  setSelected(isSelected: boolean): void {
    this.#isSelected = isSelected && this.#isShown;
    this.#frame.setSelected(this.#isSelected);
    this.#handles.setSelected(this.#isSelected);
    this.#showArrow();
  }

  /** Gives the slice the handles of a tool. Null for the selection tool. */
  setHandle(mode: SliceHandle | null): void {
    this.#handles.setTool(mode);
    this.#showArrow();
  }

  /** Whether the slice hides this point. */
  hides(point: THREE.Vector3): boolean {
    return this.#isShown && this.plane.distanceToPoint(point) < 0;
  }

  describe(): SliceFacts {
    const { position, scale } = this.#slice;
    return { position: position.clone(), normal: this.plane.normal.clone(), width: scale.x, height: scale.y };
  }

  /** Puts the frame and its tags where the camera sees them now. It is called before each picture. */
  placeFrame(view: ViewSize): void {
    if (this.#isShown) {
      this.#frame.place(this.#slice, this.#camera, view);
    }
  }

  /** Turned to the camera, the slice hides what is between them. */
  #placeAt(target: THREE.Vector3): void {
    const away = target.clone().sub(this.#camera.position);
    const size = Math.max(NEAREST, away.length()) * FRAME_SIZE;
    if (away.lengthSq() < NO_DISTANCE) {
      this.#camera.getWorldDirection(away);
    }
    this.#slice.position.copy(target);
    this.#slice.lookAt(target.clone().add(away));
    this.#slice.scale.set(size, size, 1);
  }

  #moved(): void {
    // The thickness of a plane means nothing.
    this.#slice.scale.z = 1;
    this.#update();
    this.#events.changed();
  }

  /** The handles of the slice have an arrow at the same place, so the one that shows the side is hidden then. */
  #showArrow(): void {
    this.#arrow.visible = this.#isShown && !this.#handles.hasOwnHandles;
  }

  #update(): void {
    const { position, quaternion, scale } = this.#slice;
    this.#slice.updateMatrixWorld(true);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize();
    this.plane.setFromNormalAndCoplanarPoint(normal, position);
    const length = Math.max(SHORTEST_ARROW, Math.min(scale.x, scale.y) * ARROW_LENGTH);
    this.#arrow.position.copy(position);
    this.#arrow.setDirection(normal);
    this.#arrow.setLength(length, length * HEAD_LENGTH, length * HEAD_WIDTH);
  }
}
