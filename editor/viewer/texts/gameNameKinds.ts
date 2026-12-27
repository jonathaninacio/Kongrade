/**
 * The two kinds of names that the game shows, and which one an element has.
 */

import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import { BANANA_NAME } from "./bananaName.ts";
import { CHECKPOINT_NAME } from "./checkpointName.ts";
import type { GameNameKind } from "./gameName.ts";

export const GAME_NAME_KINDS: readonly GameNameKind[] = [BANANA_NAME, CHECKPOINT_NAME];

/** Null when the game shows no name for this element. */
export function nameKindOfAsset(asset: Pick<CatalogueAsset, "element"> | undefined): GameNameKind | null {
  if (asset?.element.list !== "ObjectList") {
    return null;
  }
  return GAME_NAME_KINDS.find(({ units }) => units.has(asset.element.unitName)) ?? null;
}
