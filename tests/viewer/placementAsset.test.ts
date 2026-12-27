/** The asset of a copied element, and the elements that come back when a group is taken apart. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { JsonObject } from "../../core/formats/json.ts";
import { affineOf, applyAffine, type Placement } from "../../core/geometry/affine.ts";
import { placementOf } from "../../core/geometry/placementOf.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { previewJobs } from "../../editor/viewer/bake/previewJobs.ts";
import type { CapturedElement, CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { canUngroup, elementTransform, placementAsset, withPlacementUngrouped } from "../../editor/viewer/document/placementAsset.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withPlacementDigDepth } from "../../editor/viewer/document/placementSettings.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { asSaved } from "../support/asSaved.ts";
import { present } from "../support/present.ts";

function element(
  id: string,
  position: Vector3,
  rotation: Vector3,
  scale: Vector3,
  fields: JsonObject = {},
): CapturedElement {
  return {
    id,
    list: "ObjectList",
    className: "FixMapParts",
    unitName: `Unit_${id}`,
    label: `Label ${id}`,
    position,
    rotation,
    scale,
    modelName: null,
    links: [],
    fields,
  };
}

function rain(
  id: string,
  position: Vector3,
  scale: Vector3,
  material: [string, number],
  target: [string, number],
): CapturedElement {
  return {
    ...element(id, position, [0, 0, 0], scale),
    list: "VoxelObjList",
    className: "VoxelObjectProcedureRainfall2",
    fields: {
      ModelName: "AreaCylinderBase",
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

function group(first: CapturedElement, parts: CapturedElement[], dependencies: CapturedElement[] = []): CatalogueAsset {
  return {
    key: "RaceLevelStage|3|group|2026-12-04T00:00:00.000Z|0",
    stage: "RaceLevelStage",
    scenario: 3,
    element: first,
    parts,
    withDependencies: dependencies.length > 0,
    dependencies,
    linkedTargets: [],
    switches: [],
    missingTargets: [],
    picture: null,
    resources: null,
    objects: null,
    capturedAt: "2026-12-04T00:00:00.000Z",
    category: null,
  };
}

const near = (a: readonly number[], b: readonly number[], tolerance = 1e-6): void => {
  a.forEach((value, index) => assert.ok(Math.abs(value - (b[index] ?? NaN)) < tolerance, `${a.join(", ")} ≈ ${b.join(", ")}`));
};

const CORNERS: readonly Vector3[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 2, 3]];
const TURNS: readonly Vector3[] = [[0, 0, 0], [10, 20, 30], [-170, 45, 95], [0, 90, 0], [180, -57.3, 180]];

/**
 * The places of the corners of an element. Two transforms are the same when they put the corners at the same places.
 */
function corners(placement: Placement): Vector3[] {
  const matrix = affineOf(placement);
  return CORNERS.map((corner) => applyAffine(matrix, corner));
}

