/**
 * The pictures of the mod that the AI asks for. The view of the user stays where it is, unless the AI asks to move it.
 */

import * as THREE from "three";
import type { JsonObject } from "../../../core/formats/json.ts";
import { askedLook, type AskedLook, framingDistance, lookFrom } from "../../viewer/aiActions/look.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { boxAround } from "../creator/drawingBounds.ts";
import { copyHandleRoot } from "../handles/copyHandles.ts";
import { CAMERA_FOVY } from "../scene/cameraDrawing.ts";
import { editorDrawings } from "../scene/cameraFrame.ts";
import { pictureFrom } from "../scene/cameraPicture.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { renderer, scene } from "../scene/scene3d.ts";
import { leaveSeeThrough } from "../scene/seeThrough.ts";
import { putCamera } from "../window/actions.ts";
import { windowState } from "../window/windowState.ts";

/** How much is shown around a point, in metres. */
const RADIUS_AROUND_POINT = 15;

export function lookForAi(mod: ModDocument, input: JsonObject): JsonObject {
  const asked = askedLook(mod, input);
  if (windowState.environment !== "create") {
    throw new Error("The mod shows in Create only: go_to create first.");
  }
  const { center: middle, radius } = ballAround(asked);
  if (radius < 0) {
    throw new Error("Nothing is drawn for these elements in Create's view.");
  }
  const center = middle.toArray();
  const distance = asked.distance ?? framingDistance(radius, CAMERA_FOVY);
  const looks = asked.turns.map((turn) => ({ turn, from: lookFrom(center, turn, asked.height, distance) }));
  const pictures = looks.map(({ turn, from }) => ({
    of: asked.of,
    name: `Turn ${turn}`,
    image: pictureFrom({ renderer, scene, editorOnly: hiddenDrawings }, { camera: from, lookAt: center }),
    seen: `from ${from.map((value) => value.toFixed(1)).join(", ")}, ${distance.toFixed(1)} m away`,
  }));
  const [first] = looks;
  if (asked.moveView && first !== undefined) {
    leaveSeeThrough();
    putCamera({ position: first.from, target: center });
  }
  requestRender();
  return { mode: windowState.currentMode, center: center.map((value) => Math.round(value * 10) / 10), pictures };
}

function ballAround({ at, ids }: AskedLook): THREE.Sphere {
  return at === null ? boxAround(ids).getBoundingSphere(new THREE.Sphere()) : new THREE.Sphere(new THREE.Vector3(...at), RADIUS_AROUND_POINT);
}

/** In the mode "scene", the pictures leave out everything that the game would not show. */
function hiddenDrawings(): readonly THREE.Object3D[] {
  return windowState.currentMode === "scene" ? editorDrawings() : [copyHandleRoot];
}
