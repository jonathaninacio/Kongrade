/**
 * The tools "move", "rotate" and "scale" on the selected elements of a mod: which ones can be used, and where their
 * handles stand.
 */

import * as THREE from "three";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isBarrel } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { flightOf } from "../../viewer/blocks/barrel/barrelFlight.ts";
import { hasCameras } from "../../viewer/blocks/cameras/cameraViews.ts";
import { showsIntroView } from "../../viewer/blocks/cameras/movingCameras.ts";
import { isRecyclePair, recycleBox } from "../../viewer/blocks/recycleVoxel.ts";
import { isRegion } from "../../viewer/blocks/region/regionBlock.ts";
import { isFixedPlacement } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { isWaterBlock } from "../../viewer/blocks/waterBlock.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { editedCamera, isTunnel, selectedGroup, selectedPlacement, selectedPlacements, staysFlat, tunnelOf } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { modBoxes } from "../scene/elementBoxes.ts";
import { elementHandles } from "../scene/moveHandles.ts";
import { text } from "../strings.ts";
import { setTool, TOOL_HANDLES, toolButtons } from "../window/chosenTool.ts";
import { type Tool, windowState } from "../window/windowState.ts";
import { copyHandleRoot, copyHandles, copyStandIn, placeCameraStandIn } from "./copyHandles.ts";
import { placeGrips } from "./recycleGrips.ts";

export type DragTool = Exclude<Tool, "select">;
type UsableTools = Readonly<Record<DragTool, boolean>>;

const ALL_TOOLS: UsableTools = { move: true, rotate: true, scale: true };

/** Shows the tools that can be used, and puts the handles of the chosen one on the selected elements. */
export function updateCopyTools(): void {
  const isGroup = selectedGroup() !== null;
  const only = selectedPlacement();
  const members = isGroup ? selectedPlacements() : only === undefined ? [] : [only];
  const usable = isGroup ? toolsOfGroup(members) : toolsOfSelected(only);
  const tool = windowState.currentTool;
  elementHandles.detach();
  showToolButtons(usable);
  copyHandleRoot.visible = true;
  placeGrips();
  if (tool === "select" || !usable[tool] || (members.length === 0 && !isTunnel(modState.selectedCopy))) {
    copyHandles.detach();
    return;
  }
  if (isGroup) {
    standAt(middleOf(members));
  } else {
    placeStandIn(only);
  }
  // Water stays level, and a tunnel stays upright: they only turn around the vertical.
  const isFlat = isTunnel(modState.selectedCopy) || members.some((member) => staysFlat(member) || isWaterBlock(member));
  copyHandles.showX = tool !== "rotate" || !isFlat;
  copyHandles.showZ = tool !== "rotate" || !isFlat;
  copyHandles.showY = true;
  // An element moves along the axes of the map. It turns and stretches along its own.
  copyHandles.setSpace(tool === "move" ? "world" : "local");
  copyHandles.setMode(TOOL_HANDLES[tool]);
  copyHandles.attach(copyStandIn);
}

// ---------- Which tools can be used ----------

/** Without anything selected, every tool can be chosen. A click on an element then puts the handles on it. */
function toolsOfSelected(placement: ModPlacement | undefined): UsableTools {
  if (placement === undefined) {
    return isTunnel(modState.selectedCopy) ? { ...ALL_TOOLS, scale: false } : ALL_TOOLS;
  }
  // A return camera that shows the view of the intro has nothing of its own to move.
  if (showsIntroView(placement)) {
    return { move: false, rotate: false, scale: false };
  }
  // A barrel always faces what it shoots at.
  if (isBarrel(placement)) {
    return { move: true, rotate: false, scale: false };
  }
  // A camera turns, but the point that it looks at does not.
  if (hasCameras(placement)) {
    return { move: true, rotate: editedCamera(placement)?.part === "camera", scale: false };
  }
  return staysFlat(placement) ? { ...ALL_TOOLS, scale: false } : { ...ALL_TOOLS, rotate: !isAlwaysStraight(placement) };
}

/** A group can do what all its elements can do. */
function toolsOfGroup(members: readonly ModPlacement[]): UsableTools {
  return { move: true, rotate: !members.some(isAlwaysStraight), scale: !members.some((member) => staysFlat(member) || hasCameras(member)) };
}

/** The boxes that a sublayer always has and the regions are never turned. */
function isAlwaysStraight(placement: ModPlacement): boolean {
  return isFixedPlacement(placement) || isRegion(placement);
}

function showToolButtons(usable: UsableTools): void {
  for (const [name, button] of toolButtons) {
    button.classList.toggle("pressed", name === windowState.currentTool && modState.armedAsset === null);
    button.disabled = name !== "select" && !usable[name];
    button.title = text.tools[name];
  }
}

// ---------- Where the handles stand ----------

function placeStandIn(placement: ModPlacement | undefined): void {
  const camera = editedCamera(placement);
  const tunnel = isTunnel(modState.selectedCopy) ? tunnelOf(modState.selectedCopy) : undefined;
  if (camera !== null) {
    placeCameraStandIn(camera);
  } else if (tunnel !== undefined) {
    standAt(tunnel.position);
    copyStandIn.rotation.set(0, tunnel.direction * DEGREES, 0);
  } else if (placement !== undefined && isBarrel(placement)) {
    standAt(modState.editedBarrelPart === "landing" ? flightOf(placement).landing : placement.position);
  } else if (placement !== undefined) {
    placeCopy(copyStandIn, isRecyclePair(placement) ? recycleBox(placement, modState.editedBox) : placement);
  }
}

/** Puts the stand-in at a place, straight and at its true size. */
function standAt(place: Vector3): void {
  copyStandIn.position.set(...place);
  copyStandIn.rotation.set(0, 0, 0);
  copyStandIn.scale.set(1, 1, 1);
}

/** The middle of what is drawn of the elements. */
function middleOf(members: readonly ModPlacement[]): Vector3 {
  const boxes = modBoxes();
  const bounds = members.reduce((all, { id }) => all.union(boxes.get(id) ?? new THREE.Box3()), new THREE.Box3());
  return bounds.isEmpty() ? (members[0]?.position ?? [0, 0, 0]) : bounds.getCenter(new THREE.Vector3()).toArray();
}

/** Runs once, when the window opens. */
export function setUpCopyTools(): void {
  setTool("select");
}
