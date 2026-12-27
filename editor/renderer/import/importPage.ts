/**
 * The Import page: the user's own 3D models (STL files) become voxel pieces of the mod.
 *
 * At the left are the models of the mod and the model being made. At the right, a 3D view shows the model, and its
 * voxels once "Voxelize" was clicked. "Add to the mod" keeps the model in the mod. Create then places it from the
 * catalogue ("Imported models"), and Kongrade Patcher makes the same voxels when it installs the mod.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import { readStl } from "../../../core/formats/stl.ts";
import { openEdgeCount } from "../../../core/voxel/models/openEdges.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { MODEL_ELEMENTS_MAX, modelsOf } from "../../viewer/document/importedModel.ts";
import { draftForm } from "./draftForm.ts";
import { DEFAULT_MATERIAL, type DraftElement, EMPTY_DRAFT, withChangedMaterials } from "./importDraft.ts";
import { changeDraft, drawModel, type ImportPageParts, type ImportState, openModel, words } from "./importState.ts";
import { ImportView } from "./importView.ts";
import { modelList } from "./modelList.ts";

export interface ImportPage {
  /** Shows the models of the mod again. It is called when the page opens, and after another session is opened. */
  refresh(): void;
  /** Opens a model of the mod to change it. "Edit in Import" of Create does it. */
  edit(id: string): void;
}

export function setUpImportPage(parts: ImportPageParts): ImportPage {
  const fileInput = makeElement("input");
  const page: ImportState = {
    parts,
    view: new ImportView(parts.view),
    draft: EMPTY_DRAFT,
    openedModel: null,
    drawSide: () => drawSide(page, fileInput),
  };
  fileInput.type = "file";
  fileInput.accept = ".stl";
  fileInput.multiple = true;
  fileInput.hidden = true;
  fileInput.addEventListener("change", () => {
    void addFiles(page, [...(fileInput.files ?? [])]);
    fileInput.value = "";
  });
  acceptDroppedFiles(page, parts.side);
  acceptDroppedFiles(page, parts.view);
  page.drawSide();
  return {
    refresh: () => refresh(page),
    edit: (id) => {
      const mod = parts.document();
      const model = mod === null ? undefined : modelsOf(mod).find((candidate) => candidate.id === id);
      if (model !== undefined) {
        openModel(page, model);
      }
    },
  };
}

function drawSide(page: ImportState, fileInput: HTMLInputElement): void {
  const mod = page.parts.document();
  page.parts.side.replaceChildren(
    makeElement("h2", words.title),
    makeElement("p", words.help, "muted import-help"),
    ...(mod === null ? [makeElement("p", words.noMod, "import-warning")] : modelList(page, mod)),
    ...draftForm(page, () => fileInput.click()),
    fileInput,
  );
}

function acceptDroppedFiles(page: ImportState, target: HTMLElement): void {
  target.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types.includes("Files") === true) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  });
  target.addEventListener("drop", (event) => {
    if (event.dataTransfer !== null && event.dataTransfer.files.length > 0) {
      event.preventDefault();
      void addFiles(page, [...event.dataTransfer.files]);
    }
  });
}

/** Adds STL files to the model being made. A file that cannot be read is left out, and the status line says why. */
async function addFiles(page: ImportState, files: readonly File[]): Promise<void> {
  const added: DraftElement[] = [];
  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".stl")) {
      page.parts.status(words.notStl(file.name));
      continue;
    }
    try {
      const raw = readStl(new Uint8Array(await file.arrayBuffer()));
      added.push({ name: file.name.replace(/\.stl$/i, ""), material: DEFAULT_MATERIAL, palette: null, raw, openEdges: openEdgeCount(raw) });
    } catch (error: unknown) {
      page.parts.status(words.readError(file.name, errorMessage(error)));
    }
  }
  const [first] = added;
  if (first !== undefined) {
    const { draft } = page;
    changeDraft(page, { name: draft.name === "" ? first.name : draft.name, elements: [...draft.elements, ...added].slice(0, MODEL_ELEMENTS_MAX) }, true);
  }
}

/** The mod may have changed since the page was last seen: the model being made follows it. */
function refresh(page: ImportState): void {
  const mod = page.parts.document();
  const { draft, openedModel } = page;
  const saved = draft.id === null || mod === null ? undefined : modelsOf(mod).find((model) => model.id === draft.id);
  if (draft.id !== null && saved === undefined) {
    // The mod no longer has this model (an Undo, or another session): the page starts a new one.
    page.draft = EMPTY_DRAFT;
    page.openedModel = null;
    drawModel(page, false);
  } else if (saved !== undefined && openedModel !== null && saved !== openedModel) {
    page.draft = withChangedMaterials(draft, openedModel, saved);
    page.openedModel = saved;
    drawModel(page, false);
  }
  page.drawSide();
  page.view.resize();
}
