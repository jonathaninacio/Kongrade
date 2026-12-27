/** The user's 3D models: drafts whose size can change, then voxels that Create can place. And the file that keeps them. */

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import type { VoxelMaterialPresets } from "../../core/voxel/materials/materialTypes.ts";
import { CatalogueFiles } from "../../editor/catalogueFiles.ts";
import {
  type MyModels,
  NO_MODELS,
  withDraftAgain,
  withDraftChanged,
  withNewDraft,
  withoutDraft,
  withoutWorkedModel,
  withVoxels,
  withVoxelsMade,
  withWorkedModelRenamed,
  withWorkedPartMaterial,
  workedModel,
  workedModels,
} from "../../editor/viewer/catalogue/models/myModels.ts";
import { MODELS_FILE_NAME, myModelsFile, readMyModels } from "../../editor/viewer/catalogue/models/readMyModels.ts";
import { filesOfParts, firstScale, NEW_MODEL_TURNS, placedParts, sizeOfParts } from "../../editor/viewer/document/modelShape.ts";
import { decodeTriangles } from "../../editor/viewer/document/modelTriangles.ts";
import { asSaved } from "../support/asSaved.ts";
import { boxTriangles } from "../support/boxTriangles.ts";
import { present } from "../support/present.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";
import { OTHER_ID, TOWER, TOWER_ID, towerDraft, towerModel, withTowerVoxels } from "../support/voxelizedModels.ts";

function boxOf(triangles: Float32Array): { readonly low: Vector3; readonly high: Vector3 } {
  const along = (axis: number): number[] => [...triangles].filter((_, at) => at % 3 === axis);
  const low: Vector3 = [Math.min(...along(0)), Math.min(...along(1)), Math.min(...along(2))];
  return { low, high: [Math.max(...along(0)), Math.max(...along(1)), Math.max(...along(2))] };
}

function firstTriangles(model: { readonly elements: readonly { readonly triangles: string }[] } | undefined): Float32Array {
  return decodeTriangles(present(present(model).elements[0]).triangles);
}

test("the files stand up, take their size in metres, and their bottom goes to the origin", () => {
  const { parts, shift } = placedParts([TOWER], { turns: NEW_MODEL_TURNS, scale: 2 });
  // The height is what the file has along Z.
  assert.deepEqual(sizeOfParts(parts), [4, 8, 6]);
  assert.deepEqual(boxOf(present(parts[0])), { low: [-2, 0, -3], high: [2, 8, 3] });
  assert.deepEqual([...present(filesOfParts(parts, { turns: NEW_MODEL_TURNS, scale: 2, shift })[0])], [...TOWER]);
});

test("each quarter turn lays the model on its next side, and four bring it back", () => {
  const heights = [0, 1, 2, 3].map((turns) => sizeOfParts(placedParts([TOWER], { turns, scale: 1 }).parts)[1]);
  assert.deepEqual(heights, [3, 4, 3, 4]);
  for (const turns of [0, 1, 2, 3]) {
    const { parts, shift } = placedParts([TOWER], { turns, scale: 1 });
    assert.deepEqual([...present(filesOfParts(parts, { turns, scale: 1, shift })[0])], [...TOWER], `${turns} turns`);
  }
});

test("a file in another unit gets a usual size, and a file in metres keeps its own", () => {
  assert.equal(firstScale([TOWER]), 1);
  assert.equal(firstScale([boxTriangles([0, 0, 0], [2000, 500, 1000])]), 10 / 2000);
  assert.equal(firstScale([boxTriangles([0, 0, 0], [0.05, 0.1, 0.02])]), 10 / Math.fround(0.1));
  assert.equal(firstScale([new Float32Array()]), 1);
});

test("a draft becomes voxels in metres, with the same id", () => {
  const drafted = withNewDraft(NO_MODELS, towerDraft({ scale: 2 }));
  assert.deepEqual(drafted.models, []);
  const made = withVoxelsMade(drafted, TOWER_ID);
  assert.deepEqual([made.drafts, made.models.map(({ id }) => id)], [[], [TOWER_ID]]);
  assert.deepEqual(boxOf(firstTriangles(made.models[0])), { low: [-2, 0, -3], high: [2, 8, 3] });
});

test("voxelize again: the voxels stay until the draft becomes the new ones", () => {
  const made = withTowerVoxels({ scale: 2 });
  const again = withDraftAgain(made, TOWER_ID);
  assert.equal(again.models[0], made.models[0]);
  // The files are found again, so another file of the same 3D program takes its place beside them.
  assert.deepEqual([...firstTriangles(again.drafts[0])], [...TOWER]);
  assert.deepEqual(withoutDraft(again, TOWER_ID), made);
  const larger = withVoxelsMade(withDraftChanged(again, TOWER_ID, { scale: 4 }), TOWER_ID);
  assert.deepEqual(sizeOfParts([firstTriangles(larger.models[0])]), [8, 16, 12]);
  assert.equal(larger.models.length, 1);
});

