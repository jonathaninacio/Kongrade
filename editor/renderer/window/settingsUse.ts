/**
 * Puts the user's settings to use, when the window opens and each time one changes.
 */

import type { GameLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { workedModels } from "../../viewer/catalogue/models/myModels.ts";
import { trimmed } from "../../viewer/document/editHistory.ts";
import { sessionText } from "../../viewer/document/editorSession.ts";
import type { InterfaceSettings, SettingsView } from "../../viewer/settings/appSettings.ts";
import type { TerrainDetail } from "../../viewer/settings/terrainDetail.ts";
import { isBuiltIn } from "../catalogue/builtInCards.ts";
import { cataloguePanel } from "../catalogue/catalogueCards.ts";
import { removeAllModels } from "../create/changeMyModels.ts";
import { modState } from "../create/modState.ts";
import { showHistoryButtons } from "../create/undoRedo.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { mapState } from "../map/mapState.ts";
import { defaultSublayer } from "../map/viewChoice.ts";
import { ditherOf } from "../scene/dither.ts";
import { applyLooks, trackedMaterials } from "../scene/looks.ts";
import { controls, resize, updateMouseButtons, updateViewCenter } from "../scene/scene3d.ts";
import { applyGlassToAll, applyShineToAll } from "../scene/shine.ts";
import { updateTextureScales } from "../scene/texturedMaterials.ts";
import { SettingsPage } from "../settings/settingsPage.ts";
import { text } from "../strings.ts";
import { showDialogue } from "../texts/textsTab.ts";
import { openScene, showViewButtons } from "./actions.ts";
import { updateTitles } from "./buttonTitles.ts";
import { armAsset } from "./chosenTool.ts";
import { useStatus } from "./installAlert.ts";
import { fitMenu } from "./narrowMenu.ts";
import { infoPanel, installSettingsButton, settingsBody, settingsTopics, statusText } from "./pageElements.ts";
import { sessionNow } from "./sessionFiles.ts";
import { setSettingsOpen } from "./settingsPanel.ts";
import { errorText, flashSaved } from "./statusLine.ts";
import { userSettings } from "./userSettings.ts";
import { api } from "./viewerApi.ts";

export const settingsPage = new SettingsPage(settingsTopics, settingsBody, {
  change: (change) => {
    void api.changeSettings(change).then(useSettings);
  },
  chooseRecompInstallFolder: () => {
    void api.chooseInstallFolder().then((status) => {
      useStatus(status);
      return api.settings().then(useSettings);
    });
  },
  aiApps: () => api.aiApps(),
  linkAiApp: (app, link) => api.linkAiApp(app, link),
  copyAiSettings: () => api.copyAiSettings(),
  storage: () => api.storage(),
  clearStorage: (part) => api.clearStorage(part),
  modelCount: () => workedModels(modState.myModels).length,
  deleteModels: () => removeAllModels().then(() => api.storage()),
  openProjectPage: () => void api.openProjectPage(),
});

/** A minute, in milliseconds. */
const MINUTE = 60_000;

/** Uses the settings. Only what has changed is drawn again. */
export function useSettings(view: SettingsView): void {
  const { settings, about } = view;
  userSettings.appVersions = { recompVersion: about.recompVersion, gameVersion: about.gameVersion };
  useAutosave(settings.autosave ? settings.autosaveMinutes : null);
  useHistorySteps(settings.historySteps);
  useSizes(settings);
  settingsPage.show(view);
  useRiskyMode(settings.riskyMode);
  useDialogueLanguage(settings.dialogueLanguage);
  useControls(settings);
  useTerrainDetail(settings.terrainDetail);
  useSublayerChoice(settings.showAllSublayers);
  useLooks(settings);
  updateTitles();
  updateViewCenter();
  updateLabels();
}

/** Saves the session into its own file at regular times. A session without a file is not saved. Null: never. */
function useAutosave(minutes: number | null): void {
  if (minutes === userSettings.autosaveEvery) {
    return;
  }
  if (userSettings.autosaveTimer !== null) {
    window.clearInterval(userSettings.autosaveTimer);
  }
  userSettings.autosaveEvery = minutes;
  userSettings.autosaveTimer = minutes === null ? null : window.setInterval(autosave, minutes * MINUTE);
}

function autosave(): void {
  void api.autosaveSession(sessionText(sessionNow())).then(
    (saved) => {
      if (saved !== null) {
        flashSaved(saved.name);
      }
    },
    (error: unknown) => {
      statusText.textContent = text.sessionProblem(errorText(error));
    },
  );
}

function useHistorySteps(steps: number): void {
  userSettings.historySteps = steps;
  modState.editHistory = trimmed(modState.editHistory, steps);
  showHistoryButtons();
}

/** The size of the interface, of the icons of the menu, and of the panel on the right. */
function useSizes({ interfaceSize, menuIcons, infoMaxWidth }: InterfaceSettings): void {
  userSettings.menuIcons = menuIcons;
  fitMenu();
  const zoom = interfaceSize / 100;
  if (zoom !== userSettings.interfaceZoom) {
    userSettings.interfaceZoom = zoom;
    resize();
  }
  infoPanel.style.maxWidth = infoMaxWidth === 0 ? "" : `${infoMaxWidth}px`;
}

function useRiskyMode(isOn: boolean): void {
  if (isOn === userSettings.riskyMode) {
    return;
  }
  userSettings.riskyMode = isOn;
  cataloguePanel.setRiskyMode(isOn);
  // Some cards only exist in the risky mode. Such a card is put down when the mode is turned off.
  const card = modState.armedAsset;
  if (!isOn && card !== null && isBuiltIn(card) && card.riskyOnly === true) {
    armAsset(null);
  }
  showViewButtons();
}

/** The tab of the texts can show another language for a while. It goes back to this one when the setting changes. */
function useDialogueLanguage(language: GameLanguage): void {
  if (language !== userSettings.shownDefaultLanguage) {
    userSettings.shownDefaultLanguage = language;
    userSettings.dialogueLanguage = language;
    showDialogue();
  }
}

function useControls({ mouseLayout, spaceSwapsDrag, zoomSpeed, panSpeed, hotkeys }: InterfaceSettings): void {
  userSettings.mouseLayout = mouseLayout;
  userSettings.spaceSwapsDrag = spaceSwapsDrag;
  userSettings.hotkeys = hotkeys;
  updateMouseButtons();
  controls.zoomSpeed = zoomSpeed;
  controls.panSpeed = panSpeed;
}

/** The open map is read again, because its pieces are made at the detail chosen. */
function useTerrainDetail(detail: TerrainDetail): void {
  const hasChanged = userSettings.terrainDetail !== null && detail !== userSettings.terrainDetail;
  userSettings.terrainDetail = detail;
  if (hasChanged && mapState.openMod !== null) {
    void openScene(mapState.openMod.map, mapState.current?.scenario ?? mapState.openMod.scenario);
  }
}

/** Whether all the sublayers of a map can be chosen together. The new choice is only read with "Load". */
function useSublayerChoice(isAllOffered: boolean): void {
  if (isAllOffered === userSettings.showAllSublayers) {
    return;
  }
  userSettings.showAllSublayers = isAllOffered;
  const offered = defaultSublayer(mapState.choiceSublayers);
  if (mapState.viewChoice !== null && (mapState.viewChoice.sublayer === null) !== (offered === null)) {
    mapState.viewChoice = { ...mapState.viewChoice, sublayer: offered };
  }
  showViewButtons();
}

/** How the materials are drawn: the see-through pattern, the textures, the glass and the shine. */
function useLooks({ ditherSize, seeThrough, textureSize, glass, shinyMaterials }: InterfaceSettings): void {
  if (ditherSize !== userSettings.ditherSize) {
    userSettings.ditherSize = ditherSize;
    // The pattern is written in the program of each material, so these programs are made again.
    for (const material of trackedMaterials().filter((tracked) => ditherOf(tracked) !== undefined)) {
      material.needsUpdate = true;
    }
  }
  userSettings.terrainOtherOpacity = 1 - seeThrough / 100;
  userSettings.textureSize = textureSize;
  updateTextureScales();
  if (glass !== userSettings.glassShown) {
    userSettings.glassShown = glass;
    applyGlassToAll();
  }
  if (shinyMaterials !== userSettings.shinyMaterials) {
    userSettings.shinyMaterials = shinyMaterials;
    applyShineToAll();
  }
  applyLooks();
}

/** Runs once, when the window opens. */
export function setUpSettingsUse(): void {
  // Without the folder of the game, an alert leads to the setting that gives it.
  installSettingsButton.addEventListener("click", () => {
    setSettingsOpen(true);
    settingsPage.showTopic("install");
  });
}
