/**
 * The pieces of ground and the models that Create draws for the elements of a mod.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { ObjectModelData } from "../../viewer/gameModels/modelTypes.ts";
import { mapState } from "../map/mapState.ts";
import { pieceFactsOf, type PieceSource } from "../scene/drawingFacts.ts";
import { modelPartGeometry, shareGeometry } from "../scene/geometries.ts";
import { dressModel, partLookOf, refreshModel } from "../scene/modelLooks.ts";
import { changeOutputs, dressPieceOfMod, refreshPiece, showChangeOutput } from "../scene/pieceLooks.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { showCreatorScene } from "../window/actions.ts";

const pieces = new Set<THREE.Mesh>();
const models = new Set<THREE.Mesh>();

export function modPiece(geometry: THREE.BufferGeometry, slot: string, source: PieceSource): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry);
  dressPieceOfMod(mesh, source, slot);
  pieces.add(mesh);
  return mesh;
}

export function forgetModPiece(mesh: THREE.Mesh): void {
  pieces.delete(mesh);
}

/** The parts of a model. Several elements may use the model, so its geometries are never freed. */
export function modModel(model: ObjectModelData, object: SceneObject): readonly THREE.Mesh[] {
  return model.parts.map((part) => {
    const mesh = new THREE.Mesh(shareGeometry(modelPartGeometry(part)));
    dressModel(mesh, { look: partLookOf(part), object });
    models.add(mesh);
    return mesh;
  });
}

/** Shows the textures of the game or the plain colours, as "Render" says. */
export function refreshModDrawings(): void {
  pieces.forEach(refreshPiece);
  models.forEach(refreshModel);
  // The elements in the view are copies of these drawings.
  showCreatorScene();
}

/** Shows an element with another of its changes of material. The map in View shows the same change. */
export function showCreateChangeOutput(object: SceneObject, index: number): void {
  const inMap = mapState.objectsById.get(object.id);
  if (inMap !== undefined) {
    showChangeOutput(inMap, index);
  }
  changeOutputs.set(object.id, index);
  for (const mesh of pieces) {
    const facts = pieceFactsOf(mesh);
    if (facts?.source?.object.id === object.id) {
      dressPieceOfMod(mesh, facts.source, facts.slot);
    }
  }
  showCreatorScene();
  requestRender();
}
