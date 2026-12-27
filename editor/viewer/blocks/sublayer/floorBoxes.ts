/**
 * The boxes that make a sublayer a floor of its level.
 *
 * - The floor area says where the floor is. The game then knows its music and its mood.
 * - The map border says what the map of the floor shows.
 * - The landing is where the player lands. The game shows the floor when he does.
 * - The invisible wall is the box that the player cannot leave.
 * - The death zone, under the sublayer, catches a player who falls.
 *
 * Every sublayer has the five of them, so the user cannot delete them. He can move and stretch them, but not turn them.
 */

import { AREA_METRES } from "../../../../core/geometry/areaUnit.ts";
import { stepBetween, type Vector3, vectorFrom } from "../../../../core/geometry/vector3.ts";
import type { ModPlacement, SublayerDocument } from "../../document/modDocument.ts";
import { withPinnedPlacement } from "../../document/placementList.ts";
import { FLOOR_BOX_KEYS, FLOOR_BOX_LABELS, FLOOR_BOX_NAMES, type FloorBoxName } from "../blockKeys.ts";

/** The place and the size of a box. The scale is in tens of metres. */
type BoxPlace = Pick<ModPlacement, "position" | "scale">;

const LANDING_SCALE: Vector3 = [6, 2, 6];
/** The floor area and the map border are this much larger than the space between the two tunnels, in metres. */
const SPACE_AROUND_TUNNELS = 100;
/** The smallest side of these two boxes, in tens of metres. */
const SMALLEST_SIDE = 30;

/** Which box an element is. Null: it is something else. */
export function floorBoxOf({ assetKey }: Pick<ModPlacement, "assetKey">): FloorBoxName | null {
  return FLOOR_BOX_NAMES.find((name) => FLOOR_BOX_KEYS[name] === assetKey) ?? null;
}

/** The sublayer with its floor area, its map border and its landing. The ones that it has already do not change. */
export function withFloorBoxes(document: SublayerDocument): SublayerDocument {
  const aroundTunnels = boxAroundTunnels(document);
  const { arrival, exit } = document;
  const landing: BoxPlace = { position: [arrival.position[0], exit.position[1], arrival.position[2]], scale: LANDING_SCALE };
  return withFloorBox(withFloorBox(withFloorBox(document, "floorArea", aroundTunnels), "mapBorder", aroundTunnels), "landing", landing);
}

/** A cube around the two tunnels. */
function boxAroundTunnels({ arrival, exit }: SublayerDocument): BoxPlace {
  const space = Math.max(...stepBetween(arrival.position, exit.position).map(Math.abs));
  const side = Math.max(SMALLEST_SIDE, Math.round((space + SPACE_AROUND_TUNNELS) / AREA_METRES));
  return { position: vectorFrom((axis) => (arrival.position[axis] + exit.position[axis]) / 2), scale: [side, side, side] };
}

/** The sublayer with one of its boxes. When it has the box already, nothing changes. */
export function withFloorBox(document: SublayerDocument, name: FloorBoxName, place: BoxPlace): SublayerDocument {
  return document.placements.some((placement) => floorBoxOf(placement) === name)
    ? document
    : withPinnedPlacement(document, { assetKey: FLOOR_BOX_KEYS[name], label: FLOOR_BOX_LABELS[name], rotation: [0, 0, 0], ...place });
}
