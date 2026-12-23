/**
 * The app's parameters (the gear at the right end of the menu): how the mouse moves the view, the terrain's dithering,
 * the size of the interface, the info window's width, where mods are saved, the autosave, and the keyboard shortcuts.
 *
 * They are kept in the project's personal settings file (never shared), next to the recomp install folder and the last
 * mod opened. The window may change the choices below, but only to one of the listed values; the folders are only ever
 * chosen by the user in a dialog of the main process (the window cannot write a path).
 */

import { DEFAULT_LANGUAGE, isGameLanguage, type GameLanguage } from "./gameTexts.ts";
import { DEFAULT_HISTORY_STEPS, HISTORY_STEPS, type HistorySteps } from "./editHistory.ts";

/**
 * How the mouse moves the view. The wheel always zooms; a left click without moving always selects.
 *   - "rotate-left": left drag turns, middle drag moves (the default).
 *   - "pan-left": left drag moves, middle drag turns.
 *   - "rotate-left-pan-right": left drag turns, right drag moves.
 *   - "pan-left-rotate-right": left drag moves, right drag turns.
 */
export const MOUSE_LAYOUTS = ["rotate-left", "pan-left", "rotate-left-pan-right", "pan-left-rotate-right"] as const;
export type MouseLayout = (typeof MOUSE_LAYOUTS)[number];

/** What a mouse button does when dragged: turn the view, move it, or nothing (kept free for later menus). */
export type MouseDrag = "rotate" | "pan" | null;
export interface MouseButtons {
  readonly left: MouseDrag;
  readonly middle: MouseDrag;
  readonly right: MouseDrag;
}
/** What each button does in each layout (the viewer and the pictures of the Parameters page both use it). */
export const MOUSE_LAYOUT_BUTTONS: Readonly<Record<MouseLayout, MouseButtons>> = {
  "rotate-left": { left: "rotate", middle: "pan", right: null },
  "pan-left": { left: "pan", middle: "rotate", right: null },
  "rotate-left-pan-right": { left: "rotate", middle: null, right: "pan" },
  "pan-left-rotate-right": { left: "pan", middle: null, right: "rotate" },
};

/** How strong one notch of the wheel zooms (the view's `zoomSpeed`): from 0.2 to 3, in steps of 0.1; 1 by default. */
export const ZOOM_SPEED = { min: 0.2, max: 3, step: 0.1 } as const;

/**
 * How finely terrain pieces are drawn: the most cells (in millions) that a piece's grid of a material keeps; a bigger
 * grid is averaged into blocks of k × k × k cells (core/voxel/voxelMesh.ts, `reductionFor`), and its small details melt.
 * "full" never averages. The steps of a slider on the Parameters page, from the lightest to the finest.
 */
export const TERRAIN_DETAILS = ["0.5", "1", "1.5", "2.5", "4", "8", "16", "full"] as const;
export type TerrainDetail = (typeof TERRAIN_DETAILS)[number];

/** The values saved before the slider (2026-12-01), and the step each one became. */
const FORMER_TERRAIN_DETAILS: Readonly<Record<string, TerrainDetail>> = { light: "1.5", high: "4", full: "full" };

/** A saved or asked terrain detail, with the former names ("light", "high") turned into their steps. */
function readTerrainDetail(value: unknown, fallback: TerrainDetail): TerrainDetail {
  const former = typeof value === "string" ? FORMER_TERRAIN_DETAILS[value] : undefined;
  return former ?? oneOf(TERRAIN_DETAILS, value, fallback);
}

/** The most samples one material of a piece keeps at this detail (Infinity: all). */
export function maxSamplesOf(detail: TerrainDetail): number {
  return detail === "full" ? Number.POSITIVE_INFINITY : Number(detail) * 1_000_000;
}

/** How fast a drag moves the view (the view's `panSpeed`): from 0.2 to 3, in steps of 0.1; 1 by default. */
export const PAN_SPEED = { min: 0.2, max: 3, step: 0.1 } as const;

/** A speed of one of these ranges (steps of 0.1), or the fallback when the value is not a number. */
function readSpeed(range: { readonly min: number; readonly max: number; readonly step: number }, value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value / range.step) * range.step;
  return Math.min(range.max, Math.max(range.min, Number(rounded.toFixed(1))));
}

/**
 * The game render's texture size: how many metres of the world one texture covers, before each material's own
 * "UvScale" (read from the game). From 0.5 to 16 metres, in steps of 0.5; 4 by default (the game's own base is not in
 * its readable files, so the user chooses it).
 */
