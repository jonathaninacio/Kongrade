/**
 * Starts the window of the editor.
 *
 * The window shows a map of the game in 3D ("View"), and the mod that the user makes ("Create"). Each part of the
 * window has its own folder. This file gives them the actions that they ask each other for, and starts them in order.
 *
 * The window reads no file. It asks the main program for everything, through `window.viewer` (`editor/preload.cts`).
 */

import type { ViewerApi } from "../viewer/api/viewerApi.ts";
import { EDIT_MODES } from "../viewer/gameMap/editModes.ts";
import { setUpAiLink } from "./ai/aiLink.ts";
import { setUpCaptureObject } from "./catalogue/captureObject.ts";
import { setUpGameCharacters } from "./catalogue/gameCharacters.ts";
import { setUpBuilds } from "./create/builds.ts";
import { setUpMyModels } from "./create/changeMyModels.ts";
import { setUpClipboard } from "./create/clipboard.ts";
import { makeCopySelection } from "./create/copySelection.ts";
import { setUpCreateTabs } from "./create/createTabs.ts";
import { drawModAgain } from "./create/creatorView.ts";
import { modState } from "./create/modState.ts";
import { replaceModDocument, replaceModelsAndMod, setUpOpenMod } from "./create/openMod.ts";
import { setUpPlaceAsset } from "./create/placeAsset.ts";
import { setUpTerrainBake } from "./create/terrainBake.ts";
import { setUpUndoRedo } from "./create/undoRedo.ts";
import { fillDetails } from "./elementFacts/mapElementDetails.ts";
import { setUpCopyHandles } from "./handles/copyHandles.ts";
import { setUpCopyTools } from "./handles/copyTools.ts";
import { setUpDragHandles } from "./handles/dragHandles.ts";
import { setUpGrips } from "./handles/grips.ts";
import { setUpPointGrip } from "./handles/pointGrip.ts";
import { setUpRecycleGrips } from "./handles/recycleGrips.ts";
import { setUpLabelLayer } from "./labels/labelLayer.ts";
import { setUpFloatingLabels } from "./labels/showLabels.ts";
import { setUpMapList } from "./lists/mapList.ts";
import { fillModItems, setUpModList } from "./lists/modList.ts";
import { setUpLinkLines } from "./map/linkLines.ts";
import { makeSelection } from "./map/mapSelection.ts";
import { mapState } from "./map/mapState.ts";
import { setUpMarkers } from "./map/markers.ts";
import { loadScene } from "./map/openMap.ts";
import { openModFile, setUpOpenModFile } from "./map/openModFile.ts";
import { setUpSaveModFile } from "./map/saveModFile.ts";
import { fillViewButtons, setUpViewButtons } from "./map/viewButtons.ts";
import { showMod } from "./map/viewChoice.ts";
import { setUpViewPopovers } from "./map/viewPopovers.ts";
import { setUpContextMenu } from "./menus/contextMenu.ts";
import { openMenuOfCopy } from "./menus/copyMenu.ts";
import { setUpBarrelDetails } from "./properties/barrelDetails.ts";
import { fillCopyDetails } from "./properties/copyDetails.ts";
import { setUpDrawFrame } from "./scene/drawFrame.ts";
import { setUpFirstPerson } from "./scene/firstPerson.ts";
import { setUpIsolation } from "./scene/isolation.ts";
import { moveCamera } from "./scene/moveCamera.ts";
import { setUpMoveHandles } from "./scene/moveHandles.ts";
import { setUpOrbitDepth } from "./scene/orbitDepth.ts";
import { setUpSeeThrough } from "./scene/seeThrough.ts";
import { setUpSelectionBox } from "./scene/selectionBox.ts";
import { setUpSliceButtons } from "./slice/sliceButtons.ts";
import { setUpSlicePlane } from "./slice/slicePlane.ts";
import { openScene, provideWindowActions, setEnvironment, setMode, showCopyDetails, showViewButtons } from "./window/actions.ts";
import { enterEnvironment } from "./window/environments.ts";
import { setInfoTab, setInfoVisible, setUpInfoWindow } from "./window/infoWindow.ts";
import { useStatus } from "./window/installAlert.ts";
import { setUpKeyboard } from "./window/keyboard.ts";
import { setUpLoadingBar } from "./window/loadingBar.ts";
import { enterMode, setUpModes } from "./window/modes.ts";
import { setUpNarrowMenu } from "./window/narrowMenu.ts";
import { refreshVoxelizePage, setUpPages } from "./window/pages.ts";
import { recall } from "./window/remembered.ts";
import { setGameRenderShown, setLabelsShown, setModShown, setUpRenderOptions } from "./window/renderOptions.ts";
import { setUpSceneClicks } from "./window/sceneClicks.ts";
import { setUpSessionFiles } from "./window/sessionFiles.ts";
import { setUpSettingsPanel } from "./window/settingsPanel.ts";
import { setUpSettingsUse, useSettings } from "./window/settingsUse.ts";
import { refreshTools, setUpToolbar } from "./window/toolbar.ts";
import { api } from "./window/viewerApi.ts";

