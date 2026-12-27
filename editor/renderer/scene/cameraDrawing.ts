/**
 * The drawing of a camera: the camera itself, the point that it looks at, and what it sees.
 *
 * An intro has two cameras: the one of its start, and the one of its end, which is paler.
 */

import * as THREE from "three";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isOneOf } from "../../../core/lists.ts";
import { cameraViewAim, type CameraViewName, cameraViewsOf } from "../../viewer/blocks/cameras/cameraViews.ts";
import { INTRO_CAMERA_FOVY } from "../../viewer/blocks/cameras/movingCameras.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";

/** What a camera of the game sees: an angle from top to bottom, in degrees, and the shape of its picture. */
export const CAMERA_FOVY = INTRO_CAMERA_FOVY;
export const CAMERA_ASPECT = 16 / 9;

/** While a camera is not selected, what it sees is drawn only this far, in metres. */
const SHORT_VIEW = 6;
const SHORTEST_VIEW = 1e-3;
const END_OPACITY = 0.4;
const SIDE_OPACITY = 0.09;

const CAMERA_VIEWS = ["shot", "start", "end"] as const satisfies readonly CameraViewName[];
/** The point that an intro shows. */
export const CAMERA_POINT_NAME = "camera-point";
/** The see-through sides of what a camera sees. */
export const CAMERA_SIDES_NAME = "camera-sides";
const FRAME_NAME = "camera-frame";
const SIGHT_NAME = "camera-sight";

interface CameraMaterials {
  readonly solid: THREE.Material;
  readonly line: THREE.LineBasicMaterial;
  readonly side: THREE.Material;
}

/** How far a camera looks, and whether it is selected. */
interface Sight {
  readonly distance: number;
  readonly isWhole: boolean;
}

const sights = new WeakMap<THREE.Object3D, Sight>();

function cameraName(view: CameraViewName): string {
  return `camera-${view}`;
}

function lookAtName(view: CameraViewName): string {
  return `camera-${view}-look-at`;
}

/** Which part of a camera has this name. Null when it is another drawing. */
export function cameraPartOfNode(name: string): { readonly view: CameraViewName; readonly part: "camera" | "lookAt" } | null {
  const [, view, lookAt] = /^camera-([a-z]+)(-look-at)?$/.exec(name) ?? [];
  return isOneOf(CAMERA_VIEWS, view) ? { view, part: lookAt === undefined ? "camera" : "lookAt" } : null;
}

/** The shapes and the materials that all the cameras share. A camera looks along +Z, from its lens. */
export class CameraLook {
  readonly #body = new THREE.BoxGeometry(1.7, 1.8, 2.9).translate(0, 0, -1.95);
  readonly #lens = new THREE.CylinderGeometry(0.85, 0.6, 0.5, 20).rotateX(Math.PI / 2).translate(0, 0, -0.25);
  readonly #frontReel = reelGeometry(-1.2);
  readonly #backReel = reelGeometry(-2.8);
  readonly #ball = new THREE.SphereGeometry(0.45, 16, 12);
  readonly #cross = crossGeometry(1.4);
  /** One metre long. It is stretched to the point that the camera looks at. */
  readonly #sight = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
  readonly #frame = frameGeometry();
  readonly #sides = sidesGeometry();
  readonly #plain: CameraMaterials;
  readonly #pale: CameraMaterials;

  constructor(color: THREE.ColorRepresentation) {
    this.#plain = cameraMaterials(color, 1);
    this.#pale = cameraMaterials(color, END_OPACITY);
  }

