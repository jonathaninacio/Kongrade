/**
 * What the AI reads of a region.
 */

import type { JsonObject, JsonValue } from "../../../../core/formats/json.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { elementsInside } from "../../blocks/region/elementsInside.ts";
import { isRegion, regionBox, regionOf, type RegionTask } from "../../blocks/region/regionBlock.ts";
import type { ModDocument, ModPlacement } from "../../document/modDocument.ts";
import { elementOfKind } from "../elements.ts";

/** The lowest and the highest corners, in metres. */
type BoxView = { readonly min: Vector3; readonly max: Vector3 };

export type RegionView = {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly description: string;
  readonly tasks: readonly RegionTask[];
  readonly box: BoxView;
};

export function regionView(region: ModPlacement): RegionView {
  const { color, description, tasks } = regionOf(region);
  return { id: region.id, name: region.label, color, description, tasks, box: boxView(region) };
}

function boxView(region: ModPlacement): BoxView {
  const { low, high } = regionBox(region);
  return { min: low, max: high };
}

/** The elements of the mod that are inside a region. */
export function regionElementsView(document: ModDocument, id: JsonValue | undefined): JsonObject {
  const region = elementOfKind(document, id, isRegion, "a region");
  const cards = new Map(document.placements.map((placement) => [placement.id, placement.assetKey]));
  const inside = elementsInside(document, region.id).map((element) => ({ ...element, card: cards.get(element.id) ?? "tunnel" }));
  return { region: region.label, box: boxView(region), inside };
}
