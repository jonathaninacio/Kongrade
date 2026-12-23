/**
 * What starts a script, on the real maps: the game's area a Trigger area is copied from; then a mod whose script waits
 * for DK in an area, an enemy beaten and a rock broken, and one that brings an enemy then waits for its end, applied by the patcher to the real rhinodrome. What the game
 * makes of it is seen in game.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import { newGameLayer, withModInfo, withPlacement, withPlacementTransformed, type ModDocument } from "../../editor/viewer/modDocument.ts";
import { modPatch } from "../../editor/viewer/modExport.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../../editor/viewer/scriptBlock.ts";
import { newTriggerArea, TRIGGER_AREA_MODEL } from "../../editor/viewer/triggerArea.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

type Item = Record<string, TaggedJson>;
const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Events", layerCount: 1, sublayerNames: [] as string[], author: "Test", version: "1.0", description: "Events.", contact: "", website: null, releaseNotes: null };

/** A map's list in a scenario (from 0), as JSON. */
function listIn(stored: Uint8Array, member: string, scenario: number, list: string): Item[] {
  const root = readByml(readSarc(stored).files.get(member) ?? new Uint8Array()).root;
  assert.ok(root !== null);
  const found = valueAt(root, `${scenario}.${list}`);
  assert.ok(Array.isArray(found));
  return found as Item[];
}
const linksOf = (item: Item | undefined): Record<string, Item[]> => (item?.["Links"] ?? {}) as Record<string, Item[]>;

test("the game's area a Trigger area is copied from: a straight box, 10 m at scale 1, with its switch as its only link", (context) => {
  const configured = openConfiguredRomfs();
  if ("skipReason" in configured) {
    context.skip(configured.skipReason);
    return;
  }
  const areas = listIn(configured.romfs.readFile(`StageData/${TRIGGER_AREA_MODEL.map}.alsarc.zs`), `${TRIGGER_AREA_MODEL.map}.byml`, 1, TRIGGER_AREA_MODEL.list);
  const model = areas.find((area) => area["Id"] === TRIGGER_AREA_MODEL.id);
  assert.equal(model?.["UnitConfigName"], "SwitchOnArea");
  assert.equal(model["ModelName"], "AreaCubeCenter");
  assert.deepEqual(model["Rotate"], { X: { $f32: 0 }, Y: { $f32: 0 }, Z: { $f32: 0 } });
  assert.deepEqual(Object.keys(linksOf(model)), ["SwitchAreaOn"]);
});