export const TEXTURE_SIZE = { min: 0.5, max: 16, step: 0.5 } as const;

function readTextureSize(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value / TEXTURE_SIZE.step) * TEXTURE_SIZE.step;
  return Math.min(TEXTURE_SIZE.max, Math.max(TEXTURE_SIZE.min, rounded));
}

/**
 * How much the distance to the camera is multiplied by one wheel event, as the view does it (three's OrbitControls):
 * each 100 of wheel delta zooms in or out by 0.95 to the power of the zoom speed. Below 1, the view comes closer
 * (wheel up); above 1, it goes away. Line and page deltas count as 16 and 100 pixels.
 */
export function wheelDistanceFactor(deltaY: number, deltaMode: number, zoomSpeed: number): number {
  const pixels = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 100 : 1);
  if (pixels === 0) {
    return 1;
  }
  const scale = Math.pow(0.95, zoomSpeed * Math.abs(pixels * 0.01));
  return pixels < 0 ? scale : 1 / scale;
}

/** The side of the dithering pattern, in pixels (2 × 2 for low-resolution screens, 4 × 4 by default, up to 10 × 10). */
export const DITHER_SIZES = [2, 4, 6, 8, 10] as const;
export type DitherSize = (typeof DITHER_SIZES)[number];

/** How see-through the terrain of the other modes is, in percent. */
export const SEE_THROUGH_PERCENTS = [10, 20, 30, 40, 50, 60, 70, 80, 90] as const;
export type SeeThroughPercent = (typeof SEE_THROUGH_PERCENTS)[number];

/** The size of the whole interface (text and controls), in percent. */
export const INTERFACE_SIZES = [80, 90, 100, 110, 125, 150] as const;
export type InterfaceSize = (typeof INTERFACE_SIZES)[number];

/** The size of the menu's icons; "auto": medium, and small once the window is too narrow for them. */
export const MENU_ICON_SIZES = ["auto", "small", "medium", "large"] as const;
export type MenuIconSize = (typeof MENU_ICON_SIZES)[number];

/** The widest the info window may be, in pixels; 0 is no limit (a third of the window). */
export const INFO_MAX_WIDTHS = [400, 500, 600, 800, 0] as const;
export type InfoMaxWidth = (typeof INFO_MAX_WIDTHS)[number];

/** How often the autosave saves, in minutes. */
export const AUTOSAVE_MINUTES = [1, 2, 5, 10, 15, 30] as const;
export type AutosaveMinutes = (typeof AUTOSAVE_MINUTES)[number];

/** What a keyboard shortcut does: choose a mode, or show or hide the info window, the tags, the game render. */
export const HOTKEY_ACTIONS = [
  "mode-scene",
  "mode-source",
  "mode-area",
  "mode-action",
  "info",
  "labels",
  "render",
] as const;
export type HotkeyAction = (typeof HOTKEY_ACTIONS)[number];
/** The key of each action ("" when it has none): a letter, a digit, a sign, or F1 to F12, as `hotkeyOf` gives them. */
export type Hotkeys = Readonly<Record<HotkeyAction, string>>;

export const DEFAULT_HOTKEYS: Hotkeys = {
  "mode-scene": "1",
  "mode-source": "2",
  "mode-area": "3",
  "mode-action": "4",
  info: "i",
  labels: "l",
  render: "r",
};

/**
 * The shortcut name of a key (`KeyboardEvent.key`): a letter (lower case), a digit or a sign, or F1 to F12; null for
 * any other key (Escape closes things, Enter, Tab, the arrows… keep their own use).
 */
export function hotkeyOf(key: string): string | null {
  if (/^F([1-9]|1[0-2])$/.test(key)) {
    return key;
  }
  return [...key].length === 1 && key.trim() !== "" ? key.toLowerCase() : null;
}

/** Gives `key` to `action`; an action that had this key loses it (one key does one thing). "" removes the key. */
export function assignHotkey(hotkeys: Hotkeys, action: HotkeyAction, key: string): Hotkeys {
  const assigned: Record<HotkeyAction, string> = { ...hotkeys };
  if (key !== "") {
    for (const other of HOTKEY_ACTIONS) {
      if (assigned[other] === key) {
        assigned[other] = "";
      }
    }
  }
  assigned[action] = key;
  return assigned;
}

/** How a key is written for people: "I", "1", "F2"; "" when there is none. */
export function hotkeyLabel(key: string): string {
  return key.length === 1 ? key.toUpperCase() : key;
}

