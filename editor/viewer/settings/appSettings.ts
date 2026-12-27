/**
 * The settings of the editor (the page "Parameters"), with the choices that each one has.
 *
 * They are kept in the user's settings file, which is never shared. The window can change them, but only to one of the
 * listed values. It cannot write a folder: the main program asks the user for each folder in a dialog.
 */

import type { AboutInfo } from "../../../core/about/about.ts";
import type { GameLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { DEFAULT_HISTORY_STEPS, type HistorySteps } from "../document/editHistory.ts";
import { DEFAULT_LANGUAGE } from "../texts/languages.ts";
import { DEFAULT_HOTKEYS, type Hotkeys } from "./hotkeys.ts";
import type { MouseLayout } from "./mouseMoves.ts";
import type { NumberRange } from "./numberRange.ts";
import type { TerrainDetail } from "./terrainDetail.ts";

/**
 * How many metres of the map one texture of the ground covers. The files that Kongrade reads do not say it, so the user
 * chooses.
 */
export const TEXTURE_SIZE: NumberRange = { min: 0.5, max: 16, step: 0.5 };

/** The width of the pattern that makes the ground look see-through, in pixels. */
export const DITHER_SIZES = [2, 4, 6, 8, 10] as const;
export type DitherSize = (typeof DITHER_SIZES)[number];

/** How see-through the ground is in the modes that work on something else, in percent. */
export const SEE_THROUGH_PERCENTS = [10, 20, 30, 40, 50, 60, 70, 80, 90] as const;
export type SeeThroughPercent = (typeof SEE_THROUGH_PERCENTS)[number];

/** The size of the texts and of the controls, in percent. */
export const INTERFACE_SIZES = [80, 90, 100, 110, 125, 150] as const;
export type InterfaceSize = (typeof INTERFACE_SIZES)[number];

/** With "auto", the icons are medium, and small when the window is too narrow. */
export const MENU_ICON_SIZES = ["auto", "small", "medium", "large"] as const;
export type MenuIconSize = (typeof MENU_ICON_SIZES)[number];

/** The most that the info window can be widened, in pixels. With 0, it can take a third of the window. */
export const INFO_MAX_WIDTHS = [400, 500, 600, 800, 0] as const;
export type InfoMaxWidth = (typeof INFO_MAX_WIDTHS)[number];

export const AUTOSAVE_MINUTES = [1, 2, 5, 10, 15, 30] as const;
export type AutosaveMinutes = (typeof AUTOSAVE_MINUTES)[number];

/** The settings that the window can change. */
export interface InterfaceSettings {
  readonly mouseLayout: MouseLayout;
  readonly zoomSpeed: number;
  readonly panSpeed: number;
  /** While the user holds the space bar, the button that turns the view moves it, and the other way round. */
  readonly spaceSwapsDrag: boolean;
  readonly ditherSize: DitherSize;
  readonly seeThrough: SeeThroughPercent;
  /** See `TEXTURE_SIZE`. */
  readonly textureSize: number;
  /** With the look of the game, the materials shine as they do in the game. */
  readonly shinyMaterials: boolean;
  /**
   * With the look of the game, the glass bends what is behind it. Without it, the glass is only see-through, which is
   * lighter for the computer.
   */
  readonly glass: boolean;
  /** The button "Sublayer" can show all the sublayers of a map together. It is heavy for the computer. */
  readonly showAllSublayers: boolean;
  readonly terrainDetail: TerrainDetail;
  readonly interfaceSize: InterfaceSize;
  readonly menuIcons: MenuIconSize;
  readonly infoMaxWidth: InfoMaxWidth;
  readonly autosave: boolean;
  readonly autosaveMinutes: AutosaveMinutes;
  /** How many changes the user can undo. */
  readonly historySteps: HistorySteps;
  readonly hotkeys: Hotkeys;
  /** The language that the dialogues show first. */
  readonly dialogueLanguage: GameLanguage;
  /** The user accepted to change the maps of the game, and to open the mods that do it. */
  readonly riskyMode: boolean;
}

/** The folders that the user chose. */
export interface FolderSettings {
  /** Where the mods are saved. Null when the user has not chosen a folder. */
  readonly saveFolder: string | null;
}

export type AppSettings = InterfaceSettings & FolderSettings;

export const DEFAULT_SETTINGS: AppSettings = {
  mouseLayout: "rotate-left",
  zoomSpeed: 1,
  panSpeed: 1,
  spaceSwapsDrag: false,
  ditherSize: 4,
  seeThrough: 70,
  textureSize: 4,
  shinyMaterials: true,
  glass: true,
  showAllSublayers: false,
  terrainDetail: "4",
  interfaceSize: 100,
  menuIcons: "auto",
  infoMaxWidth: 0,
  autosave: false,
  autosaveMinutes: 5,
  historySteps: DEFAULT_HISTORY_STEPS,
  hotkeys: DEFAULT_HOTKEYS,
  dialogueLanguage: DEFAULT_LANGUAGE,
  riskyMode: false,
  saveFolder: null,
};

/** What the main program tells the window. */
export interface SettingsView {
  readonly settings: AppSettings;
  readonly recompInstallFolder: string | null;
  readonly about: AboutInfo;
}
