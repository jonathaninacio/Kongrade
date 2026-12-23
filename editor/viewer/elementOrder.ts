/**
 * The order of the mod's elements wherever one is chosen or read in a list: "in alphabetical order, or the renamed ones first". Both: first
 * the elements someone named, then those that keep the name they came with ("Cube Write", "BreakMapParts"…), each part
 * by name, numbers as numbers ("Gift 2" before "Gift 10").
 *
 * Only the order shown: the document keeps its own.
 */

import { BUILT_IN_CARDS, cardName } from "./assetPlacing.ts";
import type { CatalogueAsset } from "./assetCatalogue.ts";
import { isVoxelSolid, modelOfPlacement, voxelSolidName, voxelSolidOf, type ModDocument, type ModPlacement } from "./modDocument.ts";

type AssetOf = (placement: ModPlacement) => CatalogueAsset | undefined;

const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const builtInNames = new Map(BUILT_IN_CARDS.map((card) => [card.key, card.name]));

/** The names an element gets without anyone writing one. */
function givenNames(document: ModDocument, assetOf: AssetOf, placement: ModPlacement): (string | undefined)[] {
  if (isVoxelSolid(placement)) {
    return [voxelSolidName(voxelSolidOf(placement))];
  }
  if (placement.assetKey.startsWith("builtin:")) {
    return [builtInNames.get(placement.assetKey), modelOfPlacement(document, placement)?.name];
  }
  const asset = assetOf(placement);
  return asset === undefined ? [] : [cardName(asset), asset.element.label, asset.element.unitName, asset.element.className];
}

/** Whether someone named an element: its name is not one it came with, numbered or not ("Trigger area 2"). */
export function isNamed(document: ModDocument, assetOf: AssetOf, placement: ModPlacement): boolean {
  const names = givenNames(document, assetOf, placement);
  return !names.includes(placement.label) && !names.includes(placement.label.replace(/ \d+$/, ""));
}

/** A group's own name, as the editor numbers them ("Group001"). */
const NUMBERED_GROUP = /^Group\d+$/;

/**
 * `placements` in the order they are shown. `groupName`: the name shown instead of an element's own (blocks baked
 * together show as one, under their group's name).
 */
export function inShownOrder(
  document: ModDocument,
  assetOf: AssetOf,
  placements: readonly ModPlacement[],
  groupName: (placement: ModPlacement) => string | undefined = () => undefined,
): ModPlacement[] {
  return placements
    .map((placement) => {
      const group = groupName(placement);
      return { placement, name: group ?? placement.label, named: group === undefined ? isNamed(document, assetOf, placement) : !NUMBERED_GROUP.test(group) };
    })
    .sort((a, b) => Number(b.named) - Number(a.named) || byName.compare(a.name, b.name))
    .map(({ placement }) => placement);
}
