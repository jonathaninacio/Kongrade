/** The jobs of the terrain preview of Create: one for each copied piece, with the rains that paint it. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { JsonValue } from "../../core/formats/json.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import type { RainfallPaint } from "../../core/voxel/rain/rainfallAreas.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";
import { buildSolidPiece } from "../../core/voxel/solids/buildSolidPiece.ts";
import { type PreviewAsset, type PreviewJob, previewJobs } from "../../editor/viewer/bake/previewJobs.ts";
import { solidOfPreview } from "../../editor/viewer/bake/previewMeshes.ts";
import { readPreviewJobs } from "../../editor/viewer/bake/readPreviewJobs.ts";
import { DEFAULT_PIECE_CELL_SIZE } from "../../editor/viewer/blocks/pieceCells.ts";
import { newVoxelSolid, voxelSolidOf } from "../../editor/viewer/blocks/voxelSolid.ts";
import type { CapturedElement } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withPlacementCellSize, withPlacementDigDepth, withPlacementMaterialChoice } from "../../editor/viewer/document/placementSettings.ts";
import { buildShapedPieceMesh } from "../../editor/viewer/gameModels/shapedPieceMesh.ts";
import { orderedModRains } from "../../editor/viewer/rain/rainOrder.ts";
import { asSaved } from "../support/asSaved.ts";
import { withJsonAt } from "../support/jsonQuery.ts";
import { present } from "../support/present.ts";

/** A rain, as the catalogue keeps it. It has a part of the fields of the rains of the Rhinodrome. */
function rainElement(id: string, model: string, material: [string, number], target: [string, number], scale: Vector3): CapturedElement {
  return {
    id,
    list: "VoxelObjList",
    className: "VoxelObjectProcedureRainfall2",
    unitName: `VoxelProcedureRainfall2_${model}`,
    label: "VoxelObjectProcedureRainfall2",
    position: [10, 20, 30],
    rotation: [0, 0, 0],
    scale,
    modelName: null,
    links: [],
    fields: {
      ModelName: model,
      MaterialType: material[0],
      MaterialTypeSlotId: { $i32: material[1] },
      TargetMaterialType: target[0],
      TargetMaterialTypeSlotId: { $i32: target[1] },
      CheckInterval: { $f32: 1 },
      CheckIntervalRandomRange: { $f32: 3 },
      ShapeWidth: { $f32: 2 },
      ShapeWidthRandomRange: { $f32: 2 },
      ShapeHeight: { $f32: 2 },
      ShapeHeightRandomRange: { $f32: 0 },
      VoxelEditMode: { $i32: 3 },
    },
  };
}

const island: CapturedElement = {
  id: "island",
  list: "VoxelObjList",
  className: "VoxelFixMapParts",
  unitName: "RaceLevelParts04",
  label: "VoxelFixMapParts",
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  modelName: null,
  links: [],
  fields: {},
};
const grass = rainElement("grass", "AreaCubeCenter", ["Grass", 0], ["Rock", 0], [12, 2, 12]);
// A group of two rains. The first puts soil on the grass. The second puts bare soil on this soil, and digs.
const soil = rainElement("soil", "AreaCylinderBase", ["Soil", 2], ["Grass", 0], [0.75, 3, 2]);
const bare = rainElement("bare", "AreaCylinderBase", ["Soil", 0], ["Soil", 2], [0.5, 3.25, 1.5]);

const assets: Readonly<Record<string, PreviewAsset>> = {
  island: { element: island, parts: [], piece: "RaceLevelParts04" },
  grass: { element: grass, parts: [], piece: null },
  soil: { element: soil, parts: [bare], piece: null },
};

function placed(assetKey: string, position: Vector3, scale: Vector3): Omit<ModPlacement, "id" | "pinned"> {
  return { assetKey, label: assetKey, position, rotation: [0, 0, 0], scale };
}

function documentWithAll() {
  let document: ModDocument = newGameLayer("RaceLevelStage", 3, null);
  // The soil is the first in the session, but the order of the painting does not come from the session.
  document = withPlacement(document, placed("soil", [5, 18, 5], [1.5, 3, 4]));
  document = withPlacement(document, placed("island", [0, 0, 0], [0.7, 0.37, 0.7]));
  document = withPlacement(document, placed("grass", [0, 25, 0], [12, 2, 12]));
  return document;
}

