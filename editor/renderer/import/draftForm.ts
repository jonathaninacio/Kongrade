/**
 * The settings of the model being made: its name, its files, its size, the size of its voxels, then its two buttons.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import { buildMeshPiece, meshSampleCount } from "../../../core/voxel/models/buildMeshPiece.ts";
import { GRID_SAMPLES_MAX } from "../../../core/voxel/voxelGrid.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import { PIECE_CELL_SIZES, pieceTypeOf } from "../../viewer/blocks/pieceCells.ts";
import { MODEL_CELL_SIZE_ADVISED, modelsOf, withModel } from "../../viewer/document/importedModel.ts";
import { buildShapedPieceMesh } from "../../viewer/gameModels/shapedPieceMesh.ts";
import { text } from "../strings.ts";
import { DEFAULT_MATERIAL, type DraftElement, keptElements, MODEL_NAME_MAX, placedSize, placedTriangles } from "./importDraft.ts";
import { changeDraft, type ImportState, openModel, words } from "./importState.ts";

/** How long the status line has to show "Making the voxels…" before the work holds the window, in milliseconds. */
const STATUS_TIME = 30;

/** `chooseFiles` opens the window that chooses STL files on the disk. */
export function draftForm(page: ImportState, chooseFiles: () => void): HTMLElement[] {
  const { draft } = page;
  const elements = makeElement("div", "", "import-elements");
  if (draft.elements.length === 0) {
    elements.append(makeElement("p", words.dropHere, "muted import-drop"));
  }
  draft.elements.forEach((element, index) => elements.append(elementRow(page, element, index), page.parts.materialInfo(element.material, element.palette)));
  const add = makeElement("button", "", "import-add");
  add.append(icon("add", 14), words.addFiles);
  add.title = words.addFilesHelp;
  add.addEventListener("click", chooseFiles);
  const samples = draft.elements.length === 0 ? null : samplesOf(page);
  const isTooLarge = samples !== null && samples > GRID_SAMPLES_MAX;
  return [
    makeElement("h3", draft.id === null ? words.model : words.editing(draft.name), "import-section"),
    nameField(page),
    makeElement("h4", words.files, "import-subsection"),
    elements,
    add,
    makeElement("h4", words.size, "import-subsection"),
    scaleField(page),
    upAxisField(page),
    ...sizeNote(page),
    cellSizeField(page),
    makeElement("p", text.cellType(draft.cellSize, pieceTypeOf(draft.cellSize)), "muted import-note"),
    ...(samples === null ? [] : [samplesNote(samples, isTooLarge)]),
    actionButtons(page, draft.elements.length > 0 && !isTooLarge),
  ];
}

function field(name: string, control: HTMLElement): HTMLLabelElement {
  const row = makeElement("label", "", "import-row");
  row.append(makeElement("span", name, "import-label"), control);
  return row;
}

function nameField(page: ImportState): HTMLLabelElement {
  const name = makeElement("input");
  name.type = "text";
  name.maxLength = MODEL_NAME_MAX;
  name.value = page.draft.name;
  name.placeholder = words.defaultName;
  name.addEventListener("input", () => {
    page.draft = { ...page.draft, name: name.value };
  });
  return field(words.name, name);
}

/** One STL file of the model: its name, its triangles, its material, and the button that takes it out. */
function elementRow(page: ImportState, element: DraftElement, index: number): HTMLDivElement {
  const facts = makeElement("div", "", "import-element-facts");
  facts.append(makeElement("span", element.name, "import-element-name"), makeElement("span", words.triangles(element.raw.length / 9), "muted"));
  if (element.openEdges > 0) {
    facts.append(makeElement("span", words.openEdges(element.openEdges), "import-warning"));
  }
  const swatch = makeElement("span", "", "list-swatch");
  swatch.style.background = `#${page.parts.materialColor(element.material).getHexString()}`;
  const material = makeElement("button", "", "import-material");
  material.append(swatch, makeElement("span", element.material), page.parts.edibleMark(element.material, element.palette));
  material.title = words.materialHelp;
  material.addEventListener("click", () => void chooseElementMaterial(page, index));
  const remove = makeElement("button", "", "icon-button small import-remove");
  remove.append(icon("close", 14));
  remove.title = words.removeElement;
  remove.addEventListener("click", () => changeDraft(page, { elements: page.draft.elements.filter((_, at) => at !== index) }, false));
  const row = makeElement("div", "", "import-element");
  row.append(facts, material, remove);
  return row;
}

