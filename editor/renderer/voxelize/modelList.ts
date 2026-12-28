/**
 * The panel at the left: all the models of the user, and the zone that makes a new one.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { WorkedModel } from "../../viewer/catalogue/models/myModels.ts";
import { dropZone } from "./dropZone.ts";
import { addNewModel } from "./modelFiles.ts";
import { chooseModel, type VoxelizeState, words } from "./pageState.ts";

export function modelList(page: VoxelizeState, models: readonly WorkedModel[]): HTMLElement[] {
  const head = makeElement("h2", words.models, "voxelize-head");
  head.append(makeElement("span", String(models.length), "muted"));
  const list = makeElement("div", "", "voxelize-models");
  list.append(...models.map((model) => modelRow(page, model)));
  const foot = makeElement("div", "", "voxelize-foot");
  foot.append(dropZone({ size: "small", iconName: "add", title: words.newModel, note: words.dropOrClick }, (files) => void addNewModel(page, files)));
  return [head, list, foot];
}

/** Its icon says whether the model is made of voxels, or can still be changed. */
function modelRow(page: VoxelizeState, { id, draft, voxels }: WorkedModel): HTMLButtonElement {
  const { name, elements } = draft ?? voxels;
  const row = makeElement("button", "", "voxelize-model");
  row.type = "button";
  row.setAttribute("aria-pressed", String(id === page.openId));
  row.append(icon(draft === null ? "voxel" : "formModel", 16), makeElement("b", name), makeElement("small", words.partCount(elements.length)));
  row.addEventListener("click", () => chooseModel(page, id));
  return row;
}
