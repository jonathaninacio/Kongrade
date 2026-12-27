/**
 * The model that is being made on the Import page, before it goes into the mod.
 *
 * Each STL file is one element of the model, in one material. The files keep their own units and their own axes here:
 * `placedTriangles` turns them into metres.
 */

import * as THREE from "three";
import { openEdgeCount } from "../../../core/voxel/models/openEdges.ts";
import { type ImportedModel, type ImportedModelElement, MODEL_CELL_SIZE_ADVISED } from "../../viewer/document/importedModel.ts";
import { decodeTriangles, encodeTriangles } from "../../viewer/document/modelTriangles.ts";

/** An element being made, with its file's triangles as they were read. */
export interface DraftElement {
  readonly name: string;
  readonly material: string;
  readonly palette: string | null;
  readonly raw: Float32Array;
  readonly openEdges: number;
}

export interface Draft {
  /** The model of the mod that it changes (null: a new model). */
  readonly id: string | null;
  readonly name: string;
  readonly cellSize: number;
  readonly scale: number;
  readonly up: "y" | "z";
  readonly elements: readonly DraftElement[];
}

export const DEFAULT_MATERIAL = "Rock_Type_00";
export const EMPTY_DRAFT: Draft = { id: null, name: "", cellSize: MODEL_CELL_SIZE_ADVISED, scale: 1, up: "y", elements: [] };

/** The longest name of a model or of one of its elements. */
export const MODEL_NAME_MAX = 60;

/** A model of the mod, opened again. Its triangles are already in metres, turned and centred. */
export function draftOfModel(model: ImportedModel): Draft {
  return {
    id: model.id,
    name: model.name,
    cellSize: model.cellSize,
    scale: 1,
    up: "y",
    elements: model.elements.map((element) => {
      const raw = decodeTriangles(element.triangles);
      return { name: element.name, material: element.material, palette: element.palette, raw, openEdges: openEdgeCount(raw) };
    }),
  };
}

/** The elements as the mod keeps them: in metres, centred. */
export function keptElements(draft: Draft): ImportedModelElement[] {
  const placed = placedTriangles(draft);
  return draft.elements.map((element, index) => ({
    name: element.name.slice(0, MODEL_NAME_MAX),
    material: element.material,
    palette: element.palette,
    triangles: encodeTriangles(placed[index] ?? new Float32Array()),
  }));
}

/**
 * The materials of a model can be changed in Create's Properties while its draft is open here. The draft then takes the
 * materials that changed between `before` and `now`, and keeps everything else.
 */
export function withChangedMaterials(draft: Draft, before: ImportedModel, now: ImportedModel): Draft {
  return {
    ...draft,
    elements: draft.elements.map((element, index) => {
      const old = before.elements[index];
      const next = now.elements[index];
      const changed = old !== undefined && next !== undefined && (old.material !== next.material || old.palette !== next.palette);
      return changed ? { ...element, material: next.material, palette: next.palette } : element;
    }),
  };
}

/**
 * The elements in metres, ready to become voxels. They are turned so that the chosen axis is up, then scaled. Then they
 * are moved so that the bottom centre of the whole model is at the origin: Create puts that point at the copy's place.
 */
export function placedTriangles(draft: Pick<Draft, "scale" | "up" | "elements">): Float32Array[] {
  const turned = draft.elements.map(({ raw }) => turnedTriangles(raw, draft.scale, draft.up));
  const box = boxOf(turned);
  if (box.isEmpty()) {
    return turned;
  }
  const shift = [(box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2];
  for (const triangles of turned) {
    for (let index = 0; index < triangles.length; index++) {
      triangles[index] = (triangles[index] ?? 0) - (shift[index % 3] ?? 0);
    }
  }
  return turned;
}

function turnedTriangles(raw: Float32Array, scale: number, up: "y" | "z"): Float32Array {
  const out = new Float32Array(raw.length);
  for (let index = 0; index < raw.length; index += 3) {
    const x = raw[index] ?? 0;
    const y = raw[index + 1] ?? 0;
    const z = raw[index + 2] ?? 0;
    // When Z is up in the file, its Z becomes the height and its Y comes toward the viewer.
    out[index] = x * scale;
    out[index + 1] = (up === "z" ? z : y) * scale;
    out[index + 2] = (up === "z" ? -y : z) * scale;
  }
  return out;
}

function boxOf(elements: readonly Float32Array[]): THREE.Box3 {
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const triangles of elements) {
    for (let index = 0; index < triangles.length; index += 3) {
      box.expandByPoint(point.fromArray(triangles, index));
    }
  }
  return box;
}

/** The size of the whole model, in metres (null: it has no triangle yet). */
export function placedSize(draft: Draft): THREE.Vector3 | null {
  const box = boxOf(placedTriangles(draft));
  return box.isEmpty() ? null : box.getSize(new THREE.Vector3());
}
