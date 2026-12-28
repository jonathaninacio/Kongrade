/** A tower as a 3D program writes it, and the models that the Voxelize page makes of it. */

import { type ModelDraft, type MyModels, NO_MODELS, withNewDraft, withVoxelsMade } from "../../editor/viewer/catalogue/models/myModels.ts";
import type { ImportedModel } from "../../editor/viewer/document/importedModel.ts";
import { NEW_MODEL_TURNS } from "../../editor/viewer/document/modelShape.ts";
import { encodeTriangles } from "../../editor/viewer/document/modelTriangles.ts";
import { boxTriangles } from "./boxTriangles.ts";
import { present } from "./present.ts";

/** Z is up, and it does not stand on the origin. */
export const TOWER = boxTriangles([10, 20, 5], [12, 23, 9]);

export const TOWER_ID = "0a1b2c3d-0000-4000-8000-000000000001";
export const OTHER_ID = "0a1b2c3d-0000-4000-8000-000000000002";

export function towerDraft(changes: Partial<ModelDraft> = {}): ModelDraft {
  const elements = [{ name: "Tower", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(TOWER) }];
  return { id: TOWER_ID, name: "Tower", cellSize: 1, turns: NEW_MODEL_TURNS, scale: 1, elements, ...changes };
}

/** A catalogue where the tower is voxels. */
export function withTowerVoxels(changes: Partial<ModelDraft> = {}, mine: MyModels = NO_MODELS): MyModels {
  const draft = towerDraft(changes);
  return withVoxelsMade(withNewDraft(mine, draft), draft.id);
}

export function towerModel(changes: Partial<ModelDraft> = {}): ImportedModel {
  return present(withTowerVoxels(changes).models[0]);
}
