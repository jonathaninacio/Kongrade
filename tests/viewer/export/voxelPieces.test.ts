/** The copies of voxel pieces in the patch: their palette, their cells and the rains painted on them. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { SUBLAYER_MAP } from "../../../core/bnzon/patchTypes.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { ANY_MATERIAL } from "../../../core/voxel/rain/rainfallAreas.ts";
import { customRainOf, DEFAULT_CUSTOM_RAIN, newCustomRain, withCustomRain } from "../../../editor/viewer/blocks/customRain.ts";
import type { CapturedElement, CatalogueAsset } from "../../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { withPlacementMaterialChoice } from "../../../editor/viewer/document/placementSettings.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { asSaved } from "../../support/asSaved.ts";
import { asset, ASSETS, bareSublayer, elementAt, INFO, VERSIONS } from "../../support/exportedMods.ts";
import { operationsOf, patchWith } from "../../support/jsonQuery.ts";
import { asSublayer } from "../../support/modElements.ts";
import { present } from "../../support/present.ts";

function rain(id: string, position: Vector3, scale: Vector3): CapturedElement {
  return {
    ...elementAt(id, position),
    list: "VoxelObjList",
    className: "VoxelObjectProcedureRainfall2",
    fields: {
      ModelName: "AreaCubeCenter",
      MaterialType: "Grass",
      MaterialTypeSlotId: { $i32: 0 },
      TargetMaterialType: "Rock",
      TargetMaterialTypeSlotId: { $i32: 0 },
      CheckInterval: { $f32: 1 },
      CheckIntervalRandomRange: { $f32: 1 },
      ShapeWidth: { $f32: 6 },
      ShapeWidthRandomRange: { $f32: 1 },
      ShapeHeight: { $f32: 2.5 },
      ShapeHeightRandomRange: { $f32: 1 },
      VoxelEditMode: { $i32: 3 },
    },
    scale,
  };
}

test("a voxel piece is a derived piece: its cell size, materials and Priority, the mod's rains painted on it (not copied)", () => {
  const island = { ...elementAt("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([
    ["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])],
    ["grass", asset("grass", rain("grass", [0, 10, 0], [12, 2, 12]))],
  ]);
  const empty = asSublayer(withModInfo(bareSublayer(), INFO));
  const [ax, ay, az] = empty.arrival.position;
  let mod: ModDocument = withPlacement(empty, {
    assetKey: "island",
    label: "Island",
    position: [ax + 10, ay - 20, az],
    rotation: [0, 30, 0],
    scale: [2, 1, 2],
    cellSize: 0.8,
    materials: { Rock_Type_00: "Grass_Type_01" },
    priority: 2,
  });
  mod = withPlacement(mod, {
    assetKey: "grass",
    label: "Grass",
    position: [ax + 10, ay - 15, az],
    rotation: [0, 0, 0],
    scale: [12, 2, 12],
    digDepths: { grass: 0.7 },
  });
  const made = modPatch(mod, (placement) => assets.get(placement.assetKey), VERSIONS);
  const patch = parseBnzon(made.text);
  assert.deepEqual(
    patch.operations.map((operation) => operation.operation),
    ["addVoxelPiece", "addPreloadEntries"],
    "the rain is painted on the piece, not copied",
  );
  const piece = patch.operations[0];
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "derived");
  assert.equal(piece.map, SUBLAYER_MAP);
  assert.deepEqual(piece.position, [10, -20, 0]);
  assert.equal(piece.source.piece, "RaceLevelParts04");
  assert.deepEqual([piece.source.rotation, piece.source.scale, piece.source.cellSize], [[0, 30, 0], [2, 1, 2], 0.8]);
  assert.equal(piece.partsType, "MapObjDefault80cm", "the game's piece type drawn on its cell size");
  assert.deepEqual(piece.source.materials, { Rock_Type_00: "Grass_Type_01" });
  assert.deepEqual(piece.set.map(({ field }) => field.join(".")), ["Priority"]);
  const painted = piece.source.rainfalls[0];
  assert.ok(painted !== undefined);
  assert.deepEqual([painted.material, painted.target, painted.center, painted.digDepth], ["Grass_Type_00", "Rock_Type_00", [10, -15, 0], 0.7]);
  const grass = mod.placements[1];
  assert.equal(painted.seed, `${grass?.id}/grass`, "the seed Create's Bake paints with");
  assert.match(piece.name, /^Kg[0-9a-z]+_p1$/);
  assert.deepEqual(made.pending, []);
});

test("a custom rain is painted on the pieces with its own settings, the rains in the order of their priority; read back", () => {
  const island = { ...elementAt("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([
    ["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])],
    ["grass", asset("grass", rain("grass", [0, 10, 0], [12, 2, 12]))],
  ]);
  const empty = asSublayer(withModInfo(bareSublayer(), INFO));
  const [ax, ay, az] = empty.arrival.position;
  let mod: ModDocument = withPlacement(empty, { assetKey: "island", label: "Island", position: [ax, ay - 20, az], rotation: [0, 0, 0], scale: [1, 1, 1] });
  // The petals fall on the snow (priority 2), the snow comes before them (priority 1), and the copy of a rain of the
  // game is the first (0).
  mod = withPlacement(mod, newCustomRain([ax, ay - 20, az]));
  mod = withPlacement(mod, newCustomRain([ax, ay - 20, az]));
  mod = withPlacement(mod, { assetKey: "grass", label: "Grass", position: [ax, ay - 15, az], rotation: [0, 0, 0], scale: [12, 2, 12] });
  const [, petals, snow] = mod.placements;
  mod = withCustomRain(mod, present(petals).id, {
    ...DEFAULT_CUSTOM_RAIN,
    material: "FreshSnow_Type_00",
    target: "Snow_Type_00",
    priority: 2,
    model: "AreaCylinderBase",
    slopeLimit: 60,
  });
  mod = withCustomRain(mod, present(snow).id, { ...DEFAULT_CUSTOM_RAIN, priority: 1, seed: 7 });
  // It is saved, then read again from the session.
  mod = readModDocument(asSaved(mod), "mod");
  assert.equal(customRainOf(present(mod.placements[1])).material, "FreshSnow_Type_00");
  const patch = parseBnzon(modPatch(mod, (placement) => assets.get(placement.assetKey), VERSIONS).text);
  assert.deepEqual(patch.operations.map((operation) => operation.operation), ["addVoxelPiece", "addPreloadEntries"], "the custom rains are not copied");
  const piece = patch.operations[0];
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "derived");
  const rains = piece.source.rainfalls;
  assert.deepEqual(rains.map((painted) => painted.material), ["Grass_Type_00", "Snow_Type_00", "FreshSnow_Type_00"]);
  const [, snowRain, petalRain] = rains;
  assert.deepEqual([snowRain?.target, snowRain?.onTop, snowRain?.slopeLimit, snowRain?.seed, snowRain?.model], [
    ANY_MATERIAL,
    true,
    undefined,
    `${present(snow).id}/custom/7`,
    "AreaCubeCenter",
  ]);
  assert.deepEqual([petalRain?.target, petalRain?.slopeLimit, petalRain?.model], ["Snow_Type_00", 60, "AreaCylinderBase"]);
  assert.deepEqual([snowRain?.shapeWidth, snowRain?.shapeHeight, snowRain?.interval], [3, 2.5, 1]);
  // A rain that digs goes into the ground, and is not laid on it.
  const dug = withCustomRain(mod, present(snow).id, { ...DEFAULT_CUSTOM_RAIN, behaviour: "dig", digDepth: 1.5 });
  const dugPiece = parseBnzon(modPatch(dug, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations[0];
  assert.ok(dugPiece?.operation === "addVoxelPiece" && dugPiece.source.kind === "derived");
  const dugRain = dugPiece.source.rainfalls.find((painted) => painted.material === "Snow_Type_00");
  assert.deepEqual([dugRain?.digDepth, dugRain?.onTop], [1.5, undefined]);
});

test("a voxel piece takes the palette chosen for it, else the one of the map it was captured in (none known: none)", () => {
  const island = { ...elementAt("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])]]);
  const empty = withModInfo(bareSublayer(), INFO);
  const place: Omit<ModPlacement, "id" | "pinned"> = {
    assetKey: "island",
    label: "Island",
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  };
  const own = withPlacement(empty, place);
  const chosen = withPlacementMaterialChoice(own, own.placements[0]?.id ?? "", "Rock_Type_00", "Rock_Type_02", "MeltLevel00");
  const paletteOf = (patchText: string) => {
    const piece = parseBnzon(patchText).operations[0];
    assert.ok(piece?.operation === "addVoxelPiece");
    return piece.palette;
  };
  const assetOf = (placement: { assetKey: string }): CatalogueAsset | undefined => assets.get(placement.assetKey);
  assert.equal(paletteOf(modPatch(own, assetOf, VERSIONS).text), undefined);
  assert.equal(paletteOf(modPatch(own, assetOf, VERSIONS, () => "RaceLevel00").text), "RaceLevel00");
  assert.equal(paletteOf(modPatch(chosen, assetOf, VERSIONS, () => "RaceLevel00").text), "MeltLevel00");
  assert.equal(chosen.placements[0]?.materials?.["Rock_Type_00"], "Rock_Type_02");
  const back = withPlacementMaterialChoice(chosen, chosen.placements[0]?.id ?? "", "Rock_Type_00", "Rock_Type_00", null);
  assert.equal(back.placements[0]?.palette, undefined, "the map's own palette chosen again: no palette kept");
});

test("a water piece copied whole (a floating ball) keeps the palette of its map; another copy names none; read back", () => {
  const ball: CapturedElement = { ...elementAt("ball", [0, 10, 0]), className: "WaterVoxelFixMapParts", unitName: "LakeLevelWaterParts00" };
  const balls = new Map<string, CatalogueAsset>([["ball", { ...asset("ball", ball), stage: "LakeLevelStage", scenario: 1 }], ...ASSETS]);
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, { assetKey: "ball", label: "Ball", position: [0, 10, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const made = modPatch(
    mod,
    (placement) => balls.get(placement.assetKey),
    VERSIONS,
    (copied) => (copied.stage === "LakeLevelStage" ? "LakeLevel00" : "RaceLevel00"),
  );
  const copies = operationsOf(made.text).filter((operation) => operation["operation"] === "copyObject");
  assert.deepEqual(copies.map((operation) => [operation["objectId"], operation["palette"]]), [["ball", "LakeLevel00"], ["rock", undefined]]);
  const read = parseBnzon(made.text).operations.find((operation) => operation.operation === "copyObject" && operation.objectId === "ball");
  assert.ok(read?.operation === "copyObject" && read.palette === "LakeLevel00");
  const ballAt = operationsOf(made.text).findIndex((operation) => operation["objectId"] === "ball");
  const bad = patchWith(made.text, ["operations", ballAt, "palette"], "../Lake");
  assert.throws(() => parseBnzon(bad), /palette must be the name of a game palette/);
});
