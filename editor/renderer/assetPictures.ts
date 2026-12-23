/**
 * The pictures of the catalogue's assets (editor/viewer/assetCatalogue.ts): the drawings of a captured element (its model,
 * its piece, its box…) drawn again alone, on a clear background, from several sides turning around it. The views go
 * side by side in one image; the catalogue shows the first one, and turns through them while the mouse is over the
 * asset.
 *
 * Drawn by the view's own renderer, into an image of its own (so the models and textures already on the graphics card
 * serve again), with the view's look: the view's light sky and sun, its colour encoding (the image is drawn in linear
 * colour, then encoded to sRGB here, as the screen output would be). Neither the slice nor the sublayer shown alone
 * cuts the picture, and what the view dithers (the elements of the other modes) is drawn solid.
 */

import * as THREE from "three";
import type { AssetPicture } from "../viewer/assetCatalogue.ts";
import { THEME_3D } from "./theme.ts";

/** One drawing of the element: a geometry, its material, where it stands in the world. */
export interface PicturePart {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material | THREE.Material[];
  readonly matrix: THREE.Matrix4;
  readonly lines: boolean;
}

/** Views around the element, and the size of each one in the final image (pixels). */
export const PICTURE_FRAMES = 8;
export const PICTURE_SIZE = 128;
/** Each view is drawn at twice the size (and with multisampling), then reduced: smooth edges. */
const DRAWN_SIZE = PICTURE_SIZE * 2;
/** The camera looks down at the element from this height (degrees), starting from the front-left. */
const ELEVATION = 22 * (Math.PI / 180);
const FIRST_TURN = 35 * (Math.PI / 180);
const FIELD_OF_VIEW = 30;

function toSrgb(linear: number): number {
  const value = linear <= 0.0031308 ? linear * 12.92 : 1.055 * Math.pow(linear, 1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, value)) * 255);
}

/** The dither opacities of these drawings (the view keeps each one in its material, see the viewer's `withDither`). */
function dithersOf(parts: readonly PicturePart[]): Set<{ value: number }> {
  const dithers = new Set<{ value: number }>();
  for (const material of parts.flatMap((part) => part.material)) {
    const dither: unknown = material.userData["dither"];
    if (typeof dither === "object" && dither !== null && "value" in dither && typeof dither.value === "number") {
      dithers.add(dither as { value: number });
    }
  }
  return dithers;
}

