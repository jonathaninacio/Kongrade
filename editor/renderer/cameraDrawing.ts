/**
 * How the editor draws a camera (DESIGN.md "Camera"), in the mods' red and in every mode: its body behind its lens, what
 * it looks at (a ball and a cross), the line between them, and its frame: a short one while it is not selected, the whole
 * cone of what it sees, down to its point, while it is. A Camera has one ("shot"), an intro camera two ("start", "end";
 * the end faint): editor/viewer/cameraViews.ts.
 */

import * as THREE from "three";
import { cameraViewAim, cameraViewsOf, type CameraView } from "../viewer/cameraViews.ts";
import { INTRO_CAMERA_FOVY, type ModPlacement } from "../viewer/modDocument.ts";

/** A camera's angle of view, top to bottom, in degrees, and its picture's shape: the game's, measured in game. */
export const CAMERA_FOVY = INTRO_CAMERA_FOVY;
export const CAMERA_ASPECT = 16 / 9;
/** How deep the frame of a camera that is not selected goes, in metres. */
const SHORT_FRAME = 6;

/** An intro camera's point (a diamond), a child of its drawing. */
export const CAMERA_POINT_NAME = "camera-point";

/** The see-through sides of what a camera sees, inside its drawing. */
export const CAMERA_SIDES_NAME = "camera-sides";

/** The names of a view's two drawings, children of the placement's: its camera, and what it looks at. */
export const cameraNodeName = (view: CameraView): string => `camera-${view}`;
export const lookAtNodeName = (view: CameraView): string => `camera-${view}-look-at`;

/** The view and the part a drawing's name says (null: not a camera's). */
export function cameraPartOfNode(name: string): { readonly view: CameraView; readonly part: "camera" | "lookAt" } | null {
  const found = /^camera-(shot|start|end)(-look-at)?$/.exec(name);
  return found === null ? null : { view: found[1] as CameraView, part: found[2] === undefined ? "camera" : "lookAt" };
}

/** The shapes and materials of the cameras' drawings, made once. */
export class CameraLook {
  private readonly body = new THREE.BoxGeometry(1.7, 1.8, 2.9).translate(0, 0, -1.95);
  private readonly lens = new THREE.CylinderGeometry(0.85, 0.6, 0.5, 20).rotateX(Math.PI / 2).translate(0, 0, -0.25);
  private readonly reel = new THREE.CylinderGeometry(0.85, 0.85, 0.5, 20).rotateZ(Math.PI / 2);
  private readonly ball = new THREE.SphereGeometry(0.45, 16, 12);
  private readonly cross = new THREE.BufferGeometry().setFromPoints(
    [
      [-1.4, 0, 0, 1.4, 0, 0],
      [0, -1.4, 0, 0, 1.4, 0],
      [0, 0, -1.4, 0, 0, 1.4],
    ].flatMap(([a, b, c, d, e, f]) => [new THREE.Vector3(a, b, c), new THREE.Vector3(d, e, f)]),
  );
  /** The line to its point: 1 m along +Z, stretched to its distance. */
  private readonly sight = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
  /** The pyramid of what it sees, 1 m deep (stretched to the depth shown), as lines and as see-through sides. */
  private readonly frame: THREE.BufferGeometry;
  private readonly sides: THREE.BufferGeometry;
  private readonly plain: { readonly solid: THREE.Material; readonly line: THREE.LineBasicMaterial; readonly side: THREE.Material };
  private readonly faint: { readonly solid: THREE.Material; readonly line: THREE.LineBasicMaterial; readonly side: THREE.Material };

