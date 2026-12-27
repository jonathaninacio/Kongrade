/**
 * The barrels that shoot to another barrel, or to an element of the mod.
 *
 * Barrels that shoot to each other make a chain. The game keeps each barrel inside the one before it, so a chain can
 * never come back to its start. Only a barrel without a base can come after another one: on a base, the player lands
 * beside the barrel.
 */

import { dataNumber } from "../../../../core/formats/numbers.ts";
import { pointOn } from "../../../../core/geometry/affine.ts";
import { mapVector, type Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement } from "../../document/modDocument.ts";
import { aimedBarrel, isBarrel } from "./barrelBlock.ts";
import { shootsRightAt } from "./barrelFlight.ts";
import { barrelOf, type BarrelTarget, withTarget } from "./barrelShot.ts";

type PlacementsById = ReadonlyMap<string, ModPlacement>;

/** The barrels that this one can shoot to. */
export function nextBarrels({ placements }: ModDocument, id: string): ModPlacement[] {
  const byId = new Map(placements.map((placement) => [placement.id, placement]));
  const from = byId.get(id);
  // The barrel that it shoots to now stays in the list, even when it was moved too far.
  const canReach = (target: ModPlacement): boolean => from === undefined || nextOf(byId, id) === target.id || shootsRightAt(from, target.position);
  return placements.filter((placement) => takesPlayerIn(placement) && !chainReaches(byId, placement.id, id) && canReach(placement));
}

function takesPlayerIn(placement: ModPlacement): boolean {
  return isBarrel(placement) && barrelOf(placement).alone === true;
}

/** The id of the barrel after this one. Null when there is none. */
function nextOf(byId: PlacementsById, id: string): string | null {
  const to = byId.get(id)?.barrel?.to;
  return to?.kind === "barrel" ? to.id : null;
}

/** True when the chain that starts at `from` goes through `to`. */
function chainReaches(byId: PlacementsById, from: string, to: string): boolean {
  const seen = new Set<string>();
  for (let id: string | null = from; id !== null && !seen.has(id); id = nextOf(byId, id)) {
    if (id === to) {
      return true;
    }
    seen.add(id);
  }
  return false;
}

/**
 * The barrels, from the last one of each chain to the first one. The patch makes a barrel after the one that it has
 * inside.
 */
export function lastOfChainFirst<Barrel extends Pick<ModPlacement, "id" | "barrel">>(barrels: readonly Barrel[]): Barrel[] {
  const byId = new Map(barrels.map((barrel) => [barrel.id, barrel]));
  const ordered = new Set<Barrel>();
  const addWithNext = (barrel: Barrel, before: ReadonlySet<string>): void => {
    const to = barrel.barrel?.to;
    const next = to?.kind === "barrel" && !before.has(to.id) ? byId.get(to.id) : undefined;
    if (next !== undefined && !ordered.has(next)) {
      addWithNext(next, new Set([...before, next.id]));
    }
    ordered.add(barrel);
  };
  barrels.forEach((barrel) => addWithNext(barrel, new Set([barrel.id])));
  return [...ordered];
}

/**
 * The mod with the landing of each barrel on what it shoots to, wherever that is now. A barrel that cannot shoot to it
 * any more shoots to the place where it landed. When nothing changes, it is the same object.
 */
export function withBarrelsFollowing(document: ModDocument): ModDocument {
  const byId = new Map(document.placements.map((placement) => [placement.id, placement]));
  let hasChanged = false;
  for (const { id } of document.placements) {
    const placement = byId.get(id);
    const followed = placement === undefined ? undefined : followedBarrel(byId, placement);
    if (followed !== undefined && followed !== placement) {
      byId.set(id, followed);
      hasChanged = true;
    }
  }
  return hasChanged ? { ...document, placements: document.placements.map((placement) => byId.get(placement.id) ?? placement) } : document;
}

/** The same object when the barrel is already right. */
function followedBarrel(byId: PlacementsById, placement: ModPlacement): ModPlacement {
  const { id, barrel } = placement;
  const to = barrel?.to;
  if (barrel === undefined || to === undefined) {
    return placement;
  }
  const landing = landingOn(byId, id, to);
  if (landing === null) {
    return aimedBarrel({ ...placement, barrel: withTarget(barrel, null) });
  }
  const isThere = landing.every((value, axis) => value === barrel.landing[axis]);
  return isThere ? placement : aimedBarrel({ ...placement, barrel: { ...barrel, landing } });
}

/** Where a barrel lands on its target. Null when it cannot shoot to it any more. */
function landingOn(byId: PlacementsById, id: string, to: BarrelTarget): Vector3 | null {
  const target = byId.get(to.id);
  if (target === undefined) {
    return null;
  }
  if (to.kind === "element") {
    return isBarrel(target) ? null : mapVector(pointOn(target, to.point), dataNumber);
  }
  return takesPlayerIn(target) && !chainReaches(byId, to.id, id) ? mapVector(target.position, dataNumber) : null;
}
