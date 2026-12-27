/**
 * Checks the catalogue of the captured assets: its list, its categories, and the reading of its file.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type AssetCatalogue,
  CATALOGUE_VERSION,
  categoryName,
  EMPTY_CATALOGUE,
  withAssetFiled,
  withAssets,
  withCategory,
  withCategoryRenamed,
  withoutAsset,
} from "../../editor/viewer/catalogue/assetCatalogue.ts";
import { readCatalogue } from "../../editor/viewer/catalogue/readCatalogue.ts";
import { asSaved } from "../support/asSaved.ts";
import { captured, capturedOneByOne } from "../support/capture.ts";
import { sceneObject } from "../support/sceneObject.ts";

/** A catalogue with an asset for each of these ids. */
function catalogueOf(...ids: string[]): AssetCatalogue {
  return withAssets(EMPTY_CATALOGUE, capturedOneByOne(ids.map((id) => sceneObject({ id }))));
}

const idsIn = ({ assets }: AssetCatalogue): string[] => assets.map(({ element }) => element.id);
const categoriesIn = ({ assets }: AssetCatalogue): (string | null)[] => assets.map(({ category }) => category);
const firstKeyIn = ({ assets }: AssetCatalogue): string => assets[0]?.key ?? "";

test("an element captured again is a new asset, and each asset has its own key", () => {
  const again = capturedOneByOne([sceneObject({ id: "a" })], { capturedAt: "later", withDependencies: false });
  const catalogue = withAssets(catalogueOf("a", "b"), again);
  assert.deepEqual(idsIn(catalogue), ["a", "b", "a"]);
  assert.deepEqual(catalogue.assets.map(({ withDependencies }) => withDependencies), [true, true, false]);
  const twiceAtOnce = withAssets(catalogue, again);
  assert.equal(new Set(twiceAtOnce.assets.map(({ key }) => key)).size, 4);
});

test("the others stay in their order when an asset is removed", () => {
  const catalogue = catalogueOf("a", "b", "c");
  assert.deepEqual(idsIn(withoutAsset(catalogue, "Map|1|b|now|1")), ["a", "c"]);
  assert.deepEqual(idsIn(withoutAsset(catalogue, "Map|1|unknown")), ["a", "b", "c"]);
});

test("a file gives the same catalogue back", () => {
  const catalogue = catalogueOf("a");
  assert.deepEqual(readCatalogue(asSaved(catalogue)), catalogue);
});

test("a file that is not a catalogue gives an empty one, and a damaged asset is left out", () => {
  assert.deepEqual(readCatalogue({ version: 99, assets: [] }), EMPTY_CATALOGUE);
  assert.deepEqual(readCatalogue("nonsense"), EMPTY_CATALOGUE);
  const catalogue = catalogueOf("a");
  const wrongPicture = { ...catalogue.assets[0], picture: { image: "javascript:", frames: 1 } };
  assert.deepEqual(idsIn(readCatalogue(asSaved({ ...catalogue, assets: [...catalogue.assets, { key: "x" }, wrongPicture] }))), ["a"]);
});

test("an asset of an older version of the editor has no parts", () => {
  const { parts: _, ...older } = captured(["a", "b"], [sceneObject({ id: "a" }), sceneObject({ id: "b" })]);
  assert.deepEqual(readCatalogue(asSaved({ version: CATALOGUE_VERSION, assets: [older] })).assets[0]?.parts, []);
});

test("the user files an asset under a category, or takes it out", () => {
  const empty = catalogueOf("a", "b");
  assert.deepEqual(categoriesIn(empty), [null, null]);
  const catalogue = withAssetFiled(withCategory(withCategory(empty, "Rocks"), "Rocks"), firstKeyIn(empty), "Rocks");
  assert.deepEqual(catalogue.categories, ["Rocks"]);
  assert.deepEqual(categoriesIn(catalogue), ["Rocks", null]);
  assert.deepEqual(categoriesIn(withAssetFiled(catalogue, firstKeyIn(catalogue), null)), [null, null]);
  assert.throws(() => withAssetFiled(catalogue, firstKeyIn(catalogue), "Nowhere"), /no category/);
  assert.deepEqual(withoutAsset(catalogue, firstKeyIn(catalogue)).categories, ["Rocks"]);
});

test("the categories of a file are tidied, and an asset cannot be in a category that the file does not list", () => {
  const empty = catalogueOf("a");
  const catalogue = withAssetFiled(withCategory(empty, "Rocks"), firstKeyIn(empty), "Rocks");
  const read = readCatalogue(asSaved({ ...catalogue, categories: ["Rocks", " Rocks ", 3] }));
  assert.deepEqual([read.categories, categoriesIn(read)], [["Rocks"], ["Rocks"]]);
  assert.deepEqual(categoriesIn(readCatalogue(asSaved({ ...catalogue, categories: [] }))), [null]);
});

test("the name of a category has no spaces around it, and is never empty", () => {
  assert.equal(categoryName("  Doors "), "Doors");
  assert.equal(categoryName("   "), null);
});

test("a renamed category keeps its place and its assets", () => {
  const empty = catalogueOf("a", "b");
  const catalogue = withAssetFiled(withCategory(withCategory(empty, "Rocks"), "Doors"), firstKeyIn(empty), "Rocks");
  const renamed = withCategoryRenamed(catalogue, "Rocks", "Stones");
  assert.deepEqual([renamed.categories, categoriesIn(renamed)], [["Stones", "Doors"], ["Stones", null]]);
  assert.equal(withCategoryRenamed(catalogue, "Rocks", "Rocks"), catalogue);
  assert.throws(() => withCategoryRenamed(catalogue, "Rocks", "Doors"), /already/);
  assert.throws(() => withCategoryRenamed(catalogue, "Nowhere", "Stones"), /no category/);
});
