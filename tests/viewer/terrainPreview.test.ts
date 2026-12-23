import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CapturedElement } from "../../editor/viewer/assetCatalogue.ts";
import {
  newGameLayer,
  readModDocument,
  withPlacement,
  withPlacementCellSize,
  withPlacementMaterial,
  withPlacementPriority,
  DEFAULT_PIECE_CELL_SIZE,
  withPlacementDigDepth,
  withPlacementWaitAnim,
  type ModDocument,
  type ModPlacement,
  newVoxelSolid,
} from "../../editor/viewer/modDocument.ts";
import { buildSolidPiece } from "../../core/voxel/solids.ts";
import { orderRains, previewJobs, readPreviewJobs, type PreviewAsset } from "../../editor/viewer/terrainPreview.ts";
import type { RainfallPaint } from "../../core/voxel/rainfallAreas.ts";
import { buildShapedPieceMesh } from "../../editor/viewer/pieceMesh.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";

/** A rain element as the catalogue keeps it (the fields of the rhinodrome's rains, cut down). */
function rainElement(id: string, model: string, material: [string, number], target: [string, number], scale: [number, number, number]): CapturedElement {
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
// A group: soil on the grass, then bare soil on that soil (the second one digs).
const soil = rainElement("soil", "AreaCylinderBase", ["Soil", 2], ["Grass", 0], [0.75, 3, 2]);
const bare = rainElement("bare", "AreaCylinderBase", ["Soil", 0], ["Soil", 2], [0.5, 3.25, 1.5]);

const assets: Readonly<Record<string, PreviewAsset>> = {
  island: { element: island, parts: [], piece: "RaceLevelParts04" },
  grass: { element: grass, parts: [], piece: null },
  soil: { element: soil, parts: [bare], piece: null },
};

function placed(assetKey: string, position: [number, number, number], scale: [number, number, number]): Omit<ModPlacement, "id" | "pinned"> {
  return { assetKey, label: assetKey, position, rotation: [0, 0, 0], scale };
}

function documentWithAll() {
  let document: ModDocument = newGameLayer("RaceLevelStage", 3, null);
  // The soil first: the order of painting must not follow the session's.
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
    // Rock → grass → soil 2 → soil 0, whatever the session's order.
    assert.deepEqual(
      job?.rainfalls.map((rain) => `${rain.target}>${rain.material}`),
      ["Rock_Type_00>Grass_Type_00", "Grass_Type_00>Soil_Type_02", "Soil_Type_02>Soil_Type_00"],
    );
    const [first, second, third] = job?.rainfalls ?? [];
    assert.equal(first?.seed, "p3/grass");
    assert.equal(second?.seed, "p1/soil");
    assert.equal(second?.digDepth, undefined);
    assert.equal(third?.digDepth, 0.7);
    // The group's second rain: stretched as the copy stretches the first one, at the same place.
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
    const a = rain("Grass_Type_00", "Rock_Type_00");
    const b = rain("Sand_Type_00", "Rock_Type_01");
    assert.deepEqual(orderRains([b, a]), [b, a]);
    const loopA = rain("Soil_Type_00", "Grass_Type_00");
    const loopB = rain("Grass_Type_00", "Soil_Type_00");
    assert.equal(orderRains([loopA, loopB]).length, 2);
  });

  it("checks the jobs the window sends: valid ones pass unchanged, others are refused", () => {
    const document = withPlacementDigDepth(documentWithAll(), "p1", "bare", 0.7);
    const jobs = previewJobs(document.placements, (placement) => assets[placement.assetKey]);
    assert.deepEqual(readPreviewJobs(JSON.parse(JSON.stringify(jobs))), jobs);
    const broken = (change: (job: Record<string, unknown>) => void): unknown => {
      const copy = JSON.parse(JSON.stringify(jobs)) as Record<string, unknown>[];
      change(copy[0]!);
      return copy;
    };
    assert.throws(() => readPreviewJobs(broken((job) => (job["piece"] = "../secret"))), /not a valid name/);
    assert.throws(() => readPreviewJobs(broken((job) => (job["cellSize"] = 0.01))), /cellSize/);
    assert.throws(() => readPreviewJobs(broken((job) => ((job["rainfalls"] as Record<string, unknown>[])[0]!["interval"] = 0.001))), /interval/);
    assert.throws(() => readPreviewJobs("nope"), /list/);
  });

  it("keeps a copy's cell size and dig depths in the session, and takes them out when set back", () => {
    let document = withPlacementCellSize(withPlacementDigDepth(documentWithAll(), "p1", "bare", 0.7), "p2", 0.8);
    const read = readModDocument(JSON.parse(JSON.stringify(document)), "document");
    assert.equal(read.placements[1]?.cellSize, 0.8);
    // Sizes once offered that no piece type draws are read as the next finer type's (what the game drew them on).
    for (const [old, read] of [[0.25, 0.5], [0.75, 0.8]] as const) {
      const saved = JSON.parse(JSON.stringify(document)) as { placements: Record<string, unknown>[] };
      saved.placements[1]!["cellSize"] = old;
      assert.equal(readModDocument(saved, "document").placements[1]?.cellSize, read);
    }
    assert.deepEqual(read.placements[0]?.digDepths, { bare: 0.7 });
    document = withPlacementCellSize(withPlacementDigDepth(document, "p1", "bare", 0), "p2", null);
    assert.equal("cellSize" in (document.placements[1] ?? {}), false);
    assert.equal("digDepths" in (document.placements[0] ?? {}), false);
    const bad = JSON.parse(JSON.stringify(document)) as { placements: Record<string, unknown>[] };
    bad.placements[1]!["cellSize"] = 0.3;
    assert.throws(() => readModDocument(bad, "document"), /cellSize/);
    bad.placements[1]!["cellSize"] = 0.5;
    bad.placements[0]!["digDepths"] = { bare: -1 };
    assert.throws(() => readModDocument(bad, "document"), /digDepths/);
  });

  it("keeps a copy's wait (WaitAnim) in the session, takes it out when set back, refuses one that is not a place", () => {
    let document = withPlacementWaitAnim(documentWithAll(), "p1", 7);
    const read = readModDocument(JSON.parse(JSON.stringify(document)), "document");
    assert.equal(read.placements[0]?.waitAnim, 7);
    assert.equal("waitAnim" in (read.placements[1] ?? {}), false);
    document = withPlacementWaitAnim(document, "p1", null);
    assert.equal("waitAnim" in (document.placements[0] ?? {}), false);
    for (const wrong of [-1, 2.5, 256, "7"]) {
      const bad = JSON.parse(JSON.stringify(document)) as { placements: Record<string, unknown>[] };
      bad.placements[0]!["waitAnim"] = wrong;
      assert.throws(() => readModDocument(bad, "document"), /waitAnim/);
    }
  });

  it("gives a copied piece 1.2 m cells when none is chosen, and its materials", () => {
    const document = withPlacementMaterial(documentWithAll(), "p2", "Rock_Type_00", "Grass_Type_01");
    const [job] = previewJobs(document.placements, (placement) => assets[placement.assetKey]);
    assert.equal(DEFAULT_PIECE_CELL_SIZE, 1.2);
    assert.equal(job?.cellSize, 1.2);
    assert.deepEqual(job?.materials, { Rock_Type_00: "Grass_Type_01" });
    assert.deepEqual(readPreviewJobs(JSON.parse(JSON.stringify([job])))[0]?.materials, { Rock_Type_00: "Grass_Type_01" });
    const wrong = JSON.parse(JSON.stringify([job])) as Record<string, unknown>[];
    wrong[0]!["materials"] = { Rock_Type_00: "../x" };
    assert.throws(() => readPreviewJobs(wrong), /materials/);
  });

  it("keeps a copy's materials and priority in the session, takes them out when set back, refuses wrong ones", () => {
    let document = withPlacementPriority(withPlacementMaterial(documentWithAll(), "p2", "Rock_Type_00", "Grass_Type_01"), "p2", 7);
    const read = readModDocument(JSON.parse(JSON.stringify(document)), "document");
    assert.deepEqual(read.placements[1]?.materials, { Rock_Type_00: "Grass_Type_01" });
    assert.equal(read.placements[1]?.priority, 7);
    // Back to its own slot, or null: the change goes, and the field with it.
    document = withPlacementMaterial(document, "p2", "Rock_Type_00", "Rock_Type_00");
    document = withPlacementPriority(document, "p2", null);
    assert.equal("materials" in (document.placements[1] ?? {}), false);
    assert.equal("priority" in (document.placements[1] ?? {}), false);
    for (const [key, wrong] of [["materials", { Rock_Type_00: "Rock" }], ["materials", { Rock: "Rock_Type_00" }], ["priority", 1.5], ["priority", 1e9]] as const) {
      const bad = JSON.parse(JSON.stringify(document)) as { placements: Record<string, unknown>[] };
      bad.placements[1]![key] = wrong;
      assert.throws(() => readModDocument(bad, "document"), new RegExp(key));
    }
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
        assert.ok(material.positions[index]! > -0.6 && material.positions[index]! < 4.6);
        assert.ok(material.positions[index + 1]! > -0.6 && material.positions[index + 1]! < 3.6);
      }
    }
  });
});

