/** The bodies of the voxel characters whose body is a model of the mod, in the real rhinodrome. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { JsonObject } from "../../core/formats/json.ts";
import { roomOf } from "../../core/formats/resourceSizeTable.ts";
import { mapVector, type Vector3 } from "../../core/geometry/vector3.ts";
import { actorPackGamePath } from "../../core/patcher/actors/gameActor.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { axesAt, objectsAt } from "../support/jsonQuery.ts";
import { assertPreloadedOnce, madePathsIn, madeSizeTable } from "../support/madeFiles.ts";
import { actorFile, installedCopies, placedCopies, SilhouetteCopies, SilhouetteReader, subActorFile, voxelCopy } from "../support/silhouettes.ts";

testsOnGame("the bodies made from a model of the mod", ({ romfs }) => {
  const { made, cases } = new SilhouetteCopies(romfs);
  const reader = new SilhouetteReader(made);

  test("the anchor has no surface and no animation, and it brings the body", () => {
    for (const { actor } of cases) {
      const [anchor, body] = [`${actor}Anchor`, `${actor}Body`];
      assert.equal(reader.componentOf(anchor, "Model")["ModelArcName"], "VoxelNPC");
      assert.ok(!("AnimInfo" in reader.componentsOf(anchor)) && !("AS" in reader.componentsOf(anchor)));
      const creators = reader.madeBy(anchor).map((one) => [one["ArchiveName"], one["ClassName"], one["FixInfo"]]);
      assert.deepEqual(creators, [[body, "VoxelRegenerateObj", undefined]]);
      assert.ok(!("SubActor" in reader.componentsOf(body)), "the body makes nothing");
    }
  });

  test("the body has the geometry of the mod, and it is drawn as the voxels of the maps", () => {
    for (const { actor, colour } of cases) {
      const part = reader.bodyPartOf(actor);
      assert.deepEqual(part["IsRegisterRestoreData"], { $bool: true }, "it comes back");
      // Drawn as the characters of the game, it has no colours.
      assert.deepEqual([part["DisplayType"], part["MaterialResource"]], [undefined, undefined]);
      assert.equal(part["Type"], "Work/Voxel/VoxelPartsType/MapObjDefault.al__Actor__VoxelPartsTypeParam.gyml");
      assert.deepEqual(
        [...reader.packOf(`${actor}Body`).keys()].filter((member) => member.startsWith("Component/VoxelParts/")),
        [`Component/VoxelParts/${actor}Body.al__Actor__VoxelPartsParam.bgyml`],
        "without the voxel part of the actor that it comes from",
      );
      const materials = objectsAt(reader.shapeOf(actor), "MaterialList").map((material) => [material["Name"], material["Type"]]);
      assert.deepEqual(materials, [[colour, "Material"]]);
    }
  });

  test("the body stands around the eyes, and it is already turned as its character", () => {
    // In the game, the eyes are 3.71 m up and 1.04 m in front. The copy seen from the side has them 2.5 m up and
    // 1.6 m in front. A quarter turn brings its front from +Z to +X.
    assertBox(reader.shapeOf(cases[0].actor), [-2.5, 1 - 3.71, 0.5 - 1.04], [2.5, 5 - 3.71, 1.5 - 1.04]);
    assertBox(reader.shapeOf(cases[1].actor), [0.5 - 1.6, 1 - 2.5, -2.5], [1.5 - 1.6, 5 - 2.5, 2.5]);
  });

  test("each file of the mod has its room in memory, at least its size and the rule of its kind", () => {
    const table = madeSizeTable(made);
    const spareRoom = (name: string, member: string): number =>
      (roomOf(table, member) ?? 0) - (reader.packOf(name).get(member)?.length ?? Infinity);
    for (const { actor } of cases) {
      for (const name of [actor, `${actor}Anchor`, `${actor}Body`]) {
        const own = [...reader.packOf(name).keys()].filter((member) => member.includes(name));
        assert.deepEqual(own.filter((member) => (roomOf(table, member) ?? 0) === 0), []);
        assert.ok(spareRoom(name, actorFile(name)) >= 836 + 48 * Object.keys(reader.componentsOf(name)).length);
      }
      assert.ok(spareRoom(actor, subActorFile(actor)) >= 868 + 224 * 3);
      assert.ok(spareRoom(`${actor}Anchor`, subActorFile(`${actor}Anchor`)) >= 868 + 224);
      for (const name of [`${actor}EyeCenter`, `${actor}LegCenter`]) {
        assert.ok((roomOf(table, `Model/${name}.${name}.bfres`) ?? 0) >= reader.file(`Model/${name}.${name}.bfres.zs`).length);
      }
    }
  });

  test("each scenario loads the actors and the geometry once, before the map", () => {
    for (const { actor } of cases) {
      const packs = ["", "EyeCenter", "LegCenter", "Anchor", "Body"].map((part) => `Pack/Actor/${actor}${part}.pack`);
      assertPreloadedOnce(made, [...packs, `Voxel/Geometry/${reader.geometryOf(actor)}.alsarc`]);
    }
  });
});

testsOnGame("a body held by a joint, as the clubs of the game are", ({ romfs }) => {
  const made = installedCopies([voxelCopy("held", { models: ["box.stl"], follow: "joint" }, 90)], romfs);
  const reader = new SilhouetteReader(made);
  const actor = String(placedCopies(made, 1)[0]?.["UnitConfigName"]);

  test("the mod has a carrier, eyes, legs and a body: no anchor", () => {
    assert.match(actor, /^Npc2VoxelTalkerDefaultKg[0-9a-f]{8}$/);
    const packs = ["", "Body", "EyeCenter", "LegCenter"].map((part) => actorPackGamePath(actor + part));
    assert.deepEqual(madePathsIn(made, "Pack/Actor").sort(), packs.sort());
  });

  test("the carrier has no voxels, and it holds the body by the joint of its spine", () => {
    const components = reader.componentsOf(actor);
    assert.deepEqual([components["NpcVoxelParam"], components["VoxelParts"]], [undefined, undefined]);
    const creators = reader.madeBy(actor);
    assert.deepEqual(creators.map((one) => [one["ArchiveName"], one["ClassName"]]), [
      [`${actor}EyeCenter`, "VoxelNpcEyes"],
      [`${actor}LegCenter`, "VoxelNpcLegs"],
      [`${actor}Body`, "VoxelPartsModel"],
    ]);
    assert.deepEqual(creators[2]?.["FixInfo"], { JointName: "Spine_Default" });
  });

  test("the body is a club of the game with the model and the look of a voxel character", () => {
    assert.equal(reader.componentOf(`${actor}Body`, "Model")["ModelArcName"], "VoxelNPC");
    assert.deepEqual(reader.componentOf(`${actor}Body`, "PhysicsParam"), { IsUseCollider: { $bool: true } });
    const part = reader.bodyPartOf(actor);
    assert.deepEqual(part["FixInfo"], { JointName: "Root" });
    assert.deepEqual([part["InitShapeType"], part["MaterialParameterName"]], ["VgeoData", undefined]);
    assert.equal(part["MaterialResource"], "Work/ActorData/Model/Npc/VoxelNPCNormal/output/VoxelNPCNormal.fmdb");
  });

  test("the geometry is made around the joint, and it is not turned with the character", () => {
    // At rest, the joint is 2.886 m up and 8 cm behind the feet.
    const shape = reader.shapeOf(actor);
    const [low, high] = [axesAt(shape, "AABBMin"), axesAt(shape, "AABBMax")];
    const middle = mapVector(low, (value, axis) => (value + high[axis]) / 2);
    const expected: Vector3 = [0, 3 - 2.886, 1 + 0.082];
    assert.ok(expected.every((value, axis) => Math.abs(value - (middle[axis] ?? NaN)) < 0.5), middle.join(", "));
  });
});

/** The box of a shape is on its cells of 0.5 m, and its high side can have one empty cell more. */
function assertBox(shape: JsonObject, low: Vector3, high: Vector3): void {
  for (const [corner, expected, most] of [["AABBMin", low, 0.51], ["AABBMax", high, 1.01]] as const) {
    const actual = axesAt(shape, corner);
    const isNear = expected.every((value, axis) => (actual[axis] ?? NaN) - value >= -0.51 && (actual[axis] ?? NaN) - value <= most);
    assert.ok(isNear, `${corner}: ${actual.join(", ")} instead of ${expected.join(", ")}`);
  }
}
