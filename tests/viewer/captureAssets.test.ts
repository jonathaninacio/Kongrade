/**
 * Checks what an asset keeps of the elements that the user captures: the elements, and what their links lead to.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { LinkTargetKind, SceneLink, SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";
import { captured, capturedOneByOne } from "../support/capture.ts";
import { sceneObject } from "../support/sceneObject.ts";

const idsOf = (things: readonly { readonly id: string }[]): string[] => things.map(({ id }) => id);

function link(targetId: string, targetKind: LinkTargetKind, given: Partial<SceneLink> = {}): SceneLink {
  const targetUnit = targetKind === "other" ? "" : `Unit${targetId}`;
  return { name: "Link", targetId, linkType: "Normal", targetKind, targetLabel: "", targetUnit, targetClass: "", targetLinks: [], ...given };
}

function element(id: string, links: readonly SceneLink[] = []): SceneObject {
  return sceneObject({ id, links, addedByPatch: true, fields: { Speed: { $f32: 1.5 } } });
}

test("an asset keeps the element as its map has it, and where it comes from", () => {
  const [asset] = capturedOneByOne([element("a")], { stage: "CoreLevelStage", scenario: 2, capturedAt: "2026-01-02T10:00:00Z" });
  assert.ok(asset !== undefined);
  assert.equal(asset.key, "CoreLevelStage|2|a|2026-01-02T10:00:00Z|0");
  assert.equal(asset.element.unitName, "Unita");
  assert.deepEqual(asset.element.fields, { Speed: { $f32: 1.5 } });
  assert.equal("addedByPatch" in asset.element, false);
  assert.deepEqual([asset.dependencies, asset.parts], [[], []]);
});

test("the links are followed from element to element, and each target is kept once", () => {
  // Nothing in the map has the id "far", but the link to it holds a copy of it. The link to "gone" holds nothing.
  const root = element("root", [link("b", "object"), link("s1", "switch"), link("far", "object"), link("gone", "other")]);
  const map = [root, element("b", [link("c", "object"), link("root", "object")]), element("c", [link("b", "object")])];
  const asset = captured(["root"], map);
  assert.deepEqual(idsOf(asset.dependencies), ["b", "c"]);
  assert.deepEqual(asset.switches, ["s1"]);
  assert.deepEqual(idsOf(asset.linkedTargets), ["far"]);
  assert.deepEqual(asset.missingTargets, ["gone"]);
});

test("the links inside a target that only a link holds are followed too", () => {
  const targetLinks = [link("placed", "object"), link("s9", "switch")];
  const demo = link("demo", "other", {
    name: "LinkAddDemoRegister",
    targetLabel: "Demo",
    targetUnit: "DemoRegister",
    targetClass: "DemoRegister",
    targetLinks,
  });
  const asset = captured(["root"], [element("root", [demo]), element("placed")]);
  assert.deepEqual(asset.linkedTargets, [{ id: "demo", unitName: "DemoRegister", className: "DemoRegister", label: "Demo", link: "LinkAddDemoRegister" }]);
  assert.deepEqual(idsOf(asset.dependencies), ["placed"]);
  assert.deepEqual(asset.switches, ["s9"]);
});

test("an element captured alone keeps only the targets that its links hold", () => {
  const map = [element("root", [link("b", "object"), link("s1", "switch"), link("far", "object")]), element("b", [link("c", "object")]), element("c")];
  const alone = captured(["root"], map, { withDependencies: false });
  assert.equal(alone.withDependencies, false);
  assert.deepEqual(alone.dependencies, []);
  assert.deepEqual(alone.switches, ["s1"]);
  assert.deepEqual(idsOf(alone.linkedTargets), ["far"]);
  const whole = captured(["root"], map);
  assert.equal(whole.withDependencies, true);
  assert.deepEqual(idsOf(whole.dependencies), ["b", "c"]);
});

test("several elements captured together make one asset, and none of them is a dependency of the others", () => {
  const map = [element("a", [link("b", "object")]), element("b", [link("c", "object"), link("s", "switch")]), element("c")];
  const group = captured(["a", "b"], map);
  assert.equal(group.element.id, "a");
  assert.deepEqual(idsOf(group.parts), ["b"]);
  assert.deepEqual(idsOf(group.dependencies), ["c"]);
  assert.deepEqual(group.switches, ["s"]);
  assert.deepEqual(captured(["a", "b"], map, { withDependencies: false }).dependencies, []);
});