describe("Write blocks in the bake", () => {
  it("each Write block is a job of its solids, cut by the Erase and Dig blocks over it, checked by the main process", () => {
    let document: ModDocument = newGameLayer("LakeLevelStage", 1, null);
    document = withPlacement(document, newVoxelSolid([100, 0, 0], { form: "cube", effect: "write" }));
    document = withPlacement(document, newVoxelSolid([102, 2, 0], { form: "sphere", effect: "erase" }));
    // Far away: cuts nothing.
    document = withPlacement(document, newVoxelSolid([500, 0, 0], { form: "cylinder", effect: "dig" }));
    const jobs = previewJobs(document.placements, () => undefined);
    assert.equal(jobs.length, 1);
    const job = jobs[0]!;
    // The piece's origin at the block's lowest corner, 1 cm under it (6 m across): built in its positive part.
    const near = (actual: readonly number[], expected: readonly number[]): boolean => actual.every((value, axis) => Math.abs(value - (expected[axis] ?? 0)) < 1e-9);
    assert.ok(near(job.placement.position, [96.99, -3.01, -3.01]), String(job.placement.position));
    assert.deepEqual(job.solids?.map((solid) => [solid.form, solid.effect]), [["cube", "write"], ["sphere", "erase"]]);
    assert.ok(near(job.solids![0]!.center, [3.01, 3.01, 3.01]));
    assert.ok(near(job.solids![1]!.center, [5.01, 5.01, 3.01]));
    assert.deepEqual(readPreviewJobs(JSON.parse(JSON.stringify(jobs))), jobs);
    // Made as the patcher makes it: a piece with matter.
    const piece = buildSolidPiece(job.solids!, job.cellSize!);
    assert.ok([...piece.cellsByMaterial.values()].length === 1);
    assert.throws(() => readPreviewJobs([{ ...JSON.parse(JSON.stringify(job)), solids: [{ form: "pyramid" }] }]));
  });
});


