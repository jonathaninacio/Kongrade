/** The World mood block of a mod in its patch: the mood, its settings, and what it takes away. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { WORLD_RESET_KEY } from "../../../editor/viewer/blocks/blockKeys.ts";
import { BUILT_IN_CARDS } from "../../../editor/viewer/catalogue/blockCards.ts";
import type { CatalogueAsset } from "../../../editor/viewer/catalogue/capturedAsset.ts";
import { placedCard } from "../../../editor/viewer/catalogue/placeCard.ts";
import type { ModDocument, ModPlacement } from "../../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { newGameLayer, newSublayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { withoutPlacements } from "../../../editor/viewer/document/removePlacements.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import {
  DEFAULT_WORLD_RESET,
  isWorldResetBlock,
  NEUTRAL_WORLD_RESET,
  withoutMist,
  withTakenAway,
  withWorldReset,
} from "../../../editor/viewer/mood/worldMood.ts";
import { asSaved } from "../../support/asSaved.ts";
import { asset, elementAt, INFO, VERSIONS } from "../../support/exportedMods.ts";
import { givenFields } from "../../support/givenFields.ts";
import { objectAt, patchWith, savedWith } from "../../support/jsonQuery.ts";
import { present } from "../../support/present.ts";

test("a World mood block takes the fog away inside it and, when chosen, the decor of every voxel piece of the mod", () => {
  const island = { ...elementAt("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])]]);
  const assetOf = (placement: { assetKey: string }): CatalogueAsset | undefined => assets.get(placement.assetKey);
  const mod = withPlacement(withModInfo(newSublayer(), INFO), {
    assetKey: "island",
    label: "Island",
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  });
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const exported = (document: ModDocument): { decor: boolean | undefined; fog: boolean } => {
    const operations = parseBnzon(modPatch(document, assetOf, VERSIONS).text).operations;
    const piece = operations.find((operation) => operation.operation === "addVoxelPiece");
    assert.ok(piece?.operation === "addVoxelPiece");
    return {
      decor: piece.removeActorDecor,
      fog: operations.some((operation) => operation.operation === "copyObject" && operation.idSeed === `${block.id}/default-environment`),
    };
  };
  // A new block takes the fog away, and keeps the decor.
  assert.deepEqual(exported(mod), { decor: undefined, fog: true });
  assert.deepEqual(exported(withWorldReset(mod, block.id, { fog: false, actorDecor: true })), { decor: true, fog: false });
  // Without a block, nothing is taken away.
  assert.deepEqual(exported(withoutPlacements(mod, [block.id])), { decor: undefined, fog: false });
});

test("a World mood block's Mood becomes the sublayer patch's environment, read back from a saved session", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const environmentOf = (document: ModDocument) => parseBnzon(modPatch(document, () => undefined, VERSIONS).text).environment;
  assert.equal(environmentOf(withWorldReset(mod, block.id, DEFAULT_WORLD_RESET)), undefined, "no Mood: the level's own");
  const withMood = withWorldReset(mod, block.id, { fog: true, actorDecor: false, mood: { environment: "IceLevel", profile: "IceLevel03" } });
  assert.deepEqual(givenFields(environmentOf(withMood)), { from: "IceLevel", profile: "IceLevel03" });
  const read = readModDocument(asSaved(withMood), "mod");
  assert.deepEqual(read.placements.find(isWorldResetBlock)?.worldReset?.mood, { environment: "IceLevel", profile: "IceLevel03" });
  const bad = savedWith(withMood, block.id, ["worldReset", "mood"], { environment: "../Ice", profile: "x" });
  assert.throws(() => readModDocument(bad, "mod"), /environment must be the name of a mood/);
});

test("a World mood block's Confetti taken away and its air made clear reach the sublayer patch, and only when chosen", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const patchOf = (document: ModDocument) => parseBnzon(modPatch(document, () => undefined, VERSIONS).text);
  const reset = DEFAULT_WORLD_RESET;
  const untouched = patchOf(withWorldReset(mod, block.id, reset));
  assert.deepEqual([untouched.envEffect, untouched.environment], [undefined, undefined]);
  const chosen = withWorldReset(mod, block.id, withoutMist(withTakenAway(reset, "effect", true), true));
  const read = readModDocument(asSaved(chosen), "mod");
  assert.equal(patchOf(read).envEffect, "none");
  assert.deepEqual(givenFields(patchOf(read).environment), {
    from: "RaceLevel",
    profile: "Default",
    settings: { bprojgfxbase: { "63aadc70": 100000, d6a81521: 100000, babada86: 100001 } },
  });
  const kept = read.placements.find(isWorldResetBlock)?.worldReset;
  assert.ok(kept !== undefined);
  assert.deepEqual(withoutMist(withTakenAway(kept, "effect", false), false), reset);
});

test("a World mood block's Glow taken away: noGlow on the sublayer's mood, or on the level's own; read back; kept by default", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const environmentOf = (document: ModDocument) => parseBnzon(modPatch(document, () => undefined, VERSIONS).text).environment;
  assert.equal(environmentOf(withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: false })), undefined, "the glow kept: no mood");
  const glowless = withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: true });
  assert.deepEqual(givenFields(environmentOf(glowless)), { from: "RaceLevel", profile: "Default", noGlow: true });
  const withMood = withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: true, mood: { environment: "IceLevel", profile: "IceLevel03" } });
  assert.deepEqual(givenFields(environmentOf(withMood)), { from: "IceLevel", profile: "IceLevel03", noGlow: true });
  const saved = asSaved(glowless);
  assert.equal(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.glow, true);
  const bad = savedWith(glowless, block.id, ["worldReset", "glow"], "yes");
  assert.throws(() => readModDocument(bad, "mod"), /glow must be true or false/);
  const wrongPatch = patchWith(modPatch(glowless, () => undefined, VERSIONS).text, ["environment", "noGlow"], false);
  assert.throws(() => parseBnzon(wrongPatch), /noGlow must be true/);
});

test("a World mood block's ambient effect becomes the sublayer patch's envEffect, read back; bad names refused", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const patchOf = (document: ModDocument) => parseBnzon(modPatch(document, () => undefined, VERSIONS).text);
  assert.equal(patchOf(withWorldReset(mod, block.id, DEFAULT_WORLD_RESET)).envEffect, undefined, "absent: the level's");
  const none = withWorldReset(mod, block.id, { fog: true, actorDecor: false, envEffect: "none" });
  assert.equal(patchOf(none).envEffect, "none");
  const blizzard = withWorldReset(mod, block.id, { fog: true, actorDecor: false, envEffect: "EnvEffectIceLevelBlizzard" });
  assert.equal(patchOf(blizzard).envEffect, "EnvEffectIceLevelBlizzard");
  const saved = asSaved(blizzard);
  assert.equal(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.envEffect, "EnvEffectIceLevelBlizzard");
  const bad = savedWith(blizzard, block.id, ["worldReset", "envEffect"], "../Ice");
  assert.throws(() => readModDocument(bad, "mod"), /ambient effect/);
  const wrongPatch = patchWith(modPatch(blizzard, () => undefined, VERSIONS).text, ["envEffect"], "Blizzard");
  assert.throws(() => parseBnzon(wrongPatch), /ambient effect/);
});

test("a Mood's settings changed by hand go into the patch's environment, read back; bad ones and the old name \"look\"", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const settings = { "75406ed9": [1, 0.5, 0.2, 1], "63aadc70": 120 };
  const withMood = withWorldReset(mod, block.id, { fog: true, actorDecor: false, mood: { environment: "RaceLevel", profile: "Default", settings } });
  assert.deepEqual(givenFields(parseBnzon(modPatch(withMood, () => undefined, VERSIONS).text).environment), {
    from: "RaceLevel",
    profile: "Default",
    settings: { bprojgfxbase: settings },
  });
  const saved = asSaved(withMood);
  assert.deepEqual(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.mood, {
    environment: "RaceLevel",
    profile: "Default",
    settings,
  });
  // An old session has another word for it: "look".
  const oldWith = (look: JsonObject): JsonValue => savedWith(mod, block.id, ["worldReset"], { fog: true, actorDecor: false, look });
  const old = oldWith({ environment: "RaceLevel", profile: "Default", settings });
  assert.deepEqual(readModDocument(old, "mod").placements.find(isWorldResetBlock)?.worldReset?.mood?.profile, "Default");
  for (const bad of [{ "75406ed9": 3 }, { "12345678": 3 }]) {
    const wrong = oldWith({ environment: "IceLevel", profile: "IceLevel03", settings: bad });
    assert.throws(() => readModDocument(wrong, "mod"), /settings\.\w+ must be a number, or 4 numbers/);
  }
});

test("a preset's picture settings go to the level's own colour grading, the others to the .bprojgfxbase file", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const settings = { "171c2e4f": [0, 0, 0, 0], "442011f7": [0.2, 0.3, 1, 1] };
  const graded = withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: true, mood: { environment: "RaceLevel", profile: "Default", settings } });
  const environment = parseBnzon(modPatch(graded, () => undefined, VERSIONS).text).environment;
  assert.deepEqual(environment?.settings, { bprojgfxbase: { "442011f7": [0.2, 0.3, 1, 1] }, baglccr: { "171c2e4f": [0, 0, 0, 0] } });
  assert.equal(environment?.levelGrading, true);
  assert.equal(environment?.noGlow, true);
  const plain = withWorldReset(mod, block.id, {
    fog: true,
    actorDecor: false,
    mood: { environment: "IceLevel", profile: "IceLevel03", settings: { "442011f7": [1, 1, 1, 1] } },
  });
  assert.equal(parseBnzon(modPatch(plain, () => undefined, VERSIONS).text).environment?.levelGrading, undefined, "no picture setting: the borrowed grading");
  assert.deepEqual(readModDocument(asSaved(graded), "mod").placements.find(isWorldResetBlock)?.worldReset?.mood?.settings, settings);
});

test("a new sublayer's World mood is neutral: no fog, glow nor confetti of the Rhinodrome; one saved without its choices keeps its look", () => {
  const mod = withModInfo(newSublayer(), INFO);
  assert.deepEqual(mod.placements.find(isWorldResetBlock)?.worldReset, { fog: true, actorDecor: false, glow: true, envEffect: "none" });
  const patch = parseBnzon(modPatch(mod, () => undefined, VERSIONS).text);
  assert.deepEqual([givenFields(patch.environment), patch.envEffect], [{ from: "RaceLevel", profile: "Default", noGlow: true }, "none"]);
  const card = present(BUILT_IN_CARDS.find(({ key }) => key === WORLD_RESET_KEY));
  // A second block of the catalogue gives the same patch. In a layer of the game, only the fog can be chosen.
  const more = placedCard(mod, card, card.name, [0, 0, 0]);
  assert.ok(typeof more !== "string");
  assert.deepEqual(more.placements.at(-1)?.worldReset, NEUTRAL_WORLD_RESET);
  const layer = placedCard(newGameLayer("RaceLevelStage", 1, null), card, card.name, [0, 0, 0]);
  assert.ok(typeof layer !== "string");
  assert.equal(layer.placements.at(-1)?.worldReset, undefined);
  // A session of before has a block without these choices. The glow and the confetti stay.
  const saved = mod.placements.filter(isWorldResetBlock).reduce(
    (json, { id }) => savedWith(objectAt(json), id, ["worldReset"], undefined),
    asSaved(mod),
  );
  const old = parseBnzon(modPatch(readModDocument(saved, "mod"), () => undefined, VERSIONS).text);
  assert.deepEqual([old.environment, old.envEffect], [undefined, undefined]);
});

/** The World mood block of a new sublayer, saved with other values, then read back. */
function reread(changes: Readonly<Record<string, string>>): ModPlacement | undefined {
  const mod = withModInfo(newSublayer(), INFO);
  const block = present(mod.placements.find(isWorldResetBlock));
  const saved = Object.entries(changes).reduce<JsonValue>(
    (json, [field, value]) => savedWith(objectAt(json), block.id, [field], value),
    asSaved(mod),
  );
  return readModDocument(saved, "mod").placements.find(isWorldResetBlock);
}

test("a block saved as \"Default environment\" is read as a World mood block", () => {
  assert.equal(reread({ assetKey: "builtin:DefaultEnvironment", label: "Default environment" })?.label, "World mood");
});

test("a block saved as \"World reset\" is read with its new name; a name of its own stays", () => {
  assert.equal(reread({ label: "World reset" })?.label, "World mood");
  assert.equal(reread({ label: "Night of the reds" })?.label, "Night of the reds");
});
