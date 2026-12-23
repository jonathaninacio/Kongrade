/**
 * Barrels that shoot into the next one, exported and applied by the patcher to the real rhinodrome: each next barrel is
 * in the link of the one before it and nowhere else, as in the game's own chains (read in its maps, 2026-12-23), each at
 * its place; one on its base too, its barrel leaning at the next one. What the game makes of them is seen in game.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { barrelOf, newBarrel, withAlone, withBarrel, withItself, withTarget } from "../../editor/viewer/barrelBlock.ts";
import { newGameLayer, withModInfo, withPlacement, withTidiedPlacements, type ModDocument } from "../../editor/viewer/modDocument.ts";
import { modPatch } from "../../editor/viewer/modExport.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

type Item = Record<string, TaggedJson>;
const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Chains", layerCount: 1, sublayerNames: [] as string[], author: "Test", version: "1.0", description: "Chains.", contact: "", website: null, releaseNotes: null };
const NEXT = "CannonBarrelTarget_NextBarrel";
const linksOf = (item: Item | undefined): Record<string, Item[]> => (item?.["Links"] ?? {}) as Record<string, Item[]>;
const placeOf = (item: Item | undefined): number[] => ["X", "Y", "Z"].map((axis) => ((item?.["Translate"] as Item | undefined)?.[axis] as { $f32: number } | undefined)?.$f32 ?? NaN);

test("a chain of three, one more Barrel into its second, and a Barrel with its base into a lone one, in the real rhinodrome", (context) => {
  const configured = openConfiguredRomfs();
  if ("skipReason" in configured) {
    context.skip(configured.skipReason);
    return;
  }
  // One to Three: the chain; Side shoots into Two as well; Base, on its base on the ground, up at Three (Base 40 m from it).
  const barrels = { One: { next: "Two", alone: true }, Two: { next: "Three", alone: true, itself: true }, Three: { alone: true }, Side: { next: "Two", alone: true }, Base: { next: "Three", alone: false } } as const;
  const names = Object.keys(barrels) as (keyof typeof barrels)[];
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  for (const [index, name] of names.entries()) {
    mod = withPlacement(mod, { ...newBarrel([index * 20, name === "Base" ? -7.68 : 40, 0]), label: `Barrel ${name}` });
  }
  const idOf = new Map(names.map((name, index) => [name as string, mod.placements[index]?.id ?? ""]));
  for (const [name, settings] of Object.entries(barrels)) {
    const id = idOf.get(name) ?? "";
    const placement = mod.placements.find((candidate) => candidate.id === id);
    assert.ok(placement !== undefined);
    const shot = withItself(withAlone(barrelOf(placement), settings.alone), "itself" in settings);
    mod = withBarrel(mod, id, "next" in settings ? withTarget(shot, { kind: "barrel", id: idOf.get(settings.next) ?? "" }) : shot);
  }
  const made = modPatch(withTidiedPlacements(mod), () => undefined, VERSIONS);
  assert.equal(made.blocker, null);
  const stored = applyBnzonPatch(parseBnzon(made.text), configured.romfs).files.get("StageData/RaceLevelStage.alsarc.zs");
  assert.ok(stored !== undefined);
  const root = readByml(readSarc(decompressZstd(stored)).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
  assert.ok(root !== null);
  const objects = valueAt(root, "0.ObjectList") as Item[];
  const ours = objects.filter((item) => String(item["comment"] ?? "").startsWith("MOD: Barrel"));
  assert.deepEqual(ours.map((item) => item["comment"]).sort(), ["MOD: Barrel Base", "MOD: Barrel One", "MOD: Barrel Side"], "the next barrels are in their links only");
  const named = (name: string): Item | undefined => ours.find((item) => item["comment"] === `MOD: Barrel ${name}`);

  const two = linksOf(named("One"))[NEXT]?.[0];
  assert.deepEqual([two?.["comment"], two?.["LinkType"], placeOf(two), two?.["IsShootNoWait"]], ["MOD: Barrel Two", "Normal", [20, 40, 0], { $bool: true }]);
  assert.deepEqual(Object.keys(linksOf(named("One"))), [NEXT], "it has no landing point");
  const three = linksOf(two)[NEXT]?.[0];
  assert.deepEqual([three?.["comment"], placeOf(three), three?.["IsShootNoWait"]], ["MOD: Barrel Three", [40, 40, 0], { $bool: false }]);
  assert.deepEqual(Object.keys(linksOf(three)), ["PlayerTargetPos"]);
  assert.equal(linksOf(named("Side"))[NEXT]?.[0]?.["Id"], two?.["Id"], "both shoot into the same one, as two of the game's do");
  const target = linksOf(named("Base"))["CannonBarrelSwitch_CannonBarrel"]?.[0];
  assert.deepEqual(Object.keys(linksOf(target)), [NEXT]);
  assert.equal(linksOf(target)[NEXT]?.[0]?.["Id"], three?.["Id"], "the same one as the chain's last");
  assert.deepEqual([target?.["Rotate"], target?.["IsKeepPose"], target?.["IsDirect"]], [{ X: { $f32: 45 }, Y: { $f32: 270 }, Z: { $f32: 0 } }, { $bool: true }, { $bool: true }], "it leans at it");
});
