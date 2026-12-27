/**
 * Reads the 3D models that the user imported: those of a mod, and those of the catalogue (`readMyModels.ts`).
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, filledTextUpTo, type JsonFields, type JsonReader, listOf, numberIn, orNull, readThreeNumbers, textLike, textUpTo, wholeNumberIn } from "../../../../core/formats/jsonReaders.ts";
import type { ModelDraft } from "../../catalogue/models/myModels.ts";
import { type FileFrame, type ImportedModel, type ImportedModelElement, MODEL_ELEMENTS_MAX, MODEL_NAME_MAX } from "../importedModel.ts";
import { FULL_TURN } from "../modelShape.ts";
import { decodeTriangles } from "../modelTriangles.ts";
import { ID_MAX, readMaterial } from "./commonReaders.ts";
import { readCellSize } from "./readPlacement.ts";

/** The lowest and the highest number of metres that one unit of a file can be. */
const SCALE_RANGE = [1e-9, 1e9] as const;

const IN_MOD = textLike(/^m\d{1,6}$/, '"m" and a number');
/** The id of a model in the user's catalogue. No two users have the same one, because they can share their mods. */
export const readCatalogueId = textLike(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, "the id of a model of the catalogue");

/** The models of a mod. */
export function readImportedModels(value: JsonValue | undefined, where: string): ImportedModel[] {
  const models = listOf(readModelOfMod)(value, where);
  if (new Set(models.map(({ id }) => id)).size < models.length) {
    throw new Error(`${where} has two models with the same id.`);
  }
  return models;
}

function readModelOfMod(value: JsonValue | undefined, where: string): ImportedModel {
  const catalogueId = fieldsOf(value, where).readIfGiven("catalogueId", readCatalogueId);
  return { ...readModel(value, where, IN_MOD), ...(catalogueId === undefined ? {} : { catalogueId }) };
}

/** A model that is voxels. */
export function readModel(value: JsonValue | undefined, where: string, readId: JsonReader<string>): ImportedModel {
  const fields = fieldsOf(value, where);
  const frame = fields.readIfGiven("frame", readFrame);
  return { ...readCommonParts(fields, where, readId), ...(frame === undefined ? {} : { frame }) };
}

/** A model that is not voxels yet. */
export function readDraft(value: JsonValue | undefined, where: string, readId: JsonReader<string>): ModelDraft {
  const fields = fieldsOf(value, where);
  return { ...readCommonParts(fields, where, readId), ...readPlacing(fields) };
}

/** What a model and a draft both have. */
function readCommonParts({ read }: JsonFields, where: string, readId: JsonReader<string>): Pick<ImportedModel, "id" | "name" | "cellSize" | "elements"> {
  const elements = read("elements", listOf(readElement, MODEL_ELEMENTS_MAX));
  if (elements.length === 0) {
    throw new Error(`${where}.elements must have one element or more.`);
  }
  return { id: read("id", readId), name: read("name", readModelName), cellSize: read("cellSize", readCellSize), elements };
}

function readFrame(value: JsonValue | undefined, where: string): FileFrame {
  const fields = fieldsOf(value, where);
  return { ...readPlacing(fields), shift: fields.read("shift", readThreeNumbers) };
}

function readPlacing({ read }: JsonFields): Pick<FileFrame, "turns" | "scale"> {
  return { turns: read("turns", wholeNumberIn([0, FULL_TURN - 1])), scale: read("scale", numberIn(SCALE_RANGE)) };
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
