/**
 * The picture of a card of the catalogue: an element drawn alone, on a clear background, from several sides.
 *
 * The views are side by side in one image. The catalogue shows the first one, and turns through them while the mouse is
 * over the card.
 *
 * The renderer of the 3D view draws them, so that the models and the textures that are already on the graphics card are
 * used again.
 */

import * as THREE from "three";
import { DEGREES } from "../../../core/geometry/angles.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { AssetPicture } from "../../viewer/catalogue/capturedAsset.ts";
import { ditherOf } from "../scene/dither.ts";
import { THEME_3D } from "../theme.ts";

/** One drawing of the element, and where it stands in the world. */
export interface PicturePart {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly matrix: THREE.Matrix4;
  readonly lines: boolean;
}

/** How many views turn around the element. */
const PICTURE_FRAMES = 8;
/** The width and the height of a view, in pixels. */
export const PICTURE_SIZE = 128;
/** The views are drawn twice as large, then reduced, so that the edges are smooth. */
const DRAWN_SIZE = PICTURE_SIZE * 2;
const IMAGE_QUALITY = 0.85;

const FIELD_OF_VIEW = 30;
/** How far down the camera looks. */
const ELEVATION = 22 * DEGREES;
/** The first view is from the front left. */
const FIRST_TURN = 35 * DEGREES;
/** How much of the view the element can fill. */
const FILLED_SHARE = 0.92;
const LIGHT_STRENGTH = 1.9;
/** The sun is behind the camera, at its upper left, so that every side is lit. */
const SUN_PLACE = new THREE.Vector3(-0.6, 1, 0.8);

const FRAMES: readonly number[] = Array.from({ length: PICTURE_FRAMES }, (_, frame) => frame);

/** Gives null when there is nothing to draw. */
export function turnaroundPicture(renderer: THREE.WebGLRenderer, parts: readonly PicturePart[]): AssetPicture | null {
  const scene = new THREE.Scene();
  const drawings = parts.map(drawingOf);
  scene.add(...drawings, new THREE.HemisphereLight(THEME_3D.skyLight, THEME_3D.groundLight, LIGHT_STRENGTH));
  scene.updateMatrixWorld(true);
  const box = drawings.reduce((all, drawing) => all.expandByObject(drawing), new THREE.Box3());
  if (box.isEmpty()) {
    return null;
  }
  const camera = new TurningCamera(box);
  scene.add(camera.object);
  const strip = new PictureStrip();
  const restore = prepareRenderer(renderer, parts);
  const target = new THREE.WebGLRenderTarget(DRAWN_SIZE, DRAWN_SIZE, { type: THREE.FloatType, samples: 4 });
  const pixels = new Float32Array(DRAWN_SIZE * DRAWN_SIZE * 4);
  try {
    for (const frame of FRAMES) {
      camera.turnTo(frame);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera.object);
      renderer.readRenderTargetPixels(target, 0, 0, DRAWN_SIZE, DRAWN_SIZE, pixels);
      strip.add(frame, pixels);
    }
  } finally {
    restore();
    target.dispose();
  }
  return { image: strip.toImage(), frames: PICTURE_FRAMES };
}

function drawingOf({ geometry, material, matrix, lines }: PicturePart): THREE.Object3D {
  const drawing = lines ? new THREE.LineSegments(geometry, material) : new THREE.Mesh(geometry, material);
  drawing.matrixAutoUpdate = false;
  drawing.matrix.copy(matrix);
  drawing.frustumCulled = false;
  return drawing;
}

/** Prepares the renderer of the 3D view for a picture. The function given back puts everything back as it was. */
function prepareRenderer(renderer: THREE.WebGLRenderer, parts: readonly PicturePart[]): () => void {
  const target = renderer.getRenderTarget();
  const color = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  const { localClippingEnabled, clippingPlanes } = renderer;
  // The view makes the elements of the other modes half transparent. The picture shows them solid.
  const dithers = [...new Set(parts.flatMap(({ material }) => material).flatMap((material) => ditherOf(material) ?? []))];
  const opacities = dithers.map(({ value }) => value);
  dithers.forEach((dither) => (dither.value = 1));
  // The slice of the view must not cut the picture.
  renderer.localClippingEnabled = false;
  renderer.clippingPlanes = [];
  renderer.setClearColor(0x000000, 0);
  return () => {
    renderer.setRenderTarget(target);
    renderer.setClearColor(color, alpha);
    renderer.localClippingEnabled = localClippingEnabled;
    renderer.clippingPlanes = clippingPlanes;
    dithers.forEach((dither, index) => (dither.value = opacities[index] ?? 1));
  };
}