declare global {
  interface Window {
    readonly viewer: ViewerApi;
  }
}

provideWindowActions({
  setModDocument: replaceModDocument,
  setModelsAndMod: replaceModelsAndMod,
  showCreatorScene: drawModAgain,
  showModItems: fillModItems,
  showCopyDetails: fillCopyDetails,
  showCopySelection: makeCopySelection,
  openCopyMenu: openMenuOfCopy,
  openScene: loadScene,
  selectAll: makeSelection,
  showDetails: fillDetails,
  showViewButtons: fillViewButtons,
  showVoxelizePage: refreshVoxelizePage,
  setEnvironment: enterEnvironment,
  setMode: enterMode,
  updateTools: refreshTools,
  putCamera: moveCamera,
});

setUpModList();
setUpFirstPerson();
setUpDrawFrame();
setUpSeeThrough();
setUpLoadingBar();
setUpLabelLayer();
setUpSlicePlane();
setUpSliceButtons();
setUpRenderOptions();
setUpFloatingLabels();
setUpMarkers();
setUpModes();
setUpToolbar();
setUpMoveHandles();
setUpCopyHandles();
setUpDragHandles();
setUpGrips();
setUpRecycleGrips();
setUpPointGrip();
setUpCopyTools();
setUpInfoWindow();
setUpLinkLines();
setUpSaveModFile();
setUpIsolation();
setUpOrbitDepth();
setUpSceneClicks();
setUpSelectionBox();
setUpCaptureObject();
setUpGameCharacters();
setUpBuilds();
setUpMyModels();
setUpContextMenu();
setUpClipboard();
setUpTerrainBake();
setUpCreateTabs();
setUpBarrelDetails();
setUpOpenMod();
setUpUndoRedo();
setUpSessionFiles();
setUpPlaceAsset();
setUpMapList();
setUpViewButtons();
setUpViewPopovers();
setUpOpenModFile();
setUpPages();
setUpNarrowMenu();
setUpSettingsPanel();
setUpKeyboard();
setUpSettingsUse();
setUpAiLink();

const savedMode = recall("mode");
setMode(EDIT_MODES.find((mode) => mode === savedMode) ?? "scene");
setInfoVisible(recall("info") !== "hidden");
setInfoTab("list");
setLabelsShown(recall("labels") !== "hidden");
setModShown(false);
setGameRenderShown(recall("render") === "shown");
const recalledEnvironment = recall("environment");

if (recalledEnvironment === "create" || recalledEnvironment === "script" || recalledEnvironment === "export" || recalledEnvironment === "voxelize") {
  setEnvironment(recalledEnvironment);
}
void api.settings().then(useSettings);
showMod();

void api.status().then((status) => {
  if (!useStatus(status)) {
    return;
  }
  // The worlds give the name on the button of the map. They also say when each scenario comes in the story.
  void api.worlds().then((found) => {
    mapState.worlds = found;
    showViewButtons();
    // The details of a mod have the list of the scenarios of its map.
    if (modState.modDocument?.kind === "gameLayer" && modState.selectedCopy === null) {
      showCopyDetails();
    }
  });
  if (status.start.patch !== null) {
    openModFile(status.start.patch);
  } else if (status.start.stage !== null && status.stages.includes(status.start.stage)) {
    // The command line can name a map of the game: "--stage=<map>" and "--scenario=<number>". It is then opened,
    // without a mod.
    const scenario = status.start.scenario ?? 1;
    mapState.openGameMap = { key: status.start.stage, stage: status.start.stage, scenario };
    showMod();
    void openScene(status.start.stage, scenario);
  }
});
