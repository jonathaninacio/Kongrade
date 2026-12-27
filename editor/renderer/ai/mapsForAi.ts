/**
 * The maps of the game for the AI: it opens one in View, lists its elements, looks at them, and captures those it
 * needs.
 */

import * as THREE from "three";
import type { JsonObject } from "../../../core/formats/json.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { capturedCard, elementsOfIds, mapElementList } from "../../viewer/aiActions/mapElements.ts";
import { type AskedMap, askedMap, mapList, openedMap } from "../../viewer/aiActions/openMap.ts";
import { type AiPicture, elementPicture } from "../../viewer/aiActions/pictures.ts";
import { captureGroup } from "../../viewer/catalogue/captureAssets.ts";
import { isUncapturedNpc } from "../../viewer/characters/gameNpcList.ts";
import type { SceneData, SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { captureNow } from "../catalogue/captureObject.ts";
import { picturePartsOf, texturedPartsOf } from "../catalogue/pictureParts.ts";
import { type PicturePart, turnaroundPicture } from "../catalogue/turnaroundPicture.ts";
import { isLoaded } from "../map/loadedSublayer.ts";
import { mapState } from "../map/mapState.ts";
import { movedPlacements } from "../map/modEdits.ts";
import { defaultSublayer, openGameMapOf } from "../map/viewChoice.ts";
import { camera, renderer } from "../scene/scene3d.ts";
import { frameOn } from "../scene/seeThrough.ts";
import { text } from "../strings.ts";
import { openScene, putCamera } from "../window/actions.ts";
import { cameraNow, cameras } from "../window/environmentCameras.ts";
import { statusText } from "../window/pageElements.ts";
import { closeViewPopovers } from "../window/popovers.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";

/** How long the AI waits for a map to be drawn whole, and how often it looks. */
const LONGEST_WAIT_MS = 4 * 60_000;
const LOOK_AGAIN_MS = 200;

export async function listMaps(input: JsonObject): Promise<JsonObject> {
  mapState.worlds = await api.worlds();
  return mapList(mapState.worlds, input);
}

/**
 * Opens a map in View, as its Load button does. The user stays where they are, with the same camera: the map is loaded
 * behind, and View shows it framed when the user goes there.
 */
export async function openMap(input: JsonObject): Promise<JsonObject> {
  mapState.worlds = await api.worlds();
  const asked = askedMap(mapState.worlds, input);
  if (mapState.openMod !== null && (mapState.modEdits !== null || movedPlacements.size > 0)) {
    throw new Error("The mod open in View has changes not saved: the user must save it or close it first.");
  }
  const sublayer = await sublayerToOpen(asked);
  closeViewPopovers();
  mapState.chosenSublayer = sublayer;
  openGameMapOf(asked);
  await loadMap(asked);
  const scene = await wholeMap();
  const shown = scene.objects.filter(isLoaded);
  if (windowState.environment !== "view") {
    frameForView(shown.length > 0 ? shown : scene.objects);
  }
  return openedMap(scene, mapState.sublayers, mapState.chosenSublayer, shown.length);
}

async function sublayerToOpen({ stage, scenario, sublayer }: AskedMap): Promise<number | null> {
  const offered = await api.sublayers(stage, scenario);
  if (sublayer === null) {
    return defaultSublayer(offered);
  }
  if (!offered.some(({ index }) => index === sublayer)) {
    throw new Error(offered.length === 0 ? "This map has no sublayers." : `This map has the sublayers ${offered.map(({ index }) => index).join(", ")}.`);
  }
  return sublayer;
}

async function loadMap({ stage, scenario }: AskedMap): Promise<void> {
  const loading = openScene(stage, scenario, windowState.environment !== "view");
  const number = mapState.loadNumber;
  await loading;
  if (number !== mapState.loadNumber) {
    throw new Error("The user opened another map meanwhile.");
  }
  if (mapState.current?.stage !== stage || mapState.current.scenario !== scenario || windowState.loadCounted !== number) {
    throw new Error(`The map could not be opened: ${statusText.textContent}`);
  }
}

/** Keeps for View a camera that shows these elements, and puts back the camera of the page the user is in. */
function frameForView(elements: readonly SceneObject[]): void {
  const own = cameraNow();
  const { near, far } = camera;
  frameOn(elements.map((object) => object.position));
  cameras.view = cameraNow();
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix();
  putCamera(own);
}

/** The map that is open in View, once all of it is drawn. */
async function wholeMap(): Promise<SceneData> {
  if (mapState.current === null) {
    throw new Error("No map is open in View: open_map.");
  }
  const number = mapState.loadNumber;
  const end = Date.now() + LONGEST_WAIT_MS;
  while (!windowState.sceneComplete) {
    if (Date.now() > end) {
      throw new Error("The map is still loading: ask again later.");
    }
    await new Promise((done) => setTimeout(done, LOOK_AGAIN_MS));
    if (number !== mapState.loadNumber) {
      throw new Error("Another map is being opened in View: ask again.");
    }
  }
  return mapState.current;
}

export async function listMapElements(input: JsonObject): Promise<JsonObject> {
  return mapElementList((await wholeMap()).objects.filter(isLoaded), input);
}

export async function picturesOfElements(ids: readonly string[]): Promise<readonly AiPicture[]> {
  const objects = elementsOfIds((await wholeMap()).objects.filter(isLoaded), ids);
  return await Promise.all(
    objects.map(async (object) => {
      const parts = await texturedPartsOf(object);
      return elementPicture(object.id, object, turnaroundPicture(renderer, parts), sizeOfParts(parts));
    }),
  );
}

/** View's right-click Capture. Several elements make one group. */
export async function captureElements(input: JsonObject): Promise<JsonObject> {
  const scene = await wholeMap();
  const chosen = elementsOfIds(scene.objects.filter(isLoaded), input["ids"]);
  if (chosen.some(isUncapturedNpc)) {
    throw new Error(text.captureNpc);
  }
  const { dependencies } = captureGroup(chosen, { ...scene, objectsById: mapState.objectsById, capturedAt: "", withDependencies: true });
  const [made] = await captureNow(scene, chosen, { withDependencies: input["withDependencies"] === true, partsOf: texturedPartsOf });
  if (made === undefined) {
    throw new Error("Nothing was captured.");
  }
  const size = sizeOfParts(chosen.flatMap((object) => picturePartsOf(object)));
  return { ...capturedCard(made, dependencies.length), pictures: [elementPicture(made.key, made.element, made.picture, size)] };
}

/** How big these drawings are together, in metres. Null when nothing is drawn. */
function sizeOfParts(parts: readonly PicturePart[]): Vector3 | null {
  const box = new THREE.Box3();
  for (const { geometry, matrix } of parts) {
    geometry.computeBoundingBox();
    if (geometry.boundingBox !== null) {
      box.union(geometry.boundingBox.clone().applyMatrix4(matrix));
    }
  }
  return box.isEmpty() ? null : box.getSize(new THREE.Vector3()).toArray();
}
