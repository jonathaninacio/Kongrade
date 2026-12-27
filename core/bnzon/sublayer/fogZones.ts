/**
 * The zones without height fog of a level, and the copies of them that keep the fog out of every floor.
 */

import { float32Of } from "../../formats/byml/bymlNumbers.ts";
import { dataNumber } from "../../formats/numbers.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { BnzonOperation, CopyObjectOperation } from "../bnzonTypes.ts";
import { FOG_BALL_HEIGHT, FOG_BALL_WIDTH, FOG_ZONE } from "../sublayerShared.ts";
import { turnPoint } from "../turnAround.ts";
import { copyOfGameObject } from "../writtenCopies.ts";
import type { WrittenOperation } from "../writtenOperations.ts";
import { turnAndSize, writtenPoint } from "../writtenValues.ts";
import { destinationIn, type NewFloor } from "./placing.ts";

/** Half the side of a fog zone at scale 1, in metres. */
const HALF_ZONE = 5;

/**
 * A twin is only made when it is needed by more than this, in metres of height.
 *
 * The middle between two new sublayers is 15 m under the ground of the upper one. So a stack of new sublayers needs no
 * twin at all. That matters: a level of the game has a dozen of these zones at most.
 */
const FOG_BETWEEN_FLOORS = 40;

/** Where a zone is, its scale, and its turn around the vertical in degrees. */
interface ZonePlace {
  readonly position: Vector3;
  readonly scale: Vector3;
  readonly turn: number;
}

/** A zone of the map without height fog, that a World mood block made. */
export interface FogZone extends ZonePlace {
  readonly floor: number;
}

/** The fog zones that the operations of a placed sublayer make. */
export function fogZonesOf(operations: readonly BnzonOperation[], floor: number): FogZone[] {
  return operations.flatMap((operation) => {
    const isFogZone = operation.operation === "copyObject" && operation.fromMap === FOG_ZONE.map && operation.objectId === FOG_ZONE.id;
    if (!isFogZone || operation.moveTo === null) {
      return [];
    }
    return [
      {
        floor,
        position: operation.moveTo,
        scale: [numberSet(operation, "Scale.X", 1), numberSet(operation, "Scale.Y", 1), numberSet(operation, "Scale.Z", 1)],
        turn: numberSet(operation, "Rotate.Y", 0) + (operation.turnY ?? 0),
      },
    ];
  });
}

/** The number that a copy sets in a field, or `absent` when it does not set it. */
function numberSet(copy: CopyObjectOperation, field: string, absent: number): number {
  const value = copy.set.find((change) => change.field.join(".") === field)?.value;
  return float32Of(value) ?? absent;
}

/**
 * The twin that `own`, the zone of a floor, needs because of `other`, the zone of another floor. Null: it needs none.
 *
 * The game applies one zone at a time: the one whose middle is the nearest to the player. In a wide floor, far from the
 * middle of its zone, the zone of another floor can be nearer, and the fog comes back.
 *
 * The twin is at the height of `own`, straight above or under the middle of `other`, and it goes around the whole box
 * of `own`. So the nearest zone is always one of the player's own floor.
 */
function fogTwin(own: FogZone, other: FogZone): ZonePlace | null {
  const heightApart = Math.abs(own.position[1] - other.position[1]);
  // The middle of the other zone, seen from the box of this one and in its directions.
  const [x, , z] = turnPoint([other.position[0] - own.position[0], 0, other.position[2] - own.position[2]], [0, 0, 0], -own.turn);
  // Half the sides of the box. The zone is larger than its box (FOG_BALL_WIDTH).
  const halfWidth = (own.scale[0] * HALF_ZONE) / FOG_BALL_WIDTH;
  const halfHeight = (own.scale[1] * HALF_ZONE) / FOG_BALL_HEIGHT;
  const halfDepth = (own.scale[2] * HALF_ZONE) / FOG_BALL_WIDTH;
  // How much nearer to the other middle a place of the box can be, without the heights. It compares squares of
  // distances.
  const nearer = 2 * (halfWidth * Math.abs(x) + halfDepth * Math.abs(z)) - x * x - z * z;
  if (nearer <= 2 * heightApart * Math.max(FOG_BETWEEN_FLOORS, heightApart / 2 - halfHeight)) {
    return null;
  }
  const wider = (side: number, offset: number): number => dataNumber(side + (Math.abs(offset) * FOG_BALL_WIDTH) / HALF_ZONE);
  return {
    position: [other.position[0], own.position[1], other.position[2]],
    scale: [wider(own.scale[0], x), own.scale[1], wider(own.scale[2], z)],
    turn: own.turn,
  };
}

/** The twins that the fog zones of a new floor and those of the floors above need (`fogTwin`). */
export function fogTwinOperations(made: readonly FogZone[], above: readonly FogZone[], floor: NewFloor): WrittenOperation[] {
  const pairs = made.flatMap((zone) => above.flatMap((other) => [{ own: zone, other }, { own: other, other: zone }]));
  const twins = pairs.flatMap(({ own, other }) => {
    const twin = fogTwin(own, other);
    return twin === null ? [] : [{ own, other, twin }];
  });
  return twins.map(({ own, other, twin }, index) =>
    copyOfGameObject(FOG_ZONE, destinationIn(floor), `sublayer/fog-twin/${index + 1}`, writtenPoint(twin.position), {
      comment: `MOD: no height fog on floor ${own.floor}, over the middle of floor ${other.floor}'s zone`,
      ...turnAndSize([0, twin.turn, 0], twin.scale),
    }),
  );
}
