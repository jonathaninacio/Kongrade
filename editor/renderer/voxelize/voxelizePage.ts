/**
 * The Voxelize page: the user's own 3D models (STL files) become voxel pieces that every mod can use.
 *
 * While there is no model, a card in the middle of the page takes the first files. Then the models are in the panel at
 * the left, and the open one is in the panel at the right. The 3D view shows the model until its voxels are made. After
 * that, it only shows the voxels. Create places them from its catalogue ("My models"), and Kongrade Patcher makes the
 * same ones when it installs the mod.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { type WorkedModel, workedModels } from "../../viewer/catalogue/models/myModels.ts";
import { importedModelMesh } from "../../viewer/gameModels/importedModelMesh.ts";
import { readGamePalettes } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { errorText } from "../window/statusLine.ts";
import { windowState } from "../window/windowState.ts";
import { dropZone, showZonesDuringDrag } from "./dropZone.ts";
import { addNewModel } from "./modelFiles.ts";
import { modelList } from "./modelList.ts";
import { measuredParts } from "./modelMeasures.ts";
import { modelPanel } from "./modelPanel.ts";
import { chooseModel, openModel, type VoxelizePageParts, type VoxelizeState, words } from "./pageState.ts";
import { partMaterials } from "./partMaterial.ts";
import type { ShownPart } from "./shownParts.ts";
import { type ShownModel, VoxelizeView } from "./voxelizeView.ts";

export interface VoxelizePage {
  /** Shows the page again: when it opens, after a change of the models, and when a button of the menu changes the view. */
  refresh(): void;
  /** Opens a model of the catalogue. "Edit in Voxelize" of Create does it. */
  edit(id: string): void;
}

export function setUpVoxelizePage(parts: VoxelizePageParts): VoxelizePage {
  const view = new VoxelizeView(parts.view, { left: parts.models, right: parts.model });
  let isPlanned = false;
  const page: VoxelizeState = {
    parts,
    openId: null,
    openCards: new Set(),
    notices: new WeakMap(),
    // A change of a field comes before the key Tab moves to the next one. The page waits until then, so that the next
    // field can keep the focus.
    refresh: () => {
      if (!isPlanned) {
        isPlanned = true;
        setTimeout(() => {
          isPlanned = false;
          drawPage(page, view);
        }, 0);
      }
    },
  };
  showZonesDuringDrag(parts.page);
  return { refresh: page.refresh, edit: (id) => chooseModel(page, id) };
}

function drawPage(page: VoxelizeState, view: VoxelizeView): void {
  const { parts } = page;
  const models = workedModels(parts.mine());
  if (!models.some(({ id }) => id === page.openId)) {
    // The open model went away, by an Undo for example.
    page.openId = models.at(-1)?.id ?? null;
    page.openCards.clear();
  }
  const model = openModel(page);
  parts.welcome.hidden = model !== null;
  parts.models.hidden = model === null;
  parts.model.hidden = model === null;
  if (model === null) {
    parts.welcome.replaceChildren(...welcomeCard(page));
  } else {
    replaceContent(parts.models, modelList(page, models));
    replaceContent(parts.model, modelPanel(page, model));
    readPalettesFor(page);
  }
  showInView(page, view, model);
}

function welcomeCard(page: VoxelizeState): HTMLElement[] {
  const { title, help, drop, choose, parts } = words.welcome;
  const zone = dropZone({ size: "large", iconName: "voxel", title: drop, note: choose }, (files) => void addNewModel(page, files));
  return [makeElement("h2", title), makeElement("p", help), zone, makeElement("p", parts)];
}

/** Draws the page a second time once the palettes of the game are read. Without them, the plain colours stay. */
function readPalettesFor(page: VoxelizeState): void {
  if (modState.gamePalettes === null) {
    void readGamePalettes().then(page.refresh, () => undefined);
  }
}

// ---------- The 3D view ----------

function showInView(page: VoxelizeState, view: VoxelizeView, model: WorkedModel | null): void {
  try {
    view.show(model === null ? null : shownModel(model));
  } catch (error: unknown) {
    view.show(null);
    page.parts.status(errorText(error));
  }
  void view.showDonkeyKong(model !== null && windowState.donkeyKongShown).then(
    (problem) => {
      if (problem !== null) {
        page.parts.status(words.noDonkeyKong(problem));
      }
    },
    (error: unknown) => page.parts.status(words.noDonkeyKong(errorText(error))),
  );
}

/** The model as its files hold it, or its voxels once they are made. */
function shownModel({ id, draft, voxels }: WorkedModel): ShownModel {
  const { elements } = draft ?? voxels;
  const materials = partMaterials(elements);
  const gameMaterialOf = (slot: string): string | null =>
    windowState.gameRenderShown ? (materials[elements.findIndex(({ material }) => material === slot)]?.gameMaterial ?? null) : null;
  const { parts, size } = measuredParts(draft ?? { elements });
  const shown: readonly Omit<ShownPart, "gameMaterial">[] =
    draft === null
      ? importedModelMesh(voxels).materials.map(({ name, positions, indices }) => ({ slot: name, positions, indices }))
      : parts.map((positions, index) => ({ slot: elements[index]?.material ?? "", positions, indices: null }));
  return { id, size, parts: shown.map((part) => ({ ...part, gameMaterial: gameMaterialOf(part.slot) })) };
}

// ---------- The panels ----------

/** Fills a panel again. What the user scrolled to stays there, and the control that they use keeps the focus. */
function replaceContent(panel: HTMLElement, content: readonly HTMLElement[]): void {
  const focused = focusedControl(panel);
  const scrolled = scrollerOf(panel)?.scrollTop ?? 0;
  panel.replaceChildren(...content);
  const scroller = scrollerOf(panel);
  if (scroller !== null) {
    scroller.scrollTop = scrolled;
  }
  if (focused !== null) {
    controlsOf(panel).find((control) => nameOfControl(control) === focused)?.focus({ preventScroll: true });
  }
}

function scrollerOf(panel: HTMLElement): Element | null {
  return panel.querySelector(".voxelize-body, .voxelize-models");
}

function controlsOf(panel: HTMLElement): (HTMLInputElement | HTMLButtonElement)[] {
  return [...panel.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")];
}

/** The name of the control that has the focus. Null: it is not in this panel. */
function focusedControl(panel: HTMLElement): string | null {
  const control = controlsOf(panel).find((candidate) => candidate === document.activeElement);
  return control === undefined ? null : nameOfControl(control);
}

function nameOfControl(control: HTMLInputElement | HTMLButtonElement): string {
  return [control.name, control.textContent, control.title].join("|");
}
