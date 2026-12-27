/**
 * What a picture shows of an element: its drawings, as they are in the 3D view.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { placedDrawings, toolGroups } from "../map/mapDrawings.ts";
import { instanceSlots } from "../map/modelInstances.ts";
import { modelFactsOf, pieceFactsOf } from "../scene/drawingFacts.ts";
import { markerObjects, modeOfObject, pickTargets } from "../scene/drawnElements.ts";
import { isVeilMaterial } from "../scene/modColors.ts";
import { texturedModelMaterial } from "../scene/modelLooks.ts";
import { texturedMaterialOf } from "../scene/pieceLooks.ts";
import { texturedMaterial, whenDressed } from "../scene/texturedMaterials.ts";
import type { PicturePart } from "./turnaroundPicture.ts";

/** A part of a picture, and the drawing that it comes from. */
interface DrawnPart {
  readonly part: PicturePart;
  readonly mesh: THREE.Mesh | null;
}

/** The drawings of an element of the map, in the colours that the view shows now. */
export function picturePartsOf(object: SceneObject): PicturePart[] {
  return drawnPartsOf(object).map(({ part }) => part);
}

/** The same drawings with the textures of the game, even while the view shows plain colours. */
export async function texturedPartsOf(object: SceneObject): Promise<PicturePart[]> {
  return await Promise.all(drawnPartsOf(object).map(async ({ part, mesh }) => (mesh === null ? part : { ...part, material: await texturedLookOf(mesh) })));
}

/**
 * The material of a drawing with the textures of the game, once they are read. A box has no texture: it stays as it is.
 */
export async function texturedLookOf(mesh: THREE.Mesh): Promise<THREE.Material | THREE.Material[]> {
  const model = modelFactsOf(mesh);
  if (model !== undefined) {
    return await texturedModelMaterial(model, modeOfObject.get(model.object) ?? "scene");
  }
  const piece = pieceFactsOf(mesh);
  if (piece === undefined) {
    return mesh.material;
  }
  const material = texturedMaterialOf(piece);
  await whenDressed(material);
  return material;
}

/** A material of the ground, once its texture is read. */
export async function readyMaterial(gameMaterial: string): Promise<THREE.Material> {
  await whenDressed(texturedMaterial(gameMaterial, false));
  // Glass takes another material when it is read, so the material is asked again.
  return texturedMaterial(gameMaterial, false);
}

function drawnPartsOf(object: SceneObject): readonly DrawnPart[] {
  const drawing = placedDrawings.get(object) ?? toolGroups.get(object);
  const drawings = drawing === undefined ? [...pickTargets].filter(([, shown]) => shown === object).map(([target]) => target) : nodesOf(drawing);
  return [...drawings.flatMap(partsOfNode), ...modelPartsOf(object), ...markerPartsOf(object)];
}

function nodesOf(drawing: THREE.Object3D): readonly THREE.Object3D[] {
  const nodes: THREE.Object3D[] = [];
  drawing.updateMatrixWorld(true);
  drawing.traverse((node) => nodes.push(node));
  return nodes;
}

/** What the picture takes of one drawing: nothing when it is hidden, or when it is only the colour of a mod. */
function partsOfNode(node: THREE.Object3D): readonly DrawnPart[] {
  const isPart = (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) && !(node instanceof THREE.InstancedMesh);
  if (!isPart || !isSeen(node.material)) {
    return [];
  }
  node.updateMatrixWorld(true);
  const isMesh = node instanceof THREE.Mesh;
  return [{ part: { geometry: node.geometry, material: node.material, matrix: node.matrixWorld.clone(), lines: !isMesh }, mesh: isMesh ? node : null }];
}

export function isSeen(material: THREE.Material | THREE.Material[]): boolean {
  return [material].flat().some(({ visible, colorWrite }) => visible && colorWrite) && ![material].flat().some(isVeilMaterial);
}

/** The model of an object, taken from the mesh that draws all the objects that look the same. */
function modelPartsOf(object: SceneObject): readonly DrawnPart[] {
  return (instanceSlots.get(object) ?? []).map(({ mesh, index }) => ({ part: instancePart(mesh, index), mesh }));
}

function markerPartsOf(object: SceneObject): readonly DrawnPart[] {
  return [...markerObjects]
    .filter(([, objects]) => objects.includes(object))
    .map(([markers, objects]) => ({ part: instancePart(markers, objects.indexOf(object)), mesh: null }));
}

function instancePart(mesh: THREE.InstancedMesh, index: number): PicturePart {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  mesh.updateMatrixWorld(true);
  return { geometry: mesh.geometry, material: mesh.material, matrix: matrix.premultiply(mesh.matrixWorld), lines: false };
}
