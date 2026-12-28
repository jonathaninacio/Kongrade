/**
 * Copies elements of a mod, and pastes them in the same mod or in another one.
 */

import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import { type BarrelShot, withTarget } from "../blocks/barrel/barrelShot.ts";
import { TUNNEL_IN_KEY, TUNNEL_OUT_KEY } from "../blocks/blockKeys.ts";
import { isFixedPlacement, isReturnCannon } from "../blocks/sublayer/sublayerParts.ts";
import { hasExitTunnel } from "../blocks/sublayer/tunnels.ts";
import { nextGroupName } from "./groups.ts";
import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { nextPlacementId, withEachPlacement, withPlacement } from "./placementList.ts";

/** What "Copy" keeps. A sublayer has only one of each floor box and of each camera, so they are never copied. */
export function copiedPlacements({ placements }: ModDocument, ids: readonly string[]): ModPlacement[] {
  return placements.filter((placement) => ids.includes(placement.id) && !isFixedPlacement(placement));
}

/** The point of the elements that goes under the mouse: in their middle, at the height of the lowest one. */
export function pasteAnchor(placements: readonly Pick<ModPlacement, "position">[]): Vector3 {
  const places = placements.map(({ position }) => position);
  const middle = (axis: 0 | 2): number => places.reduce((sum, place) => sum + place[axis], 0) / places.length;
  return [middle(0), Math.min(...places.map(([, height]) => height)), middle(2)];
}

/**
 * The mod with copies of these elements, moved by `offset`. A group that is copied whole gives a new group. A barrel
 * shoots to the copy of its target. When its target was not copied, it shoots to the place where it landed.
 *
 * `ids` are the ids of the new elements.
 */
export function withPastedPlacements(
  document: ModDocument,
  copied: readonly ModPlacement[],
  offset: Vector3,
): { readonly document: ModDocument; readonly ids: string[] } {
  const groups = newGroups(document, copied);
  const newIds = new Map<string, string>();
  let pasted = document;
  for (const placement of copied.filter(({ assetKey }) => assetKey !== TUNNEL_IN_KEY)) {
    if (isOnlyOne(pasted, placement)) {
      continue;
    }
    const group = placement.group === undefined ? undefined : groups.get(placement.group);
    newIds.set(placement.id, nextPlacementId(pasted));
    pasted = withPlacement(pasted, { ...movedBy(placement, offset), group, baked: group === undefined ? undefined : placement.baked });
  }
  const ids = [...newIds.values()];
  const withNewTarget = (placement: ModPlacement): ModPlacement =>
    ids.includes(placement.id) && placement.barrel !== undefined ? { ...placement, barrel: shotToCopy(placement.barrel, newIds) } : placement;
  return { document: withEachPlacement(pasted, withNewTarget), ids };
}

/** True for a tunnel OUT or a return cannon when the mod has its own: it cannot have two. */
function isOnlyOne(document: ModDocument, placement: ModPlacement): boolean {
  return placement.assetKey === TUNNEL_OUT_KEY ? hasExitTunnel(document) : isReturnCannon(placement) && document.placements.some(isReturnCannon);
}

/** The name of the new group of each group that is copied whole. */
function newGroups(document: ModDocument, copied: readonly ModPlacement[]): Map<string, string> {
  const names = copied.flatMap(({ group }) => group ?? []);
  const whole = [...new Set(names)].filter((name) => names.indexOf(name) !== names.lastIndexOf(name));
  return new Map(whole.map((name, index) => [name, nextGroupName(document, index)]));
}

function movedBy(placement: ModPlacement, offset: Vector3): ModPlacement {
  const moved = (point: Vector3): Vector3 => mapVector(point, (value, axis) => value + offset[axis]);
  const { position, target, barrel, lookAt } = placement;
  return {
    ...placement,
    position: moved(position),
    target: target === undefined ? undefined : { ...target, position: moved(target.position) },
    barrel: barrel === undefined ? undefined : { ...barrel, landing: moved(barrel.landing) },
    lookAt: lookAt === undefined ? undefined : moved(lookAt),
  };
}

function shotToCopy(shot: BarrelShot, newIds: ReadonlyMap<string, string>): BarrelShot {
  const id = shot.to === undefined ? undefined : newIds.get(shot.to.id);
  return withTarget(shot, shot.to === undefined || id === undefined ? null : { ...shot.to, id });
}
