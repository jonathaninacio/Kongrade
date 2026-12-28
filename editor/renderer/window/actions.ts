/**
 * The actions of the window that any of its files can ask for, without knowing the file that does them.
 *
 * Changing the mod refreshes the list, the drawings and the properties. The properties change the mod in turn. If these
 * files imported each other, none could be read or loaded alone. So a file that needs an action imports it from here.
 * The file that does the action gives it to `provideWindowActions` when the window opens (editor/renderer/viewer.ts).
 */

import type { ModelsAndMod } from "../../viewer/catalogue/models/modelsInMod.ts";
import type { SessionCamera } from "../../viewer/document/editorSession.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { Environment } from "../../viewer/screen/environments.ts";

/** Why another mod is shown: a change of the user, a mod just opened, or a step of the history. */
export type ModChange = "edit" | "load" | "history";

/** A place of the page where a menu opens, as a mouse event gives it. */
export interface PagePoint {
  readonly clientX: number;
  readonly clientY: number;
}

export interface WindowActions {
  /** Shows another mod in Create: its drawings, its list and its properties follow. */
  readonly setModDocument: (document: ModDocument | null, change?: ModChange) => void;
  /** The same, with other 3D models of the user in the catalogue. */
  readonly setModelsAndMod: (state: ModelsAndMod, change?: ModChange) => void;
  /** Draws the mod again, for a drawing that was still loading. */
  readonly showCreatorScene: () => void;
  /** Fills the list of the mod's elements again. */
  readonly showModItems: () => void;
  /** Fills the properties of the mod's selected element again. */
  readonly showCopyDetails: () => void;
  /** Makes these elements of the mod the selected ones. */
  readonly showCopySelection: (ids: string[], showProperties: boolean) => void;
  /** Opens the menu of an element of the mod. `pasteAt` is where Paste places its copy, null for none. */
  readonly openCopyMenu: (id: string, at: PagePoint, pasteAt: MouseEvent | null, groupTitle?: string | null) => void;
  /** Loads a scenario of a map of the game in View. */
  readonly openScene: (stage: string, scenario: number, keepCamera?: boolean) => Promise<void>;
  /** Makes these elements of the game's map the selected ones. `focus` also brings the view close to them. */
  readonly selectAll: (elements: SceneObject[], focus?: boolean, showProperties?: boolean) => void;
  /** Fills the properties of an element of the game's map, or those of the map when it is null. */
  readonly showDetails: (element: SceneObject | null) => void;
  /** Updates the buttons that choose the map, its scenario and its sublayer. */
  readonly showViewButtons: () => void;
  /** Shows the Voxelize page again when it is open: the mod changed, or a button of the menu. */
  readonly showVoxelizePage: () => void;
  /** Goes to another environment: View, Create, Script, Voxelize or Export. */
  readonly setEnvironment: (environment: Environment) => void;
  /** Goes to another mode: Scene, Source, Area or Action. */
  readonly setMode: (mode: EditMode) => void;
  /** Updates the tools: which ones can be used, and the handles on the selected element. */
  readonly updateTools: () => void;
  /** Moves the camera to a place. */
  readonly putCamera: (place: SessionCamera) => void;
}

let provided: WindowActions | null = null;

/** Gives the window its actions. It is called once, before anything else runs. */
export function provideWindowActions(actions: WindowActions): void {
  provided = actions;
}

function actions(): WindowActions {
  if (provided === null) {
    throw new Error("An action of the window was asked for before the window opened.");
  }
  return provided;
}

export const setModDocument: WindowActions["setModDocument"] = (document, change) => actions().setModDocument(document, change);
export const setModelsAndMod: WindowActions["setModelsAndMod"] = (state, change) => actions().setModelsAndMod(state, change);
export const showCreatorScene: WindowActions["showCreatorScene"] = () => actions().showCreatorScene();
export const showModItems: WindowActions["showModItems"] = () => actions().showModItems();
export const showCopyDetails: WindowActions["showCopyDetails"] = () => actions().showCopyDetails();
export const showCopySelection: WindowActions["showCopySelection"] = (ids, showProperties) => actions().showCopySelection(ids, showProperties);
export const openCopyMenu: WindowActions["openCopyMenu"] = (id, at, pasteAt, groupTitle) => actions().openCopyMenu(id, at, pasteAt, groupTitle);
export const openScene: WindowActions["openScene"] = (stage, scenario, keepCamera) => actions().openScene(stage, scenario, keepCamera);
export const selectAll: WindowActions["selectAll"] = (elements, focus, showProperties) => actions().selectAll(elements, focus, showProperties);
export const showDetails: WindowActions["showDetails"] = (element) => actions().showDetails(element);
export const showViewButtons: WindowActions["showViewButtons"] = () => actions().showViewButtons();
export const showVoxelizePage: WindowActions["showVoxelizePage"] = () => actions().showVoxelizePage();
export const setEnvironment: WindowActions["setEnvironment"] = (environment) => actions().setEnvironment(environment);
export const setMode: WindowActions["setMode"] = (mode) => actions().setMode(mode);
export const updateTools: WindowActions["updateTools"] = () => actions().updateTools();
export const putCamera: WindowActions["putCamera"] = (place) => actions().putCamera(place);
