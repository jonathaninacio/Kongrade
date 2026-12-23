/**
 * The model of a game object: from its actor pack to its model file, and the state at rest (the bones that the "Wait"
 * visibility animation hides). Checked on the sinkhole peg, whose model holds three states: whole, broken once, broken
 * twice.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readBoneVisibilityAnimations } from "../../core/formats/bfres.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { buildObjectModel, modelNameInPack, restHiddenBones } from "../../editor/viewer/objectModels.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the models of game objects", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  test("an actor's pack names its model", () => {
    const files = readSarc(romfs.readFile("Pack/Actor/SinkholeGenerator.pack.zs")).files;
    assert.equal(modelNameInPack(files, "SinkholeGenerator"), "SinkholeGeneratorMain");
    assert.equal(modelNameInPack(files, "NoSuchActor"), null);
  });

  test("the rest state of the peg shows the whole peg and hides its broken states", () => {
    const animations = readBoneVisibilityAnimations(romfs.readFile("Model/SinkholeGeneratorMain.anim.bfres.zs"));
    const wait = animations.find((animation) => animation.name === "Wait");
    assert.deepEqual(wait?.boneNames, ["Body", "Damage1", "Damage2"]);
    assert.deepEqual(wait?.initiallyVisible, [true, false, false]);
    assert.deepEqual([...restHiddenBones(romfs, "SinkholeGeneratorMain")].sort(), ["Damage1", "Damage2"]);
    // "Wait" does not name the gem's "Hang" support: "WaitDefault" hides it.
    assert.deepEqual([...restHiddenBones(romfs, "BananamondSub")].sort(), ["Damage1", "Damage2", "Hang"]);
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
    // A rock of the rhinodrome: drawn in the terrain material that the placed object picks ("Mt_Replace").
    const rock = buildObjectModel(romfs, "HillLevelBlowBreakParts00", 0).parts.find((part) => part.material === "Mt_Replace");
    assert.equal(rock?.terrainMaterial, true);
    assert.equal(rock?.colorTexture, null);
  });

  test("a model that the game does not have gives a reason, not an error", () => {
    const model = buildObjectModel(romfs, "NoSuchModel", 0);
    assert.deepEqual(model.parts, []);
    assert.match(model.problem ?? "", /no file/);
  });
}
