/**
 * Puts a sublayer mod under the floor above it. Kongrade Patcher does it at installation.
 *
 * The places of a sublayer are measured from its arrival tunnel. The patcher turns the sublayer so that its arrival
 * faces the same way as the exit of the floor above, and it moves the arrival to the bottom of that exit. Everything in
 * the
 * sublayer follows. The result is a patch for the map of the floor above.
 *
 * The patcher also adds what a mod does not contain:
 *   - what makes it a floor of the level, with the next number (core/bnzon/sublayer/floorPieces.ts);
 *   - its exit tunnel (core/bnzon/tunnels/tunnelOperations.ts), open when another mod follows, else closed;
 *   - its limits: a death zone and an invisible wall (core/bnzon/sublayer/worldLimits.ts);
 *   - its return cannons, which land DK on the floor above (core/bnzon/sublayer/returnCannon.ts);
 *   - what keeps the height fog out of each floor (core/bnzon/sublayer/fogZones.ts).
 */

import { errorMessage } from "../errorMessage.ts";
import { dataNumber } from "../formats/numbers.ts";
import type { Vector3 } from "../geometry/vector3.ts";
import type { BnzonOperation } from "./bnzonTypes.ts";
import { checkedOperations } from "./checkedOperations.ts";
import type { BnzonPatch, PatchFloorBox, PatchTunnel } from "./patchTypes.ts";
import type { FloorAbove } from "./sublayer/floorAbove.ts";
import { defaultFloorBoxes, floorOperations } from "./sublayer/floorPieces.ts";
import { fogTwinOperations, type FogZone, fogZonesOf } from "./sublayer/fogZones.ts";
import { placedOperation } from "./sublayer/placedOperation.ts";
import { type NewFloor, placed, type Placing } from "./sublayer/placing.ts";
import { returnCannonLanding, returnCannonOperations } from "./sublayer/returnCannon.ts";
import {
  deathZoneOf,
  deathZoneOperation,
  sublayerExitBottom,
  wallHolding,
  wallNet,
  worldBorderAround,
  worldBorderOperations,
  worldWallOperations,
} from "./sublayer/worldLimits.ts";
import type { ExitStopper, ExitTunnel } from "./tunnels/exitTunnel.ts";
import { exitOperations, exitPieceName } from "./tunnels/tunnelOperations.ts";
import { exitTubeTop, stopperOperation } from "./tunnels/tunnelPieces.ts";
import { wrapDegrees } from "./turnAround.ts";
import type { WrittenOperation } from "./writtenOperations.ts";

/**
 * A sublayer put in the game: its patch, now for the map of the floor above, and the floor it makes for the next one.
 */
export interface PlacedSublayer {
  readonly patch: BnzonPatch;
  readonly floor: FloorAbove;
  /** What closes its open exit when none of its pieces puts some ground there. Null when the exit is already closed. */
  readonly stopper: ExitStopper | null;
}

/** The boxes that stop DK in a sublayer, measured from its arrival. */
interface Limits {
  readonly deathZone: PatchFloorBox;
  /** Null in a mod made before the walls: the border of the whole level is then made wider. */
  readonly wall: PatchFloorBox | null;
  readonly net: PatchFloorBox | null;
}

/** Puts the sublayer `patch` under `above`. `plugged`: no mod follows it, so its exit is closed. */
export function placeSublayer(patch: BnzonPatch, above: FloorAbove, plugged: boolean): PlacedSublayer {
  const { exit } = patch.tunnels;
  if (patch.kind !== "sublayer" || exit === null) {
    throw new Error(`"${patch.name}" is not a sublayer mod with an exit tunnel.`);
  }
  const floor: NewFloor = {
    map: above.map,
    scenarios: above.scenarios,
    number: above.floor + 1,
    index: above.floorIndex + 1,
    placing: placingUnder(patch, above),
  };
  const boxes = patch.floorBoxes ?? defaultFloorBoxes(exit.position);
  const limits = limitsOf(boxes, exit.position);
  const placedExit = tunnelInMap(exit, floor.placing);
  const bottom = exitBottom(limits, exit.position, placedExit.position[1]);
  const tunnel: ExitTunnel = { tunnel: placedExit, scenarios: floor.scenarios, seed: "sublayer-exit", pieceName: exitPieceName(patch), bottom, isFirst: false };

  const own = placedOperations(patch, floor);
  const fogZones = fogZonesOf(own, floor.number);
  const worldBorder =
    limits.wall === null ? worldBorderAround(boxes.floorArea, floor.placing, placedExit.position, own, above.worldBorder) : above.worldBorder;
  const added: WrittenOperation[] = [
    ...returnCannons(patch, above, floor),
    ...(limits.wall === null ? worldBorderOperations(above.worldBorder, worldBorder, floor) : worldWallOperations(limits.wall, above, floor)),
    ...floorOperations(boxes, patch, floor),
    ...deathZoneOperations(limits, floor),
    ...fogTwinOperations(fogZones, above.fogZones, floor),
    ...exitOperations(tunnel, plugged),
  ];
  const place = { map: above.map, scenario: above.scenario };
  return {
    patch: {
      ...patch,
      ...place,
      kind: "map",
      scenarios: above.scenarios,
      tunnels: { arrival: null, exit: null },
      // The added operations come first: a banana of the sublayer needs the line of its floor in the list of bananas.
      operations: [...checkedOperations(patch, place, added), ...own],
    },
    floor: floorBelow(above, floor, { exit: placedExit, bottom, worldBorder, fogZones }),
    stopper: plugged ? null : stopperOf(tunnel, checkedOperations(patch, place, [stopperOperation(tunnel)])),
  };
}

