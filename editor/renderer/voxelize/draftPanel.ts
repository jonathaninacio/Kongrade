/**
 * The panel of a model before its voxels: its size, the size of its voxels and its parts.
 */

import { roundTo, SHOWN_DECIMALS } from "../../../core/formats/numbers.ts";
import { AXIS_INDEXES } from "../../../core/geometry/vector3.ts";
import { withoutItemAt } from "../../../core/lists.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { PIECE_CELL_SIZES } from "../../viewer/blocks/pieceCells.ts";
import { type ModelDraft, withDraftChanged } from "../../viewer/catalogue/models/myModels.ts";
import { FULL_TURN } from "../../viewer/document/modelShape.ts";
import { choiceButtons, numberField } from "../properties/controls.ts";
import { dropZone } from "./dropZone.ts";
import { addParts } from "./modelFiles.ts";
import { hasHoles, hasTooManyVoxels, type MeasuredParts, measuredParts } from "./modelMeasures.ts";
import { changeModels, type VoxelizeState, words } from "./pageState.ts";
import { help, iconAndText, notice, panelSection } from "./panelParts.ts";
import { partCard } from "./partCard.ts";
import { choosePartMaterial, partMaterials } from "./partMaterial.ts";

/** The sizes that a side of a model can have, in metres. */
const SIDE_RANGE = { low: 0.1, high: 1000, step: 0.1 } as const;

export function draftPanel(page: VoxelizeState, draft: ModelDraft): HTMLElement[] {
  const measured = measuredParts(draft);
  return [sizeSection(page, draft, measured), voxelSizeSection(page, draft, measured), partsSection(page, draft)];
}

/** Whether "Voxelize" can be used. */
export function canVoxelize(draft: ModelDraft): boolean {
  return !hasTooManyVoxels(measuredParts(draft), draft.cellSize);
}

// ---------- The size ----------

function sizeSection(page: VoxelizeState, draft: ModelDraft, { size }: MeasuredParts): HTMLElement {
  const { width, height, depth } = words.sides;
  const fields = makeElement("div", "", "voxelize-sides");
  fields.append(...AXIS_INDEXES.map((axis) => sideField(page, draft, [width, height, depth][axis] ?? "", size[axis])));
  const turn = makeElement("div", "", "voxelize-line");
  const standUp = iconAndText("rotate", words.standUp, "voxelize-button");
  standUp.title = words.standUpHelp;
  standUp.addEventListener("click", () => changeModels(page, (mine) => withDraftChanged(mine, draft.id, { turns: (draft.turns + 1) % FULL_TURN })));
  turn.append(makeElement("span", words.lying), standUp);
  return panelSection(words.size, fields, help(words.sizeHelp), turn);
}

/** The size of one side. The model keeps its proportions, so the two other sides follow. */
function sideField(page: VoxelizeState, draft: ModelDraft, name: string, side: number): HTMLElement {
  const label = makeElement("label", name, "voxelize-side");
  const field = numberField(
    roundTo(side, SHOWN_DECIMALS),
    SIDE_RANGE,
    (wanted) => changeModels(page, (mine) => withDraftChanged(mine, draft.id, { scale: (draft.scale * wanted) / side })),
    "",
  );
  field.name = name;
  // A model that is flat on this side stays flat.
  field.disabled = side === 0;
  const box = makeElement("span", "", "voxelize-field");
  box.append(field, makeElement("i", "m"));
  label.append(box);
  return label;
}

// ---------- The size of the voxels ----------

function voxelSizeSection(page: VoxelizeState, draft: ModelDraft, measured: MeasuredParts): HTMLElement {
  const sizes = choiceButtons(
    PIECE_CELL_SIZES.map((size) => ({ value: String(size), name: words.metres(size) })),
    String(draft.cellSize),
    (size) => changeModels(page, (mine) => withDraftChanged(mine, draft.id, { cellSize: Number(size) })),
    words.voxelSize,
  );
  const ends = makeElement("div", "", "voxelize-line muted");
  ends.append(makeElement("span", words.moreDetails), makeElement("span", words.lighterMod));
  const problem = hasTooManyVoxels(measured, draft.cellSize) ? words.tooManyVoxels : page.notices.get(draft);
  return panelSection(words.voxelSize, sizes, ends, ...(problem === undefined ? [] : [notice("error", problem)]));
}

// ---------- The parts ----------

function partsSection(page: VoxelizeState, draft: ModelDraft): HTMLElement {
  const { id, elements } = draft;
  const materials = partMaterials(elements);
  const cards = elements.map((part, index) =>
    partCard(page, { part, index, material: materials[index] ?? { palette: null, gameMaterial: null } }, {
      chooseMaterial: () => void choosePartMaterial(page, id, index),
      remove: elements.length === 1 ? null : () => removePart(page, draft, index),
    }),
  );
  const lost = page.notices.get(elements);
  return panelSection(
    words.parts,
    help(words.partsHelp),
    ...(lost === undefined ? [] : [notice("warning", lost)]),
    ...elements.filter(hasHoles).map(({ name }) => notice("warning", words.holes(name))),
    ...cards,
    dropZone({ size: "small", iconName: "add", title: words.addPart, note: words.dropOrClick }, (files) => void addParts(page, files)),
  );
}

function removePart(page: VoxelizeState, { id, elements }: ModelDraft, index: number): void {
  // The cards are known by their number, and the ones after this part take another one.
  page.openCards.clear();
  changeModels(page, (mine) => withDraftChanged(mine, id, { elements: withoutItemAt(elements, index) }));
}
