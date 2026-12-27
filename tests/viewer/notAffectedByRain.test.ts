/**
 * "Not affected by rain": the rains of the mod are painted on every piece but the ones that refuse them. The export and
 * the Bake of Create do the same.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { paintRainfalls } from "../../core/voxel/rain/rainfallPaint.ts";
import { buildSolidPiece } from "../../core/voxel/solids/buildSolidPiece.ts";
import { withBakedTogether } from "../../editor/viewer/bake/bakeTogether.ts";
import { withBakedKept } from "../../editor/viewer/bake/keepBaked.ts";
import { type PreviewAsset, previewJobs } from "../../editor/viewer/bake/previewJobs.ts";
import { readPreviewJobs } from "../../editor/viewer/bake/readPreviewJobs.ts";
import { customRainOf, newCustomRain, withCustomRain } from "../../editor/viewer/blocks/customRain.ts";
import { newVoxelSolid } from "../../editor/viewer/blocks/voxelSolid.ts";
import { modelKey, modelsOf, withModel } from "../../editor/viewer/document/importedModel.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { encodeTriangles } from "../../editor/viewer/document/modelTriangles.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPastedPlacements } from "../../editor/viewer/document/pastePlacements.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withNotAffectedByRain } from "../../editor/viewer/document/placementSettings.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { asSaved } from "../support/asSaved.ts";
import { operationsOf } from "../support/jsonQuery.ts";
import { elementWithId, lastElement } from "../support/modElements.ts";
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
const none = (): undefined => undefined;
const [ISLAND, GIFT, KNOT, LOOP, SNOW] = ["p1", "p2", "p3", "p4", "p5"] as const;

/** An island with a gift on it, a bow of two blocks on the gift, and a snow that falls on all of them. */
function snowy(): ModDocument {
  let document: ModDocument = withModInfo({ ...newSublayer(), placements: [] }, INFO);
  const block = (label: string, position: Vector3, scale: Vector3): void => {
    document = withPlacement(document, { ...newVoxelSolid(position, { form: "cube", effect: "write" }), label, scale });
  };
  block("Island", [0, 0, 0], [6, 1, 6]);
  block("Gift", [0, 5, 0], [1, 1, 1]);
  block("Bow: knot", [0, 8.5, 0], [0.5, 0.4, 0.5]);
  block("Bow: loop", [1.5, 8.5, 0], [0.5, 0.4, 0.5]);
  document = withPlacement(document, { ...newCustomRain([0, 8, 0]), scale: [3, 3, 3] });
  document = withCustomRain(document, SNOW, { ...customRainOf(elementWithId(document, SNOW)), material: "Snow_Type_00", target: null });
  return present(withBakedTogether(document, [KNOT, LOOP])).document;
}

/** The mod after a change, as the window and the AI make it. The blocks baked together all get it. */
const refusing = (document: ModDocument, id: string, notAffected = true): ModDocument => withBakedKept(
  withNotAffectedByRain(document, id, notAffected),
  document,
);

/**
 * The voxel pieces that the patcher would make, by their name: how many rains each one has, and its materials at the
 * end.
 */
function pieces(document: ModDocument): Record<string, [number, string[]]> {
  const { operations } = parseBnzon(modPatch(document, none, VERSIONS).text);
  return Object.fromEntries(
    operations.flatMap((operation) => {
      if (operation.operation !== "addVoxelPiece" || operation.source.kind !== "solids") {
        return [];
      }
      const { solids, cellSize, rotation, scale, rainfalls } = operation.source;
      const painted = paintRainfalls(buildSolidPiece(solids, cellSize), { position: operation.position, rotation, scale }, rainfalls).piece;
      return [
        [
          present(present(/^MOD: (.*), a Write block/.exec(operation.comment ?? ""))[1]),
          [rainfalls.length, [...painted.cellsByMaterial.keys()].sort()],
        ] as const,
      ];
    }),
  );
}

test("the snow is on the island and not on the gift nor its bow, once they refuse it", () => {
  const all = pieces(snowy());
  assert.deepEqual(all, {
    Island: [1, ["Rock_Type_00", "Snow_Type_00"]],
    Gift: [1, ["Rock_Type_00", "Snow_Type_00"]],
    Group001: [1, ["Rock_Type_00", "Snow_Type_00"]],
  });
  const clean = pieces(refusing(refusing(snowy(), GIFT), KNOT));
  assert.deepEqual(clean, { Island: [1, ["Rock_Type_00", "Snow_Type_00"]], Gift: [0, ["Rock_Type_00"]], Group001: [0, ["Rock_Type_00"]] });
  assert.deepEqual(pieces(refusing(refusing(snowy(), GIFT), GIFT, false)), all, "unticked: painted again");
});

