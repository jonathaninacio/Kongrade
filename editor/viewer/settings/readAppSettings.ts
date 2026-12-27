/**
 * Reads the settings of the editor, from the settings file or from the window. A value that is not one of the choices
 * is ignored: the setting stays as it was.
 */

import { GAME_LANGUAGES } from "../../../core/bnzon/gameLanguages.ts";
import { isJsonObject, type JsonObject, type JsonValue } from "../../../core/formats/json.ts";
import { isOneOf } from "../../../core/lists.ts";
import { HISTORY_STEPS } from "../document/editHistory.ts";
import {
  type AppSettings,
  AUTOSAVE_MINUTES,
  DEFAULT_SETTINGS,
  DITHER_SIZES,
  INFO_MAX_WIDTHS,
  INTERFACE_SIZES,
  type InterfaceSettings,
  MENU_ICON_SIZES,
  SEE_THROUGH_PERCENTS,
  TEXTURE_SIZE,
} from "./appSettings.ts";
import { readHotkeys } from "./hotkeys.ts";
import { MOUSE_LAYOUTS, PAN_SPEED, ZOOM_SPEED } from "./mouseMoves.ts";
import { nearestIn } from "./numberRange.ts";
import { TERRAIN_DETAILS, type TerrainDetail } from "./terrainDetail.ts";

/** The names that an older version gave to some levels of detail. */
const OLD_TERRAIN_DETAILS: ReadonlyMap<JsonValue | undefined, TerrainDetail> = new Map([
  ["light", "1.5"],
  ["high", "4"],
]);

export function readAppSettings(stored: JsonObject): AppSettings {
  const saveFolder = stored["saveFolder"];
  return { ...withChange(DEFAULT_SETTINGS, stored), saveFolder: typeof saveFolder === "string" && saveFolder !== "" ? saveFolder : null };
}

/** The settings after a change that the window asks for. The window cannot change a folder. */
export function changeInterfaceSettings(current: AppSettings, change: JsonValue | undefined): AppSettings {
  return isJsonObject(change) ? { ...current, ...withChange(current, change) } : current;
}

function withChange(current: InterfaceSettings, change: JsonObject): InterfaceSettings {
  return {
    mouseLayout: chosen(MOUSE_LAYOUTS, change["mouseLayout"], current.mouseLayout),
    zoomSpeed: nearestIn(ZOOM_SPEED, change["zoomSpeed"], current.zoomSpeed),
    panSpeed: nearestIn(PAN_SPEED, change["panSpeed"], current.panSpeed),
    spaceSwapsDrag: yesOrNo(change["spaceSwapsDrag"], current.spaceSwapsDrag),
    ditherSize: chosen(DITHER_SIZES, change["ditherSize"], current.ditherSize),
    seeThrough: chosen(SEE_THROUGH_PERCENTS, change["seeThrough"], current.seeThrough),
    textureSize: nearestIn(TEXTURE_SIZE, change["textureSize"], current.textureSize),
    shinyMaterials: yesOrNo(change["shinyMaterials"], current.shinyMaterials),
    glass: yesOrNo(change["glass"], current.glass),
    showAllSublayers: yesOrNo(change["showAllSublayers"], current.showAllSublayers),
    terrainDetail: OLD_TERRAIN_DETAILS.get(change["terrainDetail"]) ?? chosen(TERRAIN_DETAILS, change["terrainDetail"], current.terrainDetail),
    interfaceSize: chosen(INTERFACE_SIZES, change["interfaceSize"], current.interfaceSize),
    menuIcons: chosen(MENU_ICON_SIZES, change["menuIcons"], current.menuIcons),
    infoMaxWidth: chosen(INFO_MAX_WIDTHS, change["infoMaxWidth"], current.infoMaxWidth),
    autosave: yesOrNo(change["autosave"], current.autosave),
    autosaveMinutes: chosen(AUTOSAVE_MINUTES, change["autosaveMinutes"], current.autosaveMinutes),
    historySteps: chosen(HISTORY_STEPS, change["historySteps"], current.historySteps),
    hotkeys: readHotkeys(change["hotkeys"], current.hotkeys),
    dialogueLanguage: chosen(GAME_LANGUAGES, change["dialogueLanguage"], current.dialogueLanguage),
    riskyMode: yesOrNo(change["riskyMode"], current.riskyMode),
  };
}

function chosen<Choice extends string | number>(choices: readonly Choice[], value: JsonValue | undefined, current: Choice): Choice {
  return isOneOf(choices, value) ? value : current;
}

function yesOrNo(value: JsonValue | undefined, current: boolean): boolean {
  return typeof value === "boolean" ? value : current;
}
