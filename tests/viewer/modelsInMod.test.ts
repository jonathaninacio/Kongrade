/** The user's 3D models in a mod: its own copies, that follow the catalogue while the mod is open. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { withModelForm } from "../../editor/viewer/blocks/solidForm.ts";
import { newVoxelSolid, voxelSolidOf } from "../../editor/viewer/blocks/voxelSolid.ts";
import { modelCardsOf } from "../../editor/viewer/catalogue/blockCards.ts";
import {
  modelsForBlocks,
  type OfferedModel,
  offeredModels,
  usedModelKeys,
  withMaterialsOfMod,
  withModelBrought,
  withModelsFollowing,
  withoutOfferedModel,
  withUsedModelsOnly,
} from "../../editor/viewer/catalogue/models/modelsInMod.ts";
import { type MyModels, NO_MODELS, withDraftAgain, withDraftChanged, withVoxelsMade } from "../../editor/viewer/catalogue/models/myModels.ts";
import { placedCard } from "../../editor/viewer/catalogue/placeCard.ts";
import { type ImportedModel, modelKey, modelsOf, withModel } from "../../editor/viewer/document/importedModel.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { sizeOfParts } from "../../editor/viewer/document/modelShape.ts";
import { decodeTriangles } from "../../editor/viewer/document/modelTriangles.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { asSaved } from "../support/asSaved.ts";
import { lastElement } from "../support/modElements.ts";
import { present } from "../support/present.ts";
import { OTHER_ID, TOWER_ID, towerModel, withTowerVoxels } from "../support/voxelizedModels.ts";

/** The mod with a copy of the first model that the catalogue offers. */
function withCopy({ models }: MyModels, mod: ModDocument = newSublayer()): ModDocument {
  const card = present(modelCardsOf(models, mod)[0]);
  const placed = placedCard(mod, card, card.name, [0, 5, 0]);
  assert.ok(typeof placed !== "string");
  return placed;
}

