/**
 * The decor the game puts on a material (core/voxel/materialDecor.ts): placements made by hand, then, with the user's
 * game, the grass a race's rain paints (Grass050), which has no "DynamicSetting".
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { decorOf, readDecorPlacement, readDecorPlacements } from "../../core/voxel/materialDecor.ts";
import { decorInArea, placedDecorOf, placedDecorPath } from "../../core/voxel/placedDecor.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const model = (name: string): string => `Work/ClusteredRendering/ModelSettings/${name}.al__ClusteredRendering__ModelSettings.gyml`;
const material = (name: string): string => `Work/Voxel/VoxelMaterial/${name}.al__VoxelMaterial.gyml`;

const growing = decodeTaggedValue(
  {
    MaterialName: material("Soil051"),
    AdditionalMaterials: [{ MaterialName: material("Soil052"), IsDynamicSettngsAlsoForInnerMat: { $bool: true } }],
    StaticSettings: { ClusteredRenderingElementList: [{ ModelSetting: model("Pebbles00") }] },
    DynamicSetting: {
      ClusteredRenderingElementList: [{ ModelSetting: model("Weed00"), PlacementProportion: { $f32: 50 } }, { ModelSetting: model("Weed01") }],
      DynamicPlacementProbability: { $f32: 100 },
      PlacedModelsMaxNum: { $u32: 30 },
    },
  },
  "growing",
);
const fixed = decodeTaggedValue(
  { MaterialName: material("Grass050"), StaticSettings: { ClusteredRenderingElementList: [{ ModelSetting: model("TallGrass07") }] } },
  "fixed",
);

test("a placement of decor: its materials, the models placed ahead and those that grow, with their shares", () => {
  assert.deepEqual(readDecorPlacement("Soil051Placement00", growing), {
    name: "Soil051Placement00",
    material: "Soil051",
    others: ["Soil052"],
    fixed: ["Pebbles00"],
    growing: { models: [{ name: "Weed00", share: 50 }, { name: "Weed01", share: null }], chance: 100, most: 30 },
  });
  assert.deepEqual(readDecorPlacement("Grass050Placement01", fixed), {
    name: "Grass050Placement01",
    material: "Grass050",
    others: [],
    fixed: ["TallGrass07"],
    growing: null,
  });
  assert.equal(readDecorPlacement("Nothing", decodeTaggedValue({ StaticSettings: {} }, "none")), null);
});

test("a material's decor: the placements naming it, as their own material or another of theirs", () => {
  const placements = [readDecorPlacement("A", growing), readDecorPlacement("B", fixed)].filter((placement) => placement !== null);
  assert.deepEqual(decorOf(placements, "Soil052").placements.map((placement) => placement.name), ["A"]);
  assert.deepEqual(decorOf(placements, "Grass050").placements.map((placement) => placement.name), ["B"]);
  assert.deepEqual(decorOf(placements, "Rock131").placements, []);
});

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the decor of the game's materials", { skip: configured.skipReason }, () => {});
} else {
  test("the decor of the game's materials: Grass050 has static decor only, Soil051 dynamic decor too", () => {
    const placements = readDecorPlacements(configured.romfs);
    assert.equal(placements.length, 203);
    assert.equal(placements.filter((placement) => placement.growing !== null).length, 70);
    const grass = decorOf(placements, "Grass050");
    assert.ok(grass.placements.length >= 5);
    assert.ok(grass.placements.every((placement) => placement.growing === null));
    assert.ok(grass.placements.some((placement) => placement.fixed.includes("HillLevelSurfaceObj07")));
    const soil = decorOf(placements, "Soil051").placements.find((placement) => placement.name === "Soil051Placement00");
    assert.equal(soil?.growing?.most, 30);
    assert.equal(soil?.growing?.models[0]?.name, "ArenaLevelSurfaceObj00");
  });
}

test("decor placed ahead in an area: a box 10 × Scale centred and turned, a cylinder standing on its Translate", () => {
  const decor = {
    models: ["Tuft", "Pebble"],
    modelOf: Uint16Array.from([0, 0, 1, 0]),
    // Inside the box, inside, inside, outside (11 m along X).
    positions: Float32Array.from([0, 0, 0, 4, 9, 4, -4, -9, -4, 11, 0, 0]),
  };
  assert.deepEqual(decorInArea(decor, { model: "AreaCubeCenter", center: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 2, 1] }), [
    { model: "Tuft", count: 2 },
    { model: "Pebble", count: 1 },
  ]);
  // Turned a quarter around Y, the box 2.2 long along X reaches 11 m along Z, not X.
  assert.deepEqual(decorInArea(decor, { model: "AreaCubeCenter", center: [0, 0, 0], rotation: [0, 90, 0], scale: [2.2, 2, 0.1] }), [{ model: "Tuft", count: 1 }]);
  // A cylinder stands on its Translate: what is under it is out, and (4, 9, 4) is outside its circle of 5 m; 3 m wider, in.
  assert.deepEqual(decorInArea(decor, { model: "AreaCylinderBase", center: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }), [{ model: "Tuft", count: 1 }]);
  assert.deepEqual(decorInArea(decor, { model: "AreaCylinderBase", center: [0, 0, 0], rotation: [0, 0, 0], scale: [1.6, 1, 1.6] }), [{ model: "Tuft", count: 2 }]);
  assert.equal(placedDecorPath("RaceLevelStage", 3), "ClusteredRendering/StageData/RaceLevelStage/RaceLevelStageScenario03.ProceduralPlacement.byml");
});

if (!("skipReason" in configured)) {
  test("decor placed ahead in the rhinodrome under its two grass rains (54997366, 62592499), scenario 1", () => {
    const decor = placedDecorOf(configured.romfs, "RaceLevelStage", 1);
    assert.ok(decor !== null);
    const total = (area: Parameters<typeof decorInArea>[1]): number => decorInArea(decor, area).reduce((sum, { count }) => sum + count, 0);
    assert.equal(total({ model: "AreaCubeCenter", center: [304.80487, 92.1213, 299.896], rotation: [-180, -57.31404, -180], scale: [12, 2, 12] }), 591);
    assert.equal(total({ model: "AreaCubeCenter", center: [284.3623, 41.7, -14.88405], rotation: [-180, 74.2, -180], scale: [19, 1, 24] }), 1045);
    assert.equal(placedDecorOf(configured.romfs, "NoSuchStage", 1), null);
  });
}
