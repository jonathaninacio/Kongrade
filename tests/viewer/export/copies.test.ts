/** The copies of a mod in its patch: groups, switches and tunnels, and what the patcher makes of them. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatch } from "../../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { type JsonValue, parseJson } from "../../../core/formats/json.ts";
import { hasExitTunnel } from "../../../editor/viewer/blocks/sublayer/tunnels.ts";
import type { CatalogueAsset } from "../../../editor/viewer/catalogue/capturedAsset.ts";
import { modAssetOf, withModAsset, withUsedAssetsOnly } from "../../../editor/viewer/document/modAssets.ts";
import type { ModDocument } from "../../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { withSwitch } from "../../../editor/viewer/document/modSwitches.ts";
import { newGameLayer, newSublayer } from "../../../editor/viewer/document/newMod.ts";
import { withPastedPlacements } from "../../../editor/viewer/document/pastePlacements.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { withoutPlacements } from "../../../editor/viewer/document/removePlacements.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { SWITCH_AND_MODEL } from "../../../editor/viewer/export/scripts/scriptObjects.ts";
import { SWITCH_AND_KEY } from "../../../editor/viewer/switches/andBlock.ts";
import { withSwitchLink } from "../../../editor/viewer/switches/switchSlots.ts";
import { asSaved } from "../../support/asSaved.ts";
import { countAt, valueAt } from "../../support/bymlQuery.ts";
import { asset, assetOf, ASSETS, elementAt, INFO, LINK, VERSIONS } from "../../support/exportedMods.ts";
import { inventedMapJson, inventedSource, scenariosOf } from "../../support/inventedMaps.ts";
import { objectAt, operationsOf, withJsonAt } from "../../support/jsonQuery.ts";
import { present } from "../../support/present.ts";

test("a group copy places each of its elements where Create shows it; its links point to the copies; preload lines once", () => {
  const layer = withModInfo(newGameLayer("RaceLevelStage", 2, null), INFO);
  const mod = withPlacement(withPlacement(layer, { assetKey: "door", label: "Door", position: [20, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }), {
    assetKey: "rock",
    label: "Rock",
    position: [100, 50, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  });
  const made = modPatch(mod, assetOf, VERSIONS);
  const header = objectAt(parseJson(made.text));
  assert.equal(header["map"], "RaceLevelStage");
  assert.deepEqual(header["scenario"], [2], "said once, for the whole mod");
  assert.equal(made.text.includes("scenarios"), false);
  assert.equal(header["risky"], true, "a game layer changes a game map");
  const copies = operationsOf(made.text).filter((operation) => operation["operation"] === "copyObject");
  const door = mod.placements[0];
  assert.ok(door !== undefined);
  assert.deepEqual(
    copies.map((operation) => [operation["objectId"], operation["toMap"], operation["moveTo"]]),
    [
      ["switch", "RaceLevelStage", { X: 20, Y: 0, Z: 5 }],
      ["door", "RaceLevelStage", { X: 20, Y: 0, Z: 0 }],
      ["frame", "RaceLevelStage", { X: 22, Y: 0, Z: 0 }],
      ["rock", "RaceLevelStage", { X: 100, Y: 50, Z: 0 }],
    ],
  );
  assert.deepEqual(copies[1]?.["linkIdSeeds"], { "Links.SwitchOn.0": `${door.id}/switch` });
  assert.equal(copies[0]?.["idSeed"], `${door.id}/switch`, "the switch first: the door's link names its copy");
  assert.equal("set" in (copies[3] ?? {}), false, "not turned, not stretched: nothing set");
  const preload = operationsOf(made.text).find((operation) => operation["operation"] === "addPreloadEntries");
  assert.deepEqual(preload?.["entries"], ["Pack/Actor/Door.pack", "Pack/Actor/Rock.pack"]);
  const read = parseBnzon(made.text).operations;
  assert.equal(read.length, 5, "the patcher reads it");
  assert.ok(read.every((operation) => "scenarios" in operation && String(operation.scenarios) === "2"), "each in the mod's scenario");
});

test("the mod's switches: prepared first, linked where the copies use them, an AND block copied from the game", () => {
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  const made = withSwitch(mod, "Open");
  mod = made.document;
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: SWITCH_AND_KEY, label: "AND", position: [4, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const [rockId, andId] = mod.placements.map((placement) => placement.id);
  mod = withSwitchLink(mod, rockId ?? "", "appear", made.id);
  mod = withSwitchLink(mod, andId ?? "", "output", made.id);
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const [first, ...rest] = patch.operations;
  assert.equal(first?.operation, "copySwitch");
  assert.ok(first?.operation === "copySwitch" && first.saveData, "a saved switch keeps its case");
  const rock = rest.find((operation) => operation.operation === "copyObject" && operation.objectId !== SWITCH_AND_MODEL.id);
  const and = rest.find((operation) => operation.operation === "copyObject" && operation.objectId === SWITCH_AND_MODEL.id);
  assert.ok(rock?.operation === "copyObject" && and?.operation === "copyObject");
  assert.deepEqual(rock.set.find((change) => change.field.join(".") === "Links.SwitchSaveAppear")?.field, ["Links", "SwitchSaveAppear"]);
  assert.ok(and.set.some((change) => change.field.join(".") === "Links.OutputSwitchSaveOn"));
  const preload = rest.find((operation) => operation.operation === "addPreloadEntries");
  assert.ok(preload?.operation === "addPreloadEntries" && preload.entries.includes(SWITCH_AND_MODEL.preload));
  // A switch that is not used any more is not prepared.
  const unlinked = withSwitchLink(withSwitchLink(mod, rockId ?? "", "appear", null), andId ?? "", "output", null);
  assert.ok(!parseBnzon(modPatch(unlinked, assetOf, VERSIONS).text).operations.some((operation) => operation.operation === "copySwitch"));
});

test("a game layer's tunnel copy is declared (where it opens, where it faces): the patcher makes it", () => {
  const layer = withModInfo(newGameLayer("RaceLevelStage", 3, null), INFO);
  const mod = withPlacement(layer, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [12, -80, 4], rotation: [0, 135, 0], scale: [1, 1, 1] });
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  assert.deepEqual(patch.tunnels, { arrival: null, exit: { position: [12, -80, 4], direction: 135, radius: 15 } });
  assert.equal(patch.operations.length, 0, "no operation: the tunnel is the patcher's to make");
});

test("a game layer has no tunnel IN (an old mod's is not exported) and one tunnel OUT at most; a paste makes no second one", async () => {
  const layer = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  const withIn = withPlacement(layer, { assetKey: "builtin:TunnelIn", label: "Tunnel IN", position: [0, 10, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const made = modPatch(withIn, assetOf, VERSIONS);
  assert.deepEqual(parseBnzon(made.text).tunnels, { arrival: null, exit: null });
  assert.deepEqual(made.pending, [{ part: "tunnels", count: 1 }]);
  assert.equal(hasExitTunnel(layer), false);
  const withOut = withPlacement(layer, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [0, -80, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  assert.equal(hasExitTunnel(withOut), true);
  assert.equal(hasExitTunnel(withModInfo(newSublayer(), INFO)), true, "a sublayer has its own");
  const pasted = withPastedPlacements(withOut, [...withOut.placements, ...withIn.placements], [5, 0, 0]);
  assert.equal(pasted.ids.length, 0, "neither the second tunnel OUT nor the tunnel IN is pasted");
  assert.equal(pasted.document.placements.length, 1);
});

test("a game layer's patch is applied by the patcher: the door turned, its switch copied, its link pointing to the copy", () => {
  const vector = (x: number, y: number, z: number): JsonValue => ({ X: { $f32: x }, Y: { $f32: y }, Z: { $f32: z } });
  const placed = (id: string, x: number, links: Record<string, JsonValue> = {}): JsonValue => ({
    Id: id,
    Translate: vector(x, 0, 0),
    Rotate: vector(0, 0, 0),
    Scale: vector(1, 1, 1),
    Links: links,
  });
  const lake = [{ ObjectList: [placed("door", 10, { SwitchOn: [placed("switch", 10)] }), placed("switch", 10)] }];
  const lakeDoor = { ...asset("lakeDoor", elementAt("door", [10, 0, 0], [LINK]), [], [elementAt("switch", [10, 0, 0])]), stage: "Lake", scenario: 1 };
  const layer = withModInfo(newGameLayer("Race", 1, null), INFO);
  const mod = withPlacement(layer, { assetKey: "lakeDoor", label: "Door", position: [30, 0, 0], rotation: [0, 90, 0], scale: [1, 1, 1] });
  const patch = parseBnzon(modPatch(mod, () => lakeDoor, VERSIONS).text);
  const result = applyBnzonPatch(patch, inventedSource({ Lake: lake, Race: inventedMapJson() }));
  const scenarios = scenariosOf(result.files, "Race");
  assert.equal(countAt(scenarios, "0.ObjectList"), 2);
  const switchId = valueAt(scenarios, "0.ObjectList.0.Id");
  assert.notEqual(switchId, "switch");
  assert.deepEqual(valueAt(scenarios, "0.ObjectList.1.Rotate"), vector(0, 90, 0));
  assert.deepEqual(valueAt(scenarios, "0.ObjectList.1.Translate"), vector(30, 0, 0));
  assert.equal(valueAt(scenarios, "0.ObjectList.1.Links.SwitchOn.0.Id"), switchId, "the door reads its own switch's copy");
});

test("a mod keeps its own copy of each asset it places (one per asset, no picture): it exports without the catalogue", async () => {
  const pictured: CatalogueAsset = { ...present(ASSETS.get("rock")), picture: { image: "data:image/png;base64,AAAA", frames: 8 }, category: "Rocks" };
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  for (const x of [0, 10, 20]) {
    mod = withPlacement(withModAsset(mod, pictured), { assetKey: "rock", label: "Rock", position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  assert.deepEqual(Object.keys(mod.assets ?? {}), ["rock"], "one copy for three copies placed");
  assert.equal(modAssetOf(mod, "rock")?.picture, null, "the catalogue's picture is not kept");
  assert.equal(modAssetOf(mod, "rock")?.category, null);
  // The mod is saved, read again, and exported without a catalogue. All the copies are there.
  const reread = readModDocument(asSaved(mod), "mod");
  const made = modPatch(reread, (placement) => modAssetOf(reread, placement.assetKey), VERSIONS);
  assert.deepEqual(made.pending, []);
  assert.equal(operationsOf(made.text).filter((operation) => operation["operation"] === "copyObject").length, 3);
  // A saved mod keeps no asset that nothing uses. An asset under a wrong key is refused.
  assert.equal(withUsedAssetsOnly(withoutPlacements(mod, mod.placements.map((placement) => placement.id))).assets, undefined);
  assert.throws(() => readModDocument(withJsonAt(asSaved(mod), ["assets"], { other: asSaved(present(modAssetOf(mod, "rock"))) }), "mod"), /under its own key/);
});