/** The action of a key, or null. */
export function actionOfHotkey(hotkeys: Hotkeys, key: string): HotkeyAction | null {
  return HOTKEY_ACTIONS.find((action) => hotkeys[action] === key) ?? null;
}

/**
 * Hotkeys found in the settings file or asked by the window: each key must be valid and used once, else the fallback.
 * An action that is not there (one added since the file was written) gets its default key, unless that key is taken.
 */
/**
 * Settings saved before the modes became four (scene, source, area, action; 2026-12-01) have a "mode-voxel" key (or,
 * older still, "mode-box"). Their mode keys are dropped, so that the four modes get their default keys (1 to 4) unless
 * another action uses them; the other actions keep their keys.
 */
const OLD_MODE_KEYS = ["mode-voxel", "mode-modifier", "mode-object", "mode-box", "mode-area", "mode-action", "mode-source", "mode-scene"];
function renamedModes(values: Record<string, unknown>): Record<string, unknown> {
  if (!("mode-voxel" in values) && !("mode-box" in values)) {
    return values;
  }
  return Object.fromEntries(Object.entries(values).filter(([key]) => !OLD_MODE_KEYS.includes(key)));
}

function readHotkeys(stored: unknown, fallback: Hotkeys): Hotkeys {
  if (typeof stored !== "object" || stored === null) {
    return fallback;
  }
  const values = renamedModes(stored as Record<string, unknown>);
  const given = HOTKEY_ACTIONS.filter((action) => action in values);
  const missing = HOTKEY_ACTIONS.filter((action) => !(action in values));
  let hotkeys: Hotkeys = Object.fromEntries(HOTKEY_ACTIONS.map((action) => [action, ""])) as Record<HotkeyAction, string>;
  for (const action of missing) {
    const key = DEFAULT_HOTKEYS[action];
    if (given.every((other) => values[other] !== key)) {
      hotkeys = assignHotkey(hotkeys, action, key);
    }
  }
  for (const action of given) {
    const key = values[action];
    const valid = key === "" || (typeof key === "string" && hotkeyOf(key) === key);
    if (!valid) {
      return fallback;
    }
    if (key !== "" && actionOfHotkey(hotkeys, key) !== null) {
      return fallback;
    }
    hotkeys = assignHotkey(hotkeys, action, key);
  }
  return hotkeys;
}

/** The choices the window may change itself. */
export interface InterfaceSettings {
  readonly mouseLayout: MouseLayout;
  readonly zoomSpeed: number;
  readonly panSpeed: number;
  /** While the space bar is held, the buttons that turn and move the view swap (for a hand kept on the keyboard). */
  readonly spaceSwapsDrag: boolean;
  readonly ditherSize: DitherSize;
  readonly seeThrough: SeeThroughPercent;
  /** Metres of the world that one texture covers in the game render (see TEXTURE_SIZE). */
  readonly textureSize: number;
  /** In the game render: whether materials shine as the game sets them (metalness, roughness, rim light). */
  readonly shinyMaterials: boolean;
  /** In the game render: the game's glass with a refraction (on), or simply see-through (off, lighter). */
  readonly glass: boolean;
  /**
   * Whether the Sublayer button may show all the sublayers of a map at once (off: one sublayer at a time, lighter for
   * the computer on the maps that have several).
   */
  readonly showAllSublayers: boolean;
  /** How finely terrain pieces are drawn (see TERRAIN_DETAILS). */
  readonly terrainDetail: TerrainDetail;
  readonly interfaceSize: InterfaceSize;
  readonly menuIcons: MenuIconSize;
  readonly infoMaxWidth: InfoMaxWidth;
  readonly autosave: boolean;
  readonly autosaveMinutes: AutosaveMinutes;
  /** How many steps Create's edit history keeps to undo (editor/viewer/editHistory.ts). */
  readonly historySteps: HistorySteps;
  readonly hotkeys: Hotkeys;
  /** The language the dialogues are edited in first (Create's Dialogue tab); English by default. */
  readonly dialogueLanguage: GameLanguage;
  /**
   * The risky mode (About, confirmed): View's "Risk it" opens the loaded stratum of a game map in Create, and the risky
   * mods (their patch's `risky`: they change the game's base strata) can be opened. Off by default.
   */
  readonly riskyMode: boolean;
}

