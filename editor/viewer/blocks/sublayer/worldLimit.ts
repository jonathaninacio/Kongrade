/**
 * The world limit of a sublayer: how far the player can go.
 *
 * The invisible wall is the box that the player cannot leave. The other large boxes are in the same group: the floor
 * area, the map border, the death zone and the block of the mood. They follow the wall when it is moved or stretched.
 */

import { sublayerDeathZone, sublayerWorldWall } from "../../../../core/bnzon/sublayerShared.ts";
import { dataNumber } from "../../../../core/formats/numbers.ts";
import { AREA_METRES } from "../../../../core/geometry/areaUnit.ts";
import { mapVector, type Vector3 } from "../../../../core/geometry/vector3.ts";
import { GROUP_NAME, groupMembers, groupNames, nextGroupName } from "../../document/groups.ts";
import type { ModDocument, ModPlacement, SublayerDocument } from "../../document/modDocument.ts";
import { isWorldResetBlock } from "../../mood/worldMood.ts";
import { numberWithin } from "../blockSizes.ts";
import { floorBoxOf, withFloorBox } from "./floorBoxes.ts";

/** The first name of the group. */
export const WORLD_LIMIT_GROUP = "World limit";

/** The smallest and the largest side of the invisible wall, in metres. */
export const WORLD_LIMIT_SIZE_LIMITS = [50, 20000] as const;

export interface WorldLimit {
  /** The name of the group. */
  readonly group: string;
  readonly wall: ModPlacement;
  /** All the boxes that follow the wall. The first one is the wall itself. */
  readonly boxes: readonly ModPlacement[];
}

/** True for the boxes that go around the whole sublayer. */
function isWorldLimitBox(placement: ModPlacement): boolean {
  const box = floorBoxOf(placement);
  return isWorldResetBlock(placement) || (box !== null && box !== "landing");
}

/** Null when the invisible wall is in no group. */
export function worldLimitOf(document: ModDocument): WorldLimit | null {
  const wall = document.placements.find((placement) => floorBoxOf(placement) === "worldWall");
  const group = wall?.group;
  if (wall === undefined || group === undefined || groupMembers(document, group).length === 0) {
    return null;
  }
  const others = document.placements.filter((placement) => placement !== wall && placement.group === group && isWorldLimitBox(placement));
  return { group, wall, boxes: [wall, ...others] };
}

/**
 * The sublayer with its invisible wall and its death zone. When it has them already, nothing changes.
 *
 * `isOldSession` is for a sublayer made before Kongrade had them. The wall then goes around all its elements, so that
 * the player can still go everywhere.
 */
export function withWorldLimit(document: SublayerDocument, isOldSession = false): SublayerDocument {
  const has = (name: "worldWall" | "deathZone"): boolean => document.placements.some((placement) => floorBoxOf(placement) === name);
  if (has("worldWall") && has("deathZone")) {
    return document;
  }
  const { arrival, exit, placements } = document;
  const insidePlaces = isOldSession ? [arrival, exit, ...placements].map(({ position }) => position) : [];
  const wall = scaledBox(sublayerWorldWall(arrival.position, exit.position, insidePlaces));
  const deathZone = scaledBox(sublayerDeathZone(exit.position));
  return withBoxesGrouped(withFloorBox(withFloorBox(document, "worldWall", wall), "deathZone", deathZone));
}

function scaledBox({ center, size }: { readonly center: Vector3; readonly size: Vector3 }): Pick<ModPlacement, "position" | "scale"> {
  return { position: center, scale: mapVector(size, (side) => dataNumber(side / AREA_METRES)) };
}