  constructor(color: THREE.ColorRepresentation) {
    const halfHeight = Math.tan(((CAMERA_FOVY / 2) * Math.PI) / 180);
    const halfWidth = halfHeight * CAMERA_ASPECT;
    const corners = [
      [-halfWidth, -halfHeight],
      [halfWidth, -halfHeight],
      [halfWidth, halfHeight],
      [-halfWidth, halfHeight],
    ].map(([x, y]) => new THREE.Vector3(x, y, 1));
    const lines = corners.flatMap((corner, index) => [new THREE.Vector3(), corner, corner, corners[(index + 1) % 4]!]);
    // A triangle on the frame's top edge: its up, as 3D software draws a camera.
    const top = halfHeight * 1.12;
    const [left, right, peak] = [new THREE.Vector3(-halfWidth * 0.3, top, 1), new THREE.Vector3(halfWidth * 0.3, top, 1), new THREE.Vector3(0, top + halfHeight * 0.3, 1)];
    this.frame = new THREE.BufferGeometry().setFromPoints([...lines, left, right, right, peak, peak, left]);
    this.sides = new THREE.BufferGeometry().setFromPoints(corners.flatMap((corner, index) => [new THREE.Vector3(), corner, corners[(index + 1) % 4]!]));
    const looks = (opacity: number): CameraLook["plain"] => ({
      solid: new THREE.MeshStandardMaterial({ color, roughness: 0.7, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }),
      line: new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }),
      side: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.09 * opacity, side: THREE.DoubleSide, depthWrite: false }),
    });
    this.plain = looks(1);
    this.faint = looks(0.4);
  }

  /** Adds a placement's cameras to `root` (the mod's frame) and places them; the meshes a click may hit. */
  add(root: THREE.Object3D, placement: ModPlacement): THREE.Mesh[] {
    const surfaces: THREE.Mesh[] = [];
    for (const view of cameraViewsOf(placement)) {
      const { solid, line, side } = view === "end" ? this.faint : this.plain;
      const camera = new THREE.Group();
      camera.name = cameraNodeName(view);
      const solids = [new THREE.Mesh(this.body, solid), new THREE.Mesh(this.lens, solid)];
      for (const back of [-1.2, -2.8]) {
        const reel = new THREE.Mesh(this.reel, solid);
        reel.position.set(0, 1.6, back);
        solids.push(reel);
      }
      const frame = new THREE.LineSegments(this.frame, line);
      frame.name = "camera-frame";
      const sides = new THREE.Mesh(this.sides, side);
      sides.name = CAMERA_SIDES_NAME;
      sides.visible = false;
      const sight = new THREE.Line(this.sight, line);
      sight.name = "camera-sight";
      camera.add(...solids, frame, sides, sight);
      const lookAt = new THREE.Group();
      lookAt.name = lookAtNodeName(view);
      const ball = new THREE.Mesh(this.ball, solid);
      lookAt.add(ball, new THREE.LineSegments(this.cross, line));
      root.add(camera, lookAt);
      surfaces.push(...solids, ball);
    }
    placeCameras(root, placement);
    return surfaces;
  }
}

/** Puts a placement's cameras where the document says, each looking at its point; `root` stands at the mod's origin. */
export function placeCameras(root: THREE.Object3D, placement: ModPlacement): void {
  const turn = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  root.getObjectByName(CAMERA_POINT_NAME)?.position.set(...placement.position);
  for (const view of cameraViewsOf(placement)) {
    const aim = cameraViewAim(placement, view);
    const camera = root.getObjectByName(cameraNodeName(view));
    if (aim === undefined || camera === undefined) {
      continue;
    }
    const target = new THREE.Vector3(...aim.lookAt);
    root.getObjectByName(lookAtNodeName(view))?.position.copy(target);
    camera.position.set(...aim.camera);
    const distance = camera.position.distanceTo(target);
    // Its +Z towards its point (Matrix4.lookAt turns +Z from its second argument towards its first).
    if (distance > 1e-6) {
      camera.quaternion.setFromRotationMatrix(turn.lookAt(target, camera.position, up));
    }
    camera.userData["distance"] = Math.max(1e-3, distance);
    camera.getObjectByName("camera-sight")?.scale.set(1, 1, Math.max(1e-3, distance));
    stretchFrame(camera);
  }
}

/** Shows what a placement's cameras see: the whole cone down to its point for the views in `whole`, a short frame for the others. */
export function showCameraCones(root: THREE.Object3D, whole: readonly CameraView[]): void {
  for (const view of ["shot", "start", "end"] as const) {
    const camera = root.getObjectByName(cameraNodeName(view));
    if (camera !== undefined) {
      camera.userData["whole"] = whole.includes(view);
      stretchFrame(camera);
    }
  }
}

function stretchFrame(camera: THREE.Object3D): void {
  const whole = camera.userData["whole"] === true;
  const depth = whole ? (camera.userData["distance"] as number) : SHORT_FRAME;
  camera.getObjectByName("camera-frame")?.scale.setScalar(depth);
  const sides = camera.getObjectByName(CAMERA_SIDES_NAME);
  if (sides !== undefined) {
    sides.visible = whole;
    sides.scale.setScalar(depth);
  }
}

/** A camera of the 3D view standing and looking as `aim` says, with the game's angle of view and picture. */
export function aimThreeCamera(three: THREE.PerspectiveCamera, camera: readonly [number, number, number], lookAt: readonly [number, number, number]): void {
  three.position.set(...camera);
  three.up.set(0, 1, 0);
  three.lookAt(...lookAt);
  three.updateMatrixWorld();
}
