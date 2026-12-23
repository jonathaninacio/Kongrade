/**
 * The game's voxel people, whole (editor/viewer/voxelNpcModel.ts): their body on their skeleton's joint, their eyes and
 * their legs, read from the user's game.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GAME_NPCS } from "../../editor/viewer/gameNpcList.ts";
import type { ObjectModelData, ObjectModelPart } from "../../editor/viewer/sceneData.ts";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const game = openConfiguredRomfs();
const skip = "skipReason" in game ? game.skipReason : !game.hasAddOnContent ? "The game installed has no add-on content (DK Island)." : false;

/** The box around parts: [min x, min y, min z], [max x, max y, max z]. */
function boxOf(parts: readonly ObjectModelPart[]): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of parts) {
    positions.forEach((value, index) => {
      const axis = index % 3;
      min[axis] = Math.min(min[axis] ?? Infinity, value);
      max[axis] = Math.max(max[axis] ?? -Infinity, value);
    });
  }
  return { min, max };
}

const near = (actual: number | undefined, expected: number, margin: number, what: string): void =>
  assert.ok(actual !== undefined && Math.abs(actual - expected) <= margin, `${what}: ${actual}, expected about ${expected}`);

describe("the voxel people, whole", { skip }, () => {
  assert.ok("romfs" in game);
  const session = new ViewerSession(game.romfs, null);
  const modelOf = (actor: string, stage = "LakeLevelStage"): ObjectModelData => session.voxelNpcModel(actor, stage);

  test("DodgeBoy: a banana of about 9 m that stands on the ground, in his yellow, with his own eyes and no legs", () => {
    // His material is in DK Island's own list only.
    const { parts, problem } = modelOf("Npc2DodgeBoy", "IslandLevelPrefab_Sub03");
    assert.equal(problem, null);
    const body = parts.filter((part) => part.shape === "VoxelBodyDodgeBoy");
    assert.deepEqual(body.map((part) => part.gameMaterial), ["VoxelNPC015"]);
    const { min, max } = boxOf(body);
    near(min[1], 0, 0.5, "its lowest point");
    near(max[1], 9.3, 0.3, "its highest point");
    const eyes = parts.filter((part) => part.colorTexture?.startsWith("DodgeBoyEyeCenter") === true);
    assert.equal(eyes.length, 2);
    // One look of the eyes at a time: the open eyelid only.
    assert.deepEqual(parts.filter((part) => part.shape.startsWith("Eyelid")).map((part) => part.shape), ["Eyelid01__Mt_Replace"]);
    assert.ok(!parts.some((part) => part.shape.includes("LegCenter")));
  });

  test("every voxel character of the category stands on the ground, its eyes at its front", () => {
    for (const { unit } of GAME_NPCS.filter((npc) => /^Npc2(Voxel|DodgeBoy)/.test(npc.unit))) {
      const { parts, problem } = modelOf(unit);
      assert.equal(problem, null, unit);
      near(boxOf(parts).min[1], 0, 0.5, `${unit}: its lowest point`);
      const body = boxOf(parts.slice(0, 1));
      const eyes = boxOf(parts.filter((part) => /Eye_[LR]/.test(part.material) && part.shape.startsWith("VoxelNPC")));
      // The flat one's eyes are as tall as its body: 3 cm lower than it.
      assert.ok((eyes.max[2] ?? 0) > 0.8 && (eyes.min[1] ?? 0) > (body.min[1] ?? 0) - 0.05 && (eyes.max[1] ?? 0) < (body.max[1] ?? 0) + 1, `${unit}: its eyes`);
      // What has no look of its own takes the body's material, as its legs.
      assert.ok(parts.every((part) => part.terrainMaterial === (part.gameMaterial !== null)), unit);
    }
  });

  test("the four arrows share a shape, each turned its way; the legs stand at 0; a guard has a spear on each side", () => {
    const wide = (actor: string): boolean => {
      const { min, max } = boxOf(modelOf(actor).parts.slice(0, 1));
      return (max[0] ?? 0) - (min[0] ?? 0) > (max[1] ?? 0) - (min[1] ?? 0);
    };
    assert.deepEqual(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].map((way) => wide(`Npc2VoxelTalker${way}`)), [true, true, false, false]);
    near(boxOf(modelOf("Npc2VoxelTalkerGiraffe").parts.filter((part) => part.shape.includes("LegCenter"))).min[1], 0, 0.01, "the giraffe's feet");
    const spearAt = (actor: string): number => {
      const { min, max } = boxOf(modelOf(actor).parts.filter((part) => part.shape.includes("Spear")));
      return ((min[0] ?? 0) + (max[0] ?? 0)) / 2;
    };
    assert.ok(spearAt("Npc2VoxelGatekeeper") > 1 && spearAt("Npc2VoxelGatekeeperR") < -1);
  });

  test("an element of a map and a captured one say they are voxel people; another NPC, and no NPC, do not", () => {
    const voxel = GAME_NPCS.find((npc) => npc.unit === "Npc2VoxelTalkerSad");
    assert.ok(voxel !== undefined);
    const scene = session.openScene(voxel.map, voxel.scenario, null);
    const placed = scene.objects.find((object) => object.id === voxel.id);
    assert.equal(placed?.voxelNpc, true);
    assert.equal(placed.modelName, "VoxelNPC");
    for (const object of scene.objects) {
      assert.equal(object.voxelNpc === true, /^Npc2(Voxel|DodgeBoy)/.test(object.unitName), object.unitName);
    }
    const { shapes } = session.assetShapes(voxel.map, voxel.scenario, [placed]);
    assert.equal(shapes[0]?.voxelNpc, true);
  });

  test("an actor that is not a voxel one gives nothing, and says why", () => {
    assert.match(modelOf("NoSuchActor").problem ?? "", /no actor/);
    const other = GAME_NPCS.find((npc) => !/^Npc2(Voxel|DodgeBoy)/.test(npc.unit));
    assert.ok(other !== undefined);
    const model = modelOf(other.unit);
    assert.deepEqual(model.parts, []);
    assert.match(model.problem ?? "", /no voxel body/);
  });
});
