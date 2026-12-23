/** Everything of a mod the game shows a name for (editor/viewer/gameName.ts), and which of them an element is. */

import type { CatalogueAsset } from "./assetCatalogue.ts";
import { BANANA_NAME } from "./bananaName.ts";
import { CHECKPOINT_NAME } from "./checkpointName.ts";
import type { GameNameKind } from "./gameName.ts";

export const GAME_NAME_KINDS: readonly GameNameKind[] = [BANANA_NAME, CHECKPOINT_NAME];

/** The kind of name a copy has (its own element, in the ObjectList): its Name tab gives it; null: none. */
export function nameKindOfAsset(asset: Pick<CatalogueAsset, "element"> | undefined): GameNameKind | null {
  if (asset === undefined || asset.element.list !== "ObjectList") {
    return null;
  }
  return GAME_NAME_KINDS.find((kind) => kind.units.has(asset.element.unitName)) ?? null;
}
