/**
 * Reads and writes the file of the user's 3D models. The main program keeps it in the user's own folder, beside the
 * catalogue.
 */

import { isJsonList, isJsonObject, type JsonValue } from "../../../../core/formats/json.ts";
import type { JsonReader } from "../../../../core/formats/jsonReaders.ts";
import { readCatalogueId, readDraft, readModel } from "../../document/read/readImportedModels.ts";
import { type MyModels, NO_MODELS } from "./myModels.ts";

const MODELS_VERSION = 1;
export const MODELS_FILE_NAME = "my-models.json";

/** What the file holds. */
export interface MyModelsFile extends MyModels {
  readonly version: typeof MODELS_VERSION;
}

export function myModelsFile({ models, drafts }: MyModels): MyModelsFile {
  return { version: MODELS_VERSION, models, drafts };
}

/** `unread` counts the models that cannot be read. A file that is not a file of models counts as one. */
export interface ReadMyModels {
  readonly mine: MyModels;
  readonly unread: number;
}

export function readMyModels(value: JsonValue | undefined): ReadMyModels {
  if (!isJsonObject(value) || value["version"] !== MODELS_VERSION) {
    return { mine: NO_MODELS, unread: 1 };
  }
  const models = readEach(value["models"], readModel);
  const drafts = readEach(value["drafts"], readDraft);
  return { mine: { models: models.read, drafts: drafts.read }, unread: models.unread + drafts.unread };
}

type ModelReader<Model> = (value: JsonValue | undefined, where: string, readId: JsonReader<string>) => Model;

/** Reads the models one by one, so that a wrong one does not take the others away. */
function readEach<Model extends { readonly id: string }>(listed: JsonValue | undefined, readOne: ModelReader<Model>): { readonly read: Model[]; readonly unread: number } {
  if (!isJsonList(listed)) {
    return { read: [], unread: 1 };
  }
  const read = new Map<string, Model>();
  let unread = 0;
  for (const json of listed) {
    try {
      const model = readOne(json, "A model", readCatalogueId);
      read.set(model.id, read.get(model.id) ?? model);
    } catch {
      unread += 1;
    }
  }
  return { read: [...read.values()], unread };
}