/** The folders, chosen in dialogs only; null when not chosen yet. */
export interface FolderSettings {
  /** Where mods (.bnzmap) are saved. (Mods are installed in the recomp's own "mods" folder, found by itself.) */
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

/** The versions shown in About, the same in the patcher (core/about/about.ts). */
import type { AboutInfo } from "../../core/about/about.ts";
export type { AboutInfo };

/** What the window gets: the settings, the recomp folder and the About information. */
export interface SettingsView {
  readonly settings: AppSettings;
  readonly recompInstallFolder: string | null;
  /** What the About topic shows: the versions the app works with now. */
  readonly about: AboutInfo;
}

function oneOf<T>(values: readonly T[], value: unknown, fallback: T): T {
  return values.includes(value as T) ? (value as T) : fallback;
}

function folderOf(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** The settings found in the settings file (any value that is not valid is replaced by its default). */
export function readAppSettings(stored: Readonly<Record<string, unknown>>): AppSettings {
  return {
    ...readInterfaceChange(DEFAULT_SETTINGS, stored),
    saveFolder: folderOf(stored["saveFolder"]),
  };
}

/**
 * The settings after a change asked by the window: only the interface choices, only to listed values; anything else
 * in the change (a folder, an unknown key, a value that is not listed) is ignored.
 */
export function changeInterfaceSettings(current: AppSettings, change: unknown): AppSettings {
  if (typeof change !== "object" || change === null) {
    return current;
  }
  return { ...current, ...readInterfaceChange(current, change as Record<string, unknown>) };
}

function readInterfaceChange(current: InterfaceSettings, change: Readonly<Record<string, unknown>>): InterfaceSettings {
  return {
    mouseLayout: oneOf(MOUSE_LAYOUTS, change["mouseLayout"], current.mouseLayout),
    zoomSpeed: readSpeed(ZOOM_SPEED, change["zoomSpeed"], current.zoomSpeed),
    panSpeed: readSpeed(PAN_SPEED, change["panSpeed"], current.panSpeed),
    spaceSwapsDrag: typeof change["spaceSwapsDrag"] === "boolean" ? change["spaceSwapsDrag"] : current.spaceSwapsDrag,
    ditherSize: oneOf(DITHER_SIZES, change["ditherSize"], current.ditherSize),
    seeThrough: oneOf(SEE_THROUGH_PERCENTS, change["seeThrough"], current.seeThrough),
    textureSize: readTextureSize(change["textureSize"], current.textureSize),
    shinyMaterials: typeof change["shinyMaterials"] === "boolean" ? change["shinyMaterials"] : current.shinyMaterials,
    glass: typeof change["glass"] === "boolean" ? change["glass"] : current.glass,
    showAllSublayers: typeof change["showAllSublayers"] === "boolean" ? change["showAllSublayers"] : current.showAllSublayers,
    terrainDetail: readTerrainDetail(change["terrainDetail"], current.terrainDetail),
    interfaceSize: oneOf(INTERFACE_SIZES, change["interfaceSize"], current.interfaceSize),
    menuIcons: oneOf(MENU_ICON_SIZES, change["menuIcons"], current.menuIcons),
    infoMaxWidth: oneOf(INFO_MAX_WIDTHS, change["infoMaxWidth"], current.infoMaxWidth),
    autosave: typeof change["autosave"] === "boolean" ? change["autosave"] : current.autosave,
    autosaveMinutes: oneOf(AUTOSAVE_MINUTES, change["autosaveMinutes"], current.autosaveMinutes),
    historySteps: oneOf(HISTORY_STEPS, change["historySteps"], current.historySteps),
    hotkeys: readHotkeys(change["hotkeys"], current.hotkeys),
    dialogueLanguage: isGameLanguage(change["dialogueLanguage"]) ? change["dialogueLanguage"] : current.dialogueLanguage,
    riskyMode: typeof change["riskyMode"] === "boolean" ? change["riskyMode"] : current.riskyMode,
  };
}

/**
 * The thresholds of a clustered-dot dither of `size` × `size` pixels, row by row: a pixel is drawn when its threshold
 * is below the opacity × size². The thresholds grow from the middle of the cell outward (ring by ring, each ring in
 * turn around the middle), so the drawn pixels form one regular clump per cell instead of noise.
 */
export function clusteredDitherMatrix(size: number): number[] {
  const middle = (size - 1) / 2;
  const cells = Array.from({ length: size * size }, (_, index) => {
    const x = index % size;
    const y = Math.floor(index / size);
    return { index, distance: Math.hypot(x - middle, y - middle), angle: Math.atan2(y - middle, x - middle) };
  });
  cells.sort((a, b) => a.distance - b.distance || a.angle - b.angle);
  const matrix = new Array<number>(size * size).fill(0);
  cells.forEach((cell, order) => {
    matrix[cell.index] = order;
  });
  return matrix;
}
