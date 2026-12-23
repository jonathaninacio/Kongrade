/**
 * The asset catalogue (editor/viewer/assetCatalogue.ts): what a capture keeps, its dependencies followed link after link,
 * a capture again replacing the old one, and a file of the wrong shape read as an empty catalogue.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { captureAssets, captureGroup, categoryName, EMPTY_CATALOGUE, readCatalogue, withAssetFiled, withAssets, withCategory, withCategoryRenamed, withoutAsset } from "../../editor/viewer/assetCatalogue.ts";
import type { LinkTargetKind, SceneObject } from "../../editor/viewer/sceneData.ts";

function element(id: string, links: readonly [string, LinkTargetKind][] = []): SceneObject {
  return {
    id,
    list: "ObjectList",
    className: "Obj",
    unitName: `Unit${id}`,
    label: `Label ${id}`,
    position: [1, 2, 3],
    rotation: [0, 90, 0],
    scale: [1, 1, 1],
    pieceGeometry: null,
    piecePrimitive: null,
    modelName: "Model",
    ignoredByGame: false,
    addedByPatch: true,
    changedByPatch: false,
    isEraser: false,
    carvedBy: [],
    materialChange: null,
    links: links.map(([targetId, targetKind]) => ({
      name: "Link",
      targetId,
      linkType: "Normal",
      targetKind,
      targetLabel: "",
      targetUnit: targetKind === "switch" ? "StageSwitch" : targetKind === "other" ? "" : `Unit${targetId}`,
      targetClass: "",
      targetLinks: [],
    })),
    fields: { Speed: { $f32: 1.5 } },
  };
}

const byId = (objects: readonly SceneObject[]): Map<string, SceneObject> => new Map(objects.map((object) => [object.id, object]));

test("a capture keeps the element as the map has it and where it comes from", () => {
  const cannon = element("a");
  const [asset] = captureAssets([cannon], byId([cannon]), "CoreLevelStage", 2, "2026-12-01T10:00:00Z");
  assert.equal(asset?.key, "CoreLevelStage|2|a|2026-12-01T10:00:00Z|0");
  assert.equal(asset?.element.unitName, "Unita");
  assert.deepEqual(asset?.element.fields, { Speed: { $f32: 1.5 } });
  assert.equal("addedByPatch" in (asset?.element ?? {}), false);
  assert.deepEqual(asset?.dependencies, []);
});

test("dependencies: link after link, each once, switches, linked targets and missing targets apart", () => {
  const objects = [
    element("root", [
      ["b", "object"],
      ["s1", "switch"],
      ["far", "object"],
      ["gone", "other"],
    ]),
    element("b", [
      ["c", "object"],
      ["root", "object"],
    ]),
    element("c", [["b", "object"]]),
  ];
  const [asset] = captureAssets([objects[0] as SceneObject], byId(objects), "Map", 1, "now");
  assert.deepEqual(
    asset?.dependencies.map((dependency) => dependency.id),
    ["b", "c"],
  );
  assert.deepEqual(asset?.switches, ["s1"]);
  // "far" is in no list, but its link holds its copy: a linked target. "gone" has no copy: missing.
  assert.deepEqual(asset?.linkedTargets.map((target) => target.id), ["far"]);
  assert.deepEqual(asset?.missingTargets, ["gone"]);
});

test("capturing an element again adds a new asset (alone and with dependencies can both be kept); keys stay unique", () => {
  const first = captureAssets([element("a"), element("b")], new Map(), "Map", 1, "t1");
  const again = captureAssets([element("a")], new Map(), "Map", 1, "t2", false);
  const catalogue = withAssets(withAssets(EMPTY_CATALOGUE, first), again);
  assert.deepEqual(
    catalogue.assets.map((asset) => [asset.element.id, asset.capturedAt, asset.withDependencies]),
    [
      ["a", "t1", true],
      ["b", "t1", true],
      ["a", "t2", false],
    ],
  );
  // The same capture twice (same time): the second gets a suffix.
  const twice = withAssets(catalogue, again);
  assert.equal(new Set(twice.assets.map((asset) => asset.key)).size, 4);
});

test("a catalogue file is read back; a wrong one gives an empty catalogue, a wrong asset is left out", () => {
  const catalogue = withAssets(EMPTY_CATALOGUE, captureAssets([element("a")], new Map(), "Map", 1, "t"));
  assert.deepEqual(readCatalogue(JSON.parse(JSON.stringify(catalogue))), catalogue);
  assert.deepEqual(readCatalogue({ version: 99, assets: [] }), EMPTY_CATALOGUE);
  assert.deepEqual(readCatalogue("nonsense"), EMPTY_CATALOGUE);
  const withBad = { ...catalogue, assets: [...catalogue.assets, { key: "x" }, { ...catalogue.assets[0], picture: { image: "javascript:", frames: 1 } }] };
  assert.equal(readCatalogue(withBad).assets.length, 1);
});

test("removing an asset keeps the others in their order", () => {
  const catalogue = withAssets(EMPTY_CATALOGUE, captureAssets([element("a"), element("b"), element("c")], new Map(), "Map", 1, "t"));
  assert.deepEqual(
    withoutAsset(catalogue, "Map|1|b|t|1").assets.map((asset) => asset.element.id),
    ["a", "c"],
  );
  assert.equal(withoutAsset(catalogue, "Map|1|zzz").assets.length, 3);
});

test("a target that exists only in its link is kept as a linked target, and the links inside its copy are followed", () => {
  const root = element("root");
  const placed = element("placed");
  const withLinked: SceneObject = {
    ...root,
    links: [
      {
        name: "LinkAddDemoRegister",
        targetId: "demo",
        linkType: "Normal",
        targetKind: "other",
        targetLabel: "Demo",
        targetUnit: "DemoRegister",
        targetClass: "DemoRegister",
        targetLinks: [
          { name: "Next", targetId: "placed", linkType: "Normal", targetKind: "object", targetLabel: "", targetUnit: "Unitplaced", targetClass: "", targetLinks: [] },
          { name: "Switch", targetId: "s9", linkType: "Read", targetKind: "switch", targetLabel: "", targetUnit: "StageSwitch", targetClass: "", targetLinks: [] },
        ],
      },
    ],
  };
  const [asset] = captureAssets([withLinked], byId([withLinked, placed]), "Map", 1, "now");
  assert.deepEqual(asset?.linkedTargets, [{ id: "demo", unitName: "DemoRegister", className: "DemoRegister", label: "Demo", link: "LinkAddDemoRegister" }]);
  assert.deepEqual(asset?.dependencies.map((dependency) => dependency.id), ["placed"]);
  assert.deepEqual(asset?.switches, ["s9"]);
});

test("captured alone: the placed elements its links lead to are left out; the copies inside its links stay", () => {
  const objects = [
    element("root", [
      ["b", "object"],
      ["s1", "switch"],
      ["far", "object"],
    ]),
    element("b", [["c", "object"]]),
    element("c"),
  ];
  const [alone] = captureAssets([objects[0] as SceneObject], byId(objects), "Map", 1, "now", false);
  assert.equal(alone?.withDependencies, false);
  assert.deepEqual(alone?.dependencies, []);
  assert.deepEqual(alone?.switches, ["s1"]);
  assert.deepEqual(alone?.linkedTargets.map((target) => target.id), ["far"]);
  const [withThem] = captureAssets([objects[0] as SceneObject], byId(objects), "Map", 1, "now");
  assert.equal(withThem?.withDependencies, true);
  assert.deepEqual(withThem?.dependencies.map((dependency) => dependency.id), ["b", "c"]);
});

test("a group: one asset, its first element and its other parts; dependencies from all of them, never a member", () => {
  // "a" and "b" are captured together; "a" leads to "b" (a member, not a dependency) and "b" to "c" (a dependency).
  const objects = [element("a", [["b", "object"]]), element("b", [["c", "object"], ["s", "switch"]]), element("c")];
  const group = captureGroup([objects[0] as SceneObject, objects[1] as SceneObject], byId(objects), "Map", 1, "now");
  assert.equal(group.element.id, "a");
  assert.deepEqual(group.parts.map((part) => part.id), ["b"]);
  assert.deepEqual(group.dependencies.map((dependency) => dependency.id), ["c"]);
  assert.deepEqual(group.switches, ["s"]);
  // Alone: the members only.
  assert.deepEqual(captureGroup([objects[0] as SceneObject, objects[1] as SceneObject], byId(objects), "Map", 1, "now", false).dependencies, []);
  // A single capture has no parts, and an older catalogue's asset is read with none.
  const [single] = captureAssets([objects[2] as SceneObject], byId(objects), "Map", 1, "now");
  assert.deepEqual(single?.parts, []);
  const { parts: _dropped, ...older } = group;
  assert.deepEqual(readCatalogue({ version: 1, assets: [older] }).assets[0]?.parts, []);
});

test("categories: assets start uncategorized, a category is made once, filing moves an asset, a file keeps it", () => {
  const objects = [element("a"), element("b")];
  let catalogue = withAssets(EMPTY_CATALOGUE, captureAssets(objects, byId(objects), "Map", 1, "now"));
  assert.deepEqual(catalogue.assets.map((asset) => asset.category), [null, null]);
  const key = catalogue.assets[0]?.key ?? "";
  catalogue = withAssetFiled(withCategory(withCategory(catalogue, "Rocks"), "Rocks"), key, "Rocks");
  assert.deepEqual(catalogue.categories, ["Rocks"]);
  assert.deepEqual(catalogue.assets.map((asset) => asset.category), ["Rocks", null]);
  assert.throws(() => withAssetFiled(catalogue, key, "Nowhere"));
  // Back to none, and kept through a file (a category the catalogue does not list is read as none).
  assert.equal(withAssetFiled(catalogue, key, null).assets[0]?.category, null);
  const read = readCatalogue(JSON.parse(JSON.stringify({ ...catalogue, categories: ["Rocks", " Rocks ", 3] })));
  assert.deepEqual(read.categories, ["Rocks"]);
  assert.equal(read.assets[0]?.category, "Rocks");
  assert.equal(readCatalogue(JSON.parse(JSON.stringify({ ...catalogue, categories: [] }))).assets[0]?.category, null);
  // A name: trimmed, never empty.
  assert.equal(categoryName("  Doors "), "Doors");
  assert.equal(categoryName("   "), null);
  // Removing an asset keeps the categories.
  assert.deepEqual(withoutAsset(catalogue, key).categories, ["Rocks"]);
});

test("categories: a renamed category keeps its place and its assets; another's name is refused", () => {
  const objects = [element("a"), element("b")];
  let catalogue = withAssets(EMPTY_CATALOGUE, captureAssets(objects, byId(objects), "Map", 1, "now"));
  const key = catalogue.assets[0]?.key ?? "";
  catalogue = withAssetFiled(withCategory(withCategory(catalogue, "Rocks"), "Doors"), key, "Rocks");
  const renamed = withCategoryRenamed(catalogue, "Rocks", "Stones");
  assert.deepEqual(renamed.categories, ["Stones", "Doors"]);
  assert.deepEqual(renamed.assets.map((asset) => asset.category), ["Stones", null]);
  assert.equal(withCategoryRenamed(catalogue, "Rocks", "Rocks"), catalogue);
  assert.throws(() => withCategoryRenamed(catalogue, "Rocks", "Doors"), /already/);
  assert.throws(() => withCategoryRenamed(catalogue, "Nowhere", "X"), /no category/);
});
