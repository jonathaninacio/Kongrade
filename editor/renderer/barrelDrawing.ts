/**
 * Create's barrels (editor/viewer/barrelBlock.ts; DESIGN.md "Barrel" and "The 3D view"): the shot of a barrel, from the
 * barrel to its landing, in the mods' red when it is a curve, in turquoise when it is straight. A barrel's drawing is a group at the world's origin holding the cannon model
 * ("barrel-model", at the barrel's place, facing its landing) and the shot's parts: a tube along the shot
 * ("barrel-shot": its own geometry, made again when the barrel or its landing moves), an arrow head at its end
 * ("barrel-arrow") and a flat ring at the landing ("barrel-landing", the part a click on it chooses).
 *
 * View draws the shots of the game's own barrels the same way, the curves in the game's violet-blue (`placeShot`).
 */

import * as THREE from "three";
import { BARREL_ABOVE_BASE, barrelOf, flightOf, isCurvedShot, shotPoints, type ShotLine } from "../viewer/barrelBlock.ts";
import type { ModPlacement, PlacementTransform, Vec3 } from "../viewer/modDocument.ts";

/** The tube of the shot, the ring at the landing (its radius, its thickness) and the arrow head, in metres. */
const SHOT_RADIUS = 0.25;
const RING_RADIUS = 2.5;
const RING_THICKNESS = 0.22;
const ARROW_LENGTH = 2.4;
const ARROW_RADIUS = 0.9;
/** The ring and the arrow stand this far above the landing point, so that the ground never hides them. */
const OVER_GROUND = 0.15;
/** How many pieces the tube is made of along the shot. */
const SHOT_SEGMENTS = 64;
const DEGREES = Math.PI / 180;

/** The names of a barrel's parts in its drawing ("raised": in the model of one with a base, its barrel above it). */
export const BARREL_PARTS = { model: "barrel-model", raised: "barrel-raised", shot: "barrel-shot", arrow: "barrel-arrow", landing: "barrel-landing" } as const;

/** The materials of the shots: DK flies in a curve, or straight. */
interface ShotMaterials {
  readonly curved: THREE.MeshBasicMaterial;
  readonly straight: THREE.MeshBasicMaterial;
}
/** The materials each shot's part chooses from (`placeShot`: the shot may change while it is dragged). */
const materialsOfPart = new WeakMap<THREE.Object3D, ShotMaterials>();

/** The shared look of the barrels' shots: two materials, the ring's and the arrow's geometries (never freed). */
export class BarrelLook {
  private readonly materials: ShotMaterials;
  private readonly ringGeometry = new THREE.TorusGeometry(RING_RADIUS, RING_THICKNESS, 8, 48).rotateX(Math.PI / 2);
  // Its tip at its origin, pointing along +Y.
  private readonly arrowGeometry = new THREE.ConeGeometry(ARROW_RADIUS, ARROW_LENGTH, 16).translate(0, -ARROW_LENGTH / 2, 0);

  constructor(curved: number, straight: number) {
    this.materials = { curved: new THREE.MeshBasicMaterial({ color: curved }), straight: new THREE.MeshBasicMaterial({ color: straight }) };
  }

  /** The look's materials (View gives them the scene mode's look). */
  get shotMaterials(): readonly THREE.Material[] {
    return [this.materials.curved, this.materials.straight];
  }

  /** A barrel's shot parts (the tube, the arrow head, the ring), to add to its drawing and place with `placeBarrel`. */
  parts(): THREE.Object3D[] {
    const { curved } = this.materials;
    const shot = new THREE.Mesh(new THREE.BufferGeometry(), curved);
    shot.name = BARREL_PARTS.shot;
    // Its geometry is its own: freed when it is made again or the drawing is taken away.
    shot.userData["ownGeometry"] = true;
    const arrow = new THREE.Mesh(this.arrowGeometry, curved);
    arrow.name = BARREL_PARTS.arrow;
    const landing = new THREE.Mesh(this.ringGeometry, curved);
    landing.name = BARREL_PARTS.landing;
    const parts = [shot, arrow, landing];
    for (const part of parts) {
      materialsOfPart.set(part, this.materials);
    }
    return parts;
  }
}

/** The model of a barrel with a base: the game's base, and above it the game's barrel, which leans (`placeBarrel`). */
export function barrelOnBase(base: THREE.Object3D, barrel: THREE.Object3D): THREE.Group {
  barrel.name = BARREL_PARTS.raised;
  barrel.position.set(0, BARREL_ABOVE_BASE, 0);
  const whole = new THREE.Group();
  whole.add(base, barrel);
  return whole;
}

/**
 * Puts a barrel's drawing where its placement says: the model at its place, facing its landing, its barrel leaning at it
 * when it has a base; the shot to its landing.
 */
export function placeBarrel(root: THREE.Object3D, placement: ModPlacement): void {
  const flight = flightOf(placement);
  const model = root.getObjectByName(BARREL_PARTS.model);
  if (model !== undefined) {
    placeModel(model, placement, barrelOf(placement).alone === true ? 180 : 0);
    model.getObjectByName(BARREL_PARTS.raised)?.rotation.set(flight.lean * DEGREES, 0, 0);
  }
  placeShot(root, flight.from, flight);
}

/** Puts a shot's parts (`BarrelLook.parts`) in `root` from a barrel's place to its landing, in the colour of its flight. */
export function placeShot(root: THREE.Object3D, from: Vec3, shot: ShotLine): void {
  const flight = isCurvedShot(from, shot) ? "curved" : "straight";
  root.traverse((part) => {
    const materials = materialsOfPart.get(part);
    if (materials !== undefined && part instanceof THREE.Mesh) {
      part.material = materials[flight];
    }
  });
  const points = shotPoints(from, shot, SHOT_SEGMENTS).map((point) => new THREE.Vector3(...point));
  const tube = root.getObjectByName(BARREL_PARTS.shot);
  if (tube instanceof THREE.Mesh) {
    tube.geometry.dispose();
    const far = points[0]?.distanceTo(points.at(-1) ?? points[0]) ?? 0;
    tube.geometry = far < 1e-3 ? new THREE.BufferGeometry() : new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), SHOT_SEGMENTS, SHOT_RADIUS, 6, false);
  }
  const end = new THREE.Vector3(...shot.landing);
  const raised = end.clone().add(new THREE.Vector3(0, OVER_GROUND, 0));
  root.getObjectByName(BARREL_PARTS.landing)?.position.copy(raised);
  const arrow = root.getObjectByName(BARREL_PARTS.arrow);
  if (arrow !== undefined) {
    // Its tip on the landing, along the shot's last piece.
    const before = points.at(-2) ?? new THREE.Vector3(...from);
    const along = end.clone().sub(before);
    arrow.visible = along.lengthSq() > 1e-8;
    arrow.position.copy(raised);
    if (arrow.visible) {
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
    }
  }
}

/** Where the grip of a landing stands (the select tool drags it): at the ring's middle, where the ring stands. */
export function ringGripPoint(landing: readonly [number, number, number]): THREE.Vector3 {
  return new THREE.Vector3(landing[0], landing[1] + OVER_GROUND, landing[2]);
}

/** The cannon model at the barrel's place, turned as it (facing its landing; a barrel alone, its back to it), unstretched. */
function placeModel(model: THREE.Object3D, placement: PlacementTransform, turn: number): void {
  model.position.set(...placement.position);
  model.rotation.set(placement.rotation[0] * DEGREES, (placement.rotation[1] + turn) * DEGREES, placement.rotation[2] * DEGREES, "ZYX");
  model.scale.set(1, 1, 1);
}
