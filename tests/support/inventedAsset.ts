/** An asset of the catalogue for the tests: one element alone, with the fields that a test does not look at. */

import type { CapturedElement, CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import { capturedElement } from "./capturedElement.ts";

export function inventedAsset(given: Pick<CatalogueAsset, "element"> & Partial<CatalogueAsset>): CatalogueAsset {
  return {
    key: given.element.id,
    stage: "RaceLevelStage",
    scenario: 3,
    parts: [],
    withDependencies: false,
    dependencies: [],
    linkedTargets: [],
    switches: [],
    missingTargets: [],
    picture: null,
    resources: null,
    objects: null,
    capturedAt: "2026-01-01T00:00:00.000Z",
    category: null,
    ...given,
  };
}

/** The asset of one element of the game. */
export function oneElement(element: Partial<CapturedElement>): CatalogueAsset {
  return inventedAsset({ element: capturedElement(element) });
}
