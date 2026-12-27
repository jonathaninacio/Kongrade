/**
 * The cannon that sends DK back to the floor above.
 */

import { dataNumber } from "../../formats/numbers.ts";
import { DEGREES } from "../../geometry/angles.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { AddReturnCannonOperation } from "../bnzonTypes.ts";
import { CANNON_PRELOAD, cannonCopies } from "../cannonRecipe.ts";
import type { PatchTunnel } from "../patchTypes.ts";
import { wrapDegrees } from "../turnAround.ts";
import type { WrittenOperation } from "../writtenOperations.ts";
import { destinationIn, mapOf, type NewFloor, placed } from "./placing.ts";

/**
 * How far from the middle of the tunnel above the cannon lands DK, in metres: on the rim, which goes from 15 to 18.2.
 */
const LANDING_FROM_AXIS = 17.5;

/** Where a return cannon lands DK: on the rim of the tunnel above, on the side that the tunnel does not face. */
export function returnCannonLanding(exit: PatchTunnel): Vector3 {
  const turn = exit.direction * DEGREES;
  const [x, y, z] = exit.position;
  return [dataNumber(x - Math.sin(turn) * LANDING_FROM_AXIS), y, dataNumber(z - Math.cos(turn) * LANDING_FROM_AXIS)];
}

/** The operations that make a return cannon of the sublayer. It lands DK at `landing`, a place of the map. */
export function returnCannonOperations(cannon: AddReturnCannonOperation, landing: Vector3, floor: NewFloor): WrittenOperation[] {
  return [
    ...cannonCopies(
      {
        seed: cannon.idSeed,
        position: placed(cannon.position, floor.placing),
        rotationY: wrapDegrees(cannon.rotationY + floor.placing.turn),
        landing: { at: landing },
        comments: { cannon: "MOD: return cannon (up to the floor above)", ground: "MOD: return cannon's ground (keeps it open)" },
      },
      destinationIn(floor),
    ),
    { operation: "addPreloadEntries", ...mapOf(floor), entries: CANNON_PRELOAD },
  ];
}
