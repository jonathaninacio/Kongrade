/**
 * The drawing of a barrel: its model, and the way that DK flies to the place where he lands.
 *
 * Create draws the barrels of the mod, and View draws the ones of the game, in other colours.
 */

import * as THREE from "three";
import type { Placement } from "../../../core/geometry/affine.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { BARREL_ABOVE_BASE, flightOf } from "../../viewer/blocks/barrel/barrelFlight.ts";
import { barrelOf } from "../../viewer/blocks/barrel/barrelShot.ts";
import { isCurvedShot, type ShotLine, shotPoints } from "../../viewer/blocks/barrel/shotLine.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { ownGeometry } from "./geometries.ts";

/** The sizes of the drawing, in metres. */
const SHOT_RADIUS = 0.25;
const RING_RADIUS = 2.5;
const RING_THICKNESS = 0.22;
const ARROW_LENGTH = 2.4;
const ARROW_RADIUS = 0.9;
/** The ring and the arrow are a little above the ground, so that the ground never hides them. */
const OVER_GROUND = 0.15;
/** A shot shorter than this is not drawn. */
const SHORTEST_SHOT = 1e-3;
/** The shot is a curved tube, made of this many straight parts. */
const SHOT_SEGMENTS = 64;
/** The barrel without its base faces the other way in its file. */
const LONE_BARREL_TURN = 180;

/** The names of the parts. "raised" is the barrel above its base. "landing" is the ring where DK lands. */
export const BARREL_PARTS = { model: "barrel-model", raised: "barrel-raised", shot: "barrel-shot", arrow: "barrel-arrow", landing: "barrel-landing" } as const;

/** DK flies in a curve, or straight. Each way has its colour. */
interface ShotMaterials {
  readonly curved: THREE.MeshBasicMaterial;
  readonly straight: THREE.MeshBasicMaterial;
}

/** A shot changes of colour when the user drags its landing, so each part knows both materials. */
const materialsOfPart = new WeakMap<THREE.Object3D, ShotMaterials>();

/** The colours and the shapes that all the shots share. */
export class BarrelLook {
  readonly #materials: ShotMaterials;
  readonly #ring = new THREE.TorusGeometry(RING_RADIUS, RING_THICKNESS, 8, 48).rotateX(Math.PI / 2);
  /** The arrow points up, and its place is its point. */
  readonly #arrow = new THREE.ConeGeometry(ARROW_RADIUS, ARROW_LENGTH, 16).translate(0, -ARROW_LENGTH / 2, 0);

  constructor(curvedColor: number, straightColor: number) {
    this.#materials = { curved: new THREE.MeshBasicMaterial({ color: curvedColor }), straight: new THREE.MeshBasicMaterial({ color: straightColor }) };
  }

  get materials(): readonly THREE.Material[] {
    return Object.values(this.#materials);
  }

  /** The parts of a shot. They have no place until `placeShot` or `placeBarrel`. */
  shotParts(): THREE.Object3D[] {
    return [
      this.#part(BARREL_PARTS.shot, new THREE.BufferGeometry()),
      this.#part(BARREL_PARTS.arrow, this.#arrow),
      this.#part(BARREL_PARTS.landing, this.#ring),
    ];
  }

  #part(name: string, geometry: THREE.BufferGeometry): THREE.Mesh {
    const part = new THREE.Mesh(geometry, this.#materials.curved);
    part.name = name;
    materialsOfPart.set(part, this.#materials);
    return part;
  }
}

/** Puts the model of a barrel above the model of its base. */
export function barrelOnBase(base: THREE.Object3D, barrel: THREE.Object3D): THREE.Object3D {
  barrel.name = BARREL_PARTS.raised;
  barrel.position.set(0, BARREL_ABOVE_BASE, 0);
  return new THREE.Group().add(base, barrel);
}

/** Puts a barrel of the mod in its place. It faces its landing, and leans as the game leans it for this shot. */
export function placeBarrel(drawing: THREE.Object3D, placement: ModPlacement): void {
  const flight = flightOf(placement);
  const model = drawing.getObjectByName(BARREL_PARTS.model);
  if (model !== undefined) {
    placeModel(model, placement, barrelOf(placement).alone === true ? LONE_BARREL_TURN : 0);
    model.getObjectByName(BARREL_PARTS.raised)?.rotation.set(flight.lean * DEGREES, 0, 0);
  }
  placeShot(drawing, flight.from, flight);
}

/** The size of the element is not used, because the game never stretches a barrel. */
function placeModel(model: THREE.Object3D, { position, rotation }: Placement, turn: number): void {
  model.position.set(...position);
  model.rotation.set(rotation[0] * DEGREES, (rotation[1] + turn) * DEGREES, rotation[2] * DEGREES, "ZYX");
  model.scale.set(1, 1, 1);
}

/** Draws the way from a barrel to its landing, in the colour of a curved or of a straight shot. */
export function placeShot(drawing: THREE.Object3D, from: Vector3, shot: ShotLine): void {
  const kind = isCurvedShot(from, shot) ? "curved" : "straight";
  drawing.traverse((part) => {
    const materials = materialsOfPart.get(part);
    if (materials !== undefined && part instanceof THREE.Mesh) {
      part.material = materials[kind];
    }
  });
  const points = shotPoints(from, shot, SHOT_SEGMENTS).map((point) => new THREE.Vector3(...point));
  const tube = drawing.getObjectByName(BARREL_PARTS.shot);
  if (tube instanceof THREE.Mesh) {
    tube.geometry.dispose();
    tube.geometry = ownGeometry(tubeAlong(points));
  }
  const landing = ringGripPoint(shot.landing);
  drawing.getObjectByName(BARREL_PARTS.landing)?.position.copy(landing);
  const arrow = drawing.getObjectByName(BARREL_PARTS.arrow);
  if (arrow !== undefined) {
    arrow.position.copy(landing);
    pointAlong(arrow, points);
  }
}

function tubeAlong(points: THREE.Vector3[]): THREE.BufferGeometry {
  const [first] = points;
  const last = points.at(-1);
  const isTooShort = first === undefined || last === undefined || first.distanceTo(last) < SHORTEST_SHOT;
  return isTooShort ? new THREE.BufferGeometry() : new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), SHOT_SEGMENTS, SHOT_RADIUS, 6, false);
}

/** The arrow points the way that DK arrives. It is hidden when DK does not move. */
function pointAlong(arrow: THREE.Object3D, points: readonly THREE.Vector3[]): void {
  const [before, end] = points.slice(-2);
  const direction = before === undefined || end === undefined ? new THREE.Vector3() : end.clone().sub(before);
  arrow.visible = direction.length() > SHORTEST_SHOT / 10;
  if (arrow.visible) {
    arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  }
}

/** The middle of the ring where DK lands. The user drags the landing from there. */
export function ringGripPoint([x, y, z]: Vector3): THREE.Vector3 {
  return new THREE.Vector3(x, y + OVER_GROUND, z);
}
