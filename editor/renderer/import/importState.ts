/**
 * What the Import page shows now: the model being made, and the parts of the window that the page uses.
 */

import type * as THREE from "three";
import type { ImportedModel } from "../../viewer/document/importedModel.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { text } from "../strings.ts";
import { type Draft, draftOfModel, EMPTY_DRAFT, placedTriangles } from "./importDraft.ts";
import type { ImportView } from "./importView.ts";

export interface ImportPageParts {
  readonly side: HTMLElement;
  readonly view: HTMLElement;
  /** The mod of the session. Null: there is none yet. */
  readonly document: () => ModDocument | null;
  /** Puts the changed mod in place, as one step of Create's history. */
  readonly changeDocument: (next: ModDocument) => void;
  /** Opens the material window for a slot. The answer is the material chosen, or null. */
  readonly chooseMaterial: (slot: string, palette: string | null) => Promise<{ slot: string; palette: string } | null>;
  /** The colour a material slot is drawn in. View and Create use the same one when the terrain has no textures. */
  readonly materialColor: (slot: string) => THREE.Color;
  /** The "Edible" tag of the game's material that a slot takes in a palette (hidden when DK does not eat it). */
  readonly edibleMark: (slot: string, palette: string | null) => HTMLElement;
  /** The facts of the game's material that a slot takes in a palette, as the material window shows them. */
  readonly materialInfo: (slot: string, palette: string | null) => HTMLElement;
  readonly status: (message: string) => void;
}

export interface ImportState {
  readonly parts: ImportPageParts;
  readonly view: ImportView;
  draft: Draft;
  /** The model as the mod held it when it was opened or saved here. */
  openedModel: ImportedModel | null;
  /** Shows the left side again: the models of the mod, and the settings of the model being made. */
  readonly drawSide: () => void;
}

export const words = text.importPage;

/** Draws the model being made. `fromItsFront` also moves the camera, so that the whole model is in view. */
export function drawModel(page: ImportState, fromItsFront: boolean): void {
  const shown = placedTriangles(page.draft).map((triangles, index) => ({
    triangles,
    color: page.parts.materialColor(page.draft.elements[index]?.material ?? ""),
  }));
  page.view.drawModel(shown, { fromItsFront });
}

/** Changes the model being made, then shows it again. */
export function changeDraft(page: ImportState, next: Partial<Draft>, fromItsFront: boolean): void {
  page.draft = { ...page.draft, ...next };
  drawModel(page, fromItsFront);
  page.drawSide();
}

/** Opens a model of the mod (null: a new model). */
export function openModel(page: ImportState, model: ImportedModel | null): void {
  page.openedModel = model;
  changeDraft(page, model === null ? EMPTY_DRAFT : draftOfModel(model), true);
}
