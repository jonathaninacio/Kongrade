/**
 * Barrels that shoot into the next one, on the real map of the Rhinodrome. A next barrel is held in the link of the one
 * before it and is nowhere else, as in the chains of the game.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { newBarrel, withBarrel } from "../../editor/viewer/blocks/barrel/barrelBlock.ts";
import { barrelOf, withAlone, withItself, withTarget } from "../../editor/viewer/blocks/barrel/barrelShot.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { withTidiedPlacements } from "../../editor/viewer/document/movePlacements.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { INFO, VERSIONS } from "../support/exportedMods.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { axesAt, linkedObjects, namesOfLinks, objectAt } from "../support/jsonQuery.ts";
import { madeRaceMap, objectsOfFirstScenario } from "../support/madeFiles.ts";
import { present } from "../support/present.ts";

const RACE_MAP = "RaceLevelStage";
const NEXT_BARREL = "CannonBarrelTarget_NextBarrel";
const CHAINS: ModInfo = { ...INFO, name: "Chains", layerCount: 1, sublayerNames: [] };

/**
 * "One", "Two" and "Three" are a chain, and "Two" shoots by itself. "Side" shoots into "Two" as well. "Base" is on the
 * ground, with its base, and shoots up into "Three" from 40 m away.
 */
const BARRELS: readonly { readonly name: string; readonly next?: string; readonly hasBase?: true; readonly shootsByItself?: true }[] = [
  { name: "One", next: "Two" },
  { name: "Two", next: "Three", shootsByItself: true },
  { name: "Three" },
  { name: "Side", next: "Two" },
  { name: "Base", next: "Three", hasBase: true },
];

/** The mod with these barrels, 20 m apart. */
function modWithChains(): ModDocument {
  const placed = BARRELS.reduce<ModDocument>(
    (mod, { name, hasBase }, index) =>
      withPlacement(mod, { ...newBarrel([index * 20, hasBase === true ? -7.68 : 40, 0]), label: `Barrel ${name}` }),
    withModInfo(newGameLayer(RACE_MAP, 1, null), CHAINS),
  );
  const barrelNamed = (name: string): ModPlacement => present(placed.placements.find(({ label }) => label === `Barrel ${name}`));
  const linked = BARRELS.reduce((mod, { name, next, hasBase, shootsByItself }) => {
    const barrel = barrelNamed(name);
    const shot = withItself(withAlone(barrelOf(barrel), hasBase !== true), shootsByItself === true);
    return withBarrel(mod, barrel.id, next === undefined ? shot : withTarget(shot, { kind: "barrel", id: barrelNamed(next).id }));
  }, placed);
  return withTidiedPlacements(linked);
}

testsOnGame("barrels that shoot into each other, on the map of the rhinodrome", ({ romfs }) => {
  const exported = modPatch(modWithChains(), () => undefined, VERSIONS);
  assert.equal(exported.blocker, null);
  const map = madeRaceMap(applyBnzonPatch(parseBnzon(exported.text), romfs));
  const barrels = objectsOfFirstScenario(map).filter((object) => String(object["comment"]).startsWith("MOD: Barrel"));
  const barrelNamed = (name: string): JsonObject => objectAt(barrels.find((barrel) => barrel["comment"] === `MOD: Barrel ${name}`));
  const [two] = linkedObjects(barrelNamed("One"), NEXT_BARREL);
  const [three] = linkedObjects(two, NEXT_BARREL);

  test("a next barrel is in the link of the one before it, and nowhere else on the map", () => {
    assert.deepEqual(barrels.map((barrel) => barrel["comment"]).sort(), ["MOD: Barrel Base", "MOD: Barrel One", "MOD: Barrel Side"]);
    assert.deepEqual([two?.["comment"], two?.["LinkType"], axesAt(two, "Translate")], ["MOD: Barrel Two", "Normal", [20, 40, 0]]);
    assert.deepEqual([three?.["comment"], axesAt(three, "Translate")], ["MOD: Barrel Three", [40, 40, 0]]);
  });

  test("a barrel that shoots into another has no landing point; the last one has it", () => {
    assert.deepEqual(namesOfLinks(barrelNamed("One")), [NEXT_BARREL]);
    assert.deepEqual(namesOfLinks(three), ["PlayerTargetPos"]);
  });

  test("only the barrel that shoots by itself does not wait", () => {
    assert.deepEqual([two?.["IsShootNoWait"], three?.["IsShootNoWait"]], [{ $bool: true }, { $bool: false }]);
  });

  test("two barrels that shoot into the same one hold the same one, as two barrels of the game do", () => {
    assert.equal(linkedObjects(barrelNamed("Side"), NEXT_BARREL)[0]?.["Id"], two?.["Id"]);
  });

  test("a barrel with its base leans at the next barrel, which is the last one of the chain", () => {
    const [barrel] = linkedObjects(barrelNamed("Base"), "CannonBarrelSwitch_CannonBarrel");
    assert.deepEqual(namesOfLinks(barrel), [NEXT_BARREL]);
    assert.equal(linkedObjects(barrel, NEXT_BARREL)[0]?.["Id"], three?.["Id"]);
    assert.deepEqual(axesAt(barrel, "Rotate"), [45, 270, 0]);
    assert.deepEqual([barrel?.["IsKeepPose"], barrel?.["IsDirect"]], [{ $bool: true }, { $bool: true }]);
  });
});
