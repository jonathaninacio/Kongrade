/**
 * Reads the names of the 3D models of a patch: the STL files of the package's "assets/" folder.
 */

import type { JsonValue } from "../../formats/json.ts";
import { requireJsonList, requireJsonObject } from "../../formats/readJson.ts";
import type { ModelFile } from "../voxelPieceTypes.ts";
import { MODELS_MAX } from "./patchLimits.ts";
import { requireSafePath } from "./readField.ts";
import { requireMaterialSlot } from "./readMaterial.ts";

export function checkModelFile(file: string, where: string): void {
  requireSafePath({ file }, "file", where);
  if (!file.toLowerCase().endsWith(".stl")) {
    throw new Error(`${where}: "${file}" must be an STL file (".stl").`);
  }
}

export function readModelFiles(value: JsonValue | undefined, where: string): ModelFile[] {
  const shape = `a list of 1 to ${MODELS_MAX} models { "file", "material" }`;
  const list = requireJsonList(value, where, shape);
  if (list.length === 0 || list.length > MODELS_MAX) {
    throw new Error(`${where} must be ${shape}.`);
  }
  return list.map((item, index) => {
    const at = `${where}[${index}]`;
    const model = requireJsonObject(item, at, 'an object { "file", "material" }');
    const file = requireSafePath(model, "file", at);
    checkModelFile(file, `${at}.file`);
    return { file, material: requireMaterialSlot(model, "material", at) };
  });
}
