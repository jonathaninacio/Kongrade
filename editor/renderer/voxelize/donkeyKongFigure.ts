/**
 * Donkey Kong in the view of the Voxelize page, to tell the size of a model. He stands on what the mouse points at, and
 * he is read from the user's own game.
 */

import * as THREE from "three";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ObjectModelPart } from "../../viewer/gameModels/modelTypes.ts";
import { standingPlace, type SurfacePoint, turnToward } from "../../viewer/gameModels/standingPlace.ts";
import { modelPartGeometry } from "../scene/geometries.ts";
import { loadOpacityTexture, loadTexture } from "../scene/textureLoading.ts";
import { api } from "../window/viewerApi.ts";

/** The fur has see-through points between its hairs. A point that is less opaque than this is not drawn. */
const FUR_THRESHOLD = 0.4;
const ROUGHNESS = 0.9;
/** How far from the side of a model he first stands, in metres. */
const FIRST_DISTANCE = 3;
/** The farthest that he goes from the middle of the floor, in metres. Beyond, he would be too small to see. */
const FARTHEST = 100;

const DOWN = new THREE.Vector3(0, -1, 0);
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class DonkeyKongFigure {
  readonly group = new THREE.Group();
  readonly #down = new THREE.Raycaster();
  #reading: Promise<string | null> | null = null;

  /** Reads him once. The answer is why he cannot be shown, or null. */
  read(): Promise<string | null> {
    this.#reading ??= api.donkeyKong().then(async ({ parts, problem }) => {
      this.group.add(...(await Promise.all(parts.map(partMesh))));
      return problem;
    });
    return this.#reading;
  }

  /** He stands beside a model of this size, until the mouse points somewhere. */
  standBeside([width]: Vector3, camera: THREE.Camera): void {
    this.#standAt([width / 2 + FIRST_DISTANCE, 0, 0], camera);
  }

  /** He goes where the ray of the mouse meets the model or the floor. He stays where he is when it meets nothing. */
  follow(ray: THREE.Raycaster, model: readonly THREE.Mesh[], camera: THREE.Camera): void {
    const aimed = surfaceUnder(ray, model);
    if (aimed !== null) {
      this.#standAt(standingPlace(aimed, (from) => this.#groundUnder(from, model)), camera);
    }
  }

  #groundUnder(from: Vector3, model: readonly THREE.Mesh[]): number | null {
    this.#down.set(new THREE.Vector3(...from), DOWN);
    return this.#down.intersectObjects([...model], false)[0]?.point.y ?? null;
  }

  #standAt(place: Vector3, camera: THREE.Camera): void {
    this.group.position.set(...place);
    this.group.rotation.y = turnToward(place, camera.position.toArray());
  }
}

/** Null: the ray goes to the sky, or too far on the floor. */
function surfaceUnder(caster: THREE.Raycaster, model: readonly THREE.Mesh[]): SurfacePoint | null {
  const [hit] = caster.intersectObjects([...model], false);
  if (hit?.face != null) {
    const { normal } = hit.face;
    // The surface of a file can be the wrong way round, but it always faces the one who sees it.
    const facing = normal.dot(caster.ray.direction) > 0 ? normal.clone().negate() : normal;
    return { point: hit.point.toArray(), normal: facing.toArray() };
  }
  const point = caster.ray.intersectPlane(FLOOR, new THREE.Vector3());
  return point === null || point.length() > FARTHEST ? null : { point: point.toArray(), normal: FLOOR.normal.toArray() };
}

async function partMesh(part: ObjectModelPart): Promise<THREE.Mesh> {
  const [map, alphaMap] = await Promise.all([
    part.colorTexture === null ? null : loadTexture(part.colorTexture),
    part.opacityTexture === null ? null : loadOpacityTexture(part.opacityTexture),
  ]);
  const material = new THREE.MeshStandardMaterial({
    map,
    alphaMap,
    alphaTest: alphaMap === null ? 0 : FUR_THRESHOLD,
    roughness: ROUGHNESS,
    side: part.faces === "both" ? THREE.DoubleSide : THREE.FrontSide,
  });
  return new THREE.Mesh(modelPartGeometry(part), material);
}
