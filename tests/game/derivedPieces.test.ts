/** The copies of a game piece whose voxels are changed: new cells, new size, new materials and rains of paint. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { testOnGame, testsOnGame } from "../support/gameFiles.ts";
import { samePoint } from "../support/inventedPatch.ts";
import { installedOnRace, madeFile, racePatchText, settingIn } from "../support/madeFiles.ts";
import { lastPieceIn, pieceNamed } from "../support/pieceOperations.ts";

const RAIN_OF_GRASS = {
  model: "AreaCubeCenter",
  center: { X: 265.7, Y: 19.31, Z: 111.56 },
  rotation: { X: 0, Y: -75.57, Z: 0 },
  scale: { X: 6, Y: 2, Z: 6 },
  material: "Grass_Type_00",
  target: "Rock_Type_00",
  shapeWidth: 6,
  shapeHeight: 2.5,
  interval: 2,
};

/** The operation that copies the rock island of the Rhinodrome. */
function copyOfIsland(name: string, changes: JsonObject): JsonObject {
  return pieceNamed(name, {
    position: { X: 262.13, Y: 23.51, Z: 97.22 },
    derived: { piece: "RaceLevelParts04", rotation: samePoint(0), scale: samePoint(1), rainfalls: [], ...changes },
  });
}

/** The materials of a piece: one file of voxels for each. */
function materialsOf(made: PatchResult, name: string): string[] {
  return [...readSarc(madeFile(made, `ObjectData/Voxel/${name}.alsarc.zs`)).files.keys()].sort();
}

testsOnGame("an island copied smaller, turned, with a rain of grass", ({ romfs }) => {
  const made = installedOnRace([copyOfIsland("BnzTestIsland", {
    rotation: { X: 0, Y: -83.91, Z: 0 },
    cellSize: 1,
    scale: { X: 0.7008, Y: 0.3735, Z: 0.6952 },
    rainfalls: [RAIN_OF_GRASS],
  })], romfs);

  test("its voxels have the grass of the rain, on the cells that the patch chose", () => {
    assert.deepEqual(materialsOf(made, "BnzTestIsland"), ["Grass_Type_00.vgeob", "Rock_Type_00.vgeob"]);
    const geometry = readSarc(madeFile(made, "Voxel/Geometry/BnzTestIsland.alsarc.zs")).files;
    assert.deepEqual(settingIn(geometry.get("BnzTestIsland.al__gen__VoxelGeometry.bgyml"))["CellSize"], { $f32: 1 });
    const said = made.report.join("\n");
    assert.match(said, /derived from RaceLevelParts04 on cells of 1 m, 1 rain\(s\) painted \([1-9]/);
  });

  test("its actor keeps the visibility box and the decorations of the game piece", () => {
    const pack = readSarc(madeFile(made, "Pack/Actor/PieceMod_BnzTestIsland.pack.zs")).files;
    assert.ok(pack.has("Component/Clipping/RaceLevelParts04.al__Actor__ClippingParam.bgyml"));
    assert.ok(pack.has("Component/ModelClusterUser/RaceLevelParts04.al__Actor__ModelClusterUser.bgyml"));
  });

  test("it is on the map with its size and its turn", () => {
    const piece = lastPieceIn(made, "VoxelObjList");
    assert.equal(valueAt(piece, "UnitConfigName"), "PieceMod_BnzTestIsland");
    assert.deepEqual(valueAt(piece, "Scale.Y"), { $f32: Math.fround(0.3735) });
    assert.deepEqual(valueAt(piece, "Rotate.Y"), { $f32: Math.fround(-83.91) });
  });
});

testOnGame("a copy can have another material in place of its rock", ({ romfs }) => {
  const made = installedOnRace([copyOfIsland("BnzTestPainted", { materials: { Rock_Type_00: "Soil_Type_00" } })], romfs);
  assert.deepEqual(materialsOf(made, "BnzTestPainted"), ["Soil_Type_00.vgeob"]);
  assert.match(made.report.join("\n"), /materials Rock_Type_00 → Soil_Type_00/);
});

test("the materials of a copy are refused when they are not materials", () => {
  const read = (materials: JsonValue): void => {
    parseBnzon(racePatchText([copyOfIsland("BnzTestPainted", { materials })]));
  };
  assert.throws(() => read({ Rock_Type_00: "Soil" }), /derived\.materials\.Rock_Type_00 must be a material slot/);
  assert.throws(() => read(["Soil_Type_00"]), /derived\.materials must be an object/);
});
