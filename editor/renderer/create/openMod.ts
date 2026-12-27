/**
 * Changes the open mod: the scene, the lists and the properties follow.
 */

import { bakedMembers, bakedNames } from "../../viewer/bake/bakedGroups.ts";
import { withBakedKept } from "../../viewer/bake/keepBaked.ts";
import { isVoxelSolid, voxelSolidOf } from "../../viewer/blocks/voxelSolid.ts";
import { recorded, startHistory } from "../../viewer/document/editHistory.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { withTidiedPlacements } from "../../viewer/document/movePlacements.ts";
import { showCatalogue } from "../catalogue/catalogueCards.ts";
import { showModLabels } from "../labels/modLabels.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { updateCameraButtons } from "../scene/cameraButtons.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { creatorScene } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { loadName, nameKindOfPlacement } from "../texts/elementTexts.ts";
import { showModItems, updateTools } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";
import { importPage, scriptPage } from "../window/pages.ts";
import { userSettings } from "../window/userSettings.ts";
import { windowState } from "../window/windowState.ts";
import { showActionLines } from "./actionLines.ts";
import { drawingOfPlacement } from "./copyDrawings.ts";
import { showMapInCreate } from "./creatorView.ts";
import { modState } from "./modState.ts";
import { outlineCopy } from "./outlineCopy.ts";
import { showCreateModes } from "./showModes.ts";
import { showHistoryButtons } from "./undoRedo.ts";

/**
 * Shows a new state of the mod. `how` says where it comes from:
 * - "edit": a change, which is a step of the history;
 * - "load": another mod, which starts a new history;
 * - "history": a step undone or redone.
 */
export function replaceModDocument(document: ModDocument | null, how: "edit" | "load" | "history" = "edit"): void {
  // The barrels aim at their targets again, and the numbers are kept to a millimetre.
  if (document !== null) {
    document = withTidiedPlacements(document);
  }
  if (document !== null && how === "edit") {
    // Blocks baked together stay one piece, so a change of one block goes to all of them
    // (editor/viewer/bake/keepBaked.ts).
    document = withBakedKept(document, modState.modDocument);
    const now = document.placements;
    const ended = bakedNames(modState.modDocument?.placements ?? []).find((name) =>
      now.some((placement) => placement.group === name && isVoxelSolid(placement) && voxelSolidOf(placement).effect !== "write") &&
        bakedMembers(now, name).length === 0);
    if (ended !== undefined) {
      statusText.textContent = text.bakeTogether.ended(ended);
    }
  }
  // The first export gives the mod its identity for good. So undo and redo never change it.
  const idKey = modState.modDocument?.info?.idKey;
  if (how !== "load" && document !== null && document.info !== undefined && document.info.idKey === undefined && idKey !== undefined) {
    document = { ...document, info: { ...document.info, idKey } };
  }
  modState.modDocument = document;
  if (how === "load") {
    modState.editHistory = startHistory(document);
  } else if (how === "edit") {
    modState.editHistory = recorded(modState.editHistory, document, userSettings.historySteps);
  }
  showHistoryButtons();
  showMapInCreate();
  creatorScene.show(document, drawingOfPlacement);
  showActionLines(document);
  showModLabels();
  updateLabels();
  showCreateModes();
  showModItems();
  outlineCopy();
  updateTools();
  updateCameraButtons();
  showCatalogue();
  if (how === "load" && windowState.environment === "import") {
    importPage.refresh();
  }
  if (windowState.environment === "script") {
    scriptPage.refresh();
  }
  requestRender();
  // A banana or a checkpoint gets the names of the game as soon as it is placed. The export needs them.
  for (const placement of document?.placements ?? []) {
    const kind = nameKindOfPlacement(placement);
    if (kind !== null && placement[kind.field] === undefined) {
      loadName(placement, kind);
    }
  }
}

/** Runs once, when the window opens. */
export function setUpOpenMod(): void {
  showModItems();
}
