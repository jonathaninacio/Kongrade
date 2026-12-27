/**
 * How a sublayer is put in the map of the floor above: turned around its arrival tunnel, then moved.
 */

import { dataNumber } from "../../formats/numbers.ts";
import { type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import type { SceneCamera } from "../characterTypes.ts";
import type { PatchFloorBox } from "../patchTypes.ts";
import { turnPoint, wrapDegrees } from "../turnAround.ts";
import { copyOfGameObject, type GameObject } from "../writtenCopies.ts";
import type { ChangedMap, CopyDestination, WrittenCopyObject } from "../writtenOperations.ts";
import { turnAndSize, type WrittenFields, writtenPoint } from "../writtenValues.ts";

/** How a sublayer is put in the map. It turns around its arrival by `turn` degrees, then moves by `offset`. */
export interface Placing {
  readonly offset: Vector3;
  readonly turn: number;
}

/** The floor that a sublayer becomes: where it goes in the game, and its two numbers. */
export interface NewFloor {
  readonly map: string;
  readonly scenarios: readonly number[];
  /** Its number, which the game keeps in "Floor": 1101, 1102… */
  readonly number: number;
  /** Its rank in the level, which the game keeps in "FloorIdx": 2, 3… */
  readonly index: number;
  readonly placing: Placing;
}

/** The map and the scenarios of a new floor, as the operations that change a map name them. */
export function mapOf(floor: NewFloor): ChangedMap {
  return { map: floor.map, scenarios: floor.scenarios };
}

/** The map and the scenarios of a new floor, as the operations that copy an object name them. */
export function destinationIn(floor: Pick<NewFloor, "map" | "scenarios">): CopyDestination {
  return { toMap: floor.map, scenarios: floor.scenarios };
}

/** The place in the map of a point of the sublayer. In the sublayer, the arrival is at 0, 0, 0. */
export function placed(point: Vector3, placing: Placing): Vector3 {
  const turned = turnPoint(point, [0, 0, 0], placing.turn);
  return vectorFrom((axis) => dataNumber(turned[axis] + placing.offset[axis]));
}

/** A fixed camera of the sublayer in the map: the point it looks at is moved, and the camera turns around it. */
export function turnedCamera(camera: SceneCamera, placing: Placing): SceneCamera {
  return { ...camera, lookAt: placed(camera.lookAt, placing), angleH: wrapDegrees(camera.angleH + placing.turn) };
}

/** An area of the game copied as a box of the sublayer: moved, turned and sized as the author made that box. */
export function boxCopy(area: GameObject, floor: NewFloor, seed: string, box: PatchFloorBox, set: WrittenFields): WrittenCopyObject {
  const moveTo = writtenPoint(placed(box.position, floor.placing));
  return copyOfGameObject(area, destinationIn(floor), `sublayer/${seed}`, moveTo, { ...set, ...turnAndSize([0, floor.placing.turn, 0], box.scale) });
}
