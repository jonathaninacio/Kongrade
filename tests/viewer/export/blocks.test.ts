/** The blocks of a mod in its patch: imported models, shapes, reliefs and water. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import type { JsonObject } from "../../../core/formats/json.ts";
import { readStl } from "../../../core/formats/stl.ts";
import { CELL_SIZE_BY_PARTS_TYPE } from "../../../core/voxel/files/partsTypes.ts";
import { previewJobs } from "../../../editor/viewer/bake/previewJobs.ts";
import { readPreviewJobs } from "../../../editor/viewer/bake/readPreviewJobs.ts";
import { PIECE_CELL_SIZES, PIECE_TYPES } from "../../../editor/viewer/blocks/pieceCells.ts";
import { newVoxelSolid, voxelSolidOf, withVoxelSolid } from "../../../editor/viewer/blocks/voxelSolid.ts";
import { newWaterBlock, withWater } from "../../../editor/viewer/blocks/waterBlock.ts";
import { modelKey, withModel, withoutModel } from "../../../editor/viewer/document/importedModel.ts";
import { encodeTriangles } from "../../../editor/viewer/document/modelTriangles.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { newSublayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { WATER_SURFACES, WATER_ZONES } from "../../../editor/viewer/export/waterOperations.ts";
import { asSaved } from "../../support/asSaved.ts";
import { assetOf, bareSublayer, INFO, VERSIONS } from "../../support/exportedMods.ts";
import { jsonNumberAt, operationsOf, preloadEntriesOf, savedWith, withJsonAt } from "../../support/jsonQuery.ts";
import { lastElement } from "../../support/modElements.ts";
import { present } from "../../support/present.ts";

test("a copy of an imported model is a piece of the patcher's own voxels, its elements STL files of the package; read back", () => {
  // A cube of rock of 4 m, with 12 triangles. The middle of its bottom is at 0.
  const corner = (i: number): number[] => [i & 1 ? 2 : -2, i & 2 ? 4 : 0, i & 4 ? 2 : -2];
  const faces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]] as const;
  const cube = new Float32Array(faces.flatMap(([a, b, c, d]) => [...corner(a), ...corner(b), ...corner(c), ...corner(a), ...corner(c), ...corner(d)]));
  const made = withModel(withModInfo(newSublayer(), INFO), {
    name: "Cube",
    cellSize: 1,
    elements: [{ name: "cube", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(cube) }],
  });
  let mod = withPlacement(made.document, { assetKey: modelKey(made.id), label: "Cube", position: [10, 0, 5], rotation: [0, 45, 0], scale: [2, 1, 2] });
  mod = withPlacement(mod, { assetKey: modelKey(made.id), label: "Cube", position: [-10, 0, 5], rotation: [0, 0, 0], scale: [1, 1, 1] });
  // The block is read again from the session that was saved.
  assert.deepEqual(readModDocument(asSaved(mod), "mod"), mod);
  const exported = modPatch(mod, assetOf, VERSIONS);
  assert.deepEqual([...exported.assets.keys()], ["models/m1/element1.stl"]);
  assert.deepEqual(readStl(exported.assets.get("models/m1/element1.stl") ?? new Uint8Array()), cube);
  const pieces = parseBnzon(exported.text).operations.filter((operation) => operation.operation === "addVoxelPiece");
  assert.equal(pieces.length, 2);
  const [first] = pieces;
  assert.ok(first !== undefined && first.operation === "addVoxelPiece" && first.source.kind === "model");
  assert.deepEqual(first.source.elements, [{ file: "models/m1/element1.stl", material: "Rock_Type_00" }]);
  assert.deepEqual([first.source.rotation, first.source.scale, first.source.cellSize], [[0, 45, 0], [2, 1, 2], 1]);
  assert.equal(first.partsType, "MapObjDefault");
  // Each size of cells has the type of piece that the game draws with this size. The type decides how finely the game
  // draws.
  for (const metres of PIECE_CELL_SIZES) {
    const sized = withModel(withModInfo(newSublayer(), INFO), {
      name: "Cube",
      cellSize: metres,
      elements: [{ name: "cube", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(cube) }],
    });
    const copy = withPlacement(sized.document, { assetKey: modelKey(sized.id), label: "Cube", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    const piece = parseBnzon(modPatch(copy, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
    assert.ok(piece !== undefined && piece.operation === "addVoxelPiece");
    assert.equal(CELL_SIZE_BY_PARTS_TYPE[piece.partsType], metres, piece.partsType);
    assert.equal(PIECE_TYPES.get(metres), piece.partsType);
  }
  // A copy whose model is missing is counted.
  assert.deepEqual(modPatch(withoutModel(mod, made.id), assetOf, VERSIONS).pending, []);
  assert.equal(withoutModel(mod, made.id).placements.some((placement) => placement.assetKey === modelKey(made.id)), false);
});

test("a Write / Erase / Dig block in the form of an imported model: its STL files in the package, read back; gone with its model", () => {
  const corner = (i: number): number[] => [i & 1 ? 2 : -2, i & 2 ? 4 : 0, i & 4 ? 2 : -2];
  const faces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]] as const;
  const cube = new Float32Array(faces.flatMap(([a, b, c, d]) => [...corner(a), ...corner(b), ...corner(c), ...corner(a), ...corner(c), ...corner(d)]));
  const made = withModel(withModInfo(newSublayer(), INFO), {
    name: "Cube",
    cellSize: 1,
    elements: [{ name: "cube", material: "Soil_Type_00", palette: null, triangles: encodeTriangles(cube) }],
  });
  let mod = withPlacement(made.document, newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }));
  const writeId = lastElement(mod).id;
  mod = withPlacement(mod, {
    ...newVoxelSolid([1, 1, 0], { form: "model", effect: "erase" }),
    solid: { form: "model", effect: "erase", material: "Rock_Type_00", model: made.id },
    scale: [1, 2, 1],
  });
  assert.deepEqual(readModDocument(asSaved(mod), "mod"), mod);
  const exported = modPatch(mod, assetOf, VERSIONS);
  assert.deepEqual([...exported.assets.keys()], ["models/m1/element1.stl"]);
  const piece = parseBnzon(exported.text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(piece !== undefined && piece.operation === "addVoxelPiece" && piece.source.kind === "solids");
  const [, cut] = piece.source.solids;
  assert.deepEqual(cut?.model, [{ file: "models/m1/element1.stl", material: "Soil_Type_00" }]);
  assert.deepEqual(cut?.size, [1, 2, 1], "a model's size is its stretch");
  // A block becomes a cube when its model is deleted.
  const without = withoutModel(mod, made.id);
  assert.equal(without.placements.find((placement) => placement.solid !== undefined && placement.id !== writeId)?.solid?.form, "cube");
  assert.equal(without.placements.find((placement) => placement.solid !== undefined && placement.id !== writeId)?.solid?.model, undefined);
});

test("a block's sides, round edges and relief go to the patch's solids, read back the same, and are saved", async () => {
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, newVoxelSolid([0, 0, 0], { form: "cylinder", effect: "write" }));
  const id = present(mod.placements[0]).id;
  mod = withVoxelSolid(mod, id, {
    ...voxelSolidOf(present(mod.placements[0])),
    sides: 6,
    rounding: 1.5,
    relief: { noise: "worley", strength: 2, size: 6, seed: 42 },
  });
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const piece = patch.operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "solids");
  const solid = present(piece.source.solids[0]);
  assert.equal(solid.sides, 6);
  assert.equal(solid.rounding, 1.5);
  assert.deepEqual(solid.relief, { noise: "worley", strength: 2, size: 6, seed: 42 });
  const reread = readModDocument(asSaved(mod), "d");
  assert.deepEqual(voxelSolidOf(present(reread.placements[0])).relief, { noise: "worley", strength: 2, size: 6, seed: 42 });
  // A cube has no number of sides. Only a cylinder has one.
  const cube = withVoxelSolid(mod, id, { ...voxelSolidOf(present(mod.placements[0])), form: "cube" });
  const cubePiece = parseBnzon(modPatch(cube, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(cubePiece?.operation === "addVoxelPiece" && cubePiece.source.kind === "solids" && present(cubePiece.source.solids[0]).sides === undefined);
});

test("a relief turned off keeps its settings in the mod, but is neither exported nor baked; turned on again, it is", async () => {
  const relief = { noise: "perlin", strength: 4, size: 8, seed: 3 } as const;
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }));
  const id = present(mod.placements[0]).id;
  const off = withVoxelSolid(mod, id, { ...voxelSolidOf(present(mod.placements[0])), relief, reliefOff: true });
  const piece = parseBnzon(modPatch(off, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "solids");
  assert.equal(present(piece.source.solids[0]).relief, undefined);
  const reread = readModDocument(asSaved(off), "d");
  assert.deepEqual(voxelSolidOf(present(reread.placements[0])).relief, relief);
  assert.equal(voxelSolidOf(present(reread.placements[0])).reliefOff, true);
  const jobs = readPreviewJobs(asSaved(previewJobs(off.placements, () => undefined)));
  assert.ok(jobs.length > 0 && jobs.every((job) => (job.solids ?? []).every((solid) => solid.relief === undefined)));
  const { reliefOff: _, ...cleaned } = voxelSolidOf(present(off.placements[0]));
  const back = withVoxelSolid(off, id, cleaned);
  const onPiece = parseBnzon(modPatch(back, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(onPiece?.operation === "addVoxelPiece" && onPiece.source.kind === "solids");
  assert.deepEqual(present(onPiece.source.solids[0]).relief, relief);
  assert.throws(
    () => readModDocument(
      withJsonAt(asSaved(off), ["placements", 0, "solid", "reliefOff"], false),
      "d",
    ),
    /reliefOff/,
  );
});

test("a Water block is a swim zone of its type and a surface of its look on its top, stretched, the lake's put back on its middle; read back", () => {
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, { ...newWaterBlock([10, 20, 30]), scale: [2.6, 0.8, 2.6], rotation: [0, 90, 0] });
  const id = mod.placements.at(-1)?.id ?? "";
  mod = withWater(mod, id, { type: "poison", look: "lake" });
  const made = modPatch(mod, assetOf, VERSIONS);
  const copies = operationsOf(made.text).filter((operation) => operation["operation"] === "copyObject");
  const zone = copies.find((operation) => operation["idSeed"] === `${id}/water-zone`);
  const surface = copies.find((operation) => operation["idSeed"] === `${id}/water-surface`);
  assert.equal(zone?.["objectId"], WATER_ZONES.poison.id);
  assert.equal(surface?.["objectId"], WATER_SURFACES.lake.id);
  const f32 = (operation: JsonObject | undefined, field: string): number => jsonNumberAt(operation, "set", field);
  // The zone has the place and the size of the block. Its top is where the user clicked. It only turns around the
  // vertical.
  assert.deepEqual([f32(zone, "Scale.X"), f32(zone, "Scale.Y"), f32(zone, "Scale.Z"), f32(zone, "Rotate.X"), f32(zone, "Rotate.Y")], [2.6, 0.8, 2.6, 0, 90]);
  // The model of the lake is 55 m wide, and the middle of its top is at (0, −2.5, −36). It is stretched to 26 m,
  // turned by 90°, and put on the block.
  const stretch = 26 / 55;
  assert.ok(Math.abs(f32(surface, "Scale.X") - stretch) < 1e-3 && Math.abs(f32(surface, "Scale.Z") - stretch) < 1e-3);
  const zoneAt = (axis: string): number => jsonNumberAt(zone, "moveTo", axis);
  const surfaceAt = (axis: string): number => jsonNumberAt(surface, "moveTo", axis);
  assert.ok(Math.abs(surfaceAt("X") - (zoneAt("X") + 36 * stretch)) < 1e-3, "the lake's offset along Z, turned 90°, is taken off along X");
  assert.ok(Math.abs(surfaceAt("Y") - (zoneAt("Y") + 4 + 2.5)) < 1e-3, "on the zone's top, the model's top at it");
  assert.ok(Math.abs(surfaceAt("Z") - zoneAt("Z")) < 1e-3);
  const preloaded = preloadEntriesOf(operationsOf(made.text));
  assert.ok(WATER_SURFACES.lake.preload.every((line) => preloaded.includes(line)));
  // The type is kept in the session. A wrong one is refused.
  const saved = asSaved(mod);
  assert.deepEqual(readModDocument(saved, "mod").placements.find((placement) => placement.id === id)?.water, { type: "poison", look: "lake" });
  const lava = savedWith(mod, id, ["water", "type"], "lava");
  assert.throws(() => readModDocument(lava, "mod"), /type must be one of normal, poison, icy/);
});
