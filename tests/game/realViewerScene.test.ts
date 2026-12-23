/**
 * The viewer's scene on the user's real game: a map scenario, with and without a creation applied in memory.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readPatchFile } from "../../core/bnzon/readPatchFile.ts";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const examplesFolder = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "examples");
const configured = openConfiguredRomfs();

if ("skipReason" in configured) {
  test("the viewer's scene on the real game", { skip: configured.skipReason }, () => {});
} else {
  const session = new ViewerSession(configured.romfs, null);

  test("the maps of the game are listed", () => {
    const stages = session.listStages();
    assert.ok(stages.includes("RaceLevelStage"));
    assert.ok(stages.length > 100, `${stages.length} maps`);
  });

  test("a scenario of the rhinodrome has its objects, switches and terrain pieces", () => {
    const scene = session.openScene("RaceLevelStage", 3, null);
    assert.equal(scene.scenarioCount >= 3, true);
    assert.ok(scene.objects.length > 1000, `${scene.objects.length} objects`);
    assert.ok(scene.switches.length > 10, `${scene.switches.length} switches`);
    const pieces = scene.objects.filter((object) => object.pieceGeometry !== null);
    assert.ok(pieces.length > 100, `${pieces.length} pieces`);
    assert.ok(scene.objects.every((object) => !object.addedByPatch));
    const geometry = pieces[0]?.pieceGeometry;
    assert.ok(geometry !== null && geometry !== undefined);
    const mesh = session.pieceMesh(geometry);
    assert.equal(mesh.problem, null);
    assert.ok(mesh.materials.some((material) => material.indices.length > 0), `${geometry} has triangles`);
  });

  test("an object of the game that a creation changes is marked as changed, not added", () => {
    const scene = session.openScene("RaceLevelStage", 1, readPatchFile(join(examplesFolder, "race-death-slab.bnzon")));
    assert.equal(scene.objects.filter((object) => object.addedByPatch).length, 0);
    const changed = scene.objects.filter((object) => object.changedByPatch);
    assert.equal(changed.length, 1);
    assert.equal(changed[0]?.list, "AreaList");
  });

  test("an eraser piece is not a piece of its own: it digs into the piece it overlaps", () => {
    const scene = session.openScene("RaceLevelStage", 3, null);
    const island = scene.objects.find((object) => object.id === "fff8d7ea-7fb1-43a7-abf4-7ad5bfa35cc3");
    const eraser = scene.objects.find((object) => object.id === "509f1a10-fc4b-4123-8028-52456334129f");
    assert.ok(island !== undefined && eraser !== undefined);
    assert.equal(eraser.isEraser, true);
    assert.equal(island.isEraser, false);
    assert.ok(island.carvedBy.includes(eraser.id), JSON.stringify(island.carvedBy));
    // The podium's entrance, a breakable fragment that the same eraser overlaps, stays whole, as in the game.
    const entrance = scene.objects.find((object) => object.id === "48f88d93-fb6b-4b05-86b2-f0b8a1a2ab76");
    assert.equal(entrance?.className, "VoxelBreakFragmentMapParts");
    assert.deepEqual(entrance.carvedBy, []);
    const whole = session.pieceMesh(island.pieceGeometry ?? "");
    const carved = session.carvedPieceMesh(island.id);
    assert.equal(carved.problem, null);
    const triangles = (mesh: typeof whole): number => mesh.materials.reduce((sum, material) => sum + material.indices.length / 3, 0);
    assert.ok(triangles(carved) > 0);
    assert.notEqual(triangles(carved), triangles(whole), "the hole changes the surface");
    assert.throws(() => session.carvedPieceMesh(eraser.id), /No eraser digs/);
  });

  test("a captured element finds the look the scene gives it (Create draws its copies with it)", () => {
    const scene = session.openScene("CoreLevelStage", 1, null);
    const piece = scene.objects.find((object) => object.pieceGeometry !== null);
    const model = scene.objects.find((object) => object.modelName !== null);
    const primitive = scene.objects.find((object) => object.piecePrimitive !== null);
    const samples = [piece, model, primitive].filter((object) => object !== undefined);
    assert.ok(piece !== undefined && model !== undefined);
    const { shapes, materialPresets } = session.assetShapes("CoreLevelStage", 1, samples);
    assert.deepEqual(
      shapes,
      samples.map(({ pieceGeometry, piecePrimitive, modelName }) => ({ pieceGeometry, piecePrimitive, modelName })),
    );
    assert.ok(Object.keys(materialPresets).length > 0);
  });

  test("an eraser leaves whole the pieces of a priority not below its own (Core's start ramp)", () => {
    const scene = session.openScene("CoreLevelStage", 1, null);
    const eraser = scene.objects.find((object) => object.id === "89cd78f9-2038-4b0f-ab85-c03f20828831");
    const rock = scene.objects.find((object) => object.id === "589255c3-b35e-46f6-8c16-6d563d3ef4ac");
    const soil = scene.objects.find((object) => object.id === "24644045-c6ec-4f29-b2d1-d40a97889d7f");
    assert.equal(eraser?.isEraser, true);
    assert.deepEqual(rock?.carvedBy, []);
    assert.deepEqual(soil?.carvedBy, []);
  });

  test("a RecycleVoxel carries its box B, read from its RecycleTarget link (Core's three pairs)", () => {
    const scene = session.openScene("CoreLevelStage", 1, null);
    const pairs = scene.objects.filter((object) => object.className === "RecycleVoxel");
    assert.equal(pairs.length, 3);
    for (const pair of pairs) {
      const target = pair.recycleTarget;
      assert.ok(target !== undefined && target !== null, pair.id);
      // Sizes in metres, never flat; B stands elsewhere than A.
      assert.ok(target.scale.every((side) => side > 0) && pair.scale.every((side) => side > 0), pair.id);
      assert.notDeepEqual(target.position, pair.position, pair.id);
    }
    // Other elements have none.
    assert.ok(scene.objects.filter((object) => object.className !== "RecycleVoxel").every((object) => object.recycleTarget === null));
  });

  test("the game's barrels say where they shoot: with a base, without one, and to the next barrel; nothing else does", () => {
    const shots = ["WildLevelStage", "IceLevelStage", "LakeLevelStage"].flatMap((stage) => session.openScene(stage, 1, null).objects);
    const barrels = shots.filter((object) => object.className === "CannonBarrelTarget" || object.className === "CannonBarrelSwitch");
    assert.ok(barrels.length > 40 && barrels.every((object) => object.shot !== undefined && object.shot !== null));
    assert.ok(shots.filter((object) => !barrels.includes(object)).every((object) => object.shot === null));
    // Barrels standing in the map: each shot starts at its barrel, and goes somewhere else.
    for (const { id, className, position, shot } of barrels) {
      assert.ok(shot !== undefined && shot !== null);
      assert.ok(Math.hypot(...shot.from.map((value, axis) => value - (position[axis] ?? 0))) < 15, `${className} ${id}`);
      assert.ok(Math.hypot(...shot.landing.map((value, axis) => value - (shot.from[axis] ?? 0))) > 3 && shot.arcHeight >= 0, id);
    }
    // The barrel without a base that Create copies (core/bnzon/cannonRecipe.ts): an arc.
    assert.equal(barrels.find((object) => object.id === "5b455800-65b7-4daf-882f-8ddd8bdc7143")?.shot?.straight, false);
  });

  test("an NPC's lines come in every language, by line (Branch's zebra and villager)", () => {
    const zebra = session.npcTexts("BranchLevelStage", "ef862462-54ed-4d29-911e-20d2d943c3c8");
    assert.equal(zebra.USen?.["TalkBalloon"], "Check it, brah.\nThis goo is wild.");
    assert.ok(Object.keys(zebra).length >= 10, `${Object.keys(zebra).length} languages`);
    const villager = session.npcTexts("BranchLevelStage", "b855c4bc-f733-43e0-9557-e768a5849a71");
    assert.deepEqual(Object.keys(villager.USen ?? {}).sort(), ["TalkBalloon", "TalkBalloon_SwitchHigh", "TalkBalloon_SwitchLow"]);
    // Its control codes stay as tokens.
    assert.match(villager.USen?.["TalkBalloon"] ?? "", /\[\[\d+\.\d+/);
  });

  test("with a creation applied in memory, its piece is there and has a mesh", () => {
    const scene = session.openScene("RaceLevelStage", 1, readPatchFile(join(examplesFolder, "race-test-plateau.bnzmap")));
    const added = scene.objects.filter((object) => object.addedByPatch);
    assert.equal(added.length, 1);
    assert.equal(added[0]?.pieceGeometry, "BnzTestPlateau");
    const mesh = session.pieceMesh("BnzTestPlateau");
    assert.ok(mesh.materials.some((material) => material.indices.length > 0));
  });
}

if (!("skipReason" in configured)) {
  test("a piece that the game shapes itself (no geometry file) is a primitive: the rhinodrome's glass cubes", () => {
    const session = new ViewerSession(configured.romfs, null);
    const scene = session.openScene("RaceLevelStage", 1, null);
    const cube = scene.objects.find((object) => object.id === "e496baf9-ef74-42cd-813b-808df18b31ae");
    assert.ok(cube !== undefined);
    assert.equal(cube.pieceGeometry, null);
    assert.deepEqual(cube.piecePrimitive, { kind: "cube", slot: "Crystal_Type_01" });
  });
}