describe("ungrouping a copy of a group", () => {
  const first = element("a", [10, 5, -3], [0, 30, 0], [2, 1, 1.5]);
  const second = element("b", [14, 7, 1], [10, 75, -20], [0.5, 2, 1]);
  const dependency = element("dep", [0, 0, 0], [0, 0, 0], [1, 1, 1]);
  const asset = group(first, [second], [dependency]);

  it("reads a turn and a stretch back from their transform (Z · Y · X, as the game)", () => {
    for (const rotation of TURNS) {
      const placement: Placement = { position: [1, 2, 3], rotation, scale: [0.5, 2, 3] };
      const read = placementOf(affineOf(placement));
      for (const [a, b] of corners(read).map((point, index) => [point, present(corners(placement)[index])] as const)) {
        near(a, b);
      }
    }
  });

  it("puts each element where the group copy drew it, turned and stretched", () => {
    // The copy and the first element have the same stretch on each axis. The element is exactly where it was drawn,
    // with its turn and its stretch.
    const even = element("even", [10, 5, -3], [0, 30, 0], [2, 2, 2]);
    const copy: Placement = { position: [100, 20, 50], rotation: [5, -40, 12], scale: [1.2, 1.2, 1.2] };
    const evenFrame = affineOf({ position: even.position, rotation: even.rotation, scale: even.scale });
    const expected = corners({ position: second.position, rotation: second.rotation, scale: second.scale }).map((point) =>
      applyAffine(affineOf(copy), solve(evenFrame, point)));
    corners(elementTransform(copy, even, second)).forEach((point, index) => near(point, present(expected[index]), 1e-6));
    assert.deepEqual(elementTransform(copy, even, even), copy);
    // A different stretch on each axis would also lean an element that is turned. A turn and a stretch cannot say
    // it, so only its place is exact.
    const uneven: Placement = { ...copy, scale: [1.2, 0.8, 1] };
    const firstFrame = affineOf({ position: first.position, rotation: first.rotation, scale: first.scale });
    near(elementTransform(uneven, first, second).position, applyAffine(affineOf(uneven), solve(firstFrame, [...second.position])));
  });

  it("keeps the copy for the first element and adds one copy per other element, the catalogue unchanged", () => {
    let document: ModDocument = newGameLayer("RaceLevelStage", 3, null);
    document = withPlacement(document, { assetKey: asset.key, label: "Group", position: [100, 20, 50], rotation: [0, 0, 0], scale: [1, 1, 1] });
    assert.equal(canUngroup(asset, present(document.placements[0])), true);
    const ungrouped = withPlacementUngrouped(document, "p1", asset);
    assert.equal(ungrouped.placements.length, 2);
    const [kept, added] = ungrouped.placements;
    assert.equal(kept?.id, "p1");
    assert.equal(kept?.element, "a");
    assert.equal(kept?.label, "Label a");
    assert.deepEqual(kept?.position, [100, 20, 50]);
    assert.equal(added?.id, "p2");
    assert.equal(added?.element, "b");
    assert.equal(added?.assetKey, asset.key);
    const fromFirst = affineOf({ position: first.position, rotation: first.rotation, scale: first.scale });
    near(added?.position ?? [], applyAffine(
      affineOf({ position: [100, 20, 50], rotation: [0, 0, 0], scale: [1, 1, 1] }),
      solve(fromFirst, [...second.position]),
    ));
    // A copy that was taken out of its group cannot be taken out again. The session keeps which element it places.
    assert.equal(canUngroup(asset, present(kept)), false);
    assert.equal(withPlacementUngrouped(ungrouped, "p1", asset), ungrouped);
    const read = readModDocument(asSaved(ungrouped), "document");
    assert.deepEqual(read.placements.map((placement) => placement.element), ["a", "b"]);
  });

  it("gives an ungrouped copy its element as an asset of its own (the first keeps the dependencies)", () => {
    const firstAsset = placementAsset(asset, { element: "a" });
    const secondAsset = placementAsset(asset, { element: "b" });
    assert.equal(placementAsset(asset, {}), asset);
    assert.equal(firstAsset?.element, first);
    assert.deepEqual(firstAsset?.parts, []);
    assert.deepEqual(firstAsset?.dependencies, [dependency]);
    assert.equal(secondAsset?.element, second);
    assert.deepEqual(secondAsset?.dependencies, []);
    assert.equal(secondAsset?.withDependencies, false);
    assert.notEqual(firstAsset?.key, secondAsset?.key);
    assert.equal(placementAsset(asset, { element: "missing" }), undefined);
  });

  it("paints the same rains once ungrouped, each keeping its dig depth", () => {
    const soil = rain("soil", [0, 0, 0], [0.75, 3, 2], ["Soil", 2], ["Grass", 0]);
    const bare = rain("bare", [0, 0, 0], [0.5, 3.25, 1.5], ["Soil", 0], ["Soil", 2]);
    const rains = group(soil, [bare]);
    const island = { ...group(element("island", [0, 0, 0], [0, 0, 0], [1, 1, 1]), []), key: "island" };
    let document: ModDocument = newGameLayer("RaceLevelStage", 3, null);
    document = withPlacement(document, { assetKey: rains.key, label: "Rains", position: [5, 18, 5], rotation: [0, 20, 0], scale: [1.5, 3, 4] });
    document = withPlacement(document, { assetKey: "island", label: "Island", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    document = withPlacementDigDepth(document, "p1", "bare", 0.7);
    const assetOf = () => (placement: ModDocument["placements"][number]) => {
      if (placement.assetKey === "island") {
        return { element: island.element, parts: [], piece: "RaceLevelParts04" };
      }
      const view = placementAsset(rains, placement);
      return view === undefined ? undefined : { element: view.element, parts: view.parts, piece: null };
    };
    const before = previewJobs(document.placements, assetOf())[0]?.rainfalls ?? [];
    const ungrouped = withPlacementUngrouped(document, "p1", rains);
    assert.deepEqual(ungrouped.placements.find((placement) => placement.element === "bare")?.digDepths, { bare: 0.7 });
    assert.equal(ungrouped.placements.find((placement) => placement.element === "soil")?.digDepths, undefined);
    const after = previewJobs(ungrouped.placements, assetOf())[0]?.rainfalls ?? [];
    assert.equal(after.length, 2);
    for (const [index, rainBefore] of before.entries()) {
      const rainAfter = present(after[index]);
      near(rainAfter.center, rainBefore.center);
      near(rainAfter.rotation, rainBefore.rotation);
      near(rainAfter.scale, rainBefore.scale);
      assert.equal(rainAfter.digDepth, rainBefore.digDepth);
    }
  });
});

/** The point that this transform moves to `point`. */
function solve(matrix: readonly number[], point: readonly number[]): Vector3 {
  const m = (index: number): number => matrix[index] ?? 0;
  const [a, b, c, d, e, f, g, h, i] = [m(0), m(1), m(2), m(4), m(5), m(6), m(8), m(9), m(10)];
  const [x, y, z] = [present(point[0]) - m(3), present(point[1]) - m(7), present(point[2]) - m(11)];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    (x * (e * i - f * h) - b * (y * i - f * z) + c * (y * h - e * z)) / det,
    (a * (y * i - f * z) - x * (d * i - f * g) + c * (d * z - y * g)) / det,
    (a * (e * z - y * h) - b * (d * z - y * g) + x * (d * h - e * g)) / det,
  ];
}
