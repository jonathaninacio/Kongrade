/**
 * The cards of the catalogue that a mod uses.
 *
 * A mod has its own copy of each card. So the user can change the catalogue, or remove a card from it, and the mod
 * stays the same.
 */

import { withoutUndefined } from "../../../core/objects.ts";
import { type CatalogueAsset, modAsset } from "../catalogue/capturedAsset.ts";
import type { ModDocument } from "./modDocument.ts";

/** The mod with its own copy of a card. */
export function withModAsset(document: ModDocument, asset: CatalogueAsset): ModDocument {
  return document.assets?.[asset.key] === undefined ? { ...document, assets: { ...document.assets, [asset.key]: modAsset(asset) } } : document;
}

/** Undefined for a block of Kongrade and for an imported model: they have no card. */
export function modAssetOf(document: ModDocument, key: string): CatalogueAsset | undefined {
  return document.assets?.[key];
}

/** The mod without the cards that none of its elements uses any more. */
export function withUsedAssetsOnly(document: ModDocument): ModDocument {
  const used = new Set(document.placements.map(({ assetKey }) => assetKey));
  const assets = Object.entries(document.assets ?? {}).filter(([key]) => used.has(key));
  return withoutUndefined({ ...document, assets: assets.length === 0 ? undefined : Object.fromEntries(assets) });
}
