/**
 * Finds the drawing of an element or of a tunnel in the view of Create.
 */

import type { Object3D } from "three";
import type { TunnelName } from "../../viewer/document/modDocument.ts";
import { creatorScene, previewGroup } from "../scene/scene3d.ts";
import { drawingName } from "./drawnElement.ts";

/** The element as the user placed it. */
export function drawingOf(id: string): Object3D | undefined {
  return creatorScene.group.getObjectByName(drawingName(id));
}

/** The terrain that "Bake" made for the element. */
export function bakedDrawingOf(id: string): Object3D | undefined {
  return previewGroup.getObjectByName(drawingName(id));
}

/** The ring of a tunnel, which shows where it is and where it faces. */
export function tunnelRing(name: TunnelName): Object3D | undefined {
  return creatorScene.group.getObjectByName(`tunnel-${name}`);
}

/** The long tube that shows the way that a tunnel digs. */
export function tunnelTube(name: TunnelName): Object3D | undefined {
  return creatorScene.group.getObjectByName(`tube-${name}`);
}
