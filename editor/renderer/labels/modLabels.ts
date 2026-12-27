/**
 * The labels of the elements of a mod: their names, their numbers, their icons.
 */

import * as THREE from "three";
import { shownNumber } from "../../../core/formats/numbers.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isBarrel } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { flightOf } from "../../viewer/blocks/barrel/barrelFlight.ts";
import { isCurvedShot, shotLength, shotTop } from "../../viewer/blocks/barrel/shotLine.ts";
import type { AimPart } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { cameraViewAim, type CameraViewName, cameraViewsOf, hasCameras } from "../../viewer/blocks/cameras/cameraViews.ts";
import { isRegion } from "../../viewer/blocks/region/regionBlock.ts";
import { tunnelOfPlacement } from "../../viewer/blocks/sublayer/tunnels.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { modesOfPlacement } from "../../viewer/lists/placementModes.ts";
import { boxColorOf } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { drawingOf } from "../creator/findDrawing.ts";
import { volumeOf } from "../scene/drawingFacts.ts";
import { creatorScene } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { addLabel, addVolumeLabel, placesOf } from "./addLabel.ts";
import { addFollowingLabel, forgetFollowingLabels } from "./followingLabels.ts";
import { clearLabels, fitToText } from "./labelLayer.ts";

/** How far above a camera, and above the point that it looks at, their labels point, in metres. */
const LIFT_OVER_CAMERA: Readonly<Record<AimPart, number>> = { camera: 2.6, lookAt: 1.4 };

/** Makes the labels of the open mod again. */
export function showModLabels(): void {
  clearLabels("create");
  forgetFollowingLabels();
  creatorScene.group.updateMatrixWorld(true);
  const placements = modState.modDocument?.placements ?? [];
  // The areas are numbered in the order of the list of elements.
  placements.forEach((placement) => drawingOf(placement.id)?.traverse((node) => {
    const volume = volumeOf(node);
    if (volume !== undefined) {
      addVolumeLabel(volume.object, node, volume.mode, placement.id);
    }
  }));
  placements.forEach((placement, index) => {
    const drawing = drawingOf(placement.id);
    if (drawing !== undefined) {
      addLabelsOf(placement, drawing, index + 1);
    }
  });
}

function addLabelsOf(placement: ModPlacement, drawing: THREE.Object3D, number: number): void {
  const boxColor = boxColorOf(placement);
  if (boxColor !== null) {
    addNameLabel(placement, drawing, boxColor);
  } else if (isBarrel(placement)) {
    addShotLabel(placement);
  } else if (hasCameras(placement)) {
    cameraViewsOf(placement).forEach((view) => addCameraLabels(placement, view));
  } else if (tunnelOfPlacement(placement) === null && !canBeClicked(drawing)) {
    addNumberLabel(placement, drawing, number);
  }
}

/** The name of a region or of an area, on its own colour, over the middle of its box. */
function addNameLabel(placement: ModPlacement, drawing: THREE.Object3D, color: string): void {
  const { top, center } = placesOf(drawing);
  const label = addLabel({
    element: placement.id,
    mode: modesOfPlacement(placement)?.[0] ?? "scene",
    className: isRegion(placement) ? "region-tag" : "region-tag area-tag",
    title: placement.label,
    content: placement.label,
    anchor: top.toArray(),
    center: center.toArray(),
    isInEveryMode: isRegion(placement),
    isWithoutBoxes: true,
  });
  label.line.classList.add("area");
  label.button.style.setProperty("--label-color", color);
  label.size = fitToText(label.button);
}

/** The distance of the shot of a barrel, over the top of its curve. */
function addShotLabel(placement: ModPlacement): void {
  addFollowingLabel(placement, {
    words: (now) => text.barrel.tag(shownNumber(shotLength(flightOf(now).from, flightOf(now).landing))),
    place: (now) => shotTop(flightOf(now).from, flightOf(now)),
    isStraight: (now) => !isCurvedShot(flightOf(now).from, flightOf(now)),
  });
}

/**
 * The name of a camera, and "Looks at" over the point that it looks at. This second label needs the camera selected.
 */
function addCameraLabels(placement: ModPlacement, view: CameraViewName): void {
  const over = (now: ModPlacement, part: AimPart): Vector3 => {
    const [x, y, z] = cameraViewAim(now, view)?.[part] ?? now.position;
    return [x, y + LIFT_OVER_CAMERA[part], z];
  };
  addFollowingLabel(placement, {
    words: (now) => (view === "shot" ? now.label : text.createInfo.introFraming.tag[view](now.label)),
    place: (now) => over(now, "camera"),
    part: { view, part: "camera" },
  });
  addFollowingLabel(placement, {
    words: () => text.cameraBlock.looksAt,
    place: (now) => over(now, "lookAt"),
    part: { view, part: "lookAt" },
    isOnlyWhenSelected: true,
  });
}

/** The number of an element in the list, over an element that only has edges and is hard to click. */
function addNumberLabel(placement: ModPlacement, drawing: THREE.Object3D, number: number): void {
  const { top, center } = placesOf(drawing);
  const { line } = addLabel({
    element: placement.id,
    mode: modesOfPlacement(placement)?.[0] ?? "scene",
    className: "copy-tag modded",
    title: placement.label,
    content: String(number),
    anchor: top.toArray(),
    center: center.toArray(),
    isWithoutBoxes: true,
  });
  line.classList.add("area");
}

/** Whether a drawing has a surface to click, or an area with its own label. */
function canBeClicked(drawing: THREE.Object3D): boolean {
  return drawing instanceof THREE.Mesh || volumeOf(drawing) !== undefined || drawing.children.some(canBeClicked);
}
