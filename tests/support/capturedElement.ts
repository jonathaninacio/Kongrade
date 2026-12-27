/**
 * An element of the game for the tests, with the fields that a test does not look at.
 */

import type { CapturedElement } from "../../editor/viewer/catalogue/capturedAsset.ts";

export function capturedElement(given: Partial<CapturedElement>): CapturedElement {
  const unitName = given.unitName ?? "Rock";
  return {
    id: `id-${unitName}`,
    list: "ObjectList",
    className: unitName,
    unitName,
    label: unitName,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName: null,
    links: [],
    fields: {},
    ...given,
  };
}
