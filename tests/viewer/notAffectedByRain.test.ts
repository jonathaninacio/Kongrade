/**
 * "Not affected by rain" (snow on the island, none on the gifts nor their bows): the mod's rains
 * are painted on every piece but the ones that refuse them, in the export and in Create's Bake alike.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { paintRainfalls } from "../../core/voxel/rainfallPaint.ts";
import { buildSolidPiece } from "../../core/voxel/solids.ts";
import { withBakedKept, withBakedTogether } from "../../editor/viewer/bakeTogether.ts";
import {
  customRainOf,
  encodeTriangles,
  modelKey,
  modelsOf,
  newCustomRain,
  newSublayer,
  newVoxelSolid,
  readModDocument,
  withCustomRain,
  withModel,
  withModInfo,
  withNotAffectedByRain,
  withPastedPlacements,
  withPlacement,
  type ModDocument,
  type ModPlacement,
} from "../../editor/viewer/modDocument.ts";
import { modPatch } from "../../editor/viewer/modExport.ts";
import { previewJobs, readPreviewJobs, type PreviewAsset } from "../../editor/viewer/terrainPreview.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Snowy", layerCount: 2, sublayerNames: [] as string[], author: "Me", version: "1.0", description: "Cold.", contact: "", website: null, releaseNotes: null };
const none = (): undefined => undefined;
const [ISLAND, GIFT, KNOT, LOOP, SNOW] = ["p1", "p2", "p3", "p4", "p5"] as const;

/** An island, a gift on it, a bow of two blocks on the gift, and a snow that falls on all of them. */
function snowy(): ModDocument {
  let document: ModDocument = withModInfo({ ...newSublayer(), placements: [] }, INFO);
  const block = (label: string, position: [number, number, number], scale: [number, number, number]): void => {
    document = withPlacement(document, { ...newVoxelSolid(position, { form: "cube", effect: "write" }), label, scale });
  };
  block("Island", [0, 0, 0], [6, 1, 6]);
  block("Gift", [0, 5, 0], [1, 1, 1]);
  block("Bow: knot", [0, 8.5, 0], [0.5, 0.4, 0.5]);
  block("Bow: loop", [1.5, 8.5, 0], [0.5, 0.4, 0.5]);
  document = withPlacement(document, { ...newCustomRain([0, 8, 0]), scale: [3, 3, 3] });
  document = withCustomRain(document, SNOW, { ...customRainOf(at(document, SNOW)), material: "Snow_Type_00", target: null });
  return withBakedTogether(document, [KNOT, LOOP])!.document;
}

const at = (document: ModDocument, id: string): ModPlacement => document.placements.find((placement) => placement.id === id)!;

/** The document after a change, as the window and the AI make it (what a baked piece has once goes to all its blocks). */
const refusing = (document: ModDocument, id: string, notAffected = true): ModDocument => withBakedKept(withNotAffectedByRain(document, id, notAffected), document);

/** Each voxel piece of the mod the patcher would make, by its name: how many rains it has, and the materials it ends with. */
function pieces(document: ModDocument): Record<string, [number, string[]]> {
  const { operations } = parseBnzon(modPatch(document, none, VERSIONS).text);
  return Object.fromEntries(
    operations.flatMap((operation) => {
      if (operation.operation !== "addVoxelPiece" || operation.source.kind !== "solids") {
        return [];
      }
      const { solids, cellSize, rotation, scale, rainfalls } = operation.source;
      const painted = paintRainfalls(buildSolidPiece(solids, cellSize), { position: operation.position, rotation, scale }, rainfalls).piece;
      return [[/^MOD: (.*), a Write block/.exec(operation.comment ?? "")![1]!, [rainfalls.length, [...painted.cellsByMaterial.keys()].sort()]] as const];
    }),
  );
}

test("the snow is on the island and not on the gift nor its bow, once they refuse it", () => {
  const all = pieces(snowy());
  assert.deepEqual(all, { Island: [1, ["Rock_Type_00", "Snow_Type_00"]], Gift: [1, ["Rock_Type_00", "Snow_Type_00"]], Group001: [1, ["Rock_Type_00", "Snow_Type_00"]] });
  const clean = pieces(refusing(refusing(snowy(), GIFT), KNOT));
  assert.deepEqual(clean, { Island: [1, ["Rock_Type_00", "Snow_Type_00"]], Gift: [0, ["Rock_Type_00"]], Group001: [0, ["Rock_Type_00"]] });
  assert.deepEqual(pieces(refusing(refusing(snowy(), GIFT), GIFT, false)), all, "unticked: painted again");
});

