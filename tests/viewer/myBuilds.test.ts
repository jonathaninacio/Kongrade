/**
 * The catalogue's "My builds" (editor/viewer/myBuilds.ts): a group kept from one mod and placed
 * in another gives the same elements, still baked, saying of each other what they said; its file is checked when read.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import { isBuildCard, placedCard } from "../../editor/viewer/assetPlacing.ts";
import { withBakedTogether } from "../../editor/viewer/bakeTogether.ts";
import { newCamera } from "../../editor/viewer/cameraBlock.ts";
import {
  encodeTriangles,
  groupMembers,
  modelKey,
  modelsOf,
  newSublayer,
  newVoxelSolid,
  readModDocument,
  voxelSolidOf,
  withGroup,
  withGroupRenamed,
  withModAsset,
  withModel,
  withModInfo,
  withNotAffectedByRain,
  withPlacement,
  withPlacementDialogue,
  withSwitch,
  type ModDocument,
  type ModPlacement,
  type Vec3,
} from "../../editor/viewer/modDocument.ts";
import { modPatch } from "../../editor/viewer/modExport.ts";
import { buildOfGroup, buildsFile, isBakedBuild, readBuilds, withBuild, withBuildPlaced, withoutBuild, type Build } from "../../editor/viewer/myBuilds.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY, type Script } from "../../editor/viewer/scriptBlock.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Snowy", layerCount: 2, sublayerNames: [] as string[], author: "Me", version: "1.0", description: "Cold.", contact: "", website: null, releaseNotes: null };
const WHEN = "2026-12-22T12:00:00.000Z";
const PICTURE = { image: "data:image/webp;base64,AAAA", frames: 8 };
const empty = (): ModDocument => withModInfo({ ...newSublayer(), placements: [] }, INFO);
const at = (document: ModDocument, id: string): ModPlacement => document.placements.find((placement) => placement.id === id)!;
const kept = (document: ModDocument, group: string): Build => {
  const build = buildOfGroup(document, group, WHEN);
  assert.ok(build !== null);
  return build;
};
const script = (document: ModDocument, label: string, made: Script): ModDocument =>
  withPlacement(document, { assetKey: SCRIPT_KEY, label, position: [0, 20, 0], rotation: [0, 0, 0], scale: [1, 1, 1], script: made });
/** The build through its file, as it comes back at the next start. */
const reread = (build: Build): Build => {
  const { builds, left } = readBuilds(JSON.parse(buildsFile([build])));
  assert.equal(left, 0);
  assert.equal(builds.length, 1);
  return builds[0]!;
};

/** A bow of three blocks baked together, that no rain is painted on, away from the origin; and a block beside it. */
function bow(): ModDocument {
  let document = withPlacement(empty(), { ...newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }), label: "Island" });
  for (const [index, label] of ["Bow: knot", "Bow: left loop", "Bow: right loop"].entries()) {
    const block = newVoxelSolid([100 + index * 5, 40 + index, -7], { form: index === 0 ? "cube" : "ring", effect: "write" });
    document = withPlacement(document, { ...block, solid: { ...voxelSolidOf(block), material: "Rock_Type_10" }, label, rotation: [0, index * 30, 0], palette: "2DStage04", cellSize: 0.5 });
  }
  const baked = withBakedTogether(document, ["p2", "p3", "p4"])!;
  let made = withGroupRenamed(baked.document, baked.name, "Gift bow");
  for (const id of ["p2", "p3", "p4"]) {
    made = withNotAffectedByRain(made, id, true);
  }
  return made;
}

/** What the patcher gets for the mod's pieces, without their places and names' numbers. */
const pieces = (document: ModDocument): object[] =>
  parseBnzon(modPatch(document, () => undefined, VERSIONS).text).operations.flatMap((operation) => (operation.operation === "addVoxelPiece" ? [operation] : []));

test("a baked group kept from a mod and placed in another one: one piece, the same solids, at the point asked", () => {
  const build = reread(kept(bow(), "Gift bow"));
  assert.deepEqual([build.name, build.placements.length, isBakedBuild(build)], ["Gift bow", 3, true]);
  const place: Vec3 = [10, 2, 30];
  const { document, ids, group } = withBuildPlaced(empty(), build, place);
  assert.equal(group, "Gift bow");
  assert.deepEqual(groupMembers(document, "Gift bow"), ids);
  // Their middle across, their lowest place on the point; their places relative to each other, turns and settings kept.
  assert.deepEqual(ids.map((id) => at(document, id).position), [[5, 2, 30], [10, 3, 30], [15, 4, 30]]);
  const own = ({ id: _id, position: _position, ...rest }: ModPlacement): object => rest;
  assert.deepEqual(ids.map((id) => own(at(document, id))), ["p2", "p3", "p4"].map((id) => own(at(bow(), id))));
  // One piece for the patcher, with the same solids as in the first mod.
  const [first] = pieces({ ...bow(), placements: bow().placements.slice(1) }) as [{ source: object }];
  const placed = pieces(document) as { source: object }[];
  assert.equal(placed.length, 1);
  assert.deepEqual(placed[0]!.source, first.source);
  // The session keeps it as any other element.
  assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(document)), "mod").placements.filter((placement) => ids.includes(placement.id)), document.placements);
});

