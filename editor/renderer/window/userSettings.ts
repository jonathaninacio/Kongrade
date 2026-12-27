/**
 * The settings that the user chose in the Parameters page, as the window uses them.
 */

import type { GameLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { DEFAULT_HISTORY_STEPS } from "../../viewer/document/editHistory.ts";
import type { AppVersions } from "../../viewer/export/exportTypes.ts";
import type { DitherSize, MenuIconSize } from "../../viewer/settings/appSettings.ts";
import { DEFAULT_HOTKEYS, type Hotkeys } from "../../viewer/settings/hotkeys.ts";
import type { MouseLayout } from "../../viewer/settings/mouseMoves.ts";
import type { TerrainDetail } from "../../viewer/settings/terrainDetail.ts";
import { DEFAULT_LANGUAGE } from "../../viewer/texts/languages.ts";
import { OPACITY } from "../scene/lookOpacity.ts";

/** The user's settings, as the window uses them. */
export interface UserSettings {
  /** The risky mode shows the button "Risk it", and lets the risky mods open. */
  riskyMode: boolean;
  /**
   * The interface size zooms the whole page. The view keeps the pixels of the screen, whatever this size is. At 200 %,
   * it would else be drawn with four times too many pixels.
   */
  interfaceZoom: number;
  /**
   * "Hold Space to swap turn and move" is on. A drag that already started does not change. The next one has the other
   * button.
   */
  mouseLayout: MouseLayout;
  spaceSwapsDrag: boolean;
  /** "Glass" is on: what is behind the glass is seen bent. Off, the glass is only see-through. */
  glassShown: boolean;
  /** How much of the ground is seen in the other modes: "See-through" of the Parameters. */
  terrainOtherOpacity: number;
  /** The side of the dithering pattern, in pixels. */
  ditherSize: DitherSize;
  /**
   * How many metres of the world one texture covers. Each material then has its own scale on top of it, read from the
   * game. The size of the game itself is not in a file that can be read, so the user chooses it.
   */
  textureSize: number;
  /** "Shiny materials" of the Parameters: the materials shine as in the game. */
  shinyMaterials: boolean;
  /** The keyboard shortcuts, which the Parameters can change. */
  hotkeys: Hotkeys;
  /**
   * The language that the tab Dialogue shows. The one of the Parameters comes first, then the choice made in the tab.
   */
  dialogueLanguage: GameLanguage;
  /** How many steps the history keeps. */
  historySteps: number;
  /**
   * "Can show all sublayers" of the Parameters. When it is off, a map with several sublayers shows one at a time, the
   * first one to begin with.
   */
  showAllSublayers: boolean;
  menuIcons: MenuIconSize;
  /** The detail of the ground when its pieces were drawn. Null: the Parameters are not read yet. */
  terrainDetail: TerrainDetail | null;
  /** The language of the dialogues when the Parameters were last read. Null: they are not read yet. */
  shownDefaultLanguage: GameLanguage | null;
  /**
   * The versions of the recomp and of the game. A patch says them. Null: the user has not chosen the folder of the
   * recomp yet.
   */
  appVersions: AppVersions;
  /** The timer of the automatic save, and the minutes that it was set for. Null when this save is off. */
  autosaveTimer: number | null;
  autosaveEvery: number | null;
}

export const userSettings: UserSettings = {
  riskyMode: false,
  interfaceZoom: 1,
  mouseLayout: "rotate-left",
  spaceSwapsDrag: false,
  glassShown: true,
  terrainOtherOpacity: OPACITY.piece.other,
  ditherSize: 4,
  textureSize: 4,
  shinyMaterials: true,
  hotkeys: DEFAULT_HOTKEYS,
  dialogueLanguage: DEFAULT_LANGUAGE,
  historySteps: DEFAULT_HISTORY_STEPS,
  showAllSublayers: false,
  menuIcons: "auto",
  terrainDetail: null,
  shownDefaultLanguage: null,
  appVersions: { recompVersion: null, gameVersion: null },
  autosaveTimer: null,
  autosaveEvery: null,
};
