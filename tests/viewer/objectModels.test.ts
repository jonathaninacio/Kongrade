/**
 * Checks the model of an object of the game. The peg of the sinkholes has three states in one model: whole, broken once
 * and broken twice. Only the whole one must show.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readBoneVisibilityAnimations } from "../../core/formats/bfres/boneVisibility.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { modelNameOf } from "../../editor/viewer/gameModels/actorSettings.ts";
import { buildObjectModel } from "../../editor/viewer/gameModels/buildObjectModel.ts";
import { hiddenBonesAtRest } from "../../editor/viewer/gameModels/hiddenBones.ts";
import { testsOnGame } from "../support/gameFiles.ts";

testsOnGame("the models of game objects", ({ romfs }) => {
  test("an actor's pack names its model", () => {
    const files = readSarc(romfs.readFile("Pack/Actor/SinkholeGenerator.pack.zs")).files;
    assert.equal(modelNameOf(files, "SinkholeGenerator"), "SinkholeGeneratorMain");
    assert.equal(modelNameOf(files, "NoSuchActor"), null);
  });

  test("the rest state of the peg shows the whole peg and hides its broken states", () => {
    const animations = readBoneVisibilityAnimations(romfs.readFile("Model/SinkholeGeneratorMain.anim.bfres.zs"));
    const wait = animations.find((animation) => animation.name === "Wait");
    assert.deepEqual(wait?.boneNames, ["Body", "Damage1", "Damage2"]);
    assert.deepEqual(wait?.initiallyVisible, [true, false, false]);
    assert.deepEqual([...hiddenBonesAtRest(romfs, "SinkholeGeneratorMain")].sort(), ["Damage1", "Damage2"]);
    // "Wait" does not name the support "Hang" of the gem. "WaitDefault" hides it.
    assert.deepEqual([...hiddenBonesAtRest(romfs, "BananamondSub")].sort(), ["Damage1", "Damage2", "Hang"]);
    const model = buildObjectModel(romfs, "SinkholeGeneratorMain", 0);
    assert.equal(model.problem, null);
    assert.deepEqual(model.parts.map((part) => part.shape), ["Body_1__Mt_Body"]);
  });

  test("a model part carries its texture coordinates and its colour texture (sampler _a0)", () => {
    const part = buildObjectModel(romfs, "SinkholeGeneratorMain", 0).parts[0];
    assert.equal(part?.colorTexture, "SinkholeGeneratorMainBody_Alb");
    const coordinates = part?.textureCoordinates;
    assert.ok(coordinates !== null && coordinates !== undefined);
    assert.equal(coordinates.length, ((part?.positions.length ?? 0) / 3) * 2);
  });

  test("how parts draw: render mode, faces, opacity texture, terrain material", () => {
    const peg = buildObjectModel(romfs, "SinkholeGeneratorMain", 0).parts[0];
    assert.equal(peg?.renderMode, "opaque");
    assert.equal(peg?.faces, "both");
    assert.equal(peg?.terrainMaterial, false);
    const shade = buildObjectModel(romfs, "DoorChallengeCourse", 0).parts.find((part) => part.material === "Mt_Shade");
    assert.equal(shade?.opacityTexture, "DoorChallengeCourseShade_Opc");
    // A rock of the Rhinodrome. The object says which material of the ground it has ("Mt_Replace").
    const rock = buildObjectModel(romfs, "HillLevelBlowBreakParts00", 0).parts.find((part) => part.material === "Mt_Replace");
    assert.equal(rock?.terrainMaterial, true);
    assert.equal(rock?.colorTexture, null);
  });

  test("a model that the game does not have gives a reason, not an error", () => {
    const model = buildObjectModel(romfs, "NoSuchModel", 0);
    assert.deepEqual(model.parts, []);
    assert.match(model.problem ?? "", /has no model/);
  });
});