test("placed several times: a group and ids of its own each time, the build unchanged", () => {
  const build = kept(bow(), "Gift bow");
  const before = JSON.stringify(build);
  const once = withBuildPlaced(bow(), build, [0, 0, 0]);
  const twice = withBuildPlaced(once.document, build, [50, 0, 0]);
  assert.deepEqual([once.group, twice.group], ["Gift bow 2", "Gift bow 3"]);
  assert.equal(new Set(twice.document.placements.map((placement) => placement.id)).size, 1 + 3 * 3);
  assert.equal(pieces(twice.document).length, 4);
  assert.equal(JSON.stringify(build), before);
});

test("what the elements say of each other is kept, and emptied for one left out of the group", () => {
  // p1 gift, p2 bow, p3 outside, p4 camera, p5 a first script, p6 a second one waiting for it.
  let document = withPlacement(empty(), { ...newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }), label: "Gift" });
  document = withPlacement(document, { ...newVoxelSolid([0, 9, 0], { form: "cube", effect: "write" }), label: "Bow" });
  document = withPlacement(document, { ...newVoxelSolid([90, 0, 0], { form: "cube", effect: "write" }), label: "Outside" });
  document = withPlacement(document, newCamera(document, [0, 5, 0]));
  document = script(document, "Bow breaks", {
    ...DEFAULT_SCRIPT,
    start: { kind: "broken", target: "p1" },
    steps: [{ wait: 1, then: [{ kind: "break", target: "p2" }, { kind: "appear", target: "p3" }] }],
    camera: { camera: "p4", back: "script", later: 3, time: 5 },
  });
  document = script(document, "After it", {
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [
      { id: "r1", when: "any", events: [{ kind: "script", target: "p5" }, { kind: "broken", target: "p3" }], wait: 0, then: [{ kind: "disappear", target: "p1" }] },
      { id: "r2", when: "all", events: [{ kind: "rule", target: "r1" }], wait: 0, then: [] },
    ],
  });
  const group = withGroup(document, ["p1", "p2", "p4", "p5", "p6"])!;
  const build = reread(kept(group.document, group.name));
  // In a mod that has other elements under the same ids: none of them is ever named.
  let other = empty();
  for (let index = 0; index < 8; index++) {
    other = withPlacement(other, { ...newVoxelSolid([index * 20, 0, 0], { form: "cube", effect: "write" }), label: `Other ${index}` });
  }
  const { document: made, ids } = withBuildPlaced(other, build, [0, 50, 0]);
  const [gift, wrap, camera, first, second] = ids as [string, string, string, string, string];
  assert.deepEqual([gift, wrap, camera, first, second], ["p9", "p10", "p11", "p12", "p13"]);
  assert.deepEqual(at(made, first).script!.start, { kind: "broken", target: gift });
  assert.deepEqual(at(made, first).script!.steps, [{ wait: 1, then: [{ kind: "break", target: wrap }, { kind: "appear", target: "" }] }]);
  assert.equal(at(made, first).script!.camera!.camera, camera);
  assert.deepEqual(at(made, second).script!.rules[0], { id: "r1", when: "any", events: [{ kind: "script", target: first }, { kind: "broken", target: "" }], wait: 0, then: [{ kind: "disappear", target: gift }] });
  assert.deepEqual(at(made, second).script!.rules[1]!.events, [{ kind: "rule", target: "r1" }], "a script's own rules keep their names");
  // The camera's point follows it.
  assert.deepEqual(at(made, camera).lookAt!.map((value, axis) => value - at(made, camera).position[axis]!), at(document, "p4").lookAt!.map((value, axis) => value - at(document, "p4").position[axis]!));
});

