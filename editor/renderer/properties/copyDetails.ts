/**
 * The Properties of Create: those of the element selected, or those of the mod when nothing is.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { isBarrel } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { isCamera } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { isMovingCamera } from "../../viewer/blocks/cameras/movingCameras.ts";
import { isCustomRain } from "../../viewer/blocks/customRain.ts";
import { isDangerZone } from "../../viewer/blocks/dangerZone.ts";
import { isRecyclePair } from "../../viewer/blocks/recycleVoxel.ts";
import { isRegion } from "../../viewer/blocks/region/regionBlock.ts";
import { floorBoxOf } from "../../viewer/blocks/sublayer/floorBoxes.ts";
import { isFixedPlacement, isReturnCannon } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { tunnelOfPlacement } from "../../viewer/blocks/sublayer/tunnels.ts";
import { worldLimitOf } from "../../viewer/blocks/sublayer/worldLimit.ts";
import { isTriggerArea } from "../../viewer/blocks/triggerArea.ts";
import { isVoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import { isWaterBlock } from "../../viewer/blocks/waterBlock.ts";
import { isModelPlacement } from "../../viewer/document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementPinned } from "../../viewer/document/placementSettings.ts";
import { isWorldResetBlock } from "../../viewer/mood/worldMood.ts";
import { isScriptBlock } from "../../viewer/scripts/scriptBlock.ts";
import { isSwitchAnd } from "../../viewer/switches/andBlock.ts";
import { changeMod } from "../create/changeMod.ts";
import { isTunnel, selectedGroup, selectedPlacement, tunnelOf } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { areaNumbers } from "../labels/labelLayer.ts";
import { modMark } from "../lists/listMarks.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { showDangerZoneDetails, showFloorBoxDetails, showTriggerAreaDetails, showWorldLimitDetails } from "./areaDetails.ts";
import { showBarrelDetails } from "./barrelDetails.ts";
import { cameraTitle, showCameraDetails } from "./cameraDetails.ts";
import { elementNameForm, hasOwnNameField } from "./elementName.ts";
import { showGameElementDetails } from "./gameElementDetails.ts";
import { showIntroCameraDetails } from "./introCameraDetails.ts";
import { showModelPlacementDetails } from "./modelDetails.ts";
import { modProperties } from "./modProperties.ts";
import { showCustomRainDetails } from "./rainDetails.ts";
import { showRecycleDetails } from "./recycleDetails.ts";
import { showRegionDetails } from "./regionDetails.ts";
import { showScriptDetails } from "./scriptDetails.ts";
import { showVoxelSolidDetails } from "./solidDetails.ts";
import { showSwitchAndDetails } from "./switchDetails.ts";
import { showSublayerTunnel, showTunnelPlacementDetails } from "./tunnelDetails.ts";
import { showWaterDetails } from "./waterDetails.ts";
import { showWorldMoodDetails } from "./worldMoodDetails.ts";

/** Fills the Properties of Create again. */
export function fillCopyDetails(): void {
  const { modDocument: mod, selectedCopy } = modState;
  if (mod === null) {
    createDetails.replaceChildren();
    return;
  }
  const tunnel = isTunnel(selectedCopy) ? tunnelOf(selectedCopy) : undefined;
  if (isTunnel(selectedCopy) && tunnel !== undefined) {
    showSublayerTunnel(selectedCopy, tunnel);
    return;
  }
  const placement = selectedPlacement();
  const limit = worldLimitOf(mod);
  if (placement === undefined) {
    createDetails.replaceChildren(...modProperties(mod));
  } else if (limit !== null && selectedGroup() === limit.group) {
    showWorldLimitDetails(limit);
  } else {
    showElementDetails(mod, placement);
  }
}

/** The title of the element, its pin and its name, then what its kind of element has. */
function showElementDetails(mod: ModDocument, placement: ModPlacement): void {
  createDetails.replaceChildren(isCamera(placement) ? cameraTitle(placement) : elementTitle(mod, placement), pinButton(placement));
  if (!isFixedPlacement(placement) && !hasOwnNameField(placement)) {
    createDetails.append(elementNameForm(placement));
  }
  const show = BLOCK_PANELS.find(({ isKind }) => isKind(placement))?.show ?? showGameElementDetails;
  show(placement, mod);
}

interface BlockPanel {
  readonly isKind: (placement: ModPlacement) => boolean;
  readonly show: (placement: ModPlacement, mod: ModDocument) => void;
}

/** The Properties of each block of the editor. Any other element was copied from the game. */
const BLOCK_PANELS: readonly BlockPanel[] = [
  { isKind: isRecyclePair, show: showRecycleDetails },
  { isKind: isBarrel, show: showBarrelDetails },
  { isKind: isCamera, show: showCameraDetails },
  { isKind: (placement) => tunnelOfPlacement(placement) !== null || isReturnCannon(placement), show: showTunnelPlacementDetails },
  { isKind: isMovingCamera, show: showIntroCameraDetails },
  { isKind: isModelPlacement, show: showModelPlacementDetails },
  { isKind: (placement) => floorBoxOf(placement) !== null, show: showFloorBoxDetails },
  { isKind: isDangerZone, show: showDangerZoneDetails },
  { isKind: isWorldResetBlock, show: (placement, { kind }) => showWorldMoodDetails(placement, kind) },
  { isKind: isCustomRain, show: showCustomRainDetails },
  { isKind: isWaterBlock, show: showWaterDetails },
  { isKind: isVoxelSolid, show: showVoxelSolidDetails },
  { isKind: isScriptBlock, show: showScriptDetails },
  { isKind: isRegion, show: showRegionDetails },
  { isKind: isTriggerArea, show: showTriggerAreaDetails },
  { isKind: isSwitchAnd, show: showSwitchAndDetails },
];

/** The name of the element. A zone also has the number of its label in the view. */
function elementTitle(mod: ModDocument, placement: ModPlacement): HTMLElement {
  const number = areaNumbers.get(placement.id);
  const title = makeElement("h2", number === undefined ? placement.label : `#${number} · ${placement.label}`, "pinnable");
  if (mod.kind === "gameLayer") {
    title.prepend(modMark());
  }
  return title;
}

/** Keeps the element at the top of the list, under the two tunnels. */
function pinButton(placement: ModPlacement): HTMLElement {
  const button = makeElement("button", "", "pin-button");
  button.append(icon("pin", 14));
  button.classList.toggle("pressed", placement.pinned);
  button.title = placement.pinned ? text.createInfo.unpin : text.createInfo.pin;
  button.setAttribute("aria-pressed", String(placement.pinned));
  button.addEventListener("click", () => changeMod((mod) => withPlacementPinned(mod, placement.id, !placement.pinned)));
  return button;
}