/** The views of these drawings around them, in one image; null when there is nothing to draw. */
export function turnaroundPicture(renderer: THREE.WebGLRenderer, parts: readonly PicturePart[]): AssetPicture | null {
  if (parts.length === 0) {
    return null;
  }
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(THEME_3D.skyLight, THEME_3D.groundLight, 1.9));
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.01, 10);
  // The sun follows the camera (from its upper left), so that every side is lit.
  const sun = new THREE.DirectionalLight(THEME_3D.sun, 1.9);
  sun.position.set(-0.6, 1, 0.8);
  camera.add(sun, sun.target);
  sun.target.position.set(0, 0, -1);
  scene.add(camera);
  for (const part of parts) {
    const drawing = part.lines ? new THREE.LineSegments(part.geometry, part.material) : new THREE.Mesh(part.geometry, part.material);
    drawing.matrixAutoUpdate = false;
    drawing.matrix.copy(part.matrix);
    drawing.frustumCulled = false;
    scene.add(drawing);
  }
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const child of scene.children) {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      box.expandByObject(child);
    }
  }
  if (box.isEmpty()) {
    return null;
  }
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.01);
  const directionOf = (frame: number): THREE.Vector3 => {
    const turn = FIRST_TURN + (frame / PICTURE_FRAMES) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(ELEVATION) * Math.sin(turn), Math.sin(ELEVATION), Math.cos(ELEVATION) * Math.cos(turn));
  };
  // One distance for all the views (the element does not grow and shrink as it turns), the closest at which the
  // corners of its box stay in every view, with a small margin.
  const tangent = Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180)) * 0.92;
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (corner) =>
      new THREE.Vector3(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z),
  );
  let distance = 0;
  for (let frame = 0; frame < PICTURE_FRAMES; frame++) {
    const back = directionOf(frame);
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
    const up = back.clone().cross(right);
    for (const corner of corners) {
      const offset = corner.clone().sub(sphere.center);
      const across = Math.max(Math.abs(offset.dot(right)), Math.abs(offset.dot(up)));
      distance = Math.max(distance, across / tangent + offset.dot(back));
    }
  }
  distance = Math.max(distance, radius * 0.1);
  camera.near = Math.max(0.001, distance - radius * 1.2);
  camera.far = distance + radius * 1.2;
  camera.updateProjectionMatrix();

  const target = new THREE.WebGLRenderTarget(DRAWN_SIZE, DRAWN_SIZE, { type: THREE.FloatType, samples: 4 });
  const pixels = new Float32Array(DRAWN_SIZE * DRAWN_SIZE * 4);
  const view = document.createElement("canvas");
  view.width = DRAWN_SIZE;
  view.height = DRAWN_SIZE;
  const viewContext = view.getContext("2d");
  const strip = document.createElement("canvas");
  strip.width = PICTURE_SIZE * PICTURE_FRAMES;
  strip.height = PICTURE_SIZE;
  const stripContext = strip.getContext("2d");
  if (viewContext === null || stripContext === null) {
    target.dispose();
    return null;
  }
  stripContext.imageSmoothingQuality = "high";
  const image = viewContext.createImageData(DRAWN_SIZE, DRAWN_SIZE);

  const previous = {
    target: renderer.getRenderTarget(),
    color: renderer.getClearColor(new THREE.Color()),
    alpha: renderer.getClearAlpha(),
    clipping: renderer.localClippingEnabled,
    planes: renderer.clippingPlanes,
    dithers: [...dithersOf(parts)].map((dither) => ({ dither, value: dither.value })),
  };
  previous.dithers.forEach(({ dither }) => (dither.value = 1));
  renderer.localClippingEnabled = false;
  renderer.clippingPlanes = [];
  renderer.setClearColor(0x000000, 0);
  try {
    for (let frame = 0; frame < PICTURE_FRAMES; frame++) {
      camera.position.copy(sphere.center).addScaledVector(directionOf(frame), distance);
      camera.lookAt(sphere.center);
      camera.updateMatrixWorld(true);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, DRAWN_SIZE, DRAWN_SIZE, pixels);
      // The image of the graphics card is upside down; its colours are linear and multiplied by their coverage.
      for (let y = 0; y < DRAWN_SIZE; y++) {
        for (let x = 0; x < DRAWN_SIZE; x++) {
          const from = ((DRAWN_SIZE - 1 - y) * DRAWN_SIZE + x) * 4;
          const to = (y * DRAWN_SIZE + x) * 4;
          const alpha = Math.min(1, Math.max(0, pixels[from + 3] ?? 0));
          const share = alpha > 0 ? 1 / alpha : 0;
          image.data[to] = toSrgb((pixels[from] ?? 0) * share);
          image.data[to + 1] = toSrgb((pixels[from + 1] ?? 0) * share);
          image.data[to + 2] = toSrgb((pixels[from + 2] ?? 0) * share);
          image.data[to + 3] = Math.round(alpha * 255);
        }
      }
      viewContext.putImageData(image, 0, 0);
      stripContext.drawImage(view, frame * PICTURE_SIZE, 0, PICTURE_SIZE, PICTURE_SIZE);
    }
  } finally {
    renderer.setRenderTarget(previous.target);
    renderer.setClearColor(previous.color, previous.alpha);
    renderer.localClippingEnabled = previous.clipping;
    renderer.clippingPlanes = previous.planes;
    previous.dithers.forEach(({ dither, value }) => (dither.value = value));
    target.dispose();
  }
  return { image: strip.toDataURL("image/webp", 0.85), frames: PICTURE_FRAMES };
}
