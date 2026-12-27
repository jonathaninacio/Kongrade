/**
 * The copies of a card that has several elements.
 *
 * Such a copy is one element of the mod. Its place is the place of the first element of the card, and the other
 * elements stay around it. "Ungroup" makes one copy for each of them. A copy then says which element of the card it
 * places (`ModPlacement.element`).
 */

import { affineOf, chainAffine, invertAffine, type Placement } from "../../../core/geometry/affine.ts";
import { placementOf } from "../../../core/geometry/placementOf.ts";
import type { CapturedElement, CatalogueAsset } from "../catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { placementWithId, withPlacement, withPlacementChanged } from "./placementList.ts";

/**
 * What a copy places, as a card. After "Ungroup", it is a card with only one element. The dependencies stay with the
 * first one. Undefined when the card does not
 * have the element.
 */
export function placementAsset(asset: CatalogueAsset, { element: id }: Pick<ModPlacement, "element">): CatalogueAsset | undefined {
  if (id === undefined) {
    return asset;
  }
  const element = [asset.element, ...asset.parts].find((candidate) => candidate.id === id);
  const isFirst = element === asset.element;
  return element === undefined
    ? undefined
    : {
        ...asset,
        key: `${asset.key}#${id}`,
        element,
        parts: [],
        withDependencies: isFirst && asset.withDependencies,
        dependencies: isFirst ? asset.dependencies : [],
      };
}

/** Where an element of a card is, in a copy of the card. `first` is the first element of the card. */
export function elementTransform(copy: Placement, first: CapturedElement, element: CapturedElement): Placement {
  if (element === first) {
    const { position, rotation, scale } = copy;
    return { position, rotation, scale };
  }
  return placementOf(chainAffine(chainAffine(affineOf(element), invertAffine(affineOf(first))), affineOf(copy)));
}

export function canUngroup(asset: CatalogueAsset | undefined, { element }: Pick<ModPlacement, "element">): boolean {
  return asset !== undefined && element === undefined && asset.parts.length > 0;
}

/**
 * The mod with one copy for each element of the card. The copy keeps its id and its settings, and places the first
 * element.
 */
export function withPlacementUngrouped(document: ModDocument, id: string, asset: CatalogueAsset): ModDocument {
  const copy = placementWithId(document, id);
  if (copy === undefined || !canUngroup(asset, copy)) {
    return document;
  }
  const { element: first, parts } = asset;
  const settingsOf = (element: CapturedElement): Pick<ModPlacement, "label" | "element" | "digDepths"> => {
    const depth = copy.digDepths?.[element.id];
    return { label: element.label, element: element.id, digDepths: depth === undefined ? undefined : { [element.id]: depth } };
  };
  const ungrouped = withPlacementChanged(document, id, (placement) => ({ ...placement, ...settingsOf(first) }));
  return parts.reduce((mod, part) => withPlacement(mod, { assetKey: copy.assetKey, ...elementTransform(copy, first, part), ...settingsOf(part) }), ungrouped);
}
