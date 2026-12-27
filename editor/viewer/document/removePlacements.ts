/**
 * Takes elements out of a mod, and gives them other names. The floor boxes and the cameras of a sublayer cannot be
 * deleted, and they keep their name.
 */

import { isFixedPlacement } from "../blocks/sublayer/sublayerParts.ts";
import { withGroupsTidied } from "./groups.ts";
import type { ModDocument } from "./modDocument.ts";
import { withPlacementChanged } from "./placementList.ts";

export function withoutPlacements(document: ModDocument, ids: readonly string[]): ModDocument {
  const placements = document.placements.filter((placement) => !ids.includes(placement.id) || isFixedPlacement(placement));
  return withGroupsTidied({ ...document, placements });
}

export function withPlacementRenamed(document: ModDocument, id: string, label: string): ModDocument {
  return withPlacementChanged(document, id, (placement) => (isFixedPlacement(placement) ? placement : { ...placement, label }));
}
