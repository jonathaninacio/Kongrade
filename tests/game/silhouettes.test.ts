/**
 * The voxel characters whose body is a model of the mod, in the real rhinodrome: their actors, their eyes and their
 * legs.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readAsb } from "../../core/formats/asb.ts";
import { readBfres } from "../../core/formats/bfres/readBfres.ts";
import { readShaderParams } from "../../core/formats/bfres/renamedModel.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { actorPackGamePath } from "../../core/patcher/actors/gameActor.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { jsonAt, jsonNumberAt, objectAt } from "../support/jsonQuery.ts";
import { settingIn } from "../support/madeFiles.ts";
import { actorFile, GAME_ACTOR, settingFile, SilhouetteCopies, SilhouetteReader } from "../support/silhouettes.ts";

testsOnGame("copies of a voxel character, with a silhouette of the mod", ({ romfs }) => {
  const { made, placed, cases } = new SilhouetteCopies(romfs);
  const reader = new SilhouetteReader(made);

  test("each silhouette has one actor for each way it is turned, and the game's characters do not change", () => {
    const [front = "", again, side = "", plain] = placed.map((object) => String(object["UnitConfigName"]));
    assert.match(front, /^Npc2VoxelTalkerDefaultKg[0-9a-f]{8}$/);
    assert.equal(again, front, "the same silhouette, turned the same way: one actor");
    assert.match(side, /^Npc2VoxelTalkerDefaultKg[0-9a-f]{8}$/);
    assert.notEqual(side, front, "turned another way: a shape of its own");
    assert.equal(plain, GAME_ACTOR, "without a silhouette: the game's actor");
    // Each character has five actors, a geometry in two files, and two models. The patch never gives a file of the
    // game.
    const own = [...made.files.keys()].filter((path) => /^(Pack\/Actor|Voxel\/Geometry|ObjectData|Model|Phive)\//.test(path));
    assert.equal(own.length, 2 * 9);
    assert.ok(own.every((path) => !romfs.has(path)));
  });

  test("a copy with a silhouette has the class of a character without a body of voxels", () => {
    // ⚠️ The game makes the object from this class. With the class of the characters made of voxels, it crashes
    // when there is no body.
    const classes = ["Npc2Banaroot", "Npc2Banaroot", "Npc2Banaroot", GAME_ACTOR];
    assert.deepEqual(placed.map((object) => object["ParameterClassName"]), classes);
    assert.deepEqual(placed.map((object) => jsonAt(object["UnitConfig"], "ParameterConfigName")), classes);
  });

  test("the colour that a body asks for is added at the end of the material tables", () => {
    const tables = [...made.files.keys()].filter((path) => /^Voxel\/Const\/[^/]+\/MaterialTable\.bin$/.test(path));
    assert.ok(tables.length > 0, "a material table is extended");
    for (const path of tables) {
      const [game, ours] = [materialNames(romfs.readFile(path)), materialNames(reader.file(path))];
      assert.deepEqual(ours, game.includes("VoxelNPC012") ? game : [...game, "VoxelNPC012"], path);
    }
  });

  test("the carrier is the game's character without its voxel body", () => {
    const game = readSarc(romfs.readFile(actorPackGamePath(GAME_ACTOR))).files;
    const gameComponents = objectAt(settingIn(game.get(actorFile(GAME_ACTOR))), "Components");
    for (const { actor } of cases) {
      const members = reader.packOf(actor);
      for (const [member, data] of game) {
        assert.deepEqual(members.get(member), data, `${member} as the game has it`);
      }
      const components = reader.componentsOf(actor);
      const gone = Object.keys(gameComponents).filter((key) => !(key in components)).sort();
      assert.deepEqual(gone, ["ModelClusterUser", "NpcVoxelParam", "VoxelParts"]);
      const changed = Object.keys(components).filter((key) => components[key] !== gameComponents[key]).sort();
      assert.deepEqual(changed, ["AS", "Clipping", "PhysicsParam", "SubActor"]);
      assert.equal(reader.componentOf(actor, "Clipping")["IsForceDynamicOccluder"], undefined);
      const physics = reader.componentOf(actor, "PhysicsParam");
      const collision = settingFile(physics["ControllerSetPath"]);
      assert.deepEqual(physics["IsUseCollider"], { $bool: true });
      assert.ok(collision.includes("SmallBug") && romfs.has(collision), "a small collision of the game");
    }
  });

  test("the carrier plays the \"Small\" animations of the game, which lean the least", () => {
    const gameGraph = readAsb(romfs.readFile("AS/VoxelNpc.root.asb.zs"));
    for (const { actor } of cases) {
      assert.equal(reader.componentsOf(actor)["AS"], `Work/AS/Root/${actor}.root.as`);
      assert.ok(!romfs.has(`AS/${actor}.root.asb.zs`));
      const graph = readAsb(reader.file(`AS/${actor}.root.asb.zs`));
      assert.deepEqual(graph.commands, gameGraph.commands);
      assert.ok(gameGraph.animationsOf("Wait").includes("Wait"));
      assert.ok(!graph.animationsOf("Wait").includes("Wait") && graph.animationsOf("Wait").includes("WaitSmall"));
      assert.deepEqual(reader.file(`AnimationEvent/AsNode/${actor}.root.baev.zs`), romfs.readFile("AnimationEvent/AsNode/VoxelNpc.root.baev.zs"));
    }
  });

  test("the eyes and the anchor of the body follow the joint of the eyes", () => {
    for (const { actor, eyesMoved } of cases) {
      const creators = reader.madeBy(actor);
      assert.deepEqual(creators.map((one) => [one["ArchiveName"], one["ClassName"], jsonAt(one["FixInfo"], "JointName")]), [
        [`${actor}EyeCenter`, "VoxelNpcEyes", "EyeCenter"],
        [`${actor}LegCenter`, "VoxelNpcLegs", undefined],
        [`${actor}Anchor`, "PartsModel", "EyeCenter"],
      ]);
      const moved = jsonAt(creators[0]?.["FixInfo"], "LocalTrans");
      if (eyesMoved === null) {
        assert.equal(moved, undefined, "the eyes where the game has them");
      } else {
        assert.ok(Math.abs(jsonNumberAt(moved, "Y") - eyesMoved.up) < 0.01, JSON.stringify(moved));
        assert.ok(Math.abs(jsonNumberAt(moved, "Z") - eyesMoved.front) < 0.01, JSON.stringify(moved));
      }
      assert.deepEqual(creators[2]?.["FixInfo"], creators[0]?.["FixInfo"], "the anchor where the eyes are: the body is made around it");
    }
  });

  test("the eyes and the legs are the ones of the game, with the first colour of the body on their skin", () => {
    // The colour of the body of the game's characters. Without it, the skin is too light.
    const bodyColour = readShaderParams(romfs.readFile("Model/VoxelNPCNormal.VoxelNPCNormal.bfres.zs"), "Mt_VoxelNPC000").get("const_color0")?.value;
    for (const { actor, colour, materialId } of cases) {
      for (const [name, game] of [[`${actor}EyeCenter`, "VoxelNPCEyeCenter"], [`${actor}LegCenter`, "VoxelNPCLegCenter"]] as const) {
        assert.equal(reader.componentOf(name, "Model")["ModelArcName"], name);
        const data = reader.file(`Model/${name}.${name}.bfres.zs`);
        const [model, ...others] = readBfres(data).models;
        assert.deepEqual([model?.name, others], [name, []]);
        assert.deepEqual(model?.skeleton, readBfres(romfs.readFile(`Model/${game}.${game}.bfres.zs`)).models[0]?.skeleton);
        const skin = model?.materials.find((material) => material.name === "Mt_Replace");
        const samplers = skin?.samplerNames ?? [];
        assert.equal(skin?.textureNames[samplers.indexOf("_va0")], `${colour}_Alb`);
        // All the colours of these characters have the same relief.
        assert.equal(skin?.textureNames[samplers.indexOf("_vn0")], "VoxelNPC000_Pnrm");
        assert.deepEqual(skin?.renderInfo.get("use_replace_texture"), ["0"]);
        assert.deepEqual(skin?.renderInfo.get("use_auto_replace_texture"), ["0"]);
        const params = readShaderParams(data, "Mt_Replace");
        assert.deepEqual(params.get("const_color0")?.value, bodyColour);
        assert.equal(wholeNumberIn(params.get("material_id")?.value), materialId);
      }
    }
  });
});

/** The names of a table of voxel materials: 40 bytes each, after 4 bytes that hold their number. */
function materialNames(table: Uint8Array): string[] {
  const count = new DataView(table.buffer, table.byteOffset).getUint16(2, true);
  return Array.from({ length: count }, (_, index) =>
    new TextDecoder().decode(table.subarray(4 + index * 40, 4 + (index + 1) * 40)).replace(/\0.*$/s, ""));
}

function wholeNumberIn(value: Uint8Array | undefined): number {
  assert.ok(value !== undefined && value.length === 4);
  return new DataView(value.buffer, value.byteOffset, 4).getInt32(0, true);
}
