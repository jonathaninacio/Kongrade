/** The events that start a script, in the patch of the mod: zones, enemies beaten and bananas taken. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { encodeTaggedValue } from "../../../core/bnzon/taggedValue.ts";
import { float32Of } from "../../../core/formats/byml/bymlNumbers.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import { newTriggerArea, triggerAreaSeed } from "../../../editor/viewer/blocks/triggerArea.ts";
import type { CapturedElement, CatalogueAsset } from "../../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { withPlacementTransformed } from "../../../editor/viewer/document/movePlacements.ts";
import { newSublayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { bananasOf, scriptTargetOf } from "../../../editor/viewer/export/scriptedMod.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../../../editor/viewer/scripts/scriptBlock.ts";
import type { NpcDialogue } from "../../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { present } from "../../support/present.ts";
import { sceneLink } from "../../support/sceneLink.ts";

// ---------- the mod's patch ----------

function gameElement(id: string, className: string, unitName = className, links: CapturedElement["links"] = []): CapturedElement {
  return {
    id,
    list: "ObjectList",
    className,
    unitName,
    label: id,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName: null,
    links,
    fields: {},
  };
}

function assetOfElement(first: CapturedElement, leftOutLinks?: string[]): CatalogueAsset {
  return {
    key: first.id, stage: "LakeLevelStage", scenario: 2, element: first, parts: [], withDependencies: false, dependencies: [], linkedTargets: [], switches: [], missingTargets: [],
    picture: null, resources: null, objects: null, capturedAt: "2026-12-22T00:00:00.000Z", category: null, ...(leftOutLinks === undefined
      ? {}
      : { leftOutLinks }),
  };
}

const HELD = [sceneLink({ name: "BananamondSub", targetId: "held" })];

const ASSETS = new Map([
  ["zain", assetOfElement(gameElement("zain", "Zain"))],
  ["zebra", assetOfElement(gameElement("zebra", "Npc2AnimalTalkerZebra"))],
  ["cranky", assetOfElement(gameElement("cranky", "Npc2KongTalkerCrankyKong", undefined, HELD))],
  ["freed", assetOfElement(gameElement("freed", "Npc2KongTalkerCrankyKong", undefined, HELD), ["BananamondSub"])],
]);

const assetOf = (placement: ModPlacement): CatalogueAsset | undefined => ASSETS.get(placement.assetKey);

const INFO: ModInfo = {
  name: "Areas",
  layerCount: 1,
  sublayerNames: [],
  author: "Me",
  version: "1.0",
  description: "",
  contact: "",
  website: null,
  releaseNotes: null,
};

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };

const place = (document: ModDocument, assetKey: string, label: string, extra: Partial<ModPlacement> = {}): ModDocument =>
  withPlacement(document, { assetKey, label, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], ...extra });

test("an area a script waits for is a zone of the game, at its place, turn and size; one no script waits for writes nothing", () => {
  const bare = withModInfo({ ...newSublayer(), placements: [] }, INFO);
  assert.ok(bare.kind === "sublayer");
  let mod: ModDocument = withPlacement(bare, newTriggerArea(bare, [30, 0, 0]));
  const area = mod.placements[0];
  assert.ok(area !== undefined);
  mod = withPlacementTransformed(mod, area.id, { position: [30, 5, 0], rotation: [0, 45, 0], scale: [20, 12, 30] });
  const unused = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  assert.deepEqual(unused.operations, []);
  assert.deepEqual(modPatch(mod, assetOf, VERSIONS).pending, [], "not a lost asset");
  mod = place(mod, "zain", "Red patrol 1");
  const enemy = mod.placements[1];
  assert.ok(enemy !== undefined);
  mod = place(mod, SCRIPT_KEY, "Script", {
    script: {
      ...DEFAULT_SCRIPT,
      start: { kind: "entered", target: area.id },
      steps: [{ wait: 0, then: [{ kind: "disappear", target: enemy.id }] }],
    },
  });
  const zone = parseBnzon(modPatch(mod, assetOf, VERSIONS).text).operations.find((operation) =>
    operation.operation === "copyObject" && operation.idSeed === triggerAreaSeed(area));
  assert.ok(zone?.operation === "copyObject");
  const arrival = bare.arrival.position;
  assert.deepEqual([zone.toList, zone.scenarios, zone.remove], ["AreaList", "all", [["Links", "SwitchAreaOn"]]]);
  assert.deepEqual(zone.moveTo, [30 - arrival[0], 5 - arrival[1], 0 - arrival[2]].map((value) => Math.round(value * 1000) / 1000));
  const fields = new Map(zone.set.map(({ field, value }) => [field.join("."), value]));
  const number = (name: string): number => {
    return dataNumber(present(float32Of(fields.get(name))));
  };
  assert.deepEqual(["Scale.X", "Scale.Y", "Scale.Z"].map(number), [2, 1.2, 3], "10 m at scale 1");
  assert.equal(number("Rotate.Y"), 45);
  assert.ok(fields.has("Links.SwitchAreaOn"));
});

test("an enemy beaten goes to the patch: its copy first, then the watcher that takes it; read back", () => {
  let mod: ModDocument = place(withModInfo({ ...newSublayer(), placements: [] }, INFO), "zain", "Red patrol 1");
  const enemy = mod.placements[0];
  assert.ok(enemy !== undefined);
  mod = place(place(mod, "zebra", "Zebra"), SCRIPT_KEY, "Script", {
    script: {
      ...DEFAULT_SCRIPT,
      start: { kind: "beaten", target: enemy.id },
      steps: [{ wait: 0, then: [{ kind: "appear", target: "p2" }] }],
    },
  });
  const copies = parseBnzon(modPatch(mod, assetOf, VERSIONS).text).operations.filter((operation) => operation.operation === "copyObject");
  const target = scriptTargetOf(mod, assetOf, enemy.id);
  assert.equal(target?.kind, "enemy");
  const enemyAt = copies.findIndex((operation) => operation.idSeed === target.seed);
  const watcherAt = copies.findIndex((operation) => operation.takes?.includes(target.seed) === true);
  assert.ok(enemyAt >= 0 && watcherAt > enemyAt, "the watcher names an object made before it");
  assert.deepEqual(copies[enemyAt]?.set?.find((change) => String(change.field) === "RecoverType")?.value, encodeTaggedValue("Never"));
});

test("the mod's bananas: those placed and those its NPCs give, but not one an NPC holds from the game", () => {
  const giver: NpcDialogue = {
    kind: "banana",
    lines: (["BananaOffer", "BananaGiving", "BananaAlreadyGiven"] as const).map((key) => ({ key, texts: { USen: key }, switch: null })),
  };
  let mod: ModDocument = withModInfo({ ...newSublayer(), placements: [] }, INFO);
  for (const key of ["zebra", "cranky", "freed"]) {
    mod = place(mod, key, key, { dialogue: giver });
  }
  const [zebra, cranky, freed] = mod.placements.map((placement) => placement.id);
  assert.deepEqual(bananasOf(mod, assetOf), [zebra, freed], `not ${cranky}`);
  mod = place(mod, SCRIPT_KEY, "Script", {
    script: {
      ...DEFAULT_SCRIPT,
      start: { kind: "bananas", target: "" },
      steps: [{ wait: 0, then: [{ kind: "disappear", target: cranky ?? "" }] }],
    },
  });
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const given = patch.operations.filter((operation) => operation.operation === "addBanana");
  assert.deepEqual(
    given.map((operation) => [operation.idSeed, operation.set.some(({ field }) => field.join(".") === "Links.SwitchDeadOn")]),
    [[`${zebra}/given-banana`, true], [`${cranky}/given-banana`, false], [`${freed}/given-banana`, true]],
  );
});