test("a script started by an area, an enemy beaten and a rock broken, in the real rhinodrome: each turns its own switch on, that the script's gate reads", (context) => {
  const configured = openConfiguredRomfs();
  if ("skipReason" in configured) {
    context.skip(configured.skipReason);
    return;
  }
  const { romfs } = configured;
  const lake = listIn(romfs.readFile("StageData/LakeLevelStage.alsarc.zs"), "LakeLevelStage.byml", 1, "ObjectList");
  const assets = new Map<string, CatalogueAsset>();
  const classes = { Zain: "Zain", LakeLevelDecoModel05: "BreakMapParts" } as const;
  for (const [unit, className] of Object.entries(classes)) {
    const found = lake.find((item) => item["UnitConfigName"] === unit && Object.keys(linksOf(item)).length === 0);
    assert.ok(found !== undefined, `the Lagoon has a ${unit} without links`);
    assets.set(unit, {
      key: unit, stage: "LakeLevelStage", scenario: 2, parts: [], withDependencies: false, dependencies: [], linkedTargets: [], switches: [], missingTargets: [],
      element: { id: String(found["Id"]), list: "ObjectList", className, unitName: unit, label: unit, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], modelName: null, links: [], fields: {} },
      picture: null, resources: null, objects: null, capturedAt: "2026-12-22T00:00:00.000Z", category: null,
    } as CatalogueAsset);
  }
  const place = (document: ModDocument, assetKey: string, label: string, x: number): ModDocument =>
    withPlacement(document, { assetKey, label, position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  mod = withPlacement(mod, newTriggerArea(mod, [0, 0, 0]));
  mod = place(place(place(mod, "Zain", "Patrol", 10), "LakeLevelDecoModel05", "Rock", 20), "Zain", "Ambush", 30);
  const [area, enemy, rock, ambush] = mod.placements.map((placement) => placement.id);
  assert.ok(area !== undefined && enemy !== undefined && rock !== undefined && ambush !== undefined);
  mod = withPlacementTransformed(mod, area, { scale: [20, 12, 30] });
  const events = [{ kind: "entered", target: area }, { kind: "beaten", target: enemy }, { kind: "objectBroken", target: rock }] as const;
  mod = withPlacement(mod, {
    assetKey: SCRIPT_KEY, label: "Script", position: [0, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    script: { ...DEFAULT_SCRIPT, form: "rules", rules: [{ id: "r1", when: "all", events, wait: 0, then: [{ kind: "disappear", target: rock }] }] },
  });
  mod = withPlacement(mod, {
    assetKey: SCRIPT_KEY, label: "Ambush script", position: [0, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    script: {
      ...DEFAULT_SCRIPT, form: "rules",
      rules: [
        { id: "a1", when: "all", events: [{ kind: "entered", target: area }], wait: 0, then: [{ kind: "appear", target: ambush }] },
        { id: "a2", when: "all", events: [{ kind: "beaten", target: ambush }], wait: 0, then: [{ kind: "disappear", target: rock }] },
      ],
    },
  });
  const made = modPatch(mod, (placement) => assets.get(placement.assetKey), VERSIONS);
  assert.equal(made.blocker, null);
  const stored = applyBnzonPatch(parseBnzon(made.text), romfs).files.get("StageData/RaceLevelStage.alsarc.zs");
  assert.ok(stored !== undefined);
  const race = (list: string): Item[] => listIn(decompressZstd(stored), "RaceLevelStage.byml", 0, list);
  const comment = (items: Item[], words: string): Item[] => items.filter((item) => String(item["comment"]).includes(words));
  const objects = race("ObjectList");

  const zone = comment(race("AreaList"), "Trigger area 1")[0];
  assert.deepEqual(zone?.["Scale"], { X: { $f32: 2 }, Y: { $f32: Math.fround(1.2) }, Z: { $f32: 3 } });
  const watcher = objects.find((item) => item["UnitConfigName"] === "AllDeadWatcher" && String(item["comment"]).includes("watches Patrol"));
  const held = linksOf(watcher)["WatchTargetEnemy"];
  assert.deepEqual(held?.map((item) => [item["UnitConfigName"], item["LinkType"], item["Translate"]]), [["Zain", "Normal", { X: { $f32: 10 }, Y: { $f32: 0 }, Z: { $f32: 0 } }]]);
  assert.ok(!objects.some((item) => item["Id"] === held?.[0]?.["Id"]), "the watcher makes the enemy: it is not in the map's list too");
  assert.equal(held?.[0]?.["RecoverType"], "Never", "as every enemy the game's watchers hold");
  // The enemy a script brings: held by the watcher that the script's switch wakes.
  const battle = objects.find((item) => item["UnitConfigName"] === "ContinuousBattleWatcher" && String(item["comment"]).includes("brings Ambush"));
  const brought = linksOf(battle);
  assert.deepEqual(Object.keys(brought).sort(), ["SwitchDeadOn", "SwitchSaveAppear", "WatchTargetEnemyGroup1"]);
  assert.deepEqual(brought["WatchTargetEnemyGroup1"]?.map((item) => [item["UnitConfigName"], item["LinkType"], item["RecoverType"], Object.keys(linksOf(item))]), [["Zain", "Normal", "Never", []]]);
  assert.ok(!objects.some((item) => item["Id"] === brought["WatchTargetEnemyGroup1"]?.[0]?.["Id"]));
  const broken = objects.find((item) => item["UnitConfigName"] === "LakeLevelDecoModel05" && linksOf(item)["SwitchDeadOn"] !== undefined && JSON.stringify(item).includes("Rock broken"));

  const written = [linksOf(zone)["SwitchAreaOn"], linksOf(watcher)["SwitchDeadOn"], linksOf(broken)["SwitchDeadOn"]].map((link) => link?.[0]?.["Id"]);
  assert.equal(new Set(written).size, 3);
  const gates = objects.filter((item) => item["UnitConfigName"] === "SwitchAnd" && String(item["comment"]).includes("Script r1"));
  const read = gates.flatMap((gate) => Object.entries(linksOf(gate)).filter(([name]) => name.startsWith("InputSwitch")).map(([, link]) => link[0]?.["Id"]));
  assert.ok(written.every((id) => id !== undefined && read.includes(id)), "the script's gate reads the three");
});