/** The camera that turns around the element. It stays at the same distance, so that the element keeps its size. */
class TurningCamera {
  readonly object = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1);
  readonly #middle: THREE.Vector3;
  readonly #distance: number;

  constructor(box: THREE.Box3) {
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(sphere.radius, 0.01);
    this.#middle = sphere.center;
    this.#distance = Math.max(radius * 0.1, ...FRAMES.map((frame) => distanceToFit(box, sphere.center, sideOf(frame))));
    this.object.near = Math.max(0.001, this.#distance - radius * 1.2);
    this.object.far = this.#distance + radius * 1.2;
    this.object.updateProjectionMatrix();
    const sun = new THREE.DirectionalLight(THEME_3D.sun, LIGHT_STRENGTH);
    sun.position.copy(SUN_PLACE);
    sun.target.position.set(0, 0, -1);
    this.object.add(sun, sun.target);
  }

  turnTo(frame: number): void {
    this.object.position.copy(this.#middle).addScaledVector(sideOf(frame), this.#distance);
    this.object.lookAt(this.#middle);
    this.object.updateMatrixWorld(true);
  }
}

/** Where the camera is in this view, seen from the element. */
function sideOf(frame: number): THREE.Vector3 {
  const turn = FIRST_TURN + (frame / PICTURE_FRAMES) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(ELEVATION) * Math.sin(turn), Math.sin(ELEVATION), Math.cos(ELEVATION) * Math.cos(turn));
}

/** The shortest distance from which the view holds the whole box. */
function distanceToFit({ min, max }: THREE.Box3, middle: THREE.Vector3, side: THREE.Vector3): number {
  const right = new THREE.Vector3(0, 1, 0).cross(side).normalize();
  const up = side.clone().cross(right);
  const halfViewByMetre = Math.tan((FIELD_OF_VIEW / 2) * DEGREES) * FILLED_SHARE;
  const corners = [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z).sub(middle))));
  return Math.max(...corners.map((corner) => Math.max(Math.abs(corner.dot(right)), Math.abs(corner.dot(up))) / halfViewByMetre + corner.dot(side)));
}

/** The image that holds all the views, side by side. */
class PictureStrip {
  readonly #view = drawingBoard(DRAWN_SIZE, DRAWN_SIZE);
  readonly #strip = drawingBoard(PICTURE_SIZE * PICTURE_FRAMES, PICTURE_SIZE);
  readonly #image = new ImageData(DRAWN_SIZE, DRAWN_SIZE);

  constructor() {
    this.#strip.imageSmoothingQuality = "high";
  }

  add(frame: number, pixels: Float32Array): void {
    // The graphics card gives the lines from the bottom to the top.
    for (let y = 0; y < DRAWN_SIZE; y++) {
      const from = (DRAWN_SIZE - 1 - y) * DRAWN_SIZE * 4;
      const line = pixels.subarray(from, from + DRAWN_SIZE * 4);
      this.#image.data.set(screenColors(line), y * DRAWN_SIZE * 4);
    }
    this.#view.putImageData(this.#image, 0, 0);
    this.#strip.drawImage(this.#view.canvas, frame * PICTURE_SIZE, 0, PICTURE_SIZE, PICTURE_SIZE);
  }

  toImage(): string {
    return this.#strip.canvas.toDataURL("image/webp", IMAGE_QUALITY);
  }
}

function drawingBoard(width: number, height: number): CanvasRenderingContext2D {
  const canvas = makeElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("This computer cannot draw the pictures of the catalogue.");
  }
  return context;
}

/** The graphics card gives linear colours, multiplied by how much of the pixel is covered. An image needs neither. */
function screenColors(line: Float32Array): Uint8ClampedArray {
  const colors = new Uint8ClampedArray(line.length);
  for (let pixel = 0; pixel < line.length; pixel += 4) {
    const alpha = Math.min(1, Math.max(0, line[pixel + 3] ?? 0));
    for (let channel = 0; channel < 3; channel++) {
      colors[pixel + channel] = alpha === 0 ? 0 : toSrgb((line[pixel + channel] ?? 0) / alpha);
    }
    colors[pixel + 3] = Math.round(alpha * 255);
  }
  return colors;
}

/** The colour as an image keeps it (the standard sRGB curve). */
function toSrgb(linear: number): number {
  const value = linear <= 0.0031308 ? linear * 12.92 : 1.055 * Math.pow(linear, 1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, value)) * 255);
}
