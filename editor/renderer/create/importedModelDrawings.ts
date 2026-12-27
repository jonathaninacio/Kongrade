/**
 * The drawing of an imported model, made of voxels as the game will show it.
 */

import * as THREE from "three";
import { buildMeshPiece } from "../../../core/voxel/models/buildMeshPiece.ts";
import { type ImportedModel, modelOfPlacement } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { decodeTriangles } from "../../viewer/document/modelTriangles.ts";
import { buildShapedPieceMesh } from "../../viewer/gameModels/shapedPieceMesh.ts";
import { materialOfSlot } from "../../viewer/materials/paletteSlots.ts";
import { pieceParts } from "../scene/geometries.ts";
import { pieceMaterial } from "../scene/modColors.ts";
import { dressPiece } from "../scene/pieceLooks.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { modPiecePalette } from "./modPalettes.ts";
import { modState } from "./modState.ts";
import { withMaterials } from "./withMaterials.ts";

/** Each model is made of voxels once. Null when it is too large for that. */
const drawings = new WeakMap<ImportedModel, THREE.Object3D | null>();

/** Null when the model is gone from the mod, or when it cannot be drawn. */
export function importedModelDrawing(placement: ModPlacement): THREE.Object3D | null {
  const model = modState.modDocument === null ? null : modelOfPlacement(modState.modDocument, placement);
  const drawing = model === null ? null : drawingOf(model);
  if (model === null || drawing === null) {
    return null;
  }
  const palette = paletteOfModel(placement, model);
  return withMaterials(drawing, palette, (slot, palettes) => ({
    slot,
    gameMaterial: palettes === null || palette === null ? null : materialOfSlot(palettes, palette, slot),
  }));
}

/** The palette that gives its materials to the element. The game reads all the materials of a piece in one palette. */
function paletteOfModel(placement: ModPlacement, model: ImportedModel): string | null {
  return placement.palette ?? model.elements.find(({ palette }) => palette !== null)?.palette ?? modPiecePalette();
}

function drawingOf(model: ImportedModel): THREE.Object3D | null {
  const known = drawings.get(model);
  if (known !== undefined) {
    return known;
  }
  let made: THREE.Object3D | null = null;
  try {
    made = drawModel(model);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
  drawings.set(model, made);
  return made;
}

function drawModel({ name, elements, cellSize }: ImportedModel): THREE.Object3D {
  const triangles = elements.map((element) => ({ triangles: decodeTriangles(element.triangles), material: element.material }));
  const piece = buildShapedPieceMesh(name, buildMeshPiece(triangles, cellSize));
  const drawing = new THREE.Group();
  for (const { name: slot, geometry } of pieceParts(piece, true)) {
    const mesh = new THREE.Mesh(geometry);
    dressPiece(mesh, { slot, isAdded: false, mode: "scene", colorMaterial: pieceMaterial(slot, false), gameMaterial: null });
    drawing.add(mesh);
  }
  return drawing;
}
