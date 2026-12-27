/**
 * Captures elements of an invented map, as the user does it in View.
 */

import { type Capture, captureAssets, captureGroup } from "../../editor/viewer/catalogue/captureAssets.ts";
import type { CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";

/** The map has these elements. Each capture takes the dependencies too, unless the test says otherwise. */
function captureOf(objects: readonly SceneObject[], given: Partial<Capture> = {}): Capture {
  return { stage: "Map", scenario: 1, objectsById: new Map(objects.map((object) => [object.id, object])), capturedAt: "now", withDependencies: true, ...given };
}

/** Captures some elements of the map in one asset. */
export function captured(ids: readonly string[], objects: readonly SceneObject[], given?: Partial<Capture>): CatalogueAsset {
  return captureGroup(objects.filter(({ id }) => ids.includes(id)), captureOf(objects, given));
}

/** Captures each of the elements in an asset of its own. */
export function capturedOneByOne(objects: readonly SceneObject[], given?: Partial<Capture>): CatalogueAsset[] {
  return captureAssets(objects, captureOf(objects, given));
}
