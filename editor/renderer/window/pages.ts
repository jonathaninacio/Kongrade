/**
 * The three pages that take the place of the scene: Export, Import and Script.
 */

import * as THREE from "three";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { scriptChecks } from "../../viewer/checks/scriptChecks.ts";
import { withFrozenIdKey, withModInfo } from "../../viewer/document/modInfo.ts";
import { withPlacement } from "../../viewer/document/placementList.ts";
import { bananasOf, scriptTargetOf } from "../../viewer/export/scriptedMod.ts";
import type { ModDraft } from "../../viewer/package/shownPackage.ts";
import { newLaneScript } from "../../viewer/scripts/newScript.ts";
import { isScriptBlock } from "../../viewer/scripts/scriptBlock.ts";
import { elementChoices, otherScriptChoices } from "../../viewer/scripts/scriptChoices.ts";
import { assetOfPlacement } from "../create/modElements.ts";
import { modPiecePalette, modScenePalettes } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { selectCopy } from "../create/selectElement.ts";
import { setUpExportPage } from "../export/exportPage.ts";
import { modDraftOf } from "../export/modDraft.ts";
import { setUpImportPage } from "../import/importPage.ts";
import { openMaterialWindow } from "../materials/gameMaterials.ts";
import { slotEdibleMark, slotFacts } from "../materials/materialLabels.ts";
import { modDetailsForm } from "../properties/modDetailsForm.ts";
import { setFirstPerson } from "../scene/firstPerson.ts";
import { materialColor } from "../scene/materialColors.ts";
import { creatorScene } from "../scene/scene3d.ts";
import { setUpScriptPage } from "../script/scriptPage.ts";
import { text } from "../strings.ts";
import { setEnvironment, setModDocument, setMode } from "./actions.ts";
import { element, exportBnzmapButton, firstPersonButton, orbitButton, statusText } from "./pageElements.ts";
import { api } from "./viewerApi.ts";

/** The mod of the session, ready to be a package. Null when the session has no mod. */
function currentDraft(): ModDraft | null {
  return modState.modDocument === null ? null : modDraftOf(modState.modDocument);
}

export const exportPage = setUpExportPage(api, {
  files: element("export-files", HTMLDivElement),
  content: element("export-content", HTMLDivElement),
  detailsForm: modDetailsForm,
  modDraft: currentDraft,
  placeOf: (id) => modState.modDocument?.placements.find((placement) => placement.id === id)?.position ?? null,
  modChecks: () => scriptChecks(modState.modDocument?.placements ?? []),
  // The state is changed directly: a letter typed in the form must not draw the whole mod again.
  changeModDetails: (next) => {
    if (modState.modDocument !== null) {
      modState.modDocument = withModInfo(modState.modDocument, next);
    }
    return currentDraft();
  },
  status: (message) => {
    statusText.textContent = message;
  },
  changed: (canExport) => {
    exportBnzmapButton.disabled = !canExport;
  },
  // From now on, another name does not change the identity of the mod. The saves of the players depend on it.
  exported: () => {
    if (modState.modDocument !== null) {
      modState.modDocument = withFrozenIdKey(modState.modDocument);
    }
  },
});

export const scriptPage = setUpScriptPage({
  plane: element("script-plane", HTMLDivElement),
  side: element("script-side", HTMLElement),
  newScriptButton: element("new-script", HTMLButtonElement),
  document: () => modState.modDocument,
  changeDocument: (next) => setModDocument(next),
  targetOf: (id) => (modState.modDocument === null ? null : scriptTargetOf(modState.modDocument, assetOfPlacement, id)),
  copiesOf: (kinds) => (modState.modDocument === null ? [] : elementChoices(modState.modDocument, assetOfPlacement, kinds)),
  otherScripts: (block) => (modState.modDocument === null ? [] : otherScriptChoices(modState.modDocument, assetOfPlacement, block)),
  bananas: () => (modState.modDocument === null ? 0 : bananasOf(modState.modDocument, assetOfPlacement).length),
  newScript: () => {
    if (modState.modDocument === null) {
      return null;
    }
    const bounds = creatorScene.bounds();
    const middle: Vector3 = bounds.isEmpty() ? [0, 0, 0] : bounds.getCenter(new THREE.Vector3()).toArray();
    const next = withPlacement(modState.modDocument, newLaneScript(modState.modDocument, middle));
    setModDocument(next);
    return next.placements.at(-1)?.id ?? null;
  },
  showInCreate: (id) => {
    setEnvironment("create");
    if (modState.modDocument?.placements.some((placement) => placement.id === id && isScriptBlock(placement)) === true) {
      setMode("action");
    }
    selectCopy(id);
  },
  status: (message) => {
    statusText.textContent = message;
  },
});

export const importPage = setUpImportPage({
  side: element("import-side", HTMLDivElement),
  view: element("import-view", HTMLDivElement),
  document: () => modState.modDocument,
  changeDocument: (next) => setModDocument(next),
  chooseMaterial: async (slot, palette) => {
    const scene = modState.modDocument === null ? [] : await modScenePalettes(modState.modDocument);
    return openMaterialWindow({
      slot,
      chosenSlot: slot,
      palette: palette ?? scene[0] ?? null,
      scenePalettes: scene,
      paletteCountWith: () => scene.length,
      // The model is drawn again when it is chosen.
      apply: () => undefined,
    });
  },
  materialColor: (slot) => materialColor(slot),
  edibleMark: (slot, palette) => slotEdibleMark(slot, palette ?? modPiecePalette()),
  materialInfo: (slot, palette) => slotFacts(slot, palette ?? modPiecePalette()),
  status: (message) => {
    statusText.textContent = message;
  },
});

/** Runs once, when the window opens. */
export function setUpPages(): void {
  exportBnzmapButton.textContent = text.exportPage.exportBnzmap;
  exportBnzmapButton.title = text.exportPage.exportBnzmapHelp;
  exportBnzmapButton.addEventListener("click", () => exportPage.exportBnzmap());
  orbitButton.addEventListener("click", () => setFirstPerson(false));
  firstPersonButton.addEventListener("click", () => {
    // The keys now move the camera. If the button kept them, Space would click it again.
    firstPersonButton.blur();
    setFirstPerson(true);
  });
}
