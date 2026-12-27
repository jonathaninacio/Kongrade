/**
 * The small teapot that shows how finely the terrain is drawn.
 *
 * It has one renderer, kept for good: the page is built again at each change, and a browser only allows a few of them.
 */

import * as THREE from "three";
import { teapotMesh } from "../../viewer/settings/teapot.ts";
import { THEME_3D } from "../theme.ts";

const WIDTH = 220;
const HEIGHT = 150;

interface DetailPreview {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly teapot: THREE.Mesh;
}

let preview: DetailPreview | null = null;
/** The teapots already made, by the size of their blocks. */
const teapots = new Map<number, THREE.BufferGeometry>();

export function detailPreviewCanvas(): HTMLCanvasElement {
  preview ??= newPreview();
  return preview.renderer.domElement;
}

/** Draws the teapot made of blocks of `reduction` cells. */
export function drawDetailPreview(reduction: number): void {
  if (preview !== null) {
    preview.teapot.geometry = teapotGeometry(reduction);
    preview.renderer.render(preview.scene, preview.camera);
  }
}

function newPreview(): DetailPreview {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(WIDTH, HEIGHT, false);
  const sun = new THREE.DirectionalLight(THEME_3D.sun, 2.2);
  sun.position.set(0.6, 1, 0.8);
  const teapot = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: THEME_3D.previewTeapot, roughness: 0.45, metalness: 0.2 }));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(THEME_3D.skyLight, THEME_3D.groundLight, 1.9), sun, teapot);
  const camera = new THREE.PerspectiveCamera(32, WIDTH / HEIGHT, 0.1, 50);
  camera.position.set(2.5, 1.7, 3.6);
  camera.lookAt(0.15, 0.05, 0);
  return { renderer, scene, camera, teapot };
}

function teapotGeometry(reduction: number): THREE.BufferGeometry {
  const known = teapots.get(reduction);
  if (known !== undefined) {
    return known;
  }
  const { positions, indices } = teapotMesh(reduction);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  teapots.set(reduction, geometry);
  return geometry;
}