test("its imported models, switches and scene come with it; a model the mod has is not added twice", () => {
  const model = { name: "Star", cellSize: 1, elements: [{ name: "Star", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(new Float32Array([0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 4, 0, 0, 0, 4])) }] };
  let document = withModel(withModel(empty(), { ...model, name: "Unused" }).document, model).document;
  document = withPlacement(document, { assetKey: modelKey("m2"), label: "Star", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const star = newVoxelSolid([5, 0, 0], { form: "model", effect: "write" });
  document = withPlacement(document, { ...star, solid: { ...voxelSolidOf(star), model: "m2" } });
  const gate = withSwitch(withSwitch(document, "Unused").document, "Gate");
  document = { ...gate.document, switches: gate.document.switches.map((one) => (one.id === gate.id ? { ...one, saved: false } : one)) };
  document = { ...document, placements: document.placements.map((placement) => (placement.id === "p1" ? { ...placement, switchLinks: { appear: gate.id } } : placement)) };
  document = withPlacementDialogue(document, "p2", {
    kind: "scene",
    scene: { camera: "p99", back: "time", later: 3, time: 5 },
    lines: [
      { key: "TalkMessage", texts: {}, switch: null },
      { key: "TalkMessage_SwitchOn", texts: {}, switch: { kind: "mod", id: gate.id } },
    ],
  });
  const group = withGroup(document, ["p1", "p2"])!;
  const build = kept(group.document, group.name);
  assert.deepEqual([build.models.map((one) => one.name), build.switches.map((one) => one.name)], [["Star"], ["Gate"]]);
  // A mod with a model m2 of its own and a switch of the same name: both stay.
  let other = withModel(withModel(empty(), { ...model, name: "Moon" }).document, { ...model, name: "Sun" }).document;
  other = withSwitch(other, "Gate").document;
  const once = withBuildPlaced(other, build, [0, 0, 0]);
  const twice = withBuildPlaced(once.document, build, [40, 0, 0]);
  assert.deepEqual(modelsOf(twice.document).map((one) => `${one.id} ${one.name}`), ["m1 Moon", "m2 Sun", "m3 Star"]);
  assert.deepEqual(twice.document.switches.map((one) => `${one.id} ${one.name} ${one.saved}`), ["s1 Gate true", "s2 Gate 2 false", "s3 Gate 3 false"]);
  for (const [ids, gateId] of [[once.ids, "s2"], [twice.ids, "s3"]] as const) {
    const [star, block] = ids.map((id) => at(twice.document, id)) as [ModPlacement, ModPlacement];
    assert.deepEqual([star.assetKey, star.switchLinks, block.solid!.model], ["model:m3", { appear: gateId }, "m3"]);
    assert.deepEqual(block.dialogue!.lines.map((line) => line.switch), [null, { kind: "mod", id: gateId }]);
    assert.equal(block.dialogue!.scene!.camera, "", "a camera left out is to be chosen again");
  }
});

test("a copy of a game's asset comes with the mod's own copy of the asset, and no other", () => {
  const asset = (key: string): CatalogueAsset => ({
    key, stage: "LakeStage", scenario: 1, parts: [], withDependencies: false, dependencies: [], linkedTargets: [], switches: [], missingTargets: [], picture: null, resources: null, objects: null, capturedAt: WHEN, category: null,
    element: { id: "obj1", list: "ObjectList", className: "Crate", unitName: "Crate", label: "Crate", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], modelName: null, links: [], fields: {} },
  });
  let document = withModAsset(withModAsset(empty(), asset("crate")), asset("other"));
  for (const [assetKey, x] of [["crate", 0], ["crate", 2], ["other", 60]] as const) {
    document = withPlacement(document, { assetKey, label: assetKey, position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  const group = withGroup(document, ["p1", "p2"])!;
  const build = reread(kept(group.document, group.name));
  assert.deepEqual(Object.keys(build.assets), ["crate"]);
  assert.equal(isBakedBuild(build), false);
  assert.deepEqual(Object.keys(withBuildPlaced(empty(), build, [0, 0, 0]).document.assets!), ["crate"]);
});

test("the list: each addition is a new card, one can be taken out; a card places the whole group", () => {
  const build = { ...kept(bow(), "Gift bow"), picture: PICTURE };
  assert.equal(buildOfGroup(bow(), "Nothing", WHEN), null);
  const builds = withBuild(withBuild([], build), build);
  assert.deepEqual(builds.map((one) => one.key), [`build:${WHEN}`, `build:${WHEN}#2`]);
  assert.deepEqual(readBuilds(JSON.parse(buildsFile(builds))), { builds, left: 0 });
  assert.deepEqual(withoutBuild(builds, `build:${WHEN}`).map((one) => one.key), [`build:${WHEN}#2`]);
  assert.ok(isBuildCard(build));
  const placed = placedCard(empty(), build, build.name, [0, 0, 0]);
  assert.ok(typeof placed !== "string");
  assert.equal(groupMembers(placed, "Gift bow").length, 3);
});

test("a damaged file: the builds that can be read are kept, the others counted", () => {
  const good = { ...kept(bow(), "Gift bow"), picture: PICTURE };
  const file = (...builds: unknown[]): unknown => JSON.parse(JSON.stringify({ version: 1, builds }));
  for (const wrong of [null, "bow", {}, { ...good, key: "crate" }, { ...good, name: "a\nb" }, { ...good, placements: "none" }, { ...good, placements: good.placements.slice(0, 1) }, { ...good, placements: good.placements.map((placement) => ({ ...placement, position: [0, "0", 0] })) }]) {
    const { builds, left } = readBuilds(file(wrong, good));
    assert.deepEqual([builds.length, left], [1, 1], JSON.stringify(wrong)?.slice(0, 80));
  }
  // A picture that is not one of the editor's is left out, never put in the page.
  for (const image of ['data:image/webp;base64,AA");}body{display:none', "https://example.com/a.png", "javascript:alert(1)"]) {
    assert.equal(readBuilds(file({ ...good, picture: { image, frames: 8 } })).builds[0]!.picture, null);
  }
  for (const wrong of [null, [], { version: 99, builds: [] }]) {
    assert.deepEqual(readBuilds(wrong), { builds: [], left: 1 });
  }
});
