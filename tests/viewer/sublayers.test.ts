/**
 * The sublayers of a map (editor/viewer/sublayers.ts): the heights of its FloorArea_Area boxes, by FloorIdx.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { sublayersOf } from "../../editor/viewer/sublayers.ts";
import type { SceneObject } from "../../editor/viewer/sceneData.ts";

function area(className: string, floor: number | null, y: number, scaleY: number, model = "AreaCubeCenter"): SceneObject {
  return {
    id: `${className}${floor}${y}`,
    list: "AreaList",
    className,
    unitName: className,
    label: className,
    position: [0, y, 0],
    rotation: [0, 0, 0],
    scale: [10, scaleY, 10],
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
    fields: { ModelName: model, ...(floor === null ? {} : { FloorIdx: { $i32: floor } }) },
  };
}

test("each floor covers the heights of its boxes (10 units per unit of scale), in floor order", () => {
  const objects = [
    area("FloorArea", 2, -221, 24.25),
    area("FloorArea", 1, 351, 90),
    // A second box for floor 2, higher, and one that grows from its bottom.
    area("FloorArea", 2, -100, 2),
    area("FloorArea", 3, -600, 10, "AreaCube"),
    area("MapCameraBorderArea", null, 58, 50),
    area("FloorArea", -1, 0, 300),
  ];
  assert.deepEqual(sublayersOf(objects), [
    { index: 1, bottom: -99, top: 801 },
    { index: 2, bottom: -342.25, top: -90 },
    { index: 3, bottom: -600, top: -500 },
  ]);
});

test("an element belongs to a sublayer by its height; a field when its box reaches into it", async () => {
  const { inHeights, reachesHeights } = await import("../../editor/viewer/sublayers.ts");
  const floor = { bottom: -100, top: 50 };
  assert.equal(inHeights(-100, floor), true);
  assert.equal(inHeights(51, floor), false);
  // A field 300 m tall centred at 150 reaches down to 0: it is in; centred at 300, it starts at 150: it is out.
  assert.equal(reachesHeights(150, 300, floor), true);
  assert.equal(reachesHeights(300, 300, floor), false);
});
