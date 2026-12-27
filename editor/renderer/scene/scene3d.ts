/**
 * The 3D scene of the window: its light, its camera, the picture it draws, and the size of that picture.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import { MOUSE_LAYOUT_BUTTONS, type MouseDrag, type MouseLayout } from "../../viewer/settings/mouseMoves.ts";
import { CreatorScene } from "../creator/creatorScene.ts";
import { THEME_3D } from "../theme.ts";
import { activeInfoPanel, catalogueElement, view } from "../window/pageElements.ts";
import { userSettings } from "../window/userSettings.ts";
import { windowState } from "../window/windowState.ts";
import { FARTHEST_DRAWN, NEAREST_DRAWN } from "./drawnDistances.ts";
import { FirstPersonCamera } from "./firstPersonCamera.ts";

// The stencil buffer is for the slice. It says whether each pixel of the cut is inside the ground.
export const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });

export function screenPixelRatio(): number {
  return Math.max(1, window.devicePixelRatio / userSettings.interfaceZoom);
}
renderer.setPixelRatio(screenPixelRatio());
// The slice cuts some materials with planes of their own.
renderer.localClippingEnabled = true;
view.appendChild(renderer.domElement);
export const scene = new THREE.Scene();
scene.background = new THREE.Color(THEME_3D.background);
/** The angle of view, from top to bottom, in degrees. */
export const VIEW_FOVY = 50;
export const camera = new THREE.PerspectiveCamera(VIEW_FOVY, 1, NEAREST_DRAWN, FARTHEST_DRAWN);
// It shows this place until a map or a mod is opened.
camera.position.set(300, 300, 300);
export const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.screenSpacePanning = true;
// The wheel zooms toward the point under the mouse, not toward the middle of the view.
controls.zoomToCursor = true;
// The right button is free, for the menus.
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: null };

/** What each button of the mouse does, for each choice of the Parameters. */
function mouseButtonsOf(layout: MouseLayout, swapped: boolean): typeof controls.mouseButtons {
  const drag = (what: MouseDrag): THREE.MOUSE | null => {
    const shown = swapped && what === "rotate" ? "pan" : swapped && what === "pan" ? "rotate" : what;
    return shown === "rotate" ? THREE.MOUSE.ROTATE : shown === "pan" ? THREE.MOUSE.PAN : null;
  };
  const { left, middle, right } = MOUSE_LAYOUT_BUTTONS[layout];
  return { LEFT: drag(left), MIDDLE: drag(middle), RIGHT: drag(right) };
}

export function updateMouseButtons(): void {
  controls.mouseButtons = mouseButtonsOf(userSettings.mouseLayout, userSettings.spaceSwapsDrag && windowState.spaceHeld);
}

export function setSpaceHeld(held: boolean): void {
  if (held !== windowState.spaceHeld) {
    windowState.spaceHeld = held;
    updateMouseButtons();
  }
}
scene.add(new THREE.HemisphereLight(THEME_3D.skyLight, THEME_3D.groundLight, 1.9));
const sun = new THREE.DirectionalLight(THEME_3D.sun, 1.9);
sun.position.set(0.5, 1, 0.3);
scene.add(sun);

/** One group for each mode. The lines of the links and the selection box have their own. */
export const modeGroups: Readonly<Record<EditMode, THREE.Group>> = {
  scene: new THREE.Group(),
  source: new THREE.Group(),
  area: new THREE.Group(),
  action: new THREE.Group(),
};
export const linkGroup = new THREE.Group();
export const selectionGroup = new THREE.Group();
/** The map of View. Create hides it whole, because it shows its own mod. */
export const mapRoot = new THREE.Group();
mapRoot.add(...Object.values(modeGroups), linkGroup, selectionGroup);
scene.add(mapRoot);
/** The mod open in Create. */
export const creatorScene = new CreatorScene();
scene.add(creatorScene.group);

export function updateViewCenter(): void {
  const width = view.clientWidth;
  const height = view.clientHeight;
  // The middle of the view is between the two side panels, when they are open.
  const viewLeft = view.getBoundingClientRect().left;
  const freeLeft = catalogueElement.hidden ? 0 : Math.max(0, catalogueElement.getBoundingClientRect().right - viewLeft);
  const info = activeInfoPanel();
  const freeRight = info.hidden ? width : Math.min(width, info.getBoundingClientRect().left - viewLeft);
  windowState.viewShift = freeRight > freeLeft ? (width - freeLeft - freeRight) / 2 : 0;
  windowState.viewFreeWidth = freeRight > freeLeft ? freeRight - freeLeft : width;
  // The two buttons of the camera stand at that middle.
  document.body.style.setProperty("--view-middle", `${Math.round(viewLeft + width / 2 - windowState.viewShift)}px`);
  if (windowState.viewShift !== 0) {
    camera.setViewOffset(width, height, windowState.viewShift, 0, width, height);
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
}

/**
 * The selected element has a black outline that follows its shape. The outline is drawn with normal blending, because
 * the usual one cannot draw black.
 */
export const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, stencilBuffer: true }),
);
composer.setPixelRatio(screenPixelRatio());
composer.addPass(new RenderPass(scene, camera));
export const outlinePass = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
outlinePass.visibleEdgeColor.set(THEME_3D.original);
outlinePass.hiddenEdgeColor.set(THEME_3D.original);
outlinePass.edgeStrength = 6;
outlinePass.edgeThickness = 1;
outlinePass.edgeGlow = 0;
outlinePass.overlayMaterial.blending = THREE.NormalBlending;
composer.addPass(outlinePass);
composer.addPass(new OutputPass());

export function resize(): void {
  const width = view.clientWidth;
  const height = view.clientHeight;
  // The window may now be on another screen, with other pixels.
  renderer.setPixelRatio(screenPixelRatio());
  composer.setPixelRatio(screenPixelRatio());
  renderer.setSize(width, height);
  composer.setSize(width, height);
  camera.aspect = width / Math.max(1, height);
  updateViewCenter();
}
new ResizeObserver(resize).observe(view);
resize();
export const firstPerson = new FirstPersonCamera(camera, renderer.domElement);

/** The baked terrain. Each piece has a group with the name of its copy, so that a click on it selects the copy. */
export const previewGroup = new THREE.Group();
/** The meshes of the preview that a click can hit. */
export const previewSurfaces: THREE.Mesh[] = [];
