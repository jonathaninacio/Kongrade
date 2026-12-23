/**
 * What a camera of the mod shows (DESIGN.md "Camera"): the picture in its Properties, and "See through it", the 3D view
 * put where the camera is, the game's frame drawn over it.
 *
 * The picture is drawn by the view's own renderer in a corner of its canvas, copied at once, then the view is drawn over
 * it in the same frame: the same colours as the view, and no second copy of the map in the graphics card.
 */

import * as THREE from "three";
import type { CameraAim } from "../viewer/cameraBlock.ts";
import { aimThreeCamera, CAMERA_ASPECT, CAMERA_FOVY } from "./cameraDrawing.ts";

/** The picture's width, in pixels of the screen (its height follows the game's 16:9). */
const PICTURE_WIDTH = 480;
/** The picture follows what changes at most this often, and is made again now and then (something loaded meanwhile). */
const PICTURE_MILLISECONDS = 120;
const PICTURE_REFRESH_MILLISECONDS = 1000;

interface CameraPictureParts {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  /** What the game would not show (the editor's own drawings), hidden while the picture is drawn. */
  readonly editorOnly: () => readonly THREE.Object3D[];
}

export class CameraPicture {
  readonly canvas = document.createElement("canvas");
  private readonly parts: CameraPictureParts;
  private readonly shot = new THREE.PerspectiveCamera(CAMERA_FOVY, CAMERA_ASPECT, 0.5, 30000);
  private aim: CameraAim | null = null;
  private changed = false;
  private drawnAt = 0;

  constructor(parts: CameraPictureParts) {
    this.parts = parts;
    this.canvas.className = "camera-picture";
    this.canvas.width = PICTURE_WIDTH;
    this.canvas.height = Math.round(PICTURE_WIDTH / CAMERA_ASPECT);
  }

  /** Shows what a camera standing and looking as `aim` says sees (null: no camera chosen). */
  show(aim: CameraAim | null): void {
    this.aim = aim;
    this.changed = true;
  }

  /** Draws the picture again if it is on the page and may have changed; to call just before the view is drawn. */
  draw(now: number): void {
    const since = now - this.drawnAt;
    if (this.aim === null || !this.canvas.isConnected || this.canvas.offsetParent === null || since < (this.changed ? PICTURE_MILLISECONDS : PICTURE_REFRESH_MILLISECONDS)) {
      return;
    }
    aimThreeCamera(this.shot, this.aim.camera, this.aim.lookAt);
    if (drawShot(this.parts, this.shot, this.canvas)) {
      this.changed = false;
      this.drawnAt = now;
    }
  }
}

/**
 * Fills `canvas` (16:9) with what `shot` sees, drawn in the corner of the view's own canvas: the view is to be drawn
 * again just after. False when there is no room to draw.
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
    // The corner drawn is the canvas's bottom left one.
    const source = renderer.domElement;
    pen.drawImage(source, 0, source.height - Math.round(height * ratio), Math.round(width * ratio), Math.round(height * ratio), 0, 0, canvas.width, canvas.height);
  } finally {
    renderer.setViewport(0, 0, whole.x, whole.y);
  }
  return true;
}

/** The width of a picture the AI asks for (look_at), in pixels: enough to judge a place by. */
const LOOK_WIDTH = 960;

/** One picture of what a camera standing and looking as `aim` says sees, as an image's address (null: no room to draw). */
export function pictureFrom(parts: CameraPictureParts, aim: CameraAim): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = LOOK_WIDTH;
  canvas.height = Math.round(LOOK_WIDTH / CAMERA_ASPECT);
  const shot = new THREE.PerspectiveCamera(CAMERA_FOVY, CAMERA_ASPECT, 0.5, 30000);
  aimThreeCamera(shot, aim.camera, aim.lookAt);
  return drawShot(parts, shot, canvas) ? canvas.toDataURL("image/webp", 0.9) : null;
}

/** Runs `draw` with `nodes` hidden, then shows again those that were shown. */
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
 * The game's 16:9 frame as large as fits in `free` (pixels), and the angle of view (top to bottom, degrees) a view
 * `viewHeight` pixels high needs to show in that frame what the game's camera shows.
 */
export function frameInView(viewHeight: number, free: { readonly width: number; readonly height: number }): { readonly fovy: number; readonly width: number; readonly height: number } {
  const frameHeight = Math.max(1, Math.min(free.height, free.width / CAMERA_ASPECT));
  const half = Math.tan(((CAMERA_FOVY / 2) * Math.PI) / 180) * (Math.max(1, viewHeight) / frameHeight);
  return { fovy: (2 * Math.atan(half) * 180) / Math.PI, width: frameHeight * CAMERA_ASPECT, height: frameHeight };
}
