/**
 * Goes from one environment to another: View, Create, Script, Voxelize, Export. Each one has its own camera.
 */

import type { Environment } from "../../viewer/screen/environments.ts";
import { showMapInCreate } from "../create/creatorView.ts";
import { outlineCopy } from "../create/outlineCopy.ts";
import { showPreview } from "../create/terrainBake.ts";
import { copyHandleRoot, copyHandles } from "../handles/copyHandles.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { mapState } from "../map/mapState.ts";
import { select } from "../map/selectElement.ts";
import { closeMenu } from "../menus/contextMenu.ts";
import { updateCameraButtons } from "../scene/cameraButtons.ts";
import { setFirstPerson } from "../scene/firstPerson.ts";
import { applyCopyIsolation } from "../scene/isolatedElements.ts";
import { setIsolated } from "../scene/isolation.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { creatorScene, outlinePass, updateViewCenter } from "../scene/scene3d.ts";
import { leaveSeeThrough } from "../scene/seeThrough.ts";
import { putCamera, showModItems } from "./actions.ts";
import { updateTitles } from "./buttonTitles.ts";
import { armAsset, setTool } from "./chosenTool.ts";
import { cameraNow, cameras, frameMod } from "./environmentCameras.ts";
import { activeInfoPanel, infoToggle, showEnvironment } from "./pageElements.ts";
import { exportPage, voxelizePage, scriptPage } from "./pages.ts";
import { closeViewPopovers } from "./popovers.ts";
import { remember } from "./remembered.ts";
import { showCatalogueButton } from "./toolbar.ts";
import { windowState } from "./windowState.ts";

/** What an environment shows again when the user comes back to it, because the mod may have changed. */
const REFRESH: Readonly<Record<Environment, () => void>> = {
  view: () => {},
  create: () => showModItems(),
  script: () => scriptPage.refresh(),
  export: () => exportPage.refresh(),
  voxelize: () => voxelizePage.refresh(),
};

export function enterEnvironment(chosen: Environment): void {
  if (chosen === windowState.environment) {
    return;
  }
  cameras[windowState.environment] = cameraNow();
  leaveSeeThrough();
  setFirstPerson(false);
  windowState.environment = chosen;
  remember("environment", chosen);
  updateCameraButtons();
  showEnvironment(chosen);
  showClassOf(chosen);
  closeViewPopovers();
  closeMenu();
  showDrawingsOf(chosen);
  if (chosen !== "create" && windowState.currentTool !== "select") {
    // The other tools are only in the tool bar of Create.
    setTool("select");
  }
  infoToggle.classList.toggle("pressed", !activeInfoPanel().hidden);
  REFRESH[chosen]();
  updateTitles();
  showCatalogueButton();
  armAsset(null);
  showCameraOf(chosen);
}

/** The style sheet reads the environment in the class of the page. */
function showClassOf(chosen: Environment): void {
  for (const environment of Object.keys(REFRESH)) {
    document.body.classList.toggle(`env-${environment}`, environment === chosen);
  }
}

/** Each environment has its own selection and its own hidden elements, so the ones of the other are let go. */
function showDrawingsOf(chosen: Environment): void {
  const isCreate = chosen === "create";
  if (isCreate) {
    select(null);
    if (mapState.isolated !== null) {
      setIsolated(null);
    }
    outlineCopy();
  } else {
    outlinePass.selectedObjects = [];
    copyHandles.detach();
    copyHandleRoot.visible = false;
  }
  creatorScene.group.visible = isCreate;
  showPreview();
  showMapInCreate();
  applyCopyIsolation();
  updateLabels();
}

/** Create first shows the whole mod. Later, each environment shows what it showed before. */
function showCameraOf(chosen: Environment): void {
  const kept = cameras[chosen];
  if (kept !== null) {
    putCamera(kept);
  } else if (chosen === "create") {
    frameMod();
  }
  updateViewCenter();
  requestRender();
}
