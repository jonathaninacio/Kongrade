/**
 * Opens a map in View. The last map goes away, then the new one is drawn piece by piece.
 */

import { editModeOf } from "../../viewer/gameMap/editModes.ts";
import type { SceneData, SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { simpleShapeOf } from "../../viewer/gameMap/simpleShape.ts";
import { sublayersOf } from "../../viewer/gameMap/sublayers.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { showResults } from "../lists/mapList.ts";
import { modeOfObject } from "../scene/drawnElements.ts";
import { frameOn } from "../scene/seeThrough.ts";
import { addShape } from "../scene/unitShapes.ts";
import { setSliceShown } from "../slice/sliceButtons.ts";
import { slice } from "../slice/slicePlane.ts";
import { text } from "../strings.ts";
import { showDetails, showViewButtons } from "../window/actions.ts";
import { checkLoadComplete, startLoadProgress, stopLoadProgress } from "../window/loadingBar.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";
import { clearMap } from "./clearMap.ts";
import { addGameShot, addRail, addRecyclePair } from "./linkedDrawings.ts";
import { hideOutsideSublayer, isLoaded } from "./loadedSublayer.ts";
import { mapState } from "./mapState.ts";
import { buildMarkers } from "./markers.ts";
import { movedPlacements } from "./modEdits.ts";
import { buildModels } from "./modelDrawings.ts";
import { addPrimitive, buildTerrain } from "./pieceDrawings.ts";
import { applySublayer, chooseLoaded } from "./viewChoice.ts";

/** The objects that are not drawn at once. */
interface ObjectsToDraw {
  /** The pieces of the ground. Each one is a file to read. */
  readonly pieces: SceneObject[];
  /** The objects with a 3D model. Each model is a file to read. */
  readonly models: SceneObject[];
  /** The objects that have nothing to show. A small box stands for each of them. */
  readonly markers: SceneObject[];
}

/** With `keepCamera`, the camera stays where it is. Without it, the camera goes where it sees the whole map. */
export async function loadScene(stage: string, scenario: number, keepCamera = false): Promise<void> {
  const loadNumber = ++mapState.loadNumber;
  statusText.textContent = text.loading;
  startLoadProgress(loadNumber);
  windowState.sceneComplete = false;
  showViewButtons();
  try {
    const data = await api.openScene({ stage, scenario, patchPath: mapState.openMod?.path ?? null, patchText: null });
    if (loadNumber === mapState.loadNumber) {
      await showScene(data, loadNumber, keepCamera);
    }
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
    if (loadNumber === mapState.loadNumber) {
      stopLoadProgress();
    }
  }
}

async function showScene(data: SceneData, loadNumber: number, keepCamera: boolean): Promise<void> {
  keepScene(data);
  hideSliceOfOtherMap(data.stage);
  putMovesBack(data.objects);
  clearMap();
  const { pieces, models, markers } = drawObjects(data.objects);
  buildMarkers(markers);
  void buildModels(models, data.stage, loadNumber);
  showDetails(null);
  updateLabels();
  if (!keepCamera) {
    frameMap(data.objects);
  }
  showResults();
  await buildTerrain(pieces, loadNumber);
  if (loadNumber === mapState.loadNumber) {
    // From now on, nothing more joins this load. The map is complete once everything that was counted is done.
    windowState.loadCounted = loadNumber;
    checkLoadComplete(loadNumber);
    hideOutsideSublayer();
    statusText.textContent = summaryOf(data.objects, pieces.length);
  }
}

function keepScene(data: SceneData): void {
  mapState.current = data;
  mapState.materialPresets = data.materialPresets;
  mapState.objectsById = new Map(data.objects.map((object) => [object.id, object]));
  mapState.switchesById = new Map(data.switches.map((entry) => [entry.id, entry]));
  mapState.sublayers = sublayersOf(data.objects);
  applySublayer();
  chooseLoaded();
}

function hideSliceOfOtherMap(stage: string): void {
  if (stage !== mapState.slicedStage) {
    mapState.slicedStage = stage;
    if (slice.isShown) {
      setSliceShown(false);
    }
  }
}

/** The same map may open again, for example after a change of a setting. What the user moved stays where it was put. */
function putMovesBack(objects: readonly SceneObject[]): void {
  for (const object of objects) {
    Object.assign(object, movedPlacements.get(object.id));
  }
}

/** Draws what needs no file, and gives the rest. */
function drawObjects(objects: readonly SceneObject[]): ObjectsToDraw {
  const toDraw: ObjectsToDraw = { pieces: [], models: [], markers: [] };
  for (const object of objects) {
    modeOfObject.set(object, editModeOf(object));
    if (isLoaded(object)) {
      drawObject(object, toDraw);
    }
  }
  return toDraw;
}

function drawObject(object: SceneObject, { pieces, models, markers }: ObjectsToDraw): void {
  if (object.rail != null) {
    addRail(object, object.rail);
  }
  if (object.shot != null) {
    addGameShot(object, object.shot);
  }
  const shape = simpleShapeOf(object);
  if (object.recycleTarget != null) {
    addRecyclePair(object, object.recycleTarget);
  } else if (object.pieceGeometry !== null) {
    pieces.push(object);
  } else if (object.piecePrimitive !== null) {
    addPrimitive(object, object.piecePrimitive);
  } else if (shape !== null) {
    addShape(object, editModeOf(object), shape);
  } else if (object.modelName !== null) {
    models.push(object);
  } else {
    markers.push(object);
  }
}

/** The camera sees what the mod adds. Without a mod, it sees the whole map. */
function frameMap(objects: readonly SceneObject[]): void {
  const added = objects.filter((object) => object.addedByPatch);
  const framed = (added.length > 0 ? added : objects).filter(isLoaded);
  frameOn((framed.length > 0 ? framed : objects).map((object) => object.position));
}

function summaryOf(objects: readonly SceneObject[], pieceCount: number): string {
  const addedCount = objects.filter((object) => object.addedByPatch).length;
  const ready = text.ready(objects.filter(isLoaded).length, pieceCount);
  return addedCount > 0 ? `${ready} · ${text.added(addedCount)}` : ready;
}