test("a model of an older session, without its frame, can be changed again in metres", () => {
  const { frame: _, ...old } = towerModel();
  const draft = present(withDraftAgain(withVoxels(NO_MODELS, old), TOWER_ID).drafts[0]);
  assert.deepEqual([draft.turns, draft.scale], [0, 1]);
  assert.deepEqual([...firstTriangles(draft)], [...firstTriangles(old)]);
});

test("the list has the voxels first, then what never was voxels", () => {
  const both = withNewDraft(withTowerVoxels(), towerDraft({ id: OTHER_ID, name: "Second" }));
  const all = workedModels(withDraftAgain(both, TOWER_ID));
  assert.deepEqual(all.map(({ draft, voxels }) => [draft?.name ?? null, voxels?.name ?? null]), [["Tower", "Tower"], ["Second", null]]);
});

test("a new name goes to the draft and to the voxels, and to no other model", () => {
  const both = withNewDraft(withDraftAgain(withTowerVoxels(), TOWER_ID), towerDraft({ id: OTHER_ID }));
  const { models, drafts } = withWorkedModelRenamed(both, TOWER_ID, "Lighthouse");
  assert.deepEqual([models.map(({ name }) => name), drafts.map(({ name }) => name)], [["Lighthouse"], ["Lighthouse", "Tower"]]);
});

test("a deleted model takes its draft and its voxels away", () => {
  assert.deepEqual(withoutWorkedModel(withDraftAgain(withTowerVoxels(), TOWER_ID), TOWER_ID), NO_MODELS);
});

test("while a model has a draft, a material goes to the draft only", () => {
  const palettes: VoxelMaterialPresets = { Default: { Rock: ["Rock000"], Money: ["Money000"] } };
  const gold = { slot: "Money_Type_00", palette: "Default" };
  const materialsAfter = (mine: MyModels): (string | undefined)[] => {
    const { models, drafts } = withWorkedPartMaterial(mine, present(workedModel(mine, TOWER_ID)), 0, gold, palettes).mine;
    return [models[0]?.elements[0]?.material, drafts[0]?.elements[0]?.material];
  };
  const made = withTowerVoxels();
  assert.deepEqual(materialsAfter(made), ["Money_Type_00", undefined]);
  assert.deepEqual(materialsAfter(withDraftAgain(made, TOWER_ID)), ["Rock_Type_00", "Money_Type_00"]);
});

// ---------- The file ----------

test("the file keeps the voxels, the drafts and the frames", () => {
  const mine = withNewDraft(withDraftAgain(withTowerVoxels({ scale: 0.001 }), TOWER_ID), towerDraft({ id: OTHER_ID }));
  assert.deepEqual(readMyModels(asSaved(myModelsFile(mine))), { mine, unread: 0 });
});

test("a model that is wrong is left out and counted, and the others stay", () => {
  const { models } = withTowerVoxels();
  const wrongs = [{ turns: 4 }, { turns: 0.5 }, { scale: 0 }, { scale: -1 }, { id: "m1" }, { id: "../my-models" }, { elements: [] }, { name: " " }];
  for (const wrong of wrongs) {
    const drafts = [{ ...towerDraft({ id: OTHER_ID }), ...wrong }];
    assert.deepEqual(readMyModels(asSaved(myModelsFile({ models, drafts }))), { mine: { models, drafts: [] }, unread: 1 }, JSON.stringify(wrong));
  }
  for (const notModels of [undefined, null, [], {}, { version: 2, models: [], drafts: [] }]) {
    assert.equal(readMyModels(notModels).unread, 1);
  }
});

test("the models are kept beside the catalogue, and the file goes away with the last one", (context) => {
  const folder = temporaryFolder(context);
  const files = new CatalogueFiles(join(folder, "asset-catalogue.json"));
  const path = join(folder, MODELS_FILE_NAME);
  const mine = withTowerVoxels();
  assert.deepEqual(files.readMyModels(), NO_MODELS);
  files.writeMyModels(asSaved(myModelsFile(mine)));
  assert.deepEqual(files.readMyModels(), mine);
  assert.throws(() => files.writeMyModels(asSaved({ ...myModelsFile(mine), models: [{ id: TOWER_ID }] })), /could not be saved/);
  assert.deepEqual(files.readMyModels(), mine);
  files.writeMyModels(asSaved(myModelsFile(NO_MODELS)));
  assert.equal(existsSync(path), false);
});

test("a file that this version cannot read whole is kept beside before the first change", (context) => {
  const folder = temporaryFolder(context);
  const path = join(folder, MODELS_FILE_NAME);
  const later = JSON.stringify({ version: 9, models: ["of a later version"] });
  writeFileSync(path, later);
  const files = new CatalogueFiles(join(folder, "asset-catalogue.json"));
  for (const mine of [withTowerVoxels(), withTowerVoxels({ scale: 3 })]) {
    files.writeMyModels(asSaved(myModelsFile(mine)));
    assert.deepEqual(files.readMyModels(), mine);
    assert.equal(readFileSync(`${path}.unread`, "utf-8"), later);
  }
});
