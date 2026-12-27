/**
 * Reads the file of the catalogue.
 */

import { isJsonObject, type JsonValue } from "../../../core/formats/json.ts";
import { isOneOf } from "../../../core/lists.ts";
import { type AssetCatalogue, CATALOGUE_VERSION, categoryName, EMPTY_CATALOGUE } from "./assetCatalogue.ts";
import type { AssetPicture, CatalogueAsset } from "./capturedAsset.ts";
import { readEach, readModAsset, readTexts } from "./readAsset.ts";

/** The catalogue is empty when the file is not a catalogue. */
export function readCatalogue(value: JsonValue | undefined): AssetCatalogue {
  if (!isJsonObject(value) || value["version"] !== CATALOGUE_VERSION) {
    return EMPTY_CATALOGUE;
  }
  const categories = [...new Set(readTexts(value["categories"]).flatMap((name) => categoryName(name) ?? []))];
  const assets = readEach(value["assets"], (json) => readPicturedAsset(json, categories));
  return { version: CATALOGUE_VERSION, categories, assets };
}

/**
 * An asset with its picture and its category. An asset with a wrong picture is left out, because the window shows the
 * picture.
 */
function readPicturedAsset(json: JsonValue, categories: readonly string[]): CatalogueAsset | null {
  const asset = readModAsset(json);
  if (asset === null || !isJsonObject(json)) {
    return null;
  }
  const picture = readPicture(json["picture"]);
  if (picture === null && json["picture"] !== null) {
    return null;
  }
  const category = json["category"];
  return { ...asset, picture, category: isOneOf(categories, category) ? category : null };
}

function readPicture(json: JsonValue | undefined): AssetPicture | null {
  if (!isJsonObject(json)) {
    return null;
  }
  const { image, frames } = json;
  return typeof image === "string" && image.startsWith("data:image/") && typeof frames === "number" ? { image, frames } : null;
}
