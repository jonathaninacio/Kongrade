/**
 * What the Voxelize page shows now, and how its parts change it.
 *
 * The models are the user's own (`catalogue/models/myModels.ts`), so the page works without any mod. The window saves
 * each change, and Undo takes it back. The window then calls the page, which draws everything again.
 */

import { type MyModels, type WorkedModel, workedModel } from "../../viewer/catalogue/models/myModels.ts";
import { text } from "../strings.ts";

export const words = text.voxelizePage;

/** What the page needs of the window. */
export interface VoxelizePageParts {
  readonly page: HTMLElement;
  readonly view: HTMLElement;
  /** The card in the middle of the page, while there is no model. */
  readonly welcome: HTMLElement;
  /** The panel at the left, with all the models. */
  readonly models: HTMLElement;
  /** The panel at the right, with the open model. */
  readonly model: HTMLElement;
  readonly mine: () => MyModels;
  /** Puts the changed models in place, as one step of Undo. */
  readonly changeModels: (next: MyModels) => void;
  /** Shows models that the user only tries. This makes no step of Undo. */
  readonly tryModels: (next: MyModels) => void;
  /** Opens Create with the model in the hand of the user. */
  readonly placeInMap: (id: string) => void;
  readonly status: (message: string) => void;
}

export interface VoxelizeState {
  readonly parts: VoxelizePageParts;
  /** The id of the open model. Null: there is no model. */
  openId: string | null;
  /** The numbers of the parts whose facts are shown. */
  readonly openCards: Set<number>;
  /**
   * What the user has to know about a draft or about the parts of a model. After a change, they are another object. So
   * the notice goes away by itself, and Undo brings it back.
   */
  readonly notices: WeakMap<object, string>;
  /** Draws the page again from the models. */
  readonly refresh: () => void;
}

/** The open model. Null: there is no model. */
export function openModel(page: VoxelizeState): WorkedModel | null {
  return workedModel(page.parts.mine(), page.openId);
}

export function chooseModel(page: VoxelizeState, id: string): void {
  if (id !== page.openId) {
    page.openId = id;
    page.openCards.clear();
    page.refresh();
  }
}

/** Changes the models. `change` gets the models as they are now. */
export function changeModels(page: VoxelizeState, change: (mine: MyModels) => MyModels): void {
  page.parts.changeModels(change(page.parts.mine()));
}