it("Bake keeps a block's relief, sides and rounding through the job sent to the main process (it was lost: a smooth block)", async () => {
  const { newVoxelSolid, voxelSolidOf } = await import("../../editor/viewer/modDocument.ts");
  const { previewJobs, readPreviewJobs, solidOfPreview } = await import("../../editor/viewer/terrainPreview.ts");
  const { buildSolidPiece } = await import("../../core/voxel/solids.ts");
  const block = { ...newVoxelSolid([0, 0, 0], { form: "cylinder", effect: "write" }), id: "b", pinned: false } as const;
  const relief = { noise: "worley", strength: 3, size: 5, seed: 7 } as const;
  const rough = { ...block, solid: { ...voxelSolidOf(block), sides: 6, rounding: 1, relief } };
  const [job] = readPreviewJobs(JSON.parse(JSON.stringify(previewJobs([rough], () => undefined))));
  const solid = job?.solids?.[0];
  assert.ok(solid !== undefined);
  assert.equal(solid.sides, 6);
  assert.equal(solid.rounding, 1);
  assert.deepEqual(solid.relief, relief);
  // The baked piece differs from the smooth block's.
  const [smoothJob] = readPreviewJobs(JSON.parse(JSON.stringify(previewJobs([block], () => undefined))));
  const cells = (one: typeof job) => buildSolidPiece((one?.solids ?? []).map(solidOfPreview), 1).cellsByMaterial.get("Rock_Type_00");
  assert.notDeepEqual(cells(job), cells(smoothJob));
});
