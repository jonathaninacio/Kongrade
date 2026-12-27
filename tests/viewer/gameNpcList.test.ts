/**
 * Checks the "NPCs" category of the catalogue: its list, and what the copy of a character writes in the patch. The last
 * tests read these characters from the game of the user.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { CATALOGUE_VERSION } from "../../editor/viewer/catalogue/assetCatalogue.ts";
import type { CapturedElement, CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import { readCatalogue } from "../../editor/viewer/catalogue/readCatalogue.ts";
import { GAME_NPCS, gameNpcKey, isUncapturedNpc } from "../../editor/viewer/characters/gameNpcList.ts";
import { readGameNpc } from "../../editor/viewer/characters/gameNpcs.ts";
import { withModAsset } from "../../editor/viewer/document/modAssets.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withPlacementDialogue } from "../../editor/viewer/document/placementSettings.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { dialogueKindOfAsset } from "../../editor/viewer/texts/dialogue/dialogueKinds.ts";
import { newDialogue, withLineText } from "../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { asSaved } from "../support/asSaved.ts";
import { testOnAddOnContent } from "../support/gameFiles.ts";
import { jsonAt, operationsOf } from "../support/jsonQuery.ts";
import { present } from "../support/present.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO: ModInfo = {
  name: "Friends",
  layerCount: 2,
  sublayerNames: [],
  author: "Me",
  version: "1.0",
  description: "Hello.",
  contact: "",
  website: null,
  releaseNotes: null,
};

function npcAsset(unit: string, eventFile: string, leftOutLinks?: readonly string[]): CatalogueAsset {
  const element: CapturedElement = {
    id: `id-${unit}`,
    list: "ObjectList",
    className: "Npc2Thing",
    unitName: unit,
    label: unit,
    position: [100, 50, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName: null,
    links: [],
    fields: { EventFileParamPath: eventFile },
  };
  return {
    key: gameNpcKey(unit),
    stage: "RaceLevelStage",
    scenario: 3,
    element,
    parts: [],
    withDependencies: false,
    dependencies: [],
    linkedTargets: [],
    switches: [],
    missingTargets: [],
    picture: null,
    resources: null,
    objects: null,
    capturedAt: "",
    category: null,
    ...(leftOutLinks === undefined ? {} : { leftOutLinks }),
  };
}

function placed(mod: ModDocument, asset: CatalogueAsset, count = 1): ModDocument {
  let result = withModAsset(mod, asset);
  for (let index = 0; index < count; index++) {
    result = withPlacement(result, { assetKey: asset.key, label: asset.element.label, position: [index * 5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  return result;
}

function exportedOperations(mod: ModDocument, asset: CatalogueAsset): readonly JsonObject[] {
  const made = modPatch(mod, () => asset, VERSIONS);
  parseBnzon(made.text);
  return operationsOf(made.text);
}

const bareSublayer = (): ModDocument => withModInfo({ ...newSublayer(), placements: [] }, INFO);

test("View captures none of the game's characters but Banaroot, and everything else", () => {
  const thing = (className: string, unitName: string): Parameters<typeof isUncapturedNpc>[0] => ({
    list: "ObjectList",
    className,
    unitName,
    pieceGeometry: null,
    fields: {},
  });
  assert.ok(GAME_NPCS.every(({ unit }) => isUncapturedNpc(thing(unit, unit))));
  assert.ok(isUncapturedNpc(thing("Npc2VoxelShopHint", "Npc2VoxelShopHint")));
  assert.equal(isUncapturedNpc(thing("Npc2Banaroot", "Npc2Banaroot")), false);
  assert.equal(isUncapturedNpc(thing("BreakMapParts", "Crate00")), false);
});

test("the category lists 50 characters, each once, with DodgeBoy, without the plain Void, the Grumpy that is down nor Banaroot", () => {
  assert.equal(GAME_NPCS.length, 50);
  for (const key of ["unit", "name", "id"] as const) {
    assert.equal(new Set(GAME_NPCS.map((npc) => npc[key])).size, 50, `each ${key} once`);
  }
  const units = GAME_NPCS.map((npc) => npc.unit);
  assert.ok(units.includes("Npc2DodgeBoy"));
  assert.ok(!units.includes("Npc2KongTalkerVoid") && !units.includes("Npc2KongTalkerBossKongDownBossMimichi"));
  assert.ok(!units.includes("Npc2Banaroot"));
});

test("a copy goes without the game's links, with its line or without; a captured NPC keeps its own data", () => {
  const asset = npcAsset("Npc2Diddy", "SimpleBalloon_Balloon", ["LinkAddDemoRegister", "SwitchSaveAppear"]);
  const mod = placed(bareSublayer(), asset);
  const silent = exportedOperations(mod, asset).find((operation) => operation["operation"] === "copyObject");
  assert.deepEqual(silent?.["remove"], ["Links.LinkAddDemoRegister", "Links.SwitchSaveAppear"]);
  const dialogue = withLineText(newDialogue("balloon", {}, []), "TalkBalloon", "USen", "Hello!");
  const talking = exportedOperations(withPlacementDialogue(mod, present(mod.placements[0]).id, dialogue), asset).find((operation) =>
    operation["operation"] === "addTalkingNpc");
  assert.deepEqual(talking?.["remove"], ["Links.LinkAddDemoRegister", "Links.SwitchSaveAppear"]);
  const captured = npcAsset("Npc2Diddy", "SomeScene");
  const own = exportedOperations(placed(bareSublayer(), captured), captured).find((operation) => operation["operation"] === "copyObject");
  assert.equal(own?.["remove"], undefined);
  assert.equal(jsonAt(own?.["set"], "EventFileParamPath"), undefined);
});

test("a character that plays a scene of the game gets a balloon instead, offered by the Dialogue tab", () => {
  const asset = npcAsset("Npc2Void", "VoidScene", ["DemoRegister"]);
  assert.equal(dialogueKindOfAsset(asset), "balloon");
  assert.equal(dialogueKindOfAsset(npcAsset("Npc2Void", "VoidScene")), null, "captured: its own way to talk is not handled");
  const copy = exportedOperations(placed(bareSublayer(), asset), asset).find((operation) => operation["operation"] === "copyObject");
  assert.equal(jsonAt(copy?.["set"], "EventFileParamPath"), "SimpleBalloon_Balloon");
});

test("DodgeBoy's body shape is asked for once, before his copies, however he was caught; not for another NPC", () => {
  for (const asset of [npcAsset("Npc2DodgeBoy", "DefaultCompatible", []), npcAsset("Npc2DodgeBoy", "DefaultCompatible")]) {
    const names = exportedOperations(placed(bareSublayer(), asset, 2), asset).map((operation) => operation["operation"]);
    assert.equal(names.filter((name) => name === "addVoxelNpcShape").length, 1);
    assert.ok(names.indexOf("addVoxelNpcShape") < names.indexOf("copyObject"));
  }
  const other = npcAsset("Npc2VoxelTalkerSad", "SimpleBalloon_Balloon", []);
  assert.ok(!exportedOperations(placed(bareSublayer(), other), other).some((operation) => operation["operation"] === "addVoxelNpcShape"));
});

testOnAddOnContent("DodgeBoy is read from the user's game with everything he needs in another map", ({ romfs }) => {
  const npc = readGameNpc(romfs, "Npc2DodgeBoy", () => "DodgeBoy");
  assert.ok(npc !== null);
  const lines = npc.asset.resources?.preloadPaths ?? [];
  // The lines of this character that work in the game.
  assert.equal(lines.length, 21);
  for (const line of [
    "Voxel/Geometry/VoxelBodyDodgeBoy.alsarc",
    "Voxel/VoxelMaterial/VoxelNPC015.vmat",
    "Model/VoxelNPC.anim.bfres",
    "Model/DodgeBoyEyeCenter.DodgeBoyEyeCenter.bfres",
  ]) {
    assert.ok(lines.includes(line), line);
  }
  assert.deepEqual(npc.body, { geometry: "VoxelBodyDodgeBoy", material: "VoxelNPC015" });
  // It is kept on the computer of the user, then read again. It is the same character.
  const kept = readCatalogue(asSaved({ version: CATALOGUE_VERSION, categories: [], assets: [npc.asset] }));
  assert.deepEqual(kept.assets[0], npc.asset);
});

testOnAddOnContent("every character of the list is where it says in the user's game, with its files, its links left out", ({ romfs }) => {
  for (const { unit } of GAME_NPCS) {
    const npc = readGameNpc(romfs, unit, () => null);
    assert.ok(npc !== null, unit);
    assert.ok((npc.asset.resources?.preloadPaths.length ?? 0) > 0, `${unit} has preload lines`);
    assert.equal(npc.asset.element.fields["Links"], undefined, unit);
    assert.equal(/^Npc2(Voxel|DodgeBoy)/.test(unit), npc.body !== null, `${unit}: a voxel body for the voxel people only`);
  }
});