/** Turns the sublayer so that its arrival faces as the exit above, and moves its arrival to the bottom of that exit. */
function placingUnder(patch: BnzonPatch, above: FloorAbove): Placing {
  const [x, , z] = above.exit.position;
  return { offset: [x, above.bottom, z], turn: wrapDegrees(above.exit.direction - (patch.tunnels.arrival?.direction ?? 0)) };
}

function tunnelInMap(tunnel: PatchTunnel, placing: Placing): PatchTunnel {
  return { ...tunnel, position: placed(tunnel.position, placing), direction: wrapDegrees(tunnel.direction + placing.turn) };
}

function limitsOf(boxes: Pick<NonNullable<BnzonPatch["floorBoxes"]>, "worldWall" | "deathZone">, exit: Vector3): Limits {
  const deathZone = deathZoneOf(boxes.deathZone, exit);
  const wall = boxes.worldWall === undefined ? null : wallHolding(boxes.worldWall, exit, boxes.deathZone);
  return { deathZone, wall, net: wall === null ? null : wallNet(wall, deathZone) };
}

/**
 * How deep the exit tunnel goes: under everything that kills DK on its way. `exitY` is the height of its ring in the
 * map.
 */
function exitBottom(limits: Limits, exit: Vector3, exitY: number): number {
  const killing = [limits.deathZone, limits.net].filter((box) => box !== null);
  return dataNumber(Math.min(...killing.map((box) => sublayerExitBottom(exitY, { box, exit }))));
}

/** The sublayer's own operations, in the map of the floor above. */
function placedOperations(patch: BnzonPatch, floor: NewFloor): BnzonOperation[] {
  return patch.operations.flatMap((operation, index) => {
    try {
      return placedOperation(operation, floor) ?? [];
    } catch (error: unknown) {
      throw new Error(`"${patch.name}", operation ${index + 1}: ${errorMessage(error)}`);
    }
  });
}

function returnCannons(patch: BnzonPatch, above: FloorAbove, floor: NewFloor): WrittenOperation[] {
  const landing = returnCannonLanding(above.exit);
  return patch.operations.flatMap((operation) => (operation.operation === "addReturnCannon" ? returnCannonOperations(operation, landing, floor) : []));
}

function deathZoneOperations({ deathZone, net }: Limits, floor: NewFloor): WrittenOperation[] {
  return [
    deathZoneOperation("death-zone", "MOD: sublayer death zone (catches a fall off the level)", deathZone, floor),
    ...(net === null ? [] : [deathZoneOperation("world-wall-net", "MOD: the net of the invisible wall (a fall beside the death zone ends here)", net, floor)]),
  ];
}

/** The new floor, as the next sublayer sees it. */
function floorBelow(
  above: FloorAbove,
  floor: NewFloor,
  made: { readonly exit: PatchTunnel; readonly bottom: number; readonly worldBorder: number; readonly fogZones: readonly FogZone[] },
): FloorAbove {
  return { ...above, ...made, floor: floor.number, floorIndex: floor.index, fogZones: [...above.fogZones, ...made.fogZones] };
}

function stopperOf({ tunnel }: ExitTunnel, [piece]: readonly BnzonOperation[]): ExitStopper | null {
  return piece?.operation === "addVoxelPiece" ? { tube: exitTubeTop(tunnel), piece } : null;
}
