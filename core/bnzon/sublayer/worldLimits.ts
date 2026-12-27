/**
 * What stops DK at the edges of a sublayer: its death zone, its invisible wall, and the world border of the level.
 */

import { dataNumber } from "../../formats/numbers.ts";
import { AREA_METRES } from "../../geometry/areaUnit.ts";
import { type AxisIndex, type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import type { BnzonOperation } from "../bnzonTypes.ts";
import type { PatchFloorBox } from "../patchTypes.ts";
import { DEATH_ZONE_BELOW_EXIT, DEATH_ZONE_HEIGHT, DEATH_ZONE_WIDTH, sublayerDeathZone } from "../sublayerShared.ts";
import { TUNNEL_RECIPE_STAGE } from "../tunnels/exitTunnel.ts";
import { copyOfGameObject, type GameObject } from "../writtenCopies.ts";
import type { WrittenOperation } from "../writtenOperations.ts";
import { turnAndSize, writtenFloat, writtenPoint } from "../writtenValues.ts";
import type { FloorAbove } from "./floorAbove.ts";
import { boxCopy, destinationIn, type NewFloor, placed, type Placing } from "./placing.ts";

const HALF_BOX = AREA_METRES / 2;

/** How far under the death zone the exit tunnel ends, in metres. The arrival of the next sublayer goes there. */
const TUBE_UNDER_DEATH_ZONE = 10;
/** How far from its axis an exit tunnel goes, in metres: its hole, then its two layers of stone. */
const EXIT_TUBE_REACH = 25;

/** The area of the Rhinodrome that kills DK when he falls. */
const DEATH_AREA: GameObject = { map: TUNNEL_RECIPE_STAGE, list: "AreaList", id: "bf6fee4e-0789-4304-9b28-6e1a3b9ad0b7" };

/**
 * The world border of the Rhinodrome: a cylinder that DK cannot leave, `metres` of radius for each unit of its scale.
 *
 * It goes far down, so it also stops DK in the sublayers, like a giant invisible wall.
 */
export const WORLD_BORDER = { id: "7b4181d6-9dce-4f00-92e8-469a5f84d82c", axis: [-100, 100], scale: 130, metres: 5 } as const;
/** The smallest scale that a sublayer gives to the world border: as wide as a death zone. */
const WORLD_BORDER_WITH_SUBLAYERS = DEATH_ZONE_WIDTH / AREA_METRES;
/**
 * How far the world border stays beyond the places of a sublayer, in metres. A piece is placed by one of its corners,
 * so this is more than the length of a big piece.
 */
const WORLD_BORDER_MARGIN = 300;

/**
 * The area copied as the invisible wall of a sublayer: DK cannot leave the box. It comes from the Lagoon's second
 * floor.
 *
 * The game does the same. Most of its floors have such a box, and it joins the boxes of two floors with a narrow one
 * around the shaft. DK is free as long as he is inside one of them.
 */
const WALL_AREA: GameObject = { map: "LakeLevelStage", list: "AreaList", id: "8922ffc7-7efd-4d25-a4dd-a678f91f3d10" };
/**
 * The passage between the walls of two floors: how far it goes around the tunnel, and beyond its two ends, in metres.
 */
const PASSAGE_HALF_WIDTH = 40;
const PASSAGE_OVERLAP = 30;
/** The height of the net at the bottom of a wall, in metres. Half of it is inside the wall (`wallNet`). */
const WALL_NET_HEIGHT = 20;
/** A wall always goes this far around the two tunnels, in metres: DK never lands outside it. */
const WALL_AROUND_TUNNELS = PASSAGE_HALF_WIDTH;

const HORIZONTAL_AXES = [0, 2] as const satisfies readonly AxisIndex[];

/**
 * How deep the exit tunnel of a sublayer goes, when its ring is at the height `exitY`: under what kills DK.
 *
 * `killing` is a box of the sublayer that kills DK, with the exit in the same frame. It counts when it reaches the
 * tunnel and goes lower than the death zone that a sublayer has by default.
 */
export function sublayerExitBottom(exitY: number, killing?: { readonly box: PatchFloorBox; readonly exit: Vector3 }): number {
  const usual = exitY - DEATH_ZONE_BELOW_EXIT - DEATH_ZONE_HEIGHT - TUBE_UNDER_DEATH_ZONE;
  if (killing === undefined) {
    return usual;
  }
  const { box, exit } = killing;
  const reachesTunnel = HORIZONTAL_AXES.every((axis) => Math.abs(exit[axis] - box.position[axis]) <= box.scale[axis] * HALF_BOX + EXIT_TUBE_REACH);
  const lowest = exitY + (box.position[1] - box.scale[1] * HALF_BOX - exit[1]) - TUBE_UNDER_DEATH_ZONE;
  return reachesTunnel ? Math.min(usual, lowest) : usual;
}

/** The death zone of a sublayer: the box that its author made, or the usual one under its exit. */
export function deathZoneOf(box: PatchFloorBox | undefined, exit: Vector3): PatchFloorBox {
  const { center, size } = sublayerDeathZone(exit);
  return box ?? { position: center, scale: vectorFrom((axis) => size[axis] / AREA_METRES) };
}

/** A box that kills DK: the death zone of a sublayer, or the net of its wall. */
export function deathZoneOperation(seed: string, comment: string, box: PatchFloorBox, floor: NewFloor): WrittenOperation {
  return boxCopy(DEATH_AREA, floor, seed, box, { comment });
}

/**
 * The invisible wall that a sublayer gets: the box that its author made, made larger when it is too small.
 *
 * It must go around the two tunnels. It must also go down to the middle of the death zone: a fall then ends in the
 * death zone, before the bottom of the wall.
 */
export function wallHolding(box: PatchFloorBox, exit: Vector3, deathZone: PatchFloorBox | undefined): PatchFloorBox {
  const deathZoneMiddle = deathZone?.position[1] ?? sublayerDeathZone(exit).center[1];
  const lowest = vectorFrom((axis) => {
    const around = axis === 1 ? 0 : WALL_AROUND_TUNNELS;
    const side = Math.min(box.position[axis] - box.scale[axis] * HALF_BOX, -around, exit[axis] - around);
    return axis === 1 ? Math.min(side, deathZoneMiddle) : side;
  });
  const highest = vectorFrom((axis) => {
    const around = axis === 1 ? 0 : WALL_AROUND_TUNNELS;
    return Math.max(box.position[axis] + box.scale[axis] * HALF_BOX, around, exit[axis] + around);
  });
  return {
    position: vectorFrom((axis) => dataNumber((lowest[axis] + highest[axis]) / 2)),
    scale: vectorFrom((axis) => dataNumber((highest[axis] - lowest[axis]) / AREA_METRES)),
  };
}

/** Two boxes that differ by less than this, in metres, have the same edge. */
const TOLERANCE = 0.01;

/**
 * The net at the bottom of an invisible wall, or null when the wall needs none.
 *
 * A wall can be wider than the death zone. A fall beside the death zone would then end on the bottom of the wall, with
 * DK alive and stuck. The net kills him there.
 */
export function wallNet(wall: PatchFloorBox, deathZone: PatchFloorBox): PatchFloorBox | null {
  const deathZoneIsUnderAll = HORIZONTAL_AXES.every(
    (axis) => Math.abs(wall.position[axis] - deathZone.position[axis]) + wall.scale[axis] * HALF_BOX <= deathZone.scale[axis] * HALF_BOX + TOLERANCE,
  );
  if (deathZoneIsUnderAll) {
    return null;
  }
  const [x, y, z] = wall.position;
  const bottom = dataNumber(y - wall.scale[1] * HALF_BOX);
  return { position: [x, bottom, z], scale: [wall.scale[0], WALL_NET_HEIGHT / AREA_METRES, wall.scale[2]] };
}

/** The invisible wall of a sublayer, and the passage around the tunnel that joins it to the wall of the floor above. */
export function worldWallOperations(box: PatchFloorBox, above: FloorAbove, floor: NewFloor): WrittenOperation[] {
  const [x, ring, z] = above.exit.position;
  const top = ring + PASSAGE_OVERLAP;
  const bottom = above.bottom - PASSAGE_OVERLAP;
  const width = (PASSAGE_HALF_WIDTH * 2) / AREA_METRES;
  const passageScale: Vector3 = [width, dataNumber((top - bottom) / AREA_METRES), width];
  return [
    boxCopy(WALL_AREA, floor, "world-wall", box, { comment: `MOD: invisible wall of floor ${floor.number} (DK cannot leave this box)` }),
    // The passage follows the tunnel above, so it is a place of the map, not of the sublayer.
    copyOfGameObject(WALL_AREA, destinationIn(floor), "sublayer/world-wall-passage", writtenPoint([x, dataNumber((top + bottom) / 2), z]), {
      comment: `MOD: the way down to floor ${floor.number} (joins its invisible wall to the floor above's)`,
      ...turnAndSize([0, 0, 0], passageScale),
    }),
  ];
}

/**
 * The scale of the world border that stays beyond a sublayer without a wall of its own. It is never less than `above`,
 * the scale that the border has already.
 *
 * It counts the floor area, the exit, and every element, even the ones outside the floor area. So several sublayers
 * that go the same way make the border wider one after the other.
 */
export function worldBorderAround(floorArea: PatchFloorBox, placing: Placing, exit: Vector3, operations: readonly BnzonOperation[], above: number): number {
  const fromAxis = ([x, , z]: Vector3): number => Math.hypot(x - WORLD_BORDER.axis[0], z - WORLD_BORDER.axis[1]);
  const floorAreaReach = fromAxis(placed(floorArea.position, placing)) + Math.hypot(floorArea.scale[0], floorArea.scale[2]) * HALF_BOX;
  const places = operations.map(placeOf).filter((place) => place !== null);
  const reach = Math.max(fromAxis(exit), floorAreaReach, ...places.map(fromAxis));
  return Math.max(above, WORLD_BORDER_WITH_SUBLAYERS, Math.ceil((reach + WORLD_BORDER_MARGIN) / WORLD_BORDER.metres));
}

/** Where an operation puts its object, or null when it puts none. */
function placeOf(operation: BnzonOperation): Vector3 | null {
  if ("moveTo" in operation) {
    return operation.moveTo ?? null;
  }
  return "position" in operation ? (operation.position ?? null) : null;
}

/**
 * The operations that make the world border wider, from the scale `before` to `after`. None when it does not change.
 */
export function worldBorderOperations(before: number, after: number, floor: NewFloor): WrittenOperation[] {
  if (before === after) {
    return [];
  }
  return ["Scale.X", "Scale.Z"].map((field) => ({
    operation: "setField",
    map: floor.map,
    scenarios: floor.scenarios,
    list: "AreaList",
    objectId: WORLD_BORDER.id,
    field,
    expected: writtenFloat(before),
    value: writtenFloat(after),
  }));
}