async function chooseElementMaterial(page: ImportState, index: number): Promise<void> {
  const element = page.draft.elements[index];
  const choice = element === undefined ? null : await page.parts.chooseMaterial(element.material, element.palette);
  if (choice === null) {
    return;
  }
  const elements = page.draft.elements.map((each, at) => (at === index ? { ...each, material: choice.slot, palette: choice.palette } : each));
  changeDraft(page, { elements }, false);
}

function scaleField(page: ImportState): HTMLLabelElement {
  const scale = makeElement("input");
  scale.type = "number";
  scale.min = "0.0001";
  scale.step = "any";
  scale.value = String(page.draft.scale);
  scale.title = words.scaleHelp;
  scale.addEventListener("change", () => {
    const value = Number(scale.value);
    if (Number.isFinite(value) && value > 0) {
      changeDraft(page, { scale: value }, true);
    }
  });
  return field(words.scale, scale);
}

function upAxisField(page: ImportState): HTMLLabelElement {
  const up = makeElement("select");
  up.append(makeOption("y", words.upY), makeOption("z", words.upZ));
  up.value = page.draft.up;
  up.addEventListener("change", () => changeDraft(page, { up: up.value === "z" ? "z" : "y" }, true));
  return field(words.upAxis, up);
}

function sizeNote(page: ImportState): HTMLElement[] {
  const size = placedSize(page.draft);
  return size === null ? [] : [makeElement("p", words.dimensions(size.x, size.y, size.z), "muted import-note")];
}

function cellSizeField(page: ImportState): HTMLLabelElement {
  const cell = makeElement("select");
  cell.title = words.cellSizeHelp;
  cell.append(...PIECE_CELL_SIZES.map((metres) => makeOption(String(metres), words.cell(metres, metres === MODEL_CELL_SIZE_ADVISED))));
  cell.value = String(page.draft.cellSize);
  cell.addEventListener("change", () => {
    page.draft = { ...page.draft, cellSize: Number(cell.value) };
    page.view.clearVoxels();
    page.drawSide();
  });
  return field(words.cellSize, cell);
}

/** How many points the voxels of the model take: the game's pieces have a limit. */
function samplesOf(page: ImportState): number {
  return meshSampleCount(
    placedTriangles(page.draft).map((triangles) => ({ triangles, material: DEFAULT_MATERIAL })),
    page.draft.cellSize,
  );
}

function samplesNote(samples: number, isTooLarge: boolean): HTMLParagraphElement {
  return isTooLarge
    ? makeElement("p", `${words.samples(samples)} · ${words.tooLarge}`, "import-warning import-note")
    : makeElement("p", words.samples(samples), "muted import-note");
}

/** "Voxelize", which shows the voxels, and the button that puts the model in the mod. */
function actionButtons(page: ImportState, isReady: boolean): HTMLDivElement {
  const preview = makeElement("button", words.voxelize, "import-voxelize");
  preview.title = words.voxelizeHelp;
  preview.disabled = !isReady;
  preview.addEventListener("click", () => voxelize(page));
  const keep = makeElement("button", page.draft.id === null ? words.addToMod : words.saveInMod, "primary import-save");
  keep.disabled = !isReady || page.parts.document() === null;
  keep.addEventListener("click", () => saveInMod(page));
  const actions = makeElement("div", "", "import-actions");
  actions.append(preview, keep);
  return actions;
}

function voxelize(page: ImportState): void {
  page.parts.status(words.voxelizing);
  window.setTimeout(() => {
    const started = performance.now();
    try {
      const { draft } = page;
      const piece = buildMeshPiece(
        placedTriangles(draft).map((triangles, index) => ({ triangles, material: draft.elements[index]?.material ?? DEFAULT_MATERIAL })),
        draft.cellSize,
      );
      page.view.drawVoxels(buildShapedPieceMesh("import", piece).materials, page.parts.materialColor);
      page.parts.status(words.voxelized((performance.now() - started) / 1000));
    } catch (error: unknown) {
      page.parts.status(errorMessage(error));
    }
  }, STATUS_TIME);
}

/** Puts the model in the mod. The page then goes on with that model, so that saving again changes the same one. */
function saveInMod(page: ImportState): void {
  const mod = page.parts.document();
  if (mod === null) {
    page.parts.status(words.noMod);
    return;
  }
  const { draft } = page;
  const typed = draft.name.trim();
  const name = typed === "" ? words.defaultName : typed.slice(0, MODEL_NAME_MAX);
  const made = withModel(mod, { ...(draft.id === null ? {} : { id: draft.id }), name, cellSize: draft.cellSize, elements: keptElements(draft) });
  page.parts.changeDocument(made.document);
  openModel(page, modelsOf(made.document).find((model) => model.id === made.id) ?? null);
  page.parts.status(draft.id === null ? words.addedToMod(name) : words.savedInMod(name));
}
