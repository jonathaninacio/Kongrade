/**
 * Draws the objects of a map that have a 3D model.
 */

import * as THREE from "three";
import { isDistantView } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { ObjectModelData } from "../../viewer/gameModels/modelTypes.ts";
import type { ModelPartLook } from "../scene/drawingFacts.ts";
import { modeOfObject } from "../scene/drawnElements.ts";
import { modelPartGeometry, shareGeometry } from "../scene/geometries.ts";
import { isModded, updateVeil, veilOfInstances } from "../scene/modColors.ts";
import { dressModel, groundMaterialOf, modelMeshes, modelOfObject, partLookOf } from "../scene/modelLooks.ts";
import { modeGroups } from "../scene/scene3d.ts";
import { addLoadWork, finishLoadWork } from "../window/loadingBar.ts";
import { mapState } from "./mapState.ts";
import { buildMarkers } from "./markers.ts";
import { addInstances, placeAllInstances } from "./modelInstances.ts";

interface ModelPart {
  readonly geometry: THREE.BufferGeometry;
  readonly look: ModelPartLook;
}

/**
 * Reads the models one by one, and draws the objects of each one as soon as it is read.
 *
 * `loadNumber` is the number of the map that is opening. When another map opens, this one stops.
 */
export async function buildModels(objects: readonly SceneObject[], stage: string, loadNumber: number): Promise<void> {
  const models = [...Map.groupBy(objects, modelNameOf).values()];
  addLoadWork(loadNumber, models.length);
  const withoutModel: SceneObject[] = [];
  for (const sameModel of models) {
    const [sample] = sameModel;
    if (sample === undefined || loadNumber !== mapState.loadNumber) {
      return;
    }
    const model = await modelOfObject(sample, stage).finally(() => finishLoadWork(loadNumber));
    if (loadNumber !== mapState.loadNumber) {
      return;
    }
    if (model.parts.length === 0) {
      withoutModel.push(...sameModel);
    } else {
      drawModel(model, sameModel);
    }
  }
  updateVeil();
  if (withoutModel.length > 0) {
    buildMarkers(withoutModel);
  }
}

/** The people made of voxels have the same skeleton, and not the same body. So the name of the person counts too. */
function modelNameOf(object: SceneObject): string {
  return object.voxelNpc === true ? `voxel NPC ${object.unitName}` : (object.modelName ?? "");
}

function drawModel(model: ObjectModelData, objects: readonly SceneObject[]): void {
  const parts = model.parts.map((part) => ({ geometry: shareGeometry(modelPartGeometry(part)), look: partLookOf(part) }));
  for (const sameLook of Map.groupBy(objects, (object) => lookKeyOf(object, parts)).values()) {
    parts.forEach((part) => drawPart(part, sameLook));
    placeAllInstances(sameLook);
  }
}

/** The objects with the same key look the same, so one mesh can draw them all. */
function lookKeyOf(object: SceneObject, parts: readonly ModelPart[]): string {
  const groundMaterials = parts.map(({ look }) => groundMaterialOf(look, object));
  return [modeOfObject.get(object), isModded(object), object.addedByPatch, isDistantView(object), ...groundMaterials].join("|");
}

function drawPart({ geometry, look }: ModelPart, objects: readonly SceneObject[]): void {
  const [first] = objects;
  if (first === undefined) {
    return;
  }
  const mode = modeOfObject.get(first) ?? "scene";
  const mesh = new THREE.InstancedMesh(geometry, undefined, objects.length);
  dressModel(mesh, { look, object: first });
  const veil = veilOfInstances(mesh, mode, first);
  addInstances(mesh, veil, objects);
  modelMeshes.push(mesh);
  modeGroups[mode].add(mesh, veil);
}
