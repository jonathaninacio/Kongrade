/**
 * Checks the builds: the groups that the user keeps in the catalogue to place them again. A build placed in another mod
 * gives the same elements, with the same links between them. The file of the builds is checked when it is read.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { AddVoxelPieceOperation } from "../../core/bnzon/voxelPieceTypes.ts";
import { type JsonValue, parseJson } from "../../core/formats/json.ts";
import { mapVector, type Vector3 } from "../../core/geometry/vector3.ts";
import { withBakedTogether } from "../../editor/viewer/bake/bakeTogether.ts";
import { newCamera } from "../../editor/viewer/blocks/cameras/cameraBlock.ts";
import { newVoxelSolid, voxelSolidOf } from "../../editor/viewer/blocks/voxelSolid.ts";
import { withCard } from "../../editor/viewer/catalogue/assetCatalogue.ts";
import { type Build, isBakedBuild, withoutBuild } from "../../editor/viewer/catalogue/builds/build.ts";
import { buildOfGroup } from "../../editor/viewer/catalogue/builds/buildOfGroup.ts";
import { withBuildPlaced } from "../../editor/viewer/catalogue/builds/placeBuild.ts";
import { buildsFile, readBuilds } from "../../editor/viewer/catalogue/builds/readBuilds.ts";
import type { CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import { isBuildCard, placedCard } from "../../editor/viewer/catalogue/placeCard.ts";
import { groupMembers, withGroup, withGroupRenamed } from "../../editor/viewer/document/groups.ts";
import { type ImportedModel, modelKey, modelsOf, withModel } from "../../editor/viewer/document/importedModel.ts";
import { withModAsset } from "../../editor/viewer/document/modAssets.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { encodeTriangles } from "../../editor/viewer/document/modelTriangles.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { withSwitch } from "../../editor/viewer/document/modSwitches.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withNotAffectedByRain, withPlacementDialogue } from "../../editor/viewer/document/placementSettings.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../../editor/viewer/scripts/scriptBlock.ts";
import type { Script, ScriptRule } from "../../editor/viewer/scripts/scriptTypes.ts";
import { asSaved } from "../support/asSaved.ts";
import { elementWithId } from "../support/modElements.ts";
import { present } from "../support/present.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO: ModInfo = {
  name: "Snowy",
  layerCount: 2,
  sublayerNames: [],
  author: "Me",
  version: "1.0",
  description: "Cold.",
  contact: "",
  website: null,
  releaseNotes: null,
};
const WHEN = "2026-12-22T12:00:00.000Z";
const PICTURE = { image: "data:image/webp;base64,AAAA", frames: 8 };
const empty = (): ModDocument => withModInfo({ ...newSublayer(), placements: [] }, INFO);
const kept = (document: ModDocument, group: string): Build => {
  const build = buildOfGroup(document, group, WHEN);
  assert.ok(build !== null);
  return build;
};
const script = (document: ModDocument, label: string, made: Script): ModDocument =>
  withPlacement(document, { assetKey: SCRIPT_KEY, label, position: [0, 20, 0], rotation: [0, 0, 0], scale: [1, 1, 1], script: made });
/** The build, written in its file and read again, as when the editor starts. */
const reread = (build: Build): Build => {
  const { builds, unread } = readBuilds(parseJson(buildsFile([build])));
  assert.equal(unread, 0);
  assert.equal(builds.length, 1);
  return present(builds[0]);
};

/** A bow of three blocks baked together, away from the origin, with no rain on it. A fourth block is beside it. */
function bow(): ModDocument {
  let document = withPlacement(empty(), { ...newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }), label: "Island" });
  for (const [index, label] of ["Bow: knot", "Bow: left loop", "Bow: right loop"].entries()) {
    const block = newVoxelSolid([100 + index * 5, 40 + index, -7], { form: index === 0 ? "cube" : "ring", effect: "write" });
    document = withPlacement(document, {
      ...block,
      solid: { ...voxelSolidOf(block), material: "Rock_Type_10" },
      label,
      rotation: [0, index * 30, 0],
      palette: "2DStage04",
      cellSize: 0.5,
    });
  }
  const baked = present(withBakedTogether(document, ["p2", "p3", "p4"]));
  let made = withGroupRenamed(baked.document, baked.name, "Gift bow");
  for (const id of ["p2", "p3", "p4"]) {
    made = withNotAffectedByRain(made, id, true);
  }
  return made;
}

