/**
 * The order of the elements in the lists that the user reads: first the ones that have a name of their own, then the
 * others. Each part is in alphabetical order, and "Gift 2" comes before "Gift 10".
 *
 * Only the lists have this order. The mod keeps its own.
 */

import {
  FLOOR_BOX_KEYS,
  FLOOR_BOX_LABELS,
  INTRO_CAMERA_KEY,
  INTRO_CAMERA_LABEL,
  RETURN_CAMERA_KEY,
  RETURN_CAMERA_LABEL,
} from "../blocks/blockKeys.ts";
import { isVoxelSolid, voxelSolidName, voxelSolidOf } from "../blocks/voxelSolid.ts";
import { BUILT_IN_CARDS } from "../catalogue/blockCards.ts";
import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import { cardName } from "../catalogue/placeCard.ts";
import { modelOfPlacement } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";

type AssetOf = (placement: ModPlacement) => CatalogueAsset | undefined;

const alphabetical = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
/** The names of the blocks of Kongrade: those with a card, then those that a sublayer always has. */
const blockNames: ReadonlyMap<string, string> = new Map([
  ...BUILT_IN_CARDS.map(({ key, name }) => [key, name] as const),
  [FLOOR_BOX_KEYS.floorArea, FLOOR_BOX_LABELS.floorArea],
  [FLOOR_BOX_KEYS.mapBorder, FLOOR_BOX_LABELS.mapBorder],
  [FLOOR_BOX_KEYS.landing, FLOOR_BOX_LABELS.landing],
  [INTRO_CAMERA_KEY, INTRO_CAMERA_LABEL],
  [RETURN_CAMERA_KEY, RETURN_CAMERA_LABEL],
]);
/** The names that the editor gives to the groups. */
const NUMBERED_GROUP = /^Group\d+$/;
/** The number that the editor adds to a name that is taken: "Trigger area 2". */
const ADDED_NUMBER = / \d+$/;

/**
 * `groupName` gives a name to show in place of the name of the element. The blocks that are baked together show the
 * name of their group.
 */
export function inShownOrder(
  document: ModDocument,
  assetOf: AssetOf,
  placements: readonly ModPlacement[],
  groupName: (placement: ModPlacement) => string | undefined = () => undefined,
): ModPlacement[] {
  const entries = placements.map((placement) => {
    const group = groupName(placement);
    const hasOwnName = group === undefined ? isNamed(document, assetOf, placement) : !NUMBERED_GROUP.test(group);
    return { placement, name: group ?? placement.label, hasOwnName };
  });
  return entries.toSorted((a, b) => Number(b.hasOwnName) - Number(a.hasOwnName) || alphabetical.compare(a.name, b.name)).map(({ placement }) => placement);
}

/** True when the user or the AI gave a name to the element. */
export function isNamed(document: ModDocument, assetOf: AssetOf, placement: ModPlacement): boolean {
  const names = firstNames(document, assetOf, placement);
  return !names.includes(placement.label) && !names.includes(placement.label.replace(ADDED_NUMBER, ""));
}

/** The names that an element can have when it is placed. */
function firstNames(document: ModDocument, assetOf: AssetOf, placement: ModPlacement): (string | undefined)[] {
  if (isVoxelSolid(placement)) {
    return [voxelSolidName(voxelSolidOf(placement))];
  }
  if (placement.assetKey.startsWith("builtin:")) {
    return [blockNames.get(placement.assetKey), modelOfPlacement(document, placement)?.name];
  }
  const asset = assetOf(placement);
  return asset === undefined ? [] : [cardName(asset), asset.element.label, asset.element.unitName, asset.element.className];
}
