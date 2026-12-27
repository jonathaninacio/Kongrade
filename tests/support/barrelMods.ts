/** Mods with barrels, for the tests of the Barrel block. */

import type { Vector3 } from "../../core/geometry/vector3.ts";
import { newBarrel, withBarrel, withBarrelPartMoved } from "../../editor/viewer/blocks/barrel/barrelBlock.ts";
import { barrelOf, type BarrelShot, withAlone, withTarget } from "../../editor/viewer/blocks/barrel/barrelShot.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { withTidiedPlacements } from "../../editor/viewer/document/movePlacements.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { INFO } from "./exportedMods.ts";
import { elementWithId, lastElement } from "./modElements.ts";

/** A level of the game with one barrel on its base. The barrel is at `at`, and lands DK at `landing`. */
export function withOneBarrel(at: Vector3, landing: Vector3): { document: ModDocument; barrel: ModPlacement } {
  const placed = withPlacement(withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO), newBarrel(at));
  const id = lastElement(placed).id;
  const document = withBarrelPartMoved(placed, id, "landing", landing);
  return { document, barrel: elementWithId(document, id) };
}

/** A level of the game with `count` barrels without a base. They are 10 m up, and 20 m apart along +X. */
export function withBarrels(count: number): { document: ModDocument; ids: string[] } {
  let document = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  for (let index = 0; index < count; index++) {
    document = withPlacement(document, newBarrel([index * 20, 10, 0]));
    const id = lastElement(document).id;
    document = withBarrel(document, id, withAlone(barrelOf(elementWithId(document, id)), true));
  }
  return { document, ids: document.placements.map((placement) => placement.id) };
}

export const shotOfBarrel = (document: ModDocument, id: string): BarrelShot => barrelOf(elementWithId(document, id));

/** A mod with a barrel that shoots into another. It is in the form that each change gives it. */
export const shootingInto = (document: ModDocument, from: string, to: string): ModDocument => withTidiedPlacements(withBarrel(
  document,
  from,
  withTarget(shotOfBarrel(document, from), { kind: "barrel", id: to }),
));
