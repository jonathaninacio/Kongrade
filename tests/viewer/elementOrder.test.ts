/** The order of the elements of a mod in the menus and the lists. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { newTriggerArea } from "../../editor/viewer/blocks/triggerArea.ts";
import { newVoxelSolid, voxelSolidOf, withVoxelSolid } from "../../editor/viewer/blocks/voxelSolid.ts";
import type { CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { inShownOrder, isNamed } from "../../editor/viewer/lists/elementOrder.ts";
import { SCRIPT_KEY } from "../../editor/viewer/scripts/scriptBlock.ts";
import { elementChoices } from "../../editor/viewer/scripts/scriptChoices.ts";
import { capturedElement } from "../support/capturedElement.ts";
import { inventedAsset } from "../support/inventedAsset.ts";
import { lastElement } from "../support/modElements.ts";
import { present } from "../support/present.ts";

const ROCK_PART = capturedElement({ label: "BreakMapParts", unitName: "LakeRock00", className: "BreakMapParts" });
const ROCK = inventedAsset({ key: "rock", element: ROCK_PART, parts: [ROCK_PART, ROCK_PART] });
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
  assert.deepEqual(names(inShownOrder(mod, assetOf, mod.placements)), [
    "Anvil",
    "Écluse",
    "Gift 2",
    "Gift 10",
    "wall of ice",
    "BreakMapParts",
    "Cube Write",
    "Script 2",
    "Trigger area 1",
  ]);
  assert.deepEqual(names(mod.placements).slice(0, 2), ["BreakMapParts", "Cube Write"], "the document keeps its own order");
});

test("a name an element came with: its card's, its unit's, a block's form and effect, numbered or not; any other was written", () => {
  const named = (document: ModDocument): boolean => isNamed(document, assetOf, lastElement(document));
  for (const label of ["BreakMapParts", "BreakMapParts + 2 more", "LakeRock00", "BreakMapParts 3"]) {
    assert.equal(named(place(bare(), "rock", label)), false, label);
  }
  assert.equal(named(place(bare(), "rock", "BreakMapParts by the hut")), true);
  assert.equal(named(block(bare())), false);
  const sphere = block(bare());
  const id = sphere.placements[0]?.id ?? "";
  assert.equal(named(withVoxelSolid(sphere, id, { ...voxelSolidOf(present(sphere.placements[0])), form: "sphere" })), false, "its name follows its form");
  assert.equal(named(place(bare(), "gone", "Something")), true, "an asset not known: shown among the named");
});

test("a script's menus: that order, blocks baked together once, under their group's name", () => {
  let mod = block(bare(), "Zebra crossing");
  mod = block(mod, "Side A", { group: "Bow", baked: true });
  mod = block(mod, "Side B", { group: "Bow", baked: true });
  mod = block(mod);
  mod = block(mod, "Side C", { group: "Group001", baked: true });
  mod = block(mod, "Side D", { group: "Group001", baked: true });
  assert.deepEqual(elementChoices(mod, assetOf, ["solid"]).map(([, name]) => name), ["Bow", "Zebra crossing", "Cube Write", "Group001"]);
});
