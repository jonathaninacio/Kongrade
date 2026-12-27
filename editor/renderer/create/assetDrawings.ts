/**
 * The drawing of each card of the catalogue, made from the files of the game. Every element placed from the card is a
 * copy of this drawing.
 */

import * as THREE from "three";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import { editModeOf } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { simpleShapeOf } from "../../viewer/gameMap/simpleShape.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { keepPieceFacts, primitivePart } from "../map/pieceDrawings.ts";
import { setVolume } from "../scene/drawingFacts.ts";
import { drawingGroup } from "../scene/drawingGroup.ts";
import { keepPieceBox } from "../scene/drawnElements.ts";
import { pieceParts } from "../scene/geometries.ts";
import { modelOfObject } from "../scene/modelLooks.ts";
import { volumeColor, volumeParts } from "../scene/unitShapes.ts";
import { api } from "../window/viewerApi.ts";
import { assetShapesOf, capturedAsObject } from "./modElements.ts";
import { assetPaletteKeysOf } from "./modPalettes.ts";
import { modModel, modPiece } from "./modPieces.ts";

/** The drawings by the key of their card. Null while a drawing is loading, and when it cannot be made. */
export const assetDrawings = new Map<string, THREE.Object3D | null>();
/** The materials of the map where each card was captured. */
export const assetPresetsOf = new Map<string, VoxelMaterialPresets>();

/** Null when nothing shows the element, nor the elements that go with it. */
export async function buildAssetDrawing(asset: CatalogueAsset): Promise<THREE.Object3D | null> {
  const members = [asset.element, ...asset.parts];
  const requests = members.map(({ list, className, unitName, fields }) => ({ list, className, unitName, fields }));
  const { shapes, materialPresets, paletteKeys } = await api.assetShapes(asset.stage, asset.scenario, requests);
  assetShapesOf.set(asset.key, shapes);
  assetPresetsOf.set(asset.key, materialPresets);
  assetPaletteKeysOf.set(asset.key, paletteKeys);
  const drawing = new THREE.Group();
  const fromElement = placeOf(asset.element).invert();
  for (const [index, member] of members.entries()) {
    const shape = shapes[index];
    const object = shape === undefined ? null : capturedAsObject(member, shape);
    const parts = object === null ? [] : await partsOf(object, asset.stage, materialPresets);
    if (object !== null && parts.length > 0) {
      const node = drawingGroup(parts);
      placeCopy(node, object);
      // The user places the element itself. The others keep their place around it.
      node.applyMatrix4(fromElement);
      drawing.add(node);
    }
  }
  return drawing.children.length === 0 ? null : drawing;
}

function placeOf(element: CatalogueAsset["element"]): THREE.Matrix4 {
  const node = new THREE.Object3D();
  placeCopy(node, capturedAsObject(element, { pieceGeometry: null, piecePrimitive: null, modelName: null }));
  node.updateMatrix();
  return node.matrix;
}

async function partsOf(object: SceneObject, stage: string, presets: VoxelMaterialPresets): Promise<readonly THREE.Object3D[]> {
  if (object.pieceGeometry !== null) {
    const mesh = await api.pieceMesh(object.pieceGeometry);
    keepPieceFacts(object.pieceGeometry, mesh);
    keepPieceBox(object.pieceGeometry, mesh);
    return pieceParts(mesh, true).map(({ name, geometry }) => modPiece(geometry, name, { object, presets }));
  }
  if (object.piecePrimitive !== null) {
    const { name, geometry } = primitivePart(object.piecePrimitive);
    return [modPiece(geometry, name, { object, presets })];
  }
  const volume = volumeFor(object);
  if (volume !== null) {
    return [volume];
  }
  return object.modelName === null ? [] : modModel(await modelOfObject(object, stage), object);
}

/** An area, or a tool that changes the ground. It shows in its own mode only. */
function volumeFor(object: SceneObject): THREE.Object3D | null {
  const shape = simpleShapeOf(object);
  if (shape === null) {
    return null;
  }
  const mode = editModeOf(object);
  const { fill, edges } = volumeParts(shape, volumeColor(object, mode), mode, true);
  const volume = new THREE.Group().add(fill, edges);
  setVolume(volume, { object, mode });
  return volume;
}