test("nothing of a mod changes where nobody refuses the rain, but the piece that does: its rains, and the room for their coats", () => {
  const document = withCustomRain(snowy(), SNOW, { ...customRainOf(elementWithId(snowy(), SNOW)), behaviour: "onTop" });
  const read = (mod: ModDocument) =>
    operationsOf(modPatch(mod, none, VERSIONS).text);
  const [before, after] = [read(document), read(refusing(document, GIFT))];
  assert.equal(after.length, before.length);
  const changed = before.flatMap((operation, index) => (JSON.stringify(operation) === JSON.stringify(after[index]) ? [] : [operation["idSeed"]]));
  assert.deepEqual(changed, [`${GIFT}/solid`]);
});

test("Create's Bake paints what the export paints: a block, a copied piece and an imported model that refuse the rain get none", () => {
  const island: PreviewAsset["element"] = {
    list: "VoxelObjList",
    id: "island",
    className: "VoxelFixMapParts",
    unitName: "Piece",
    label: "Piece",
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName: null,
    links: [],
    fields: {},
  };
  let document = withPlacement(snowy(), { assetKey: "game", label: "Copied island", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const copy = lastElement(document).id;
  const rains = (mod: ModDocument): Record<string, number> =>
    Object.fromEntries(
      readPreviewJobs(asSaved(previewJobs(
        mod.placements,
        (placement) => (placement.assetKey === "game" ? { element: island, parts: [], piece: "Piece" } : undefined),
        modelsOf(mod),
      ))).map((job) => [job.placementId, job.rainfalls.length]),
    );
  assert.deepEqual(rains(document), { [copy]: 1, [ISLAND]: 1, [GIFT]: 1, [KNOT]: 1 });
  assert.deepEqual(rains(refusing(refusing(document, copy), LOOP)), { [copy]: 0, [ISLAND]: 1, [GIFT]: 1, [KNOT]: 0 });
  // A model of the user, which is a pyramid.
  const corners = [[0, 0, 0], [4, 0, 0], [0, 0, 4], [0, 4, 0]] as const;
  const triangles = new Float32Array([[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]].flatMap((face) => face.flatMap((corner) => [...present(corners[corner])])));
  const made = withModel(document, {
    name: "Pyramid",
    cellSize: 0.5,
    elements: [{ name: "all", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(triangles) }],
  });
  document = withPlacement(made.document, { assetKey: modelKey(made.id), label: "Statue", position: [0, 6, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const statue = lastElement(document).id;
  const exported = (mod: ModDocument): number[] =>
    parseBnzon(modPatch(mod, none, VERSIONS).text).operations.flatMap((operation) =>
      (operation.operation === "addVoxelPiece" && operation.source.kind === "model" ? [operation.source.rainfalls.length] : []));
  assert.deepEqual([exported(document), exported(refusing(document, statue))], [[1], [0]]);
});

test("one choice for the blocks baked together, kept by a save, a copy and a bake", () => {
  const document = refusing(snowy(), LOOP);
  const refused = (mod: ModDocument): string[] => mod.placements.filter((placement) => placement.notAffectedByRain === true).map((placement) => placement.id);
  assert.deepEqual(refused(document), [KNOT, LOOP]);
  assert.deepEqual(refused(refusing(document, KNOT, false)), []);
  assert.deepEqual(refused(readModDocument(asSaved(document), "mod")), [KNOT, LOOP]);
  assert.equal("notAffectedByRain" in elementWithId(refusing(document, KNOT, false), KNOT), false, "nothing is written in the session when it is not ticked");
  const pasted = withPastedPlacements(document, [elementWithId(document, KNOT), elementWithId(document, LOOP)], [30, 0, 0]);
  assert.equal(refused(pasted.document).length, 4);
  // It is baked with blocks that let the rain change them. The rain then changes no part of the piece.
  const free = withNotAffectedByRain({ ...snowy(), placements: snowy().placements.map(({ baked: _, group: __, ...placement }) => placement) }, GIFT, true);
  assert.deepEqual(refused(present(withBakedTogether(free, [KNOT, GIFT])).document), [GIFT, KNOT]);
});
