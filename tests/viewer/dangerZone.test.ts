/** The zones where DK dies or cannot die, and the world limit of a sublayer. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { sublayerDeathZone, sublayerWorldWall } from "../../core/bnzon/sublayerShared.ts";
import { float32Of, int32Of } from "../../core/formats/byml/bymlNumbers.ts";
import type { BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { withWorldLimitSet } from "../../editor/viewer/aiActions/changeSurroundings.ts";
import type { FloorBoxName } from "../../editor/viewer/blocks/blockKeys.ts";
import {
  DANGER_ZONE_SIZE_LIMITS,
  dangerZoneSeed,
  DEATH_ZONE_KEY,
  isDangerZone,
  isSurviveZone,
  SURVIVE_ZONE_KEY,
} from "../../editor/viewer/blocks/dangerZone.ts";
import { floorBoxOf } from "../../editor/viewer/blocks/sublayer/floorBoxes.ts";
import { withTunnelMoved } from "../../editor/viewer/blocks/sublayer/tunnels.ts";
import { withWorldLimitChanged, WORLD_LIMIT_GROUP, worldLimitOf } from "../../editor/viewer/blocks/sublayer/worldLimit.ts";
import { BUILT_IN_CARDS } from "../../editor/viewer/catalogue/blockCards.ts";
import { placedCard } from "../../editor/viewer/catalogue/placeCard.ts";
import { groupMembers, withGroupRenamed, withoutGroup } from "../../editor/viewer/document/groups.ts";
import type { ModDocument, ModPlacement, SublayerDocument } from "../../editor/viewer/document/modDocument.ts";
import { EMPTY_MOD_INFO, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { withPlacementTransformed } from "../../editor/viewer/document/movePlacements.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { withoutPlacements } from "../../editor/viewer/document/removePlacements.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { asSaved } from "../support/asSaved.ts";
import { present } from "../support/present.ts";

const INFO = { ...EMPTY_MOD_INFO, name: "Zones", author: "Kong", version: "1" };
const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const boxOf = (document: ModDocument, name: FloorBoxName): ModPlacement => {
  const box = document.placements.find((placement) => floorBoxOf(placement) === name);
  assert.ok(box !== undefined, name);
  return box;
};
const placedOf = (document: ModDocument, key: string, at: Vector3): ModDocument => {
  const card = BUILT_IN_CARDS.find((candidate) => candidate.key === key);
  assert.ok(card !== undefined, key);
  const placed = placedCard(document, card, card.name, at);
  assert.ok(typeof placed !== "string");
  return placed;
};
const metres = (box: ModPlacement): number[] => box.scale.map((side) => side * 10);

test("the two cards are Essentials: a zone takes the next free name, its bottom 1 m under the click", () => {
  let mod = placedOf(newSublayer(), DEATH_ZONE_KEY, [5, 20, 0]);
  mod = placedOf(mod, DEATH_ZONE_KEY, [5, 20, 0]);
  mod = placedOf(mod, SURVIVE_ZONE_KEY, [5, 20, 0]);
  const zones = mod.placements.filter(isDangerZone);
  assert.deepEqual(zones.map(({ label }) => label), ["Death zone 1", "Death zone 2", "Survive zone 1"]);
  assert.deepEqual([zones[0]?.position, zones[0]?.scale], [[5, 23, 0], [20, 8, 20]]);
  assert.deepEqual(zones.map(isSurviveZone), [false, false, true]);
  const [zone] = zones;
  const stretched = withPlacementTransformed(mod, present(zone).id, { scale: [0, 99999, -40] });
  assert.deepEqual(stretched.placements.find(({ id }) => id === present(zone).id)?.scale, [DANGER_ZONE_SIZE_LIMITS[0], DANGER_ZONE_SIZE_LIMITS[1], 40]);
});

test("exported, each is the game's DeathArea at its place, turn and size; a Survive zone kills nobody and comes first", () => {
  let mod: ModDocument = placedOf(newSublayer(), DEATH_ZONE_KEY, [0, 0, 0]);
  mod = placedOf(mod, SURVIVE_ZONE_KEY, [0, 0, 0]);
  const [death, survive] = mod.placements.filter(isDangerZone);
  mod = withPlacementTransformed(mod, present(death).id, { rotation: [0, 45, 0], scale: [100, 14, 60] });
  const { operations } = parseBnzon(modPatch(withModInfo(mod, INFO), () => undefined, VERSIONS).text);
  const written = [present(death), present(survive)].map((zone) => {
    const copy = operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === dangerZoneSeed(zone));
    assert.ok(copy?.operation === "copyObject", zone.label);
    assert.deepEqual([copy.fromMap, copy.objectId, copy.toList], ["RaceLevelStage", "bf6fee4e-0789-4304-9b28-6e1a3b9ad0b7", "AreaList"]);
    return new Map(copy.set.map(({ field, value }) => [field.join("."), value]));
  });
  const real = (value: BymlValue | undefined): number => Number(float32Of(value)?.toFixed(3));
  assert.deepEqual(["Scale.X", "Scale.Y", "Scale.Z", "Rotate.Y"].map((field) => real(present(written[0]).get(field))), [10, 1.4, 6, 45]);
  assert.ok(!present(written[0]).has("IsIgnoreArea") && !present(written[0]).has("Priority"));
  assert.equal(present(written[1]).get("IsIgnoreArea") !== undefined, true);
  assert.equal(int32Of(present(written[1]).get("Priority")), 1000);
});

test("a new sublayer's wall and death zone are where the patcher put them, in the group World limit, with the other boxes that hold it", () => {
  const mod = newSublayer();
  assert.deepEqual(
    groupMembers(mod, WORLD_LIMIT_GROUP).map((id) => mod.placements.find((placement) => placement.id === id)?.label),
    ["World mood", "Floor area", "Map border", "Invisible wall", "Death zone"],
  );
  const zone = sublayerDeathZone(mod.exit.position);
  assert.deepEqual([boxOf(mod, "deathZone").position, metres(boxOf(mod, "deathZone"))], [zone.center, zone.size]);
  const wall = sublayerWorldWall(mod.arrival.position, mod.exit.position);
  assert.deepEqual([boxOf(mod, "worldWall").position, metres(boxOf(mod, "worldWall"))], [wall.center, wall.size]);
  // These boxes are always there: they cannot be deleted, and the patch says them.
  const ids = (["worldWall", "deathZone"] as const).map((name) => boxOf(mod, name).id);
  assert.equal(withoutPlacements(mod, ids).placements.length, mod.placements.length);
  const { floorBoxes } = parseBnzon(modPatch(withModInfo(mod, INFO), () => undefined, VERSIONS).text);
  assert.deepEqual(floorBoxes?.deathZone?.scale, [250, 5, 250]);
  assert.deepEqual(floorBoxes?.worldWall?.scale, boxOf(mod, "worldWall").scale);
});

test("a sublayer saved before its world limit gets it when it is read: its wall beyond all it holds, its own groups kept", () => {
  const saved = (change: (document: SublayerDocument) => ModDocument): ModDocument => {
    const old = change(newSublayer());
    return readModDocument(
      asSaved({
        ...old,
        placements: old.placements.filter((placement) => !["worldWall", "deathZone"].includes(floorBoxOf(placement) ?? "")),
      }),
      "d",
    );
  };
  const rock: Omit<ModPlacement, "id" | "pinned"> = {
    assetKey: "Assets/Rock",
    label: "Rock",
    position: [4000, 700, -20],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  };
  // The group that it had by itself becomes the World limit.
  const mod = saved((document) => withPlacement(withGroupRenamed(document, WORLD_LIMIT_GROUP, "Group001"), rock));
  assert.equal(worldLimitOf(mod)?.group, WORLD_LIMIT_GROUP);
  assert.equal(worldLimitOf(mod)?.boxes.length, 5);
  const wall = boxOf(mod, "worldWall");
  assert.ok(wall.position[0] + wall.scale[0] * 5 >= 4300 && wall.position[1] + wall.scale[1] * 5 >= 1000);
  // A name given by the user stays. A group that also has other elements does not change.
  assert.equal(worldLimitOf(saved((document) => withGroupRenamed(document, WORLD_LIMIT_GROUP, "All of it")))?.group, "All of it");
  const mixed = saved((document) => {
    const more = withPlacement(document, rock);
    return {
      ...more,
      placements: more.placements.map((placement) =>
        (placement.label === "Rock" || placement.group !== undefined ? { ...placement, group: "Mixed" } : placement)),
    };
  });
  assert.deepEqual([worldLimitOf(mixed)?.group, worldLimitOf(mixed)?.boxes.length, groupMembers(mixed, "Mixed").length], [WORLD_LIMIT_GROUP, 2, 4]);
  // A second read changes nothing more.
  assert.deepEqual(readModDocument(asSaved(mod), "d"), mod);
});

test("the world limit sized or moved: its boxes follow, stretched as much, one alone stays free; the same for the AI", () => {
  const mod = newSublayer();
  const before = boxOf(mod, "worldWall");
  const long = withWorldLimitChanged(mod, { size: [5000, before.scale[1] * 10, 2500], center: [1000, before.position[1], 0] });
  assert.deepEqual(metres(boxOf(long, "worldWall")).map(Math.round), [5000, Math.round(before.scale[1] * 10), 2500]);
  assert.deepEqual(metres(boxOf(long, "deathZone")).map(Math.round), [5000, 50, 2500]);
  assert.equal(boxOf(long, "floorArea").scale[0], boxOf(mod, "floorArea").scale[0] * 2);
  assert.deepEqual([boxOf(long, "landing"), long.placements.length], [boxOf(mod, "landing"), mod.placements.length]);
  assert.equal(boxOf(long, "deathZone").position[0], 1000 + (boxOf(mod, "deathZone").position[0] - before.position[0]) * 2);
  // The world is made smaller than the mood, the floor area and the border of the map (300 m). These three still
  // cover all of it, and no more.
  const small = withWorldLimitChanged(mod, { size: [200, before.scale[1] * 10, 1000], center: [0, before.position[1], 0] });
  for (const box of present(worldLimitOf(small)).boxes.filter((one) => floorBoxOf(one) !== "deathZone" && floorBoxOf(one) !== "worldWall")) {
    assert.deepEqual([box.scale[0], box.scale[2], box.position[0]], [20, 30, 0], box.label);
  }
  assert.deepEqual(metres(boxOf(small, "deathZone")).map(Math.round), [200, 50, 1000]);
  const told = withWorldLimitSet(mod, { size: [5000, before.scale[1] * 10, 2500], center: [1000, before.position[1], 0] });
  assert.deepEqual(told.document, long);
  assert.throws(() => withWorldLimitSet(mod, { size: [5, 100, 100] }), /50 to 20000/);
  assert.throws(() => withWorldLimitSet(withoutGroup(mod, WORLD_LIMIT_GROUP), { size: [500, 100, 100] }), /in no group/);
});

test("the exit tunnel takes the death zone with it when it is moved; turned, or the arrival moved, the zone stays", () => {
  const mod = newSublayer();
  const [x, y, z] = mod.exit.position;
  const zone = boxOf(mod, "deathZone").position;
  assert.deepEqual(boxOf(withTunnelMoved(mod, "exit", { position: [x + 10, y - 300, z] }), "deathZone").position, [zone[0] + 10, zone[1] - 300, zone[2]]);
  assert.deepEqual(boxOf(withTunnelMoved(mod, "exit", { direction: 90 }), "deathZone").position, zone);
  assert.deepEqual(boxOf(withTunnelMoved(mod, "arrival", { position: [0, 500, 0] }), "deathZone").position, zone);
});