/** What the patcher gets for the pieces of the mod. The places are left out, and the numbers of the names too. */
const pieces = (document: ModDocument): AddVoxelPieceOperation[] =>
  parseBnzon(modPatch(document, () => undefined, VERSIONS).text).operations.flatMap((operation) =>
    (operation.operation === "addVoxelPiece" ? [operation] : []));

test("a baked group kept from a mod and placed in another one: one piece, the same solids, at the point asked", () => {
  const build = reread(kept(bow(), "Gift bow"));
  assert.deepEqual([build.name, build.placements.length, isBakedBuild(build)], ["Gift bow", 3, true]);
  const place: Vector3 = [10, 2, 30];
  const { document, ids, group } = withBuildPlaced(empty(), build, place);
  assert.equal(group, "Gift bow");
  assert.deepEqual(groupMembers(document, "Gift bow"), ids);
  // The middle of the build is on the point, and its lowest part touches it. The blocks keep their places between
  // them, their turns and their settings.
  assert.deepEqual(ids.map((id) => elementWithId(document, id).position), [[5, 2, 30], [10, 3, 30], [15, 4, 30]]);
  const own = ({ id: _id, position: _position, ...rest }: ModPlacement): Omit<ModPlacement, "id" | "position"> => rest;
  assert.deepEqual(ids.map((id) => own(elementWithId(document, id))), ["p2", "p3", "p4"].map((id) => own(elementWithId(bow(), id))));
  // It is one piece for the patcher, with the same shapes as in the first mod.
  const [first] = pieces({ ...bow(), placements: bow().placements.slice(1) });
  const placed = pieces(document);
  assert.equal(placed.length, 1);
  assert.deepEqual(present(placed[0]).source, present(first).source);
  // The session keeps it as it keeps the other elements.
  assert.deepEqual(
    readModDocument(asSaved(document), "mod").placements.filter((placement) => ids.includes(placement.id)),
    document.placements,
  );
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

/** A cube, by its name. */
const cubeNamed = (label: string, position: Vector3): Omit<ModPlacement, "id" | "pinned"> => ({
  ...newVoxelSolid(position, { form: "cube", effect: "write" }),
  label,
});

/**
 * p1 is a gift, p2 its bow, p3 stays outside of the group and p4 is a camera. The script p5 starts when the gift
 * breaks. The script p6 waits for p5.
 */
function modWithScripts(): ModDocument {
  const placed = [cubeNamed("Gift", [0, 0, 0]), cubeNamed("Bow", [0, 9, 0]), cubeNamed("Outside", [90, 0, 0])].reduce(withPlacement, empty());
  const breaks = script(withPlacement(placed, newCamera(placed, [0, 5, 0])), "Bow breaks", {
    ...DEFAULT_SCRIPT,
    start: { kind: "broken", target: "p1" },
    steps: [{ wait: 1, then: [{ kind: "break", target: "p2" }, { kind: "appear", target: "p3" }] }],
    camera: { camera: "p4", back: "script", later: 3, time: 5 },
  });
  const events: ScriptRule["events"] = [{ kind: "script", target: "p5" }, { kind: "broken", target: "p3" }];
  return script(breaks, "After it", {
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [
      { id: "r1", when: "any", events, wait: 0, then: [{ kind: "disappear", target: "p1" }] },
      { id: "r2", when: "all", events: [{ kind: "rule", target: "r1" }], wait: 0, then: [] },
    ],
  });
}

test("what the elements say of each other is kept, and emptied for one left out of the group", () => {
  const document = modWithScripts();
  const group = present(withGroup(document, ["p1", "p2", "p4", "p5", "p6"]));
  // The build goes to a mod where other elements have the same identifiers. None of them is ever named.
  const others = Array.from({ length: 8 }, (_, index) => cubeNamed(`Other ${index}`, [index * 20, 0, 0])).reduce(withPlacement, empty());
  const { document: made, ids } = withBuildPlaced(others, reread(kept(group.document, group.name)), [0, 50, 0]);
  assert.deepEqual(ids, ["p9", "p10", "p11", "p12", "p13"]);
  const [gift = "", bow = "", camera = "", first = "", second = ""] = ids;
  const scriptOf = (id: string): Script => present(elementWithId(made, id).script);
  assert.deepEqual(scriptOf(first).start, { kind: "broken", target: gift });
  assert.deepEqual(scriptOf(first).steps, [{ wait: 1, then: [{ kind: "break", target: bow }, { kind: "appear", target: "" }] }]);
  assert.equal(present(scriptOf(first).camera).camera, camera);
  const [waits, follows] = scriptOf(second).rules;
  assert.deepEqual(waits?.events, [{ kind: "script", target: first }, { kind: "broken", target: "" }]);
  assert.deepEqual(waits.then, [{ kind: "disappear", target: gift }]);
  assert.deepEqual(follows?.events, [{ kind: "rule", target: "r1" }], "the rules of a script keep their names");
  assert.deepEqual(viewOf(made, camera), viewOf(document, "p4"), "the camera looks the same way");
});

/** Where a camera looks, from its own place. */
function viewOf(document: ModDocument, camera: string): Vector3 {
  const { position, lookAt } = elementWithId(document, camera);
  return mapVector(present(lookAt), (value, axis) => value - position[axis]);
}

/** A model of one triangle pyramid, by its name. */
const modelNamed = (name: string): Omit<ImportedModel, "id"> => ({
  name,
  cellSize: 1,
  elements: [
    {
      name,
      material: "Rock_Type_00",
      palette: null,
      triangles: encodeTriangles(new Float32Array([0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 4, 0, 0, 0, 4])),
    },
  ],
});

/**
 * A copy of the model "Star" that a switch makes appear, and a block of the same form that talks when the switch is on.
 */
function buildWithModelAndSwitch(): Build {
  const withModels = withModel(withModel(empty(), modelNamed("Unused")).document, modelNamed("Star")).document;
  const { document: withSwitches, id: gate } = withSwitch(withSwitch(withModels, "Unused").document, "Gate");
  const switches = withSwitches.switches.map((one) => (one.id === gate ? { ...one, saved: false } : one));
  const star = { assetKey: modelKey("m2"), label: "Star", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], switchLinks: { appear: gate } } as const;
  const block = newVoxelSolid([5, 0, 0], { form: "model", effect: "write" });
  const placed = [star, { ...block, solid: { ...voxelSolidOf(block), model: "m2" } }].reduce(withPlacement, { ...withSwitches, switches });
  const talking = withPlacementDialogue(placed, "p2", {
    kind: "scene",
    scene: { camera: "p99", back: "time", later: 3, time: 5 },
    lines: [
      { key: "TalkMessage", texts: {}, switch: null },
      { key: "TalkMessage_SwitchOn", texts: {}, switch: { kind: "mod", id: gate } },
    ],
  });
  const group = present(withGroup(talking, ["p1", "p2"]));
  return kept(group.document, group.name);
}

test("its imported models, switches and scene come with it; a model the mod has is not added twice", () => {
  const build = buildWithModelAndSwitch();
  assert.deepEqual([build.models.map(({ name }) => name), build.switches.map(({ name }) => name)], [["Star"], ["Gate"]]);
  // The other mod has two models and a switch of the same name. They stay as they are.
  const models = withModel(withModel(empty(), modelNamed("Moon")).document, modelNamed("Sun")).document;
  const once = withBuildPlaced(withSwitch(models, "Gate").document, build, [0, 0, 0]);
  const twice = withBuildPlaced(once.document, build, [40, 0, 0]);
  assert.deepEqual(modelsOf(twice.document).map(({ id, name }) => `${id} ${name}`), ["m1 Moon", "m2 Sun", "m3 Star"]);
  const switches = twice.document.switches.map(({ id, name, saved }) => `${id} ${name} ${saved}`);
  assert.deepEqual(switches, ["s1 Gate true", "s2 Gate 2 false", "s3 Gate 3 false"]);
  for (const [ids, gate] of [[once.ids, "s2"], [twice.ids, "s3"]] as const) {
    const [star, block] = [elementWithId(twice.document, ids[0]), elementWithId(twice.document, ids[1])];
    assert.deepEqual([star.assetKey, star.switchLinks, present(block.solid).model], ["model:m3", { appear: gate }, "m3"]);
    const { lines, scene } = present(block.dialogue);
    assert.deepEqual(lines.map((line) => line.switch), [null, { kind: "mod", id: gate }]);
    assert.equal(present(scene).camera, "", "a camera left out is to be chosen again");
  }
});

test("a copy of a game's asset comes with the mod's own copy of the asset, and no other", () => {
  const asset = (key: string): CatalogueAsset => ({
    key, stage: "LakeStage", scenario: 1, parts: [], withDependencies: false, dependencies: [], linkedTargets: [], switches: [], missingTargets: [], picture: null, resources: null, objects: null, capturedAt: WHEN, category: null,
    element: {
      id: "obj1",
      list: "ObjectList",
      className: "Crate",
      unitName: "Crate",
      label: "Crate",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      modelName: null,
      links: [],
      fields: {},
    },
  });
  let document = withModAsset(withModAsset(empty(), asset("crate")), asset("other"));
  for (const [assetKey, x] of [["crate", 0], ["crate", 2], ["other", 60]] as const) {
    document = withPlacement(document, { assetKey, label: assetKey, position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  const group = present(withGroup(document, ["p1", "p2"]));
  const build = reread(kept(group.document, group.name));
  assert.deepEqual(Object.keys(build.assets), ["crate"]);
  assert.equal(isBakedBuild(build), false);
  assert.deepEqual(Object.keys(present(withBuildPlaced(empty(), build, [0, 0, 0]).document.assets)), ["crate"]);
});

test("the list: each addition is a new card, one can be taken out; a card places the whole group", () => {
  const build = { ...kept(bow(), "Gift bow"), picture: PICTURE };
  assert.equal(buildOfGroup(bow(), "Nothing", WHEN), null);
  const builds = withCard(withCard<Build>([], build), build);
  assert.deepEqual(builds.map((one) => one.key), [`build:${WHEN}`, `build:${WHEN}#2`]);
  assert.deepEqual(readBuilds(parseJson(buildsFile(builds))), { builds, unread: 0 });
  assert.deepEqual(withoutBuild(builds, `build:${WHEN}`).map((one) => one.key), [`build:${WHEN}#2`]);
  assert.ok(isBuildCard(build));
  const placed = placedCard(empty(), build, build.name, [0, 0, 0]);
  assert.ok(typeof placed !== "string");
  assert.equal(groupMembers(placed, "Gift bow").length, 3);
});

test("a damaged file: the builds that can be read are kept, the others counted", () => {
  const good = { ...kept(bow(), "Gift bow"), picture: PICTURE };
  const file = (...builds: (object | string | null)[]): JsonValue => asSaved({ version: 1, builds });
  for (const wrong of [
    null,
    "bow",
    {},
    { ...good, key: "crate" },
    { ...good, name: "a\nb" },
    { ...good, placements: "none" },
    { ...good, placements: good.placements.slice(0, 1) },
    { ...good, placements: good.placements.map((placement) => ({ ...placement, position: [0, "0", 0] })) },
  ]) {
    const { builds, unread } = readBuilds(file(wrong, good));
    assert.deepEqual([builds.length, unread], [1, 1], JSON.stringify(wrong)?.slice(0, 80));
  }
  // A picture that the editor did not make is left out. It never goes in the page.
  for (const image of ['data:image/webp;base64,AA");}body{display:none', "https://example.com/a.png", "javascript:alert(1)"]) {
    assert.equal(present(readBuilds(file({ ...good, picture: { image, frames: 8 } })).builds[0]).picture, null);
  }
  for (const wrong of [null, [], { version: 99, builds: [] }]) {
    assert.deepEqual(readBuilds(wrong), { builds: [], unread: 1 });
  }
});
