/**
 * What a camera of the mod shows. It has two uses: the picture in the Properties, and "See through it", which puts the
 * view where the camera is.
 * The view itself draws the picture, in a corner of its canvas, and the picture is copied at once. So it has the
 * colours of the view, and the graphics card has no second copy of the map.
 */

import * as THREE from "three";
import { DEGREES } from "../../../core/geometry/angles.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { CameraAim } from "../../viewer/blocks/cameras/cameraAngles.ts";
import { aimThreeCamera, CAMERA_ASPECT, CAMERA_FOVY } from "./cameraDrawing.ts";
import { FARTHEST_DRAWN, NEAREST_DRAWN } from "./drawnDistances.ts";

/** The width of the picture, in pixels of the screen. Its height comes from the format of the game, 16:9. */
const PICTURE_WIDTH = 480;
/**
 * The picture is drawn again when something changes, but not more often than this. It is also drawn again from time to
 * time, because a model can be loaded in the meantime.
 */
const PICTURE_MILLISECONDS = 120;
const PICTURE_REFRESH_MILLISECONDS = 1000;

interface CameraPictureParts {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  /** The drawings of the editor, which the game would not show. They are hidden while the picture is drawn. */
  readonly editorOnly: () => readonly THREE.Object3D[];
}

export class CameraPicture {
  readonly canvas = makeElement("canvas");
  readonly #parts: CameraPictureParts;
  readonly #shot = new THREE.PerspectiveCamera(CAMERA_FOVY, CAMERA_ASPECT, NEAREST_DRAWN, FARTHEST_DRAWN);
  #aim: CameraAim | null = null;
  #changed = false;
  #drawnAt = 0;

  constructor(parts: CameraPictureParts) {
    this.#parts = parts;
    this.canvas.className = "camera-picture";
    this.canvas.width = PICTURE_WIDTH;
    this.canvas.height = Math.round(PICTURE_WIDTH / CAMERA_ASPECT);
  }

  /** Shows what a camera sees. Null: no camera is selected. */
  show(aim: CameraAim | null): void {
    this.#aim = aim;
    this.#changed = true;
  }

  /**
   * Draws the picture again, if it is on the page and may have changed. It must be called just before the view is
   * drawn.
   */
  draw(now: number): void {
    const since = now - this.#drawnAt;
    if (this.#aim === null ||
      !this.canvas.isConnected ||
      this.canvas.offsetParent === null ||
      since < (this.#changed ? PICTURE_MILLISECONDS : PICTURE_REFRESH_MILLISECONDS)) {
      return;
    }
    aimThreeCamera(this.#shot, this.#aim.camera, this.#aim.lookAt);
    if (drawShot(this.#parts, this.#shot, this.canvas)) {
      this.#changed = false;
      this.#drawnAt = now;
    }
  }
}

/**
 * Draws in `canvas` what `shot` sees. The answer is false when the view has no room for it.
 * ⚠️ The picture is drawn in a corner of the view, then copied. So the view must be drawn again just after.
 */
function drawShot({ renderer, scene, editorOnly }: CameraPictureParts, shot: THREE.PerspectiveCamera, canvas: HTMLCanvasElement): boolean {
  const pen = canvas.getContext("2d");
  const whole = renderer.getSize(new THREE.Vector2());
  const ratio = renderer.getPixelRatio();
  const width = Math.min(canvas.width / ratio, whole.x, whole.y * CAMERA_ASPECT);
  const height = width / CAMERA_ASPECT;
  if (pen === null || width < 1) {
    return false;
  }
  renderer.setViewport(0, 0, width, height);
  try {
    drawnWithout(editorOnly(), () => renderer.render(scene, shot));
    // The picture is drawn in the bottom left corner of the canvas.
    const source = renderer.domElement;
    pen.drawImage(
      source,
      0,
      source.height - Math.round(height * ratio),
      Math.round(width * ratio),
      Math.round(height * ratio),
      0,
      0,
      canvas.width,
      canvas.height,
    );
  } finally {
    renderer.setViewport(0, 0, whole.x, whole.y);
  }
  return true;
}

/** The pictures that the AI asks for: their width in pixels, and their quality from 0 to 1. */
const LOOK_WIDTH = 960;
const LOOK_QUALITY = 0.9;

/** A picture of what a camera sees, as the address of an image. Null when the view has no room to draw it. */
export function pictureFrom(parts: CameraPictureParts, aim: CameraAim): string | null {
  const canvas = makeElement("canvas");
  canvas.width = LOOK_WIDTH;
  canvas.height = Math.round(LOOK_WIDTH / CAMERA_ASPECT);
  const shot = new THREE.PerspectiveCamera(CAMERA_FOVY, CAMERA_ASPECT, NEAREST_DRAWN, FARTHEST_DRAWN);
  aimThreeCamera(shot, aim.camera, aim.lookAt);
  return drawShot(parts, shot, canvas) ? canvas.toDataURL("image/webp", LOOK_QUALITY) : null;
}

/** Hides `nodes` while `draw` runs. The ones that were visible are then shown again. */
export function drawnWithout(nodes: readonly THREE.Object3D[], draw: () => void): void {
  const hidden = nodes.filter((node) => node.visible);
  hidden.forEach((node) => (node.visible = false));
  try {
    draw();
  } finally {
    hidden.forEach((node) => (node.visible = true));
  }
}

/**
 * The frame of the game, 16:9, as large as it can be in `free`. The angle of view, in degrees, makes a view of
 * `viewHeight` pixels show in this frame what the camera of the game shows.
 */
export function frameInView(
  viewHeight: number,
  free: { readonly width: number; readonly height: number },
): { readonly fovy: number; readonly width: number; readonly height: number } {
  const frameHeight = Math.max(1, Math.min(free.height, free.width / CAMERA_ASPECT));
  const half = Math.tan((CAMERA_FOVY / 2) * DEGREES) * (Math.max(1, viewHeight) / frameHeight);
  return { fovy: (2 * Math.atan(half)) / DEGREES, width: frameHeight * CAMERA_ASPECT, height: frameHeight };
}