describe("Create's terrain preview", () => {
  it("makes one job per copied piece, with every rain read from its element, in painting order", () => {
    const document = withPlacementCellSize(withPlacementDigDepth(documentWithAll(), "p1", "bare", 0.7), "p2", 0.75);
    const jobs = previewJobs(document.placements, (placement) => assets[placement.assetKey]);
    assert.equal(jobs.length, 1);
    const [job] = jobs;
    assert.equal(job?.piece, "RaceLevelParts04");
    assert.equal(job?.cellSize, 0.75);
    assert.deepEqual(job?.placement.scale, [0.7, 0.37, 0.7]);
    // Rock, then grass, then soil 2, then soil 0, whatever the order in the session is.
    assert.deepEqual(
      job?.rainfalls.map((rain) => `${rain.target}>${rain.material}`),
      ["Rock_Type_00>Grass_Type_00", "Grass_Type_00>Soil_Type_02", "Soil_Type_02>Soil_Type_00"],
    );
    const [first, second, third] = job?.rainfalls ?? [];
    assert.equal(first?.seed, "p3/grass");
    assert.equal(second?.seed, "p1/soil");
    assert.equal(second?.digDepth, undefined);
    assert.equal(third?.digDepth, 0.7);
    // The second rain of the group is stretched as the copy stretches the first one, and is at the same place.
    assert.deepEqual(third?.center, [5, 18, 5]);
    assert.ok(Math.abs((third?.scale[0] ?? 0) - (1.5 * 0.5) / 0.75) < 1e-9);
    assert.ok(Math.abs((third?.scale[2] ?? 0) - (4 * 1.5) / 2) < 1e-9);
    assert.equal(first?.interval, 1);
    assert.equal(first?.shapeWidth, 2);
  });

  it("leaves out what is not a rain the painter knows, and a piece without its geometry", () => {
    const other = { ...grass, id: "add", fields: { ...grass.fields, VoxelEditMode: { $i32: 0 } } };
    const jobs = previewJobs(documentWithAll().placements, (placement) =>
      placement.assetKey === "grass" ? { element: other, parts: [], piece: null } : assets[placement.assetKey],
    );
    assert.equal(jobs[0]?.rainfalls.length, 2);
    assert.deepEqual(previewJobs(documentWithAll().placements, () => undefined), []);
  });

  it("keeps the session's order between rains that do not depend on each other, and in a loop", () => {
    const rain = (material: string, target: string): RainfallPaint => ({
      model: "AreaCubeCenter",
      center: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      material,
      target,
      shapeWidth: 1,
      shapeHeight: 1,
      shapeWidthRandomRange: 0,
      shapeHeightRandomRange: 0,
      interval: 1,
      intervalRandomRange: 0,
      seed: `${target}>${material}`,
    });
    const inOrder = (rains: readonly RainfallPaint[]): RainfallPaint[] => orderedModRains(rains.map((each) => ({ rain: each, priority: 0 })));
    const a = rain("Grass_Type_00", "Rock_Type_00");
    const b = rain("Sand_Type_00", "Rock_Type_01");
    assert.deepEqual(inOrder([b, a]), [b, a]);
    const loopA = rain("Soil_Type_00", "Grass_Type_00");
    const loopB = rain("Grass_Type_00", "Soil_Type_00");
    assert.equal(inOrder([loopA, loopB]).length, 2);
  });

  it("checks the jobs the window sends: valid ones pass unchanged, others are refused", () => {
    const document = withPlacementDigDepth(documentWithAll(), "p1", "bare", 0.7);
    const jobs = previewJobs(document.placements, (placement) => assets[placement.assetKey]);
    assert.deepEqual(readPreviewJobs(asSaved(jobs)), jobs);
    const [first, ...others] = jobs;
    const broken = (change: Partial<PreviewJob>): JsonValue => asSaved([{ ...first, ...change }, ...others]);
    assert.throws(() => readPreviewJobs(broken({ piece: "../secret" })), /not a valid name/);
    assert.throws(() => readPreviewJobs(broken({ cellSize: 0.01 })), /cellSize/);
    assert.throws(() => readPreviewJobs(broken({ rainfalls: present(first).rainfalls.map((rainfall) => ({ ...rainfall, interval: 0.001 })) })), /interval/);
    assert.throws(() => readPreviewJobs("nope"), /list/);
  });

  it("gives a copied piece 1.2 m cells when none is chosen, and its materials", () => {
    const document = withPlacementMaterialChoice(documentWithAll(), "p2", "Rock_Type_00", "Grass_Type_01", null);
    const [job] = previewJobs(document.placements, (placement) => assets[placement.assetKey]);
    assert.equal(DEFAULT_PIECE_CELL_SIZE, 1.2);
    assert.equal(job?.cellSize, 1.2);
    assert.deepEqual(job?.materials, { Rock_Type_00: "Grass_Type_01" });
    assert.deepEqual(readPreviewJobs(asSaved([job]))[0]?.materials, { Rock_Type_00: "Grass_Type_01" });
    const wrong = withJsonAt(asSaved([job]), [0, "materials"], { Rock_Type_00: "../x" });
    assert.throws(() => readPreviewJobs(wrong), /materials/);
  });

  it("meshes a piece made in memory as a game piece: each material, inside its box", () => {
    const piece = buildShapedPiece(
      [
        { shape: "box", minimum: [0, 0, 0], maximum: [4, 2, 4], material: "Rock_Type_00" },
        { shape: "box", minimum: [0, 2, 0], maximum: [4, 3, 4], material: "Grass_Type_00" },
      ],
      0.5,
    );
    const mesh = buildShapedPieceMesh("Test", piece);
    assert.equal(mesh.problem, null);
    assert.deepEqual(mesh.materials.map((material) => material.name).sort(), ["Grass_Type_00", "Rock_Type_00"]);
    for (const material of mesh.materials) {
      assert.ok(material.indices.length > 0);
      for (let index = 0; index < material.positions.length; index += 3) {
        assert.ok(present(material.positions[index]) > -0.6 && present(material.positions[index]) < 4.6);
        assert.ok(present(material.positions[index + 1]) > -0.6 && present(material.positions[index + 1]) < 3.6);
      }
    }
  });
});

