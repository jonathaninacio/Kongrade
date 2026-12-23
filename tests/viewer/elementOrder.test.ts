/** The order of the mod's elements in the menus and lists (editor/viewer/elementOrder.ts). */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import { scriptCopiesOf } from "../../editor/viewer/aiScripts.ts";
import { inShownOrder, isNamed } from "../../editor/viewer/elementOrder.ts";
import { newSublayer, newVoxelSolid, withPlacement, withVoxelSolid, voxelSolidOf, type ModDocument, type ModPlacement } from "../../editor/viewer/modDocument.ts";
import { SCRIPT_KEY } from "../../editor/viewer/scriptBlock.ts";
import { newTriggerArea } from "../../editor/viewer/triggerArea.ts";

const ROCK = { key: "rock", element: { list: "ObjectList", label: "BreakMapParts", unitName: "LakeRock00", className: "BreakMapParts", links: [] }, parts: [{}, {}] } as unknown as CatalogueAsset;
const assetOf = (placement: ModPlacement): CatalogueAsset | undefined => (placement.assetKey === "rock" ? ROCK : undefined);

const bare = (): ModDocument => ({ ...newSublayer(), placements: [] });
const place = (document: ModDocument, assetKey: string, label: string, extra: Partial<ModPlacement> = {}): ModDocument =>
  withPlacement(document, { assetKey, label, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], ...extra });
const block = (document: ModDocument, label?: string, extra: Partial<ModPlacement> = {}): ModDocument =>
  withPlacement(document, { ...newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }), ...(label === undefined ? {} : { label }), ...extra });
const names = (placements: readonly ModPlacement[]): string[] => placements.map((placement) => placement.label);

test("the elements someone named come first, by name, numbers as numbers; then those with the name they came with, by name", () => {
  let mod = bare();
  mod = place(mod, "rock", "BreakMapParts");
  mod = block(mod);
  for (const name of ["Gift 10", "wall of ice", "Gift 2", "Écluse"]) {
    mod = block(mod, name);
  }
  mod = place(mod, "rock", "Anvil");
  mod = place(mod, SCRIPT_KEY, "Script 2");
  mod = withPlacement(mod, newTriggerArea(mod, [0, 0, 0]));
  assert.deepEqual(names(inShownOrder(mod, assetOf, mod.placements)), ["Anvil", "Écluse", "Gift 2", "Gift 10", "wall of ice", "BreakMapParts", "Cube Write", "Script 2", "Trigger area 1"]);
  assert.deepEqual(names(mod.placements).slice(0, 2), ["BreakMapParts", "Cube Write"], "the document keeps its own order");
});

test("a name an element came with: its card's, its unit's, a block's form and effect, numbered or not; any other was written", () => {
  const named = (document: ModDocument): boolean => isNamed(document, assetOf, document.placements.at(-1)!);
  for (const label of ["BreakMapParts", "BreakMapParts + 2 more", "LakeRock00", "BreakMapParts 3"]) {
    assert.equal(named(place(bare(), "rock", label)), false, label);
  }
  assert.equal(named(place(bare(), "rock", "BreakMapParts by the hut")), true);
  assert.equal(named(block(bare())), false);
  const sphere = block(bare());
  const id = sphere.placements[0]?.id ?? "";
  assert.equal(named(withVoxelSolid(sphere, id, { ...voxelSolidOf(sphere.placements[0]!), form: "sphere" })), false, "its name follows its form");
  assert.equal(named(place(bare(), "gone", "Something")), true, "an asset not known: shown among the named");
});

test("a script's menus: that order, blocks baked together once, under their group's name", () => {
  let mod = block(bare(), "Zebra crossing");
  mod = block(mod, "Side A", { group: "Bow", baked: true });
  mod = block(mod, "Side B", { group: "Bow", baked: true });
  mod = block(mod);
  mod = block(mod, "Side C", { group: "Group001", baked: true });
  mod = block(mod, "Side D", { group: "Group001", baked: true });
  assert.deepEqual(scriptCopiesOf(mod, assetOf, ["solid"]).map(([, name]) => name), ["Bow", "Zebra crossing", "Cube Write", "Group001"]);
});