test("nothing of a mod changes where nobody refuses the rain, but the piece that does: its rains, and the room for their coats", () => {
  const document = withCustomRain(snowy(), SNOW, { ...customRainOf(at(snowy(), SNOW)), behaviour: "onTop" });
  const read = (mod: ModDocument): { idSeed?: string; position?: object; solids?: { solids: object[] } }[] => (JSON.parse(modPatch(mod, none, VERSIONS).text) as { operations: [] }).operations;
  const [before, after] = [read(document), read(refusing(document, GIFT))];
  assert.equal(after.length, before.length);
  const changed = before.flatMap((operation, index) => (JSON.stringify(operation) === JSON.stringify(after[index]) ? [] : [operation.idSeed]));
  assert.deepEqual(changed, [`${GIFT}/solid`]);
});

test("Create's Bake paints what the export paints: a block, a copied piece and an imported model that refuse the rain get none", () => {
  const island: PreviewAsset["element"] = { list: "VoxelObjList", id: "island", className: "VoxelFixMapParts", unitName: "Piece", label: "Piece", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], modelName: null, links: [], fields: {} };
  let document = withPlacement(snowy(), { assetKey: "game", label: "Copied island", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const copy = document.placements.at(-1)!.id;
  const rains = (mod: ModDocument): Record<string, number> =>
    Object.fromEntries(
      readPreviewJobs(JSON.parse(JSON.stringify(previewJobs(mod.placements, (placement) => (placement.assetKey === "game" ? { element: island, parts: [], piece: "Piece" } : undefined), modelsOf(mod))))).map((job) => [job.placementId, job.rainfalls.length]),
    );
  assert.deepEqual(rains(document), { [copy]: 1, [ISLAND]: 1, [GIFT]: 1, [KNOT]: 1 });
  assert.deepEqual(rains(refusing(refusing(document, copy), LOOP)), { [copy]: 0, [ISLAND]: 1, [GIFT]: 1, [KNOT]: 0 });
  // A model of the user's: a pyramid.
  const corners = [[0, 0, 0], [4, 0, 0], [0, 0, 4], [0, 4, 0]] as const;
  const triangles = new Float32Array([[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]].flatMap((face) => face.flatMap((corner) => [...corners[corner]!])));
  const made = withModel(document, { name: "Pyramid", cellSize: 0.5, elements: [{ name: "all", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(triangles) }] });
  document = withPlacement(made.document, { assetKey: modelKey(made.id), label: "Statue", position: [0, 6, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const statue = document.placements.at(-1)!.id;
  const exported = (mod: ModDocument): number[] =>
    parseBnzon(modPatch(mod, none, VERSIONS).text).operations.flatMap((operation) => (operation.operation === "addVoxelPiece" && operation.source.kind === "model" ? [operation.source.rainfalls.length] : []));
  assert.deepEqual([exported(document), exported(refusing(document, statue))], [[1], [0]]);
});

test("one choice for the blocks baked together, kept by a save, a copy and a bake", () => {
  const document = refusing(snowy(), LOOP);
  const refused = (mod: ModDocument): string[] => mod.placements.filter((placement) => placement.notAffectedByRain === true).map((placement) => placement.id);
  assert.deepEqual(refused(document), [KNOT, LOOP]);
  assert.deepEqual(refused(refusing(document, KNOT, false)), []);
  assert.deepEqual(refused(readModDocument(JSON.parse(JSON.stringify(document)), "mod")), [KNOT, LOOP]);
  assert.equal("notAffectedByRain" in at(refusing(document, KNOT, false), KNOT), false, "nothing is written in the session when it is not ticked");
  const pasted = withPastedPlacements(document, [at(document, KNOT), at(document, LOOP)], [30, 0, 0]);
  assert.equal(refused(pasted.document).length, 4);
  // Baked with blocks that did not refuse it: the whole piece does.
  const free = withNotAffectedByRain({ ...snowy(), placements: snowy().placements.map(({ baked: _, group: __, ...placement }) => placement) }, GIFT, true);
  assert.deepEqual(refused(withBakedTogether(free, [KNOT, GIFT])!.document), [GIFT, KNOT]);
});
