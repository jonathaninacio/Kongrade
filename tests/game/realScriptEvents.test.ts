/**
 * What starts a script, on the real map of the Rhinodrome: DK in an area, an enemy that is beaten, a rock that is
 * broken.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { newTriggerArea, TRIGGER_AREA_MODEL } from "../../editor/viewer/blocks/triggerArea.ts";
import type { CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { withPlacementTransformed } from "../../editor/viewer/document/movePlacements.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../../editor/viewer/scripts/scriptBlock.ts";
import type { ScriptAction, ScriptRule } from "../../editor/viewer/scripts/scriptTypes.ts";
import { rootIn, valueAt } from "../support/bymlQuery.ts";
import { capturedElement } from "../support/capturedElement.ts";
import { INFO, VERSIONS } from "../support/exportedMods.ts";
import { testOnGame, testsOnGame } from "../support/gameFiles.ts";
import { inventedAsset } from "../support/inventedAsset.ts";
import { axesAt, linkedObjects, namesOfLinks, objectsAt } from "../support/jsonQuery.ts";
import { madeRaceMap, objectsOfFirstScenario } from "../support/madeFiles.ts";
import { present } from "../support/present.ts";

const EVENTS: ModInfo = { ...INFO, name: "Events", layerCount: 1, sublayerNames: [] };
/** Two objects of the Lagoon: an enemy, and a rock that breaks. */
const ENEMY = "Zain";
const ROCK = "LakeLevelDecoModel05";
const CLASS_NAMES: ReadonlyMap<string, string> = new Map([[ENEMY, "Zain"], [ROCK, "BreakMapParts"]]);

/** The objects of a list of a map of the game, in its second scenario. */
function objectsOfGame(romfs: RomfsReader, map: string, list: string): readonly JsonObject[] {
  const files = readSarc(romfs.readFile(`StageData/${map}.alsarc.zs`)).files;
  return objectsAt(valueAt(rootIn(files, `${map}.byml`), `1.${list}`));
}

/** The captured asset of an object of the Lagoon that has no link. */
function assetOfLagoon(romfs: RomfsReader, unitName: string): CatalogueAsset {
  const found = objectsOfGame(romfs, "LakeLevelStage", "ObjectList").find((object) =>
    object["UnitConfigName"] === unitName && namesOfLinks(object).length === 0);
  const className = present(CLASS_NAMES.get(unitName));
  const element = capturedElement({ id: String(present(found)["Id"]), list: "ObjectList", className, unitName, label: unitName });
  return inventedAsset({ key: unitName, stage: "LakeLevelStage", scenario: 2, element });
}

/** The mod whose scripts these tests read. */
function modWithScripts(): ModDocument {
  const start = withModInfo(newGameLayer("RaceLevelStage", 1, null), EVENTS);
  const withArea = withPlacement(start, newTriggerArea(start, [0, 0, 0]));
  const elements = [[ENEMY, "Patrol", 10], [ROCK, "Rock", 20], [ENEMY, "Ambush", 30]] as const;
  const placed = elements.reduce(
    (mod, [assetKey, label, x]) => withPlacement(mod, { assetKey, label, position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }),
    withArea,
  );
  const [area = "", patrol = "", rock = "", ambush = ""] = placed.placements.map(({ id }) => id);
  const withScripts = [
    scriptOfRules("Script", [
      rule("r1", [{ kind: "entered", target: area }, { kind: "beaten", target: patrol }, { kind: "objectBroken", target: rock }], {
        kind: "disappear",
        target: rock,
      }),
    ]),
    scriptOfRules("Ambush script", [
      rule("a1", [{ kind: "entered", target: area }], { kind: "appear", target: ambush }),
      rule("a2", [{ kind: "beaten", target: ambush }], { kind: "disappear", target: rock }),
    ]),
  ].reduce(withPlacement, withPlacementTransformed(placed, area, { scale: [20, 12, 30] }));
  return withScripts;
}

function rule(id: string, events: ScriptRule["events"], action: ScriptAction): ScriptRule {
  return { id, when: "all", events, wait: 0, then: [action] };
}

