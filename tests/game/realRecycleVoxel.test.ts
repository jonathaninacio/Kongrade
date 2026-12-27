/**
 * A RecycleVoxel pair, exported and installed on the real map of the Rhinodrome. Both boxes are where Create shows
 * them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { turnPoint } from "../../core/bnzon/turnAround.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { newRecyclePair } from "../../editor/viewer/blocks/recycleVoxel.ts";
import type { ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { RECYCLE_VOXEL_MODEL } from "../../editor/viewer/export/zoneOperations.ts";
import { itemsAt, readRoot } from "../support/bymlQuery.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { axesAt, objectAt } from "../support/jsonQuery.ts";
import { installedOnRace, madeFile, madeRaceMap, objectsOfFirstScenario } from "../support/madeFiles.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO: ModInfo = {
  name: "Recycle",
  layerCount: 1,
  sublayerNames: [],
  author: "Test",
  version: "1.0",
  description: "A pair.",
  contact: "",
  website: null,
  releaseNotes: null,
};

/** Checks the place, the turn or the size of a box of the pair. */
function near(box: JsonObject, field: "Translate" | "Rotate" | "Scale", expected: Vector3): void {
  const actual = axesAt(box, field);
  assert.ok(expected.every((value, axis) => Math.abs(value - (actual[axis] ?? NaN)) < 1e-3), `${field}: ${actual.join(", ")}, expected ${expected.join(", ")}`);
}

/** The last object of the first scenario: box A. Box B is in its link. */
function pairIn(made: PatchResult): { readonly boxA: JsonObject; readonly boxB: JsonObject } {
  const boxA = objectAt(objectsOfFirstScenario(madeRaceMap(made)).at(-1));
  return { boxA, boxB: objectAt(boxA, "Links", "RecycleTarget", 0) };
}

/** The operation that copies the pair of the game. */
function copyOfPair(given: JsonObject): JsonObject {
  return {
    operation: "copyObject",
    fromMap: RECYCLE_VOXEL_MODEL.map,
    fromScenario: RECYCLE_VOXEL_MODEL.scenario,
    fromList: "ObjectList",
    objectId: RECYCLE_VOXEL_MODEL.id,
    toMap: "RaceLevelStage",
    scenarios: [1],
    idSeed: "pair",
    ...given,
  };
}

testsOnGame("a RecycleVoxel pair in the real rhinodrome", ({ romfs }) => {
  test("a pair of the editor is on the map: both boxes at their place and turned, box B as large as box A", () => {
    const pair: Omit<ModPlacement, "id" | "pinned"> = {
      ...newRecyclePair([200, 40, -30]),
      rotation: [0, 30, 0],
      scale: [6, 2, 6],
      target: { position: [212, 45, -27], rotation: [0, 90, 0], scale: [4, 3, 8] },
    };
    const mod = withPlacement(withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO), pair);
    const exported = modPatch(mod, () => undefined, VERSIONS);
    assert.deepEqual(exported.pending, [], "nothing of the pair is left out");
    const made = applyBnzonPatch(parseBnzon(exported.text), romfs);
    const { boxA, boxB } = pairIn(made);
    for (const [box, gameId] of [[boxA, RECYCLE_VOXEL_MODEL.id], [boxB, "1f0ffa04-bbd2-4dbf-a894-8161b51984c5"]] as const) {
      assert.equal(box["UnitConfigName"], "RecycleVoxel");
      assert.equal(box["PlacementFileName"], "RaceLevelStage");
      assert.notEqual(box["Id"], gameId, "it has an identifier of its own");
    }
    near(boxA, "Translate", [200, 40, -30]);
    near(boxA, "Rotate", [0, 30, 0]);
    near(boxA, "Scale", [6, 2, 6]);
    near(boxB, "Translate", [212, 45, -27]);
    near(boxB, "Rotate", [0, 90, 0]);
    // An older session may have another size for box B. The game needs the same one.
    near(boxB, "Scale", [6, 2, 6]);
    const preloaded = itemsAt(readRoot(madeFile(made, "SystemData/PreLoadList/RaceLevelStage_1.byml.zs")));
    assert.ok(RECYCLE_VOXEL_MODEL.preload.every((line) => preloaded.includes(line)));
  });

  test("a turned copy turns its box B around its box A, as when a sublayer is put on the map", () => {
    const copy = copyOfPair({ moveTo: { X: 100, Y: 0, Z: 0 }, linkedOffsets: { "Links.RecycleTarget.0": { X: 10, Y: 2, Z: 0 } }, turnY: 90 });
    const { boxA, boxB } = pairIn(installedOnRace([copy], romfs));
    near(boxA, "Translate", [100, 0, 0]);
    near(boxB, "Translate", turnPoint([110, 2, 0], [100, 0, 0], 90));
  });

  test("the offset of a linked object needs a place for the copy, and a link that the copy has", () => {
    const offset = { X: 1, Y: 0, Z: 0 };
    const moveTo = { X: 0, Y: 0, Z: 0 };
    const install = (given: JsonObject): PatchResult => installedOnRace([copyOfPair(given)], romfs);
    assert.throws(() => install({ linkedOffsets: { "Links.RecycleTarget.0": offset } }), /linkedOffsets needs "moveTo"/);
    assert.throws(() => install({ moveTo, linkedOffsets: { Translate: offset } }), /must be a link path/);
    assert.throws(() => install({ moveTo, linkedOffsets: { "Links.SwitchOn.0": offset } }), /has no linked object there/);
  });
});
