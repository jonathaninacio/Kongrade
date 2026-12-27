/** A link of an element of the game for the tests, with the fields that a test does not look at. */

import type { SceneLink } from "../../editor/viewer/gameMap/mapTypes.ts";

export function sceneLink(given: Pick<SceneLink, "name" | "targetId"> & Partial<SceneLink>): SceneLink {
  return { linkType: "Normal", targetKind: "object", targetLabel: "", targetUnit: "", targetClass: "", targetLinks: [], ...given };
}
