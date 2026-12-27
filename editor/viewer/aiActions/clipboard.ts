/**
 * Copies elements and pastes them.
 */

import type { JsonValue } from "../../../core/formats/json.ts";
import { readThreeNumbers } from "../../../core/formats/jsonReaders.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import { modAssetOf, withModAsset } from "../document/modAssets.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { copiedPlacements, withPastedPlacements } from "../document/pastePlacements.ts";
import { idsOf } from "./elements.ts";

/** The elements that were copied, as they were then, and the cards that they come from. */
export interface Clipboard {
  readonly placements: readonly ModPlacement[];
  readonly assets: readonly CatalogueAsset[];
}

/** Without another place, the copies are this far from the elements, in metres along X. */
export const PASTE_STEP: Vector3 = [10, 0, 0];

export function clipboardOf(document: ModDocument, ids: JsonValue | undefined): Clipboard {
  const placements = copiedPlacements(document, idsOf(document, ids));
  if (placements.length === 0) {
    throw new Error("None of these elements can be copied (tunnels, floor boxes and the intro camera cannot).");
  }
  const keys = [...new Set(placements.map(({ assetKey }) => assetKey))];
  return { placements, assets: keys.flatMap((key) => modAssetOf(document, key) ?? []) };
}

/** The mod with the copies, moved by `offset`. The copies of a whole group make a new group. */
export function withClipboardPasted(
  document: ModDocument,
  clipboard: Clipboard | null,
  offset?: JsonValue,
): { readonly document: ModDocument; readonly ids: string[] } {
  if (clipboard === null || clipboard.placements.length === 0) {
    throw new Error("Nothing to paste: copy elements first.");
  }
  const moved = offset === undefined ? PASTE_STEP : readThreeNumbers(offset, "offset");
  return withPastedPlacements(clipboard.assets.reduce(withModAsset, document), clipboard.placements, moved);
}
