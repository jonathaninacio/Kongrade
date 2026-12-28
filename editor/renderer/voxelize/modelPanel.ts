/**
 * The panel at the right: the open model, before or after its voxels, and what the user can do next with it.
 */

import { askConfirm } from "../../../ui/confirmDialog.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type WorkedModel, withoutDraft, withoutWorkedModel, withWorkedModelRenamed } from "../../viewer/catalogue/models/myModels.ts";
import { MODEL_NAME_MAX } from "../../viewer/document/importedModel.ts";
import { canVoxelize, draftPanel } from "./draftPanel.ts";
import { makeVoxels } from "./makeVoxels.ts";
import { changeModels, type VoxelizeState, words } from "./pageState.ts";
import { iconAndText } from "./panelParts.ts";
import { voxelsPanel } from "./voxelsPanel.ts";

export function modelPanel(page: VoxelizeState, model: WorkedModel): HTMLElement[] {
  const body = makeElement("div", "", "voxelize-body");
  body.append(...(model.draft === null ? voxelsPanel(page, model.voxels) : draftPanel(page, model.draft)));
  const foot = makeElement("div", "", "voxelize-foot");
  foot.append(...(model.draft === null ? [placeButton(page, model.id)] : draftButtons(page, model)));
  return [titleLine(page, model), body, foot];
}

function titleLine(page: VoxelizeState, { id, draft, voxels }: WorkedModel): HTMLElement {
  const line = makeElement("div", "", "voxelize-title");
  const { name } = draft ?? voxels;
  const field = makeElement("input");
  field.name = "name";
  field.value = name;
  field.maxLength = MODEL_NAME_MAX;
  field.title = words.nameHelp;
  field.setAttribute("aria-label", words.nameHelp);
  field.addEventListener("change", () => {
    const wanted = field.value.trim();
    if (wanted === "") {
      field.value = name;
    } else {
      changeModels(page, (mine) => withWorkedModelRenamed(mine, id, wanted));
    }
  });
  const remove = makeElement("button", "", "icon-button");
  remove.type = "button";
  remove.title = words.deleteModel;
  remove.setAttribute("aria-label", words.deleteModel);
  remove.append(icon("trash", 18));
  remove.addEventListener("click", () => askToDelete(page, id, name));
  line.append(field, remove);
  return line;
}

function askToDelete(page: VoxelizeState, id: string, name: string): void {
  const question = { title: words.deleteModel, message: words.confirmDelete(name), confirm: words.deleteModel, cancel: words.cancel, danger: true };
  askConfirm(question, (yes) => {
    if (yes) {
      changeModels(page, (mine) => withoutWorkedModel(mine, id));
    }
  });
}

/** A model that already has voxels can go back to them. */
function draftButtons(page: VoxelizeState, { id, draft, voxels }: WorkedModel & { readonly draft: object }): HTMLElement[] {
  const make = iconAndText("voxel", words.voxelize, "voxelize-main", 18);
  make.disabled = !canVoxelize(draft);
  make.title = make.disabled ? words.tooManyVoxels : "";
  make.addEventListener("click", () => {
    make.disabled = true;
    void makeVoxels(page, id);
  });
  if (voxels === null) {
    return [make];
  }
  const cancel = makeElement("button", words.cancel);
  cancel.type = "button";
  cancel.title = words.keepVoxels;
  cancel.addEventListener("click", () => changeModels(page, (mine) => withoutDraft(mine, id)));
  return [cancel, make];
}

function placeButton(page: VoxelizeState, id: string): HTMLButtonElement {
  const place = makeElement("button", words.place, "voxelize-main");
  place.type = "button";
  place.addEventListener("click", () => page.parts.placeInMap(id));
  return place;
}
