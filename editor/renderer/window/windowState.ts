/**
 * What the window shows now, in View and in Create: the environment, the mode, the tool, the choices of the Render
 * menu.
 */

import type { SessionCamera } from "../../viewer/document/editorSession.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { Environment } from "../../viewer/screen/environments.ts";
import type { ScreenPoint } from "../../viewer/screen/screenTypes.ts";
import { recall } from "./remembered.ts";

export type Tool = "select" | "move" | "rotate" | "scale";

/** The rectangle that the user draws in the view, to select what is inside. */
interface BoxDrag {
  readonly start: ScreenPoint;
  end: ScreenPoint;
  readonly pointerId: number;
}

/** The camera that the user looks through, and the view to go back to. */
interface SeenThrough {
  readonly id: string;
  readonly before: SessionCamera;
}

export interface WindowState {
  environment: Environment;
  currentMode: EditMode;
  currentTool: Tool;
  seenThrough: SeenThrough | null;
  /** Whether the list of Create is sorted by region. */
  listByRegion: boolean;

  // The Render menu.

  /** The see-through boxes of the areas and of the tools. While they are hidden, a click goes through them. */
  boxesShown: boolean;
  /** The sky and the distant views. While they are off, they are pale, and a click goes through them. */
  skyShown: boolean;
  /** Red over what a mod adds, blue over what comes from the game. */
  modShown: boolean;
  /** The textures of the game, or plain colours. */
  gameRenderShown: boolean;
  labelsShown: boolean;
  /** Donkey Kong beside a 3D model of the user, in Voxelize. He tells its size. */
  donkeyKongShown: boolean;

  // The place of the view.

  /** How far the picture is moved to the left, in pixels, to stay in the middle of the free part of the view. */
  viewShift: number;
  /** The width between the catalogue and the info window, in pixels. */
  viewFreeWidth: number;
  /** The view is drawn again until this time, as `performance.now()` gives it. */
  renderUntil: number;

  // The loading bar.

  /** The number of the last load whose work is all known. */
  loadCounted: number;
  /** Whether the map of View is loaded to its end. */
  sceneComplete: boolean;
  /** How much of a bake is done, from 0 to 1. Null: no bake is running. */
  bakeShare: number | null;

  // The mouse and the keyboard.

  spaceHeld: boolean;
  /** The timer that hides the help about the keys of the first person view. */
  keysTimer: number | undefined;
  /** The time of the last turn of the wheel. */
  lastWheel: number;
  /** Where the button of the mouse went down. */
  pressedAt: ScreenPoint | null;
  /** Whether it went down on a handle of the slice. This press is not a click on the view. */
  pressedOnHandle: boolean;
  /** Whether the handles followed the last move of the mouse. They sometimes miss one. */
  pointerFollowed: boolean;
  boxDrag: BoxDrag | null;
  /** The timer that takes "Saved" away from the status bar. */
  savedFlash: number | null;
}

export const windowState: WindowState = {
  environment: "view",
  currentMode: "scene",
  currentTool: "select",
  seenThrough: null,
  listByRegion: recall("listSort") === "region",
  boxesShown: recall("boxes") !== "hidden",
  skyShown: false,
  modShown: false,
  gameRenderShown: false,
  labelsShown: true,
  donkeyKongShown: recall("donkeyKong") !== "hidden",
  viewShift: 0,
  viewFreeWidth: 0,
  renderUntil: 0,
  loadCounted: -1,
  sceneComplete: false,
  bakeShare: null,
  spaceHeld: false,
  keysTimer: undefined,
  lastWheel: 0,
  pressedAt: null,
  pressedOnHandle: false,
  pointerFollowed: false,
  boxDrag: null,
  savedFlash: null,
};