/** A session of Kongrade 0.1: its model is only in the mod, with one copy. */
function olderMod(): ModDocument {
  const { frame: _, id: __, ...model } = towerModel();
  const { document, id } = withModel(newSublayer(), model);
  return withPlacement(document, { assetKey: modelKey(id), label: "Tower", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
}

function resized(mine: MyModels, scale: number): MyModels {
  return withVoxelsMade(withDraftChanged(withDraftAgain(mine, TOWER_ID), TOWER_ID, { scale }), TOWER_ID);
}

function heightOf({ elements }: ImportedModel): number {
  return sizeOfParts(elements.map(({ triangles }) => decodeTriangles(triangles)))[1];
}

function copiesOf(mod: ModDocument): string[] {
  return mod.placements.filter(({ assetKey }) => assetKey.startsWith("model:")).map(({ assetKey, label }) => `${assetKey} ${label}`);
}

test("a model that is placed is copied into the mod once, and the session keeps it", () => {
  const mine = withTowerVoxels();
  const twice = withCopy(mine, withCopy(mine));
  assert.deepEqual(modelsOf(twice), [{ ...towerModel(), id: "m1", catalogueId: TOWER_ID }]);
  assert.deepEqual(copiesOf(twice), ["model:m1 Tower", "model:m1 Tower"]);
  assert.deepEqual(readModDocument(asSaved(twice), "mod"), twice);
  assert.deepEqual(usedModelKeys(twice), modelCardsOf(mine.models, twice).map(({ key }) => key));
});

test("a change in the catalogue goes to the copies of the open mod, with the new name", () => {
  const mine = withTowerVoxels();
  const mod = withCopy(mine);
  const larger = resized({ ...mine, models: mine.models.map((model) => ({ ...model, name: "Lighthouse" })) }, 3);
  const followed = withModelsFollowing(mod, mine.models, larger.models);
  assert.deepEqual([modelsOf(followed).map(heightOf), copiesOf(followed)], [[12], ["model:m1 Lighthouse"]]);
  // Another change of the catalogue leaves the mod as it is.
  assert.equal(withModelsFollowing(followed, larger.models, larger.models), followed);
});

test("a mod that was not open keeps its version, and a new copy has the new one", () => {
  const mine = withTowerVoxels();
  const mod = withCopy(mine);
  const larger = resized(mine, 3);
  const both = withCopy(larger, mod);
  assert.deepEqual([modelsOf(both).map(heightOf), copiesOf(both)], [[4, 12], ["model:m1 Tower", "model:m2 Tower"]]);
});

test("a deleted model leaves the copies in the mod, and has no card any more", () => {
  const mine = withTowerVoxels();
  const mod = withCopy(mine);
  const card = present(offeredModels(mine.models, mod)[0]);
  const after = withoutOfferedModel({ mine: withDraftAgain(mine, TOWER_ID), document: mod }, card, OTHER_ID);
  assert.deepEqual(after, { mine: NO_MODELS, document: mod });
  assert.deepEqual(offeredModels(after.mine.models, mod), []);
  // Without a mod, it works too.
  assert.deepEqual(withoutOfferedModel({ mine, document: null }, card, OTHER_ID), { mine: NO_MODELS, document: null });
});

test("a model of an older session has a card, and its card can go away while its copies stay", () => {
  const mod = olderMod();
  const cards: OfferedModel[] = offeredModels(withTowerVoxels().models, mod);
  assert.deepEqual(cards.map(({ key }) => key), [`my-model:${TOWER_ID}`, "model:m1"]);
  const placed = withCopy(NO_MODELS, mod);
  assert.deepEqual([modelsOf(placed), copiesOf(placed)], [modelsOf(mod), ["model:m1 Tower", "model:m1 Tower"]]);
  const { mine, document } = withoutOfferedModel({ mine: NO_MODELS, document: mod }, present(cards[1]), OTHER_ID);
  assert.deepEqual([mine, offeredModels([], document)], [NO_MODELS, []]);
  assert.deepEqual(copiesOf(present(document)), ["model:m1 Tower"]);
});

test("Edit in Voxelize brings a model of the mod in the catalogue, then its copies follow", () => {
  const mod = olderMod();
  const { mine, document } = withModelBrought(NO_MODELS, mod, "m1", TOWER_ID);
  assert.deepEqual(mine.models, modelsOf(mod).map((model) => ({ ...model, id: TOWER_ID })));
  assert.deepEqual(offeredModels(mine.models, document).map(({ key }) => key), [`my-model:${TOWER_ID}`]);
  const followed = withModelsFollowing(present(document), mine.models, resized(mine, 2).models);
  assert.deepEqual([modelsOf(followed).map(heightOf), copiesOf(followed)], [[8], ["model:m1 Tower"]]);
  // A model that is not there changes nothing.
  assert.deepEqual(withModelBrought(NO_MODELS, mod, "m9", OTHER_ID), { mine: NO_MODELS, document: mod });
});

test("a material chosen on a copy goes to the model of the catalogue and to its draft, even when its parts moved", () => {
  const parts = ["Walls", "Roof", "Garden"].map((name) => ({ ...present(towerModel().elements[0]), name, palette: "Lagoon" }));
  const house: MyModels = { ...NO_MODELS, models: [{ ...towerModel(), elements: parts }] };
  const again = withDraftAgain(house, TOWER_ID);
  const [, roof, garden] = present(again.drafts[0]).elements;
  const mine = withDraftChanged(again, TOWER_ID, { elements: [present(roof), { ...present(garden), name: "Pond", material: "Sand_Type_00" }] });
  const mod = withCopy(house);
  const model = present(modelsOf(mod)[0]);
  const chosen = model.elements.map((part) => ({ ...part, palette: "Ice", material: part.name === "Roof" ? "Snow_Type_00" : "Rock_Type_00" }));
  const after = withMaterialsOfMod(mine, mod, withModel(mod, { ...model, elements: chosen }).document);
  const materialsOf = (one: { readonly elements: readonly { readonly name: string; readonly material: string; readonly palette: string | null }[] } | undefined): string[] =>
    present(one).elements.map(({ name, material, palette }) => `${name} ${palette} ${material}`);
  assert.deepEqual(materialsOf(after.models[0]), ["Walls Ice Rock_Type_00", "Roof Ice Snow_Type_00", "Garden Ice Rock_Type_00"]);
  // The new palette may not have the material of a part that the mod does not know.
  assert.deepEqual(materialsOf(after.drafts[0]), ["Roof Ice Snow_Type_00", "Pond Ice Rock_Type_00"]);
  // Another change of the mod leaves the catalogue as it is.
  assert.equal(withMaterialsOfMod(mine, mod, withCopy(house, mod)), mine);
});

test("a block takes the form of a model of the catalogue, which the mod then has", () => {
  const { models } = withTowerVoxels();
  const mod = withPlacement(newSublayer(), newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }));
  const [offered] = modelsForBlocks(models, mod);
  const shaped = withModelForm(mod, lastElement(mod).id, present(offered));
  assert.deepEqual([modelsOf(shaped).map(({ catalogueId }) => catalogueId), voxelSolidOf(lastElement(shaped)).model], [[TOWER_ID], "m1"]);
  // The mod has it now, so it is offered once.
  assert.deepEqual(modelsForBlocks(models, shaped).map(({ id }) => id), ["m1"]);
});

test("a saved mod has the models that it uses, and those that are nowhere else", () => {
  const used = withCopy(withTowerVoxels(), olderMod());
  assert.equal(withUsedModelsOnly(used), used);
  const none = { ...used, placements: [] };
  assert.deepEqual(modelsOf(withUsedModelsOnly(none)).map(({ id, catalogueId }) => [id, catalogueId]), [["m1", undefined]]);
});
