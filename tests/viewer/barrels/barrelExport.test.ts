/** The barrels of a mod in its patch: copies of the barrels of the game, alone or in a chain. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { CANNON_LANDING_LINK, CANNON_PRELOAD, CANNON_TARGET_LINK, LAGOON_CANNON, LONE_BARREL, LONE_BARREL_PRELOAD } from "../../../core/bnzon/cannonRecipe.ts";
import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { withBarrelChanged } from "../../../editor/viewer/aiActions/changeBarrel.ts";
import type { BarrelView } from "../../../editor/viewer/aiActions/describe/barrelView.ts";
import { modView } from "../../../editor/viewer/aiActions/describe/modView.ts";
import { isBarrel, newBarrel, withBarrel, withBarrelPartMoved } from "../../../editor/viewer/blocks/barrel/barrelBlock.ts";
import { barrelOf, withAlone } from "../../../editor/viewer/blocks/barrel/barrelShot.ts";
import type { ModDocument } from "../../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { withPlacementTransformed, withTidiedPlacements } from "../../../editor/viewer/document/movePlacements.ts";
import { newSublayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { asSaved } from "../../support/asSaved.ts";
import { shootingInto, shotOfBarrel, withBarrels, withOneBarrel } from "../../support/barrelMods.ts";
import { jsonAt, objectAt, operationsOf, preloadEntriesOf } from "../../support/jsonQuery.ts";
import { asSublayer, elementWithId } from "../../support/modElements.ts";
import { present } from "../../support/present.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };

const INFO: ModInfo = {
  name: "Shots",
  layerCount: 1,
  sublayerNames: [],
  author: "Me",
  version: "1.0",
  description: "Barrels.",
  contact: "",
  website: null,
  releaseNotes: null,
};

test("a game layer's Barrel is exported as a copy of the Lagoon's cannon that leans at its landing, an offset, its shot's settings on its target", () => {
  const { document, barrel } = withOneBarrel([100, 20, 0], [140, 67.68, 0]);
  const made = operationsOf(modPatch(document, () => undefined, VERSIONS).text);
  const cannon = made.find((operation) => operation["idSeed"] === `${barrel.id}/barrel/switch`);
  assert.ok(cannon !== undefined);
  assert.deepEqual([cannon["operation"], cannon["fromMap"], cannon["objectId"], cannon["toMap"]], [
    "copyObject",
    LAGOON_CANNON.map,
    LAGOON_CANNON.objectId,
    "RaceLevelStage",
  ]);
  assert.deepEqual(cannon["moveTo"], { X: 100, Y: 20, Z: 0 });
  assert.deepEqual(cannon["linkedOffsets"], { [CANNON_LANDING_LINK]: { X: 40, Y: 47.68, Z: 0 } });
  const set = objectAt(cannon["set"]);
  assert.deepEqual(set["Rotate.Y"], { $f32: 90 });
  // The barrel leans, not its base. It keeps its pose, or the game would stand it up again. It shoots straight.
  assert.deepEqual(["X", "Y", "Z"].map((axis) => set[`${CANNON_TARGET_LINK}.Rotate.${axis}`]), [{ $f32: 45 }, { $f32: 90 }, { $f32: 0 }]);
  assert.deepEqual(["IsKeepPose", "IsDirect"].map((field) => set[`${CANNON_TARGET_LINK}.${field}`]), [{ $bool: true }, { $bool: true }]);
  assert.deepEqual(set[`${CANNON_TARGET_LINK}.ParabolaHeight`], { $f32: 5 });
  assert.deepEqual(
    ["X", "Y", "Z"].map((axis) => set[`${CANNON_LANDING_LINK}.Rotate.${axis}`]),
    [{ $f32: 0 }, { $f32: 90 }, { $f32: 0 }],
    "DK lands facing the way of the shot (+X)",
  );
  // A barrel without a base that shoots straight has the direct shot of the game, also when it shoots far.
  const shot = { ...barrelOf(barrel), landing: [400, 67.68, 0] as const, arcHeight: 12, straight: true, alone: true as const };
  const alone = operationsOf(modPatch(withBarrel(document, barrel.id, shot), () => undefined, VERSIONS).text);
  const aloneSet = objectAt(alone.find((operation) => operation["objectId"] === LONE_BARREL.objectId)?.["set"]);
  assert.deepEqual([aloneSet["ParabolaHeight"], aloneSet["IsDirect"], aloneSet["IsKeepPose"]], [{ $f32: 5 }, { $bool: true }, undefined]);
  assert.deepEqual(set[`${CANNON_TARGET_LINK}.IsFast`], { $bool: false });
  assert.deepEqual(set[`${CANNON_TARGET_LINK}.IsUseCameraShoot`], { $bool: false });
  const ground = made.find((operation) => operation["idSeed"] === `${barrel.id}/barrel/keep-ground`);
  assert.deepEqual(ground?.["moveTo"], { X: 100, Y: 9.65, Z: 0 });
  const preloaded = preloadEntriesOf(made);
  for (const line of CANNON_PRELOAD) {
    assert.ok(preloaded.includes(line));
  }
});

test("a Barrel alone is a copy of the game's barrel without a base, its back to its landing, slowing DK at the top (IsFukan) only when asked", () => {
  const { document, barrel } = withOneBarrel([100, 20, 0], [140, 30, 0]);
  const alone = withBarrelChanged(document, barrel.id, { alone: true, arcHeight: 12 });
  const shot = barrelOf(elementWithId(alone, barrel.id));
  assert.deepEqual([shot.alone, shot.arcHeight], [true, 12]);
  assert.equal("alone" in withAlone(shot, false), false, "with its base again");
  assert.throws(() => withBarrelChanged(document, barrel.id, { alone: "yes" }), /alone/);
  const read = elementWithId(readModDocument(asSaved(alone), "test"), barrel.id);
  assert.deepEqual(read.barrel, shot);
  const made = operationsOf(modPatch(alone, () => undefined, VERSIONS).text);
  assert.ok(
    !made.some((operation) => operation["objectId"] === LAGOON_CANNON.objectId || operation["objectId"] === LAGOON_CANNON.keepGround),
    "no cannon, no ground of its base",
  );
  const copy = made.find((operation) => operation["objectId"] === LONE_BARREL.objectId);
  assert.ok(copy !== undefined);
  assert.deepEqual([copy["fromMap"], copy["toMap"], copy["idSeed"]], [LONE_BARREL.map, "RaceLevelStage", `${barrel.id}/barrel-alone/barrel`]);
  assert.deepEqual(copy["moveTo"], { X: 100, Y: 20, Z: 0 });
  assert.deepEqual(copy["linkedOffsets"], { [LONE_BARREL.landingLink]: { X: 40, Y: 10, Z: 0 } });
  const set = objectAt(copy["set"]);
  assert.deepEqual([set["Rotate.Y"], set["IsFukan"], set["ParabolaHeight"], set["IsDirect"]], [
    { $f32: 270 },
    { $bool: false },
    { $f32: 12 },
    { $bool: false },
  ]);
  // DK lands looking where the shot goes (+X), as in the game. The model has a turn of its own, which would make him
  // look to the left.
  assert.deepEqual(["X", "Y", "Z"].map((axis) => set[`${LONE_BARREL.landingLink}.Rotate.${axis}`]), [{ $f32: 0 }, { $f32: 90 }, { $f32: 0 }]);
  const lines = preloadEntriesOf(made);
  assert.ok(LONE_BARREL_PRELOAD.every((line) => lines.includes(line)));
  const up = withBarrelPartMoved(alone, barrel.id, "landing", [100, 60, 0]);
  const upSet = objectAt(operationsOf(modPatch(up, () => undefined, VERSIONS).text).find((operation) =>
    operation["objectId"] === LONE_BARREL.objectId)?.["set"]);
  assert.deepEqual(upSet["IsFukan"], { $bool: false });
  // "Slow in the air" is saved and exported, also for a barrel on its base. It can be taken off again.
  const slow = withBarrelChanged(up, barrel.id, { slow: true });
  const slowShot = barrelOf(elementWithId(readModDocument(asSaved(slow), "test"), barrel.id));
  assert.deepEqual([slowShot.slow, slowShot.alone], [true, true]);
  const fukan = (of: ModDocument, objectId: string, field: string): JsonValue | undefined =>
    jsonAt(operationsOf(modPatch(of, () => undefined, VERSIONS).text).find((operation) =>
      operation["objectId"] === objectId)?.["set"], field);
  assert.deepEqual(fukan(slow, LONE_BARREL.objectId, "IsFukan"), { $bool: true });
  assert.deepEqual(fukan(withBarrelChanged(slow, barrel.id, { alone: false }), LAGOON_CANNON.objectId, `${CANNON_TARGET_LINK}.IsFukan`), { $bool: true });
  assert.deepEqual(fukan(withBarrelChanged(slow, barrel.id, { slow: false }), LONE_BARREL.objectId, "IsFukan"), { $bool: false });
  assert.throws(() => withBarrelChanged(up, barrel.id, { slow: "yes" }), /slow/);
});

test("a sublayer's Barrel is exported relative to its arrival, and two Barrels make two cannons of their own", () => {
  const sublayer = withModInfo(newSublayer(), INFO);
  const arrival = asSublayer(sublayer).arrival.position;
  let document = withPlacement(withPlacement(sublayer, newBarrel([arrival[0] + 10, arrival[1], arrival[2]])), newBarrel(
    [arrival[0] - 10, arrival[1], arrival[2]],
  ));
  const barrels = document.placements.filter(isBarrel);
  assert.equal(barrels.length, 2);
  document = withBarrelPartMoved(document, present(barrels[0]).id, "landing", [arrival[0] + 10, arrival[1] + 90, arrival[2] + 60]);
  const made = operationsOf(modPatch(document, () => undefined, VERSIONS).text);
  const first = made.find((operation) => operation["idSeed"] === `${present(barrels[0]).id}/barrel/switch`);
  const second = made.find((operation) => operation["idSeed"] === `${present(barrels[1]).id}/barrel/switch`);
  assert.ok(first !== undefined && second !== undefined);
  assert.deepEqual(first["moveTo"], { X: 10, Y: 0, Z: 0 });
  assert.equal(first["toMap"], undefined, "a sublayer's copies go to the sublayer");
  assert.deepEqual(first["linkedOffsets"], { [CANNON_LANDING_LINK]: { X: 0, Y: 90, Z: 60 } });
  assert.notDeepEqual(first["linkIdSeeds"], second["linkIdSeeds"], "each its own target, landing and switch");
});

test("a chain is exported as the game writes its own: the next barrel in the link of the one before, which has no landing", () => {
  const { document, ids: [a = "", b = "", c = ""] } = withBarrels(3);
  const chain = withBarrelChanged(shootingInto(shootingInto(document, a, b), b, c), b, { shootsByItself: true });
  const made = operationsOf(modPatch(chain, () => undefined, VERSIONS).text).filter((operation) => operation["objectId"] === LONE_BARREL.objectId);
  assert.deepEqual(made.map((operation) => operation["idSeed"]), [c, b, a].map((id) => `${id}/barrel-alone/barrel`));
  const [last, middle, first] = [objectAt(made[0]), objectAt(made[1]), objectAt(made[2])];
  const link = (operation: JsonObject) => jsonAt(operation["set"], "Links.CannonBarrelTarget_NextBarrel");
  assert.deepEqual([last["takes"], middle["takes"], first["takes"]], [undefined, [`${c}/barrel-alone/barrel`], [`${b}/barrel-alone/barrel`]]);
  assert.equal(link(last), undefined);
  assert.equal(jsonAt(link(first), 0, "$node"), `${b}/barrel-alone/barrel`);
  assert.deepEqual([first["remove"], first["linkedOffsets"], first["linkIdSeeds"]], [["Links.PlayerTargetPos"], undefined, undefined]);
  assert.deepEqual(
    [last, middle, first].map((operation) => jsonAt(operation["set"], "IsShootNoWait")),
    [undefined, { $bool: true }, undefined],
  );
  // From a barrel on its base, the link is the same. It leans at the next barrel. Straight under it, it stands
  // upright.
  const fromBase = (next: Vector3): JsonObject => {
    const moved = withPlacementTransformed(withBarrelChanged(chain, a, { alone: false }), b, { position: next });
    return present(operationsOf(modPatch(withTidiedPlacements(moved), () => undefined, VERSIONS).text).find((operation) =>
      operation["objectId"] === LAGOON_CANNON.objectId));
  };
  const poseOf = (operation: JsonObject) =>
    ["Rotate.X", "Rotate.Y", "IsKeepPose", "IsDirect", "ParabolaHeight"].map((field) =>
      jsonAt(operation["set"], `${CANNON_TARGET_LINK}.${field}`));
  const leaning = fromBase([30, 47.68, 0]);
  assert.deepEqual([leaning["takes"], leaning["linkedOffsets"]], [[`${b}/barrel-alone/barrel`], undefined]);
  assert.equal(
    jsonAt(leaning["set"], `${CANNON_TARGET_LINK}.Links.CannonBarrelTarget_NextBarrel`, 0, "$node"),
    `${b}/barrel-alone/barrel`,
  );
  assert.deepEqual(poseOf(leaning), [{ $f32: 45 }, { $f32: 90 }, { $bool: true }, { $bool: true }, { $f32: 5 }]);
  const under = fromBase([0, 40, 0]);
  assert.deepEqual(under["takes"], [`${b}/barrel-alone/barrel`]);
  assert.deepEqual(poseOf(under), [undefined, undefined, undefined, { $bool: false }, { $f32: 5 }]);
  // The next barrel is now too low to be aimed at. DK is shot over it, and the link is not there.
  const low = fromBase([20, 10, 0]);
  assert.deepEqual([low["takes"], low["linkedOffsets"]], [undefined, { [CANNON_LANDING_LINK]: { X: 20, Y: 27.68, Z: 0 } }]);
  // The next barrel is now on a base. DK lands on it, as at any place.
  const onBase = withBarrelChanged(chain, c, { alone: false });
  const toBase = present(operationsOf(modPatch(onBase, () => undefined, VERSIONS).text).find((operation) =>
    operation["idSeed"] === `${b}/barrel-alone/barrel`));
  assert.deepEqual([link(toBase), toBase["takes"], toBase["linkedOffsets"]], [undefined, undefined, { [LONE_BARREL.landingLink]: { X: 20, Y: 0, Z: 0 } }]);
});

test("a next barrel visible from the start is held by none: those that shoot into it aim at its exact place", () => {
  const { document, ids: [a = "", b = "", c = ""] } = withBarrels(3);
  const chain = shootingInto(shootingInto(document, a, b), c, b);
  const visible = withBarrelChanged(chain, a, { nextVisible: true });
  assert.deepEqual([shotOfBarrel(visible, b).visible, shotOfBarrel(visible, a).visible, shotOfBarrel(visible, a).to], [
    true,
    undefined,
    { kind: "barrel", id: b },
  ]);
  const viewOf = (from: ModDocument, id: string): BarrelView => present(present(modView(from).elements.find((element) => element.id === id)).barrel);
  // The choice belongs to the next barrel, so the two barrels that shoot into it have the same one.
  assert.deepEqual(
    [viewOf(chain, a), viewOf(visible, a), viewOf(visible, c), viewOf(visible, b)].map((view) => view.nextVisible),
    [false, true, true, undefined],
  );
  const madeOf = (from: ModDocument, id: string): JsonObject =>
    present(operationsOf(modPatch(from, () => undefined, VERSIONS).text).find((operation) => operation["idSeed"] === `${id}/barrel-alone/barrel`));
  const { landing } = shotOfBarrel(visible, a);
  const from = elementWithId(visible, a).position;
  for (const id of [a, c]) {
    assert.deepEqual([madeOf(visible, id)["takes"], madeOf(visible, id)["remove"]], [undefined, undefined]);
    assert.deepEqual(madeOf(chain, id)["takes"], [`${b}/barrel-alone/barrel`]);
  }
  assert.deepEqual(madeOf(visible, a)["linkedOffsets"], {
    [LONE_BARREL.landingLink]: { X: landing[0] - from[0], Y: landing[1] - from[1], Z: landing[2] - from[2] },
  });
  assert.deepEqual(landing, elementWithId(visible, b).position);
  // The choice stays in the session, and when the barrel changes in another way. It can also be taken back.
  const opened = readModDocument(asSaved(withBarrelChanged(visible, b, { shootsByItself: true, slow: true })), "test");
  assert.equal(shotOfBarrel(opened, b).visible, true);
  assert.deepEqual(withBarrelChanged(visible, a, { nextVisible: false }), chain);
  assert.throws(() => withBarrelChanged(visible, b, { nextVisible: true }), /shoots into another/);
  assert.throws(() => withBarrelChanged(visible, a, { nextVisible: "yes" }), /true or false/);
});
