/**
 * Reads the 3D models that the user imported.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, filledTextUpTo, listOf, orNull, textLike, textUpTo } from "../../../../core/formats/jsonReaders.ts";
import { type ImportedModel, type ImportedModelElement, MODEL_ELEMENTS_MAX, MODEL_NAME_MAX } from "../importedModel.ts";
import { decodeTriangles } from "../modelTriangles.ts";
import { ID_MAX, readMaterial } from "./commonReaders.ts";
import { readCellSize } from "./readPlacement.ts";

export function readImportedModels(value: JsonValue | undefined, where: string): ImportedModel[] {
  const models = listOf(readModel)(value, where);
  if (new Set(models.map(({ id }) => id)).size < models.length) {
    throw new Error(`${where} has two models with the same id.`);
  }
  return models;
}

function readModel(value: JsonValue | undefined, where: string): ImportedModel {
  const { read } = fieldsOf(value, where);
  const elements = read("elements", listOf(readElement, MODEL_ELEMENTS_MAX));
  if (elements.length === 0) {
    throw new Error(`${where}.elements must have one element or more.`);
  }
  return { id: read("id", textLike(/^m\d{1,6}$/, '"m" and a number')), name: read("name", readModelName), cellSize: read("cellSize", readCellSize), elements };
}

function readModelName(value: JsonValue | undefined, where: string): string {
  const name = filledTextUpTo(MODEL_NAME_MAX)(value, where);
  if (name.trim() === "") {
    throw new Error(`${where} must not be empty.`);
  }
  return name;
}

function readElement(value: JsonValue | undefined, where: string): ImportedModelElement {
  const { read, readIfGiven } = fieldsOf(value, where);
  return {
    name: read("name", textUpTo(MODEL_NAME_MAX)),
    material: read("material", readMaterial),
    palette: readIfGiven("palette", orNull(textUpTo(ID_MAX))) ?? null,
    triangles: read("triangles", readTriangles),
  };
}

function readTriangles(value: JsonValue | undefined, where: string): string {
  const triangles = textUpTo(Infinity)(value, where);
  // This stops with an error when the text is not a list of triangles.
  decodeTriangles(triangles);
  return triangles;
}
