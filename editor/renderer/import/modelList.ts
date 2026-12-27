/**
 * The models that the mod already holds: a click opens one, the bin deletes it.
 */

import { askConfirm } from "../../../ui/confirmDialog.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type ImportedModel, modelKey, modelsOf, withoutModel } from "../../viewer/document/importedModel.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { text } from "../strings.ts";
import { type ImportState, openModel, words } from "./importState.ts";

export function modelList(page: ImportState, mod: ModDocument): HTMLElement[] {
  const models = modelsOf(mod);
  const list = makeElement("div", "", "import-models");
  if (models.length === 0) {
    list.append(makeElement("p", words.noModels, "muted"));
  }
  list.append(...models.map((model) => modelRow(page, model)));
  const newModel = makeElement("button", "", "import-new");
  newModel.append(icon("add", 14), words.newModel);
  newModel.addEventListener("click", () => openModel(page, null));
  return [makeElement("h3", words.inMod, "import-section"), list, newModel];
}

function modelRow(page: ImportState, model: ImportedModel): HTMLDivElement {
  const row = makeElement("div", "", "import-model-row");
  row.classList.toggle("selected", model.id === page.draft.id);
  const name = makeElement("button", model.name, "import-model-name");
  name.title = words.editModel;
  name.addEventListener("click", () => openModel(page, model));
  const remove = makeElement("button", "", "icon-button small import-remove");
  remove.append(icon("trash", 14));
  remove.title = words.deleteModel;
  remove.addEventListener("click", () => askToDelete(page, model));
  row.append(icon("voxel", 14), name, makeElement("span", text.builtIns.imported(model.elements.length, model.cellSize), "muted import-model-detail"), remove);
  return row;
}

/** Deletes a model after a question: its copies placed in Create go with it. */
function askToDelete(page: ImportState, model: ImportedModel): void {
  const mod = page.parts.document();
  if (mod === null) {
    return;
  }
  const copies = mod.placements.filter((placement) => placement.assetKey === modelKey(model.id)).length;
  const question = {
    title: words.deleteModel,
    message: words.confirmDelete(model.name, copies),
    confirm: words.deleteModel,
    cancel: words.cancel,
    danger: true,
  };
  askConfirm(question, (yes) => {
    const now = page.parts.document();
    if (!yes || now === null) {
      return;
    }
    page.parts.changeDocument(withoutModel(now, model.id));
    if (page.draft.id === model.id) {
      openModel(page, null);
    } else {
      page.drawSide();
    }
  });
}
