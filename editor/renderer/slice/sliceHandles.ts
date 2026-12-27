/**
 * The handles of the slice.
 *
 * With the selection tool, the slice has an arrow that pushes it and rings that turn it, both at once. With one of the
 * other tools, it has the handles of this tool instead.
 */

import type * as THREE from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

export type SliceHandle = "translate" | "rotate" | "scale";

/** The arrow is longer than the rings, so that its end stands out of them. */
const ARROW_SIZE = 1.35;

export interface SliceHost {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  readonly orbit: OrbitControls;
}

export class SliceHandles {
  readonly #tool: TransformControls;
  readonly #arrow: TransformControls;
  readonly #rings: TransformControls;
  /** Null for the selection tool. */
  #toolMode: SliceHandle | null = null;
  readonly #slice: THREE.Object3D;
  #isSelected = false;

  constructor(host: SliceHost, slice: THREE.Object3D, moved: () => void) {
    this.#slice = slice;
    this.#tool = makeHandles(host, moved);
    this.#arrow = makeHandles(host, moved);
    this.#arrow.setMode("translate");
    this.#arrow.showX = false;
    this.#arrow.showY = false;
    this.#arrow.setSize(ARROW_SIZE);
    this.#rings = makeHandles(host, moved);
    this.#rings.setMode("rotate");
    this.#letArrowWin(host.canvas);
  }

  /** Whether the slice has its arrow and its rings now. */
  get hasOwnHandles(): boolean {
    return this.#isSelected && this.#toolMode === null;
  }

  /** Whether the mouse is on a handle. */
  get isUsed(): boolean {
    return this.#isSelected && [this.#tool, this.#arrow, this.#rings].some(({ dragging, axis }) => dragging || axis !== null);
  }

  setSelected(isSelected: boolean): void {
    this.#isSelected = isSelected;
    this.#attach();
  }

  setTool(mode: SliceHandle | null): void {
    this.#toolMode = mode;
    if (mode !== null) {
      this.#tool.setMode(mode);
      // The slice has a width and a height, but no thickness to stretch.
      this.#tool.showZ = mode !== "scale";
    }
    this.#attach();
  }

  #attach(): void {
    const isOwn = this.hasOwnHandles;
    this.#show(this.#tool, this.#isSelected && !isOwn);
    this.#show(this.#arrow, isOwn);
    this.#show(this.#rings, isOwn);
  }

  #show(handles: TransformControls, isShown: boolean): void {
    if (isShown) {
      handles.attach(this.#slice);
    } else {
      handles.detach();
    }
  }

  /** Near the middle, the mouse is on the arrow and on the rings at once. The arrow is the one that moves then. */
  #letArrowWin(canvas: HTMLCanvasElement): void {
    const beforeRings = { capture: true };
    canvas.addEventListener(
      "pointerdown",
      () => {
        this.#rings.enabled = this.#arrow.axis === null;
      },
      beforeRings,
    );
    canvas.addEventListener("pointerup", () => {
      this.#rings.enabled = true;
    });
  }
}

function makeHandles({ scene, camera, canvas, orbit }: SliceHost, moved: () => void): TransformControls {
  const handles = new TransformControls(camera, canvas);
  handles.setSpace("local");
  handles.addEventListener("dragging-changed", ({ value }) => {
    orbit.enabled = value !== true;
  });
  handles.addEventListener("objectChange", moved);
  scene.add(handles.getHelper());
  return handles;
}