  /** Adds the cameras of an element to its drawing. It gives the parts that a click can reach. */
  add(drawing: THREE.Object3D, placement: ModPlacement): THREE.Mesh[] {
    const surfaces = cameraViewsOf(placement).flatMap((view) => this.#addCamera(drawing, view));
    placeCameras(drawing, placement);
    return surfaces;
  }

  #addCamera(drawing: THREE.Object3D, view: CameraViewName): readonly THREE.Mesh[] {
    const { solid, line, side } = view === "end" ? this.#pale : this.#plain;
    const solids = [this.#body, this.#lens, this.#frontReel, this.#backReel].map((geometry) => new THREE.Mesh(geometry, solid));
    const sides = named(CAMERA_SIDES_NAME, new THREE.Mesh(this.#sides, side));
    sides.visible = false;
    const frame = named(FRAME_NAME, new THREE.LineSegments(this.#frame, line));
    const camera = named(cameraName(view), new THREE.Group()).add(...solids, frame, sides, named(SIGHT_NAME, new THREE.Line(this.#sight, line)));
    const ball = new THREE.Mesh(this.#ball, solid);
    const lookAt = named(lookAtName(view), new THREE.Group()).add(ball, new THREE.LineSegments(this.#cross, line));
    drawing.add(camera, lookAt);
    return [...solids, ball];
  }
}

function named<Node extends THREE.Object3D>(name: string, node: Node): Node {
  node.name = name;
  return node;
}

function cameraMaterials(color: THREE.ColorRepresentation, opacity: number): CameraMaterials {
  const look = { color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 };
  return {
    solid: new THREE.MeshStandardMaterial({ ...look, roughness: 0.7 }),
    line: new THREE.LineBasicMaterial(look),
    side: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: SIDE_OPACITY * opacity, side: THREE.DoubleSide, depthWrite: false }),
  };
}

/** One of the two film reels on the top of the camera. */
function reelGeometry(back: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(0.85, 0.85, 0.5, 20).rotateZ(Math.PI / 2).translate(0, 1.6, back);
}

/** Three lines that cross, one along each axis. */
function crossGeometry(half: number): THREE.BufferGeometry {
  const axes = [new THREE.Vector3(half, 0, 0), new THREE.Vector3(0, half, 0), new THREE.Vector3(0, 0, half)];
  return new THREE.BufferGeometry().setFromPoints(axes.flatMap((end) => [end.clone().negate(), end]));
}

/** The picture of the camera, one metre in front of it: half its width, and half its height. */
function halfPicture(): { readonly width: number; readonly height: number } {
  const height = Math.tan((CAMERA_FOVY / 2) * DEGREES);
  return { width: height * CAMERA_ASPECT, height };
}

/** The four sides of the picture, each one from a corner to the next. */
function pictureSides(): readonly (readonly [THREE.Vector3, THREE.Vector3])[] {
  const { width, height } = halfPicture();
  const [bottomLeft, bottomRight, topRight, topLeft] = [
    corner(-width, -height),
    corner(width, -height),
    corner(width, height),
    corner(-width, height),
  ] as const;
  return [
    [bottomLeft, bottomRight],
    [bottomRight, topRight],
    [topRight, topLeft],
    [topLeft, bottomLeft],
  ];
}

function corner(x: number, y: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, 1);
}

/** The edges of what the camera sees, one metre deep, with a small triangle on the top side of the picture. */
function frameGeometry(): THREE.BufferGeometry {
  const { width, height } = halfPicture();
  const lens = new THREE.Vector3();
  const base = height * 1.12;
  const [left, right, peak] = [corner(-width * 0.3, base), corner(width * 0.3, base), corner(0, base + height * 0.3)] as const;
  const edges = pictureSides().flatMap(([start, end]) => [lens, start, start, end]);
  return new THREE.BufferGeometry().setFromPoints([...edges, left, right, right, peak, peak, left]);
}

function sidesGeometry(): THREE.BufferGeometry {
  const lens = new THREE.Vector3();
  return new THREE.BufferGeometry().setFromPoints(pictureSides().flatMap(([start, end]) => [lens, start, end]));
}

/** Puts the cameras of an element where the mod says, each one turned to its point. */
export function placeCameras(drawing: THREE.Object3D, placement: ModPlacement): void {
  drawing.getObjectByName(CAMERA_POINT_NAME)?.position.set(...placement.position);
  for (const view of cameraViewsOf(placement)) {
    const aim = cameraViewAim(placement, view);
    const camera = drawing.getObjectByName(cameraName(view));
    if (aim !== undefined && camera !== undefined) {
      drawing.getObjectByName(lookAtName(view))?.position.set(...aim.lookAt);
      placeCamera(camera, new THREE.Vector3(...aim.camera), new THREE.Vector3(...aim.lookAt));
    }
  }
}

function placeCamera(camera: THREE.Object3D, place: THREE.Vector3, lookAt: THREE.Vector3): void {
  const distance = Math.max(SHORTEST_VIEW, place.distanceTo(lookAt));
  camera.position.copy(place);
  if (distance > SHORTEST_VIEW) {
    // `lookAt` turns the +Z axis from its second place to its first one.
    camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(lookAt, place, new THREE.Vector3(0, 1, 0)));
  }
  camera.getObjectByName(SIGHT_NAME)?.scale.set(1, 1, distance);
  setSight(camera, { distance, isWhole: sights.get(camera)?.isWhole ?? false });
}

/** Shows all that these cameras see, down to their point. For the others, only the start of it. */
export function showCameraCones(drawing: THREE.Object3D, whole: readonly CameraViewName[]): void {
  for (const view of CAMERA_VIEWS) {
    const camera = drawing.getObjectByName(cameraName(view));
    if (camera !== undefined) {
      setSight(camera, { distance: sights.get(camera)?.distance ?? SHORT_VIEW, isWhole: whole.includes(view) });
    }
  }
}

function setSight(camera: THREE.Object3D, sight: Sight): void {
  sights.set(camera, sight);
  const depth = sight.isWhole ? sight.distance : SHORT_VIEW;
  camera.getObjectByName(FRAME_NAME)?.scale.setScalar(depth);
  const sides = camera.getObjectByName(CAMERA_SIDES_NAME);
  if (sides !== undefined) {
    sides.visible = sight.isWhole;
    sides.scale.setScalar(depth);
  }
}

/** Puts a camera of three.js where a camera of the mod is. */
export function aimThreeCamera(camera: THREE.PerspectiveCamera, place: Vector3, lookAt: Vector3): void {
  camera.position.set(...place);
  camera.up.set(0, 1, 0);
  camera.lookAt(...lookAt);
  camera.updateMatrixWorld();
}
