/**
 * An element of a map, for the tests that need only some of its fields.
 */

import type { SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";

export function sceneObject(given: Partial<SceneObject> & Pick<SceneObject, "id">): SceneObject {
  return {
    list: "ObjectList",
    className: "Obj",
    unitName: `Unit${given.id}`,
    label: `Label ${given.id}`,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pieceGeometry: null,
    piecePrimitive: null,
    modelName: null,
    ignoredByGame: false,
    addedByPatch: false,
    changedByPatch: false,
    isEraser: false,
    carvedBy: [],
    materialChange: null,
    links: [],
    fields: {},
    ...given,
  };
}