describe("Write blocks in the bake", () => {
  it("each Write block is a job of its solids, cut by the Erase and Dig blocks over it, checked by the main process", () => {
    let document: ModDocument = newGameLayer("LakeLevelStage", 1, null);
    document = withPlacement(document, newVoxelSolid([100, 0, 0], { form: "cube", effect: "write" }));
    document = withPlacement(document, newVoxelSolid([102, 2, 0], { form: "sphere", effect: "erase" }));
    // A block that is far away cuts nothing.
    document = withPlacement(document, newVoxelSolid([500, 0, 0], { form: "cylinder", effect: "dig" }));
    const jobs = previewJobs(document.placements, () => undefined);
    assert.equal(jobs.length, 1);
    const job = present(jobs[0]);
    // The origin of the piece is at the lowest corner of the block, 1 cm under it. So all of the piece, which is 6
    // m wide, has positive places.
    const near = (actual: readonly number[], expected: readonly number[]): boolean => actual.every((value, axis) =>
      Math.abs(value - (expected[axis] ?? 0)) < 1e-9);
    assert.ok(near(job.placement.position, [96.99, -3.01, -3.01]), String(job.placement.position));
    assert.deepEqual(job.solids?.map((solid) => [solid.form, solid.effect]), [["cube", "write"], ["sphere", "erase"]]);
    assert.ok(near(present(present(job.solids)[0]).center, [3.01, 3.01, 3.01]));
    assert.ok(near(present(present(job.solids)[1]).center, [5.01, 5.01, 3.01]));
    assert.deepEqual(readPreviewJobs(asSaved(jobs)), jobs);
    // It is made as the patcher makes it, and it has ground.
    const piece = buildSolidPiece(present(job.solids), present(job.cellSize));
    assert.ok([...piece.cellsByMaterial.values()].length === 1);
    assert.throws(() => readPreviewJobs([withJsonAt(asSaved(job), ["solids"], [{ form: "pyramid" }])]));
  });
});

it("Bake keeps a block's relief, sides and rounding through the job sent to the main process (it was lost: a smooth block)", async () => {
  const block = { ...newVoxelSolid([0, 0, 0], { form: "cylinder", effect: "write" }), id: "b", pinned: false } as const;
  const relief = { noise: "worley", strength: 3, size: 5, seed: 7 } as const;
  const rough = { ...block, solid: { ...voxelSolidOf(block), sides: 6, rounding: 1, relief } };
  const [job] = readPreviewJobs(asSaved(previewJobs([rough], () => undefined)));
  const solid = job?.solids?.[0];
  assert.ok(solid !== undefined);
  assert.equal(solid.sides, 6);
  assert.equal(solid.rounding, 1);
  assert.deepEqual(solid.relief, relief);
  // The baked piece differs from the smooth block's.
  const [smoothJob] = readPreviewJobs(asSaved(previewJobs([block], () => undefined)));
  const cells = (one: typeof job) => buildSolidPiece((one?.solids ?? []).map(solidOfPreview), 1).cellsByMaterial.get("Rock_Type_00");
  assert.notDeepEqual(cells(job), cells(smoothJob));
});
