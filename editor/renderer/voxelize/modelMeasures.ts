/**
 * What the page measures of a model: its parts in metres, its size, its voxels and its holes.
 *
 * A large model has hundreds of thousands of triangles. The page draws itself again after each change, so what did not
 * change is not measured again.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isSameList } from "../../../core/lists.ts";
import { meshSampleCount } from "../../../core/voxel/models/buildMeshPiece.ts";
import { openEdgeCount } from "../../../core/voxel/models/openEdges.ts";
import { GRID_SAMPLES_MAX } from "../../../core/voxel/voxelGrid.ts";
import { METRES, type ModelDraft } from "../../viewer/catalogue/models/myModels.ts";
import { type ImportedModelElement, MODEL_ELEMENTS_MAX } from "../../viewer/document/importedModel.ts";
import { placedParts, sizeOfParts } from "../../viewer/document/modelShape.ts";
import { decodeTriangles } from "../../viewer/document/modelTriangles.ts";

export interface MeasuredParts {
  /** The triangles of each part, in metres. */
  readonly parts: readonly Float32Array[];
  readonly size: Vector3;
}

type Measured = Pick<ModelDraft, "elements" | "turns" | "scale">;

/** The last parts measured, and what they were made from. The page shows one model at a time. */
let last: (MeasuredParts & Omit<Measured, "elements"> & { readonly files: readonly string[] }) | null = null;
/** Whether the surface of each part has holes, by its triangles. */
const holes = new Map<string, boolean>();

/** The parts of a model, turned and at their size. The ones of voxels are in metres already. */
export function measuredParts({ elements, turns = METRES.turns, scale = METRES.scale }: Pick<Measured, "elements"> & Partial<Measured>): MeasuredParts {
  const files = elements.map(({ triangles }) => triangles);
  if (last === null || last.turns !== turns || last.scale !== scale || !isSameList(last.files, files)) {
    const { parts } = placedParts(files.map(decodeTriangles), { turns, scale });
    last = { files, turns, scale, parts, size: sizeOfParts(parts) };
  }
  return last;
}

export function hasTooManyVoxels({ parts }: MeasuredParts, cellSize: number): boolean {
  return meshSampleCount(parts.map((triangles) => ({ triangles, material: "" })), cellSize) > GRID_SAMPLES_MAX;
}

/** The game cannot tell the inside of a part whose surface has holes. */
export function hasHoles({ triangles }: ImportedModelElement): boolean {
  const known = holes.get(triangles);
  if (known !== undefined) {
    return known;
  }
  if (holes.size >= MODEL_ELEMENTS_MAX) {
    holes.clear();
  }
  const found = openEdgeCount(decodeTriangles(triangles)) > 0;
  holes.set(triangles, found);
  return found;
}