/** Puts the boxes in one group. A box that is in a group with other elements stays there: the user made that group. */
function withBoxesGrouped(document: SublayerDocument): SublayerDocument {
  const hasOnlyBoxes = (group: string): boolean => document.placements.every((placement) => placement.group !== group || isWorldLimitBox(placement));
  const boxes = new Set(document.placements.filter((placement) =>
    isWorldLimitBox(placement) && (placement.group === undefined || hasOnlyBoxes(placement.group))));
  const group = nameOfBoxGroup(document, boxes);
  return { ...document, placements: document.placements.map((placement) => (boxes.has(placement) ? { ...placement, group } : placement)) };
}

/** The name that the user gave to the group of the boxes, or else the usual one. */
function nameOfBoxGroup(document: SublayerDocument, boxes: ReadonlySet<ModPlacement>): string {
  const chosen = [...boxes].map(({ group }) => group).find((group) => group !== undefined && !GROUP_NAME.test(group));
  return chosen ?? (groupNames(document).includes(WORLD_LIMIT_GROUP) ? nextGroupName(document) : WORLD_LIMIT_GROUP);
}

/**
 * The mod with its world limit moved or stretched. The other boxes are moved and stretched like the wall. The sizes are
 * in metres.
 */
export function withWorldLimitChanged(
  document: ModDocument,
  change: { readonly center?: Vector3 | undefined; readonly size?: Vector3 | undefined },
): ModDocument {
  const limit = worldLimitOf(document);
  if (limit === null) {
    return document;
  }
  const { wall, boxes } = limit;
  const center = change.center ?? wall.position;
  const factors = mapVector(wall.scale, (side, axis) => {
    const wanted = change.size?.[axis];
    return wanted === undefined || !Number.isFinite(wanted) ? 1 : numberWithin(Math.abs(wanted), WORLD_LIMIT_SIZE_LIMITS) / (side * AREA_METRES);
  });
  const stretched = (box: ModPlacement): ModPlacement => ({
    ...box,
    position: mapVector(box.position, (value, axis) => dataNumber(center[axis] + (value - wall.position[axis]) * factors[axis])),
    scale: mapVector(box.scale, (side, axis) => dataNumber(side * factors[axis])),
  });
  const placements = document.placements.map((placement) => (boxes.includes(placement) ? stretched(placement) : placement));
  return withWorldLimitCovered({ ...document, placements }, new Map(boxes.map((box) => [box.id, box])));
}

/**
 * The mod just after its world limit changed, with boxes that still go around everything inside the wall. `before` has
 * the boxes as they were, by their id.
 *
 * The block of the mood, the floor area and the map border are smaller than the wall. When the wall becomes smaller,
 * they keep their size until they are as large as the wall. Otherwise a wall of 200 m would leave light and music in
 * its middle only.
 */
export function withWorldLimitCovered(document: ModDocument, before: ReadonlyMap<string, Pick<ModPlacement, "scale">>): ModDocument {
  const limit = worldLimitOf(document);
  if (limit === null || !before.has(limit.wall.id)) {
    return document;
  }
  const covering = new Set(limit.boxes.filter((box) => box !== limit.wall && floorBoxOf(box) !== "deathZone"));
  const placements = document.placements.map((placement) => {
    const old = covering.has(placement) ? before.get(placement.id) : undefined;
    return old === undefined ? placement : coveringBox(placement, old.scale, limit.wall);
  });
  return { ...document, placements };
}

/**
 * The box, at least as large as it was before, but not larger than the wall. A box that grows stays inside the wall.
 */
function coveringBox(box: ModPlacement, oldScale: Vector3, wall: ModPlacement): ModPlacement {
  const scale = mapVector(box.scale, (side, axis) => Math.max(side, Math.min(oldScale[axis], wall.scale[axis])));
  const position = mapVector(box.position, (value, axis) => {
    if (scale[axis] === box.scale[axis]) {
      return value;
    }
    const room = Math.max(0, ((wall.scale[axis] - scale[axis]) * AREA_METRES) / 2);
    return numberWithin(value, [wall.position[axis] - room, wall.position[axis] + room]);
  });
  return { ...box, position, scale };
}