function scriptOfRules(label: string, rules: readonly ScriptRule[]): Omit<ModPlacement, "id" | "pinned"> {
  const place = { position: [0, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } as const;
  return { ...place, assetKey: SCRIPT_KEY, label, script: { ...DEFAULT_SCRIPT, form: "rules", rules } };
}

testOnGame("the area of the game that a Trigger area copies is a straight box with a switch as its only link", ({ romfs }) => {
  const model = objectsOfGame(romfs, TRIGGER_AREA_MODEL.map, TRIGGER_AREA_MODEL.list).find((area) => area["Id"] === TRIGGER_AREA_MODEL.id);
  assert.deepEqual([model?.["UnitConfigName"], model?.["ModelName"]], ["SwitchOnArea", "AreaCubeCenter"]);
  assert.deepEqual(axesAt(model, "Rotate"), [0, 0, 0]);
  assert.deepEqual(namesOfLinks(model), ["SwitchAreaOn"]);
});

testsOnGame("scripts on the map of the rhinodrome", ({ romfs }) => {
  const assets = new Map([ENEMY, ROCK].map((unitName) => [unitName, assetOfLagoon(romfs, unitName)]));
  const exported = modPatch(modWithScripts(), (placement) => assets.get(placement.assetKey), VERSIONS);
  assert.equal(exported.blocker, null);
  const map = madeRaceMap(applyBnzonPatch(parseBnzon(exported.text), romfs));
  const objects = objectsOfFirstScenario(map);
  const zone = objectsAt(valueAt(map, "0.AreaList")).find((area) => String(area["comment"]).includes("Trigger area 1"));
  const objectOf = (unitName: string, words: string): JsonObject | undefined =>
    objects.find((object) => object["UnitConfigName"] === unitName && String(object["comment"]).includes(words));
  const deathWatcher = objectOf("AllDeadWatcher", "watches Patrol");
  const isOnMap = (object: JsonObject | undefined): boolean => objects.some((candidate) => candidate["Id"] === object?.["Id"]);

  test("the area has the size of its block", () => {
    assert.deepEqual(axesAt(zone, "Scale"), [2, 1.2, 3].map(Math.fround));
  });

  test("the enemy to beat is made by the object that watches it, and never comes back", () => {
    const [enemy, ...others] = linkedObjects(deathWatcher, "WatchTargetEnemy");
    assert.deepEqual([enemy?.["UnitConfigName"], enemy?.["LinkType"], enemy?.["RecoverType"]], [ENEMY, "Normal", "Never"]);
    assert.deepEqual(axesAt(enemy, "Translate"), [10, 0, 0]);
    assert.deepEqual(others, []);
    assert.ok(!isOnMap(enemy), "the watcher makes it: it is not in the list of the map too");
  });

  test("the enemy that a script brings waits in the watcher that the switch of the script wakes", () => {
    const battle = objectOf("ContinuousBattleWatcher", "brings Ambush");
    assert.deepEqual(namesOfLinks(battle), ["SwitchDeadOn", "SwitchSaveAppear", "WatchTargetEnemyGroup1"]);
    const [enemy, ...others] = linkedObjects(battle, "WatchTargetEnemyGroup1");
    assert.deepEqual([enemy?.["UnitConfigName"], enemy?.["LinkType"], enemy?.["RecoverType"]], [ENEMY, "Normal", "Never"]);
    assert.deepEqual([namesOfLinks(enemy), others], [[], []]);
    assert.ok(!isOnMap(enemy));
  });

  test("each event turns its own switch on, and the gate of the script reads the three", () => {
    const rock = objects.find((object) =>
      object["UnitConfigName"] === ROCK && linkedObjects(object, "SwitchDeadOn").length > 0 && JSON.stringify(object).includes("Rock broken"));
    const written = [linkedObjects(zone, "SwitchAreaOn"), linkedObjects(deathWatcher, "SwitchDeadOn"), linkedObjects(rock, "SwitchDeadOn")]
      .map(([gameSwitch]) => present(gameSwitch)["Id"]);
    assert.equal(new Set(written).size, 3);
    const gates = objects.filter((object) => object["UnitConfigName"] === "SwitchAnd" && String(object["comment"]).includes("Script r1"));
    const read = gates.flatMap((gate) =>
      namesOfLinks(gate).filter((link) => link.startsWith("InputSwitch")).map((link) => linkedObjects(gate, link)[0]?.["Id"]));
    assert.ok(written.every((id) => read.includes(id)));
  });
});
