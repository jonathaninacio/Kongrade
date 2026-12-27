/**
 * Reads the assets that the catalogue keeps, and those that a session keeps.
 *
 * An asset without the fields it cannot do without is left out. The other fields can be missing, because an older
 * version of the editor did not write them. They then get an empty value.
 */

import { isJsonList, isJsonObject, type JsonObject, type JsonValue } from "../../../core/formats/json.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isOneOf } from "../../../core/lists.ts";
import type { CapturedResources } from "../gameMap/captureResourceTypes.ts";
import { LINK_TARGET_KINDS, type SceneLink } from "../gameMap/mapTypes.ts";
import type { CapturedElement, CatalogueAsset, LinkedTarget } from "./capturedAsset.ts";

/** An asset as a mod keeps it: without a picture and without a category. Null when it is not an asset. */
export function readModAsset(json: JsonValue | undefined): CatalogueAsset | null {
  if (!isJsonObject(json)) {
    return null;
  }
  const { key, stage, scenario, capturedAt, dependencies, switches, missingTargets, objects, leftOutLinks } = json;
  const element = readElement(json["element"]);
  if (typeof key !== "string" || typeof stage !== "string" || typeof scenario !== "number" || typeof capturedAt !== "string" || element === null) {
    return null;
  }
  if (!isJsonList(dependencies) || !isJsonList(switches) || !isJsonList(missingTargets)) {
    return null;
  }
  return {
    key,
    stage,
    scenario,
    element,
    parts: readEach(json["parts"], readElement),
    withDependencies: json["withDependencies"] !== false,
    dependencies: readEach(dependencies, readElement),
    linkedTargets: readEach(json["linkedTargets"], readLinkedTarget),
    switches: readTexts(switches),
    missingTargets: readTexts(missingTargets),
    picture: null,
    resources: readResources(json["resources"]),
    objects: isJsonObject(objects) ? objects : null,
    capturedAt,
    category: null,
    ...(isJsonList(leftOutLinks) ? { leftOutLinks: readTexts(leftOutLinks) } : {}),
  };
}

function readElement(json: JsonValue | undefined): CapturedElement | null {
  if (!isJsonObject(json)) {
    return null;
  }
  const { id, unitName, label, modelName, fields } = json;
  if (typeof id !== "string" || typeof unitName !== "string" || typeof label !== "string") {
    return null;
  }
  return {
    id,
    list: textIn(json, "list"),
    className: textIn(json, "className"),
    unitName,
    label,
    position: vectorIn(json, "position", 0),
    rotation: vectorIn(json, "rotation", 0),
    scale: vectorIn(json, "scale", 1),
    modelName: typeof modelName === "string" ? modelName : null,
    links: readEach(json["links"], readLink),
    fields: isJsonObject(fields) ? fields : {},
  };
}

function readLink(json: JsonValue): SceneLink | null {
  if (!isJsonObject(json)) {
    return null;
  }
  const { targetKind } = json;
  return {
    name: textIn(json, "name"),
    targetId: textIn(json, "targetId"),
    linkType: textIn(json, "linkType"),
    targetKind: isOneOf(LINK_TARGET_KINDS, targetKind) ? targetKind : "other",
    targetLabel: textIn(json, "targetLabel"),
    targetUnit: textIn(json, "targetUnit"),
    targetClass: textIn(json, "targetClass"),
    targetLinks: readEach(json["targetLinks"], readLink),
  };
}

function readLinkedTarget(json: JsonValue): LinkedTarget | null {
  if (!isJsonObject(json)) {
    return null;
  }
  return {
    id: textIn(json, "id"),
    unitName: textIn(json, "unitName"),
    className: textIn(json, "className"),
    label: textIn(json, "label"),
    link: textIn(json, "link"),
  };
}

function readResources(json: JsonValue | undefined): CapturedResources | null {
  if (!isJsonObject(json)) {
    return null;
  }
  return {
    cameraTickets: readEach(json["cameraTickets"], (one) =>
      (isJsonObject(one) ? { objectId: textIn(one, "objectId"), count: numberOr(one["count"], 0) } : null)),
    preloadPaths: readTexts(json["preloadPaths"]),
    texts: readEach(json["texts"], (one) => (isJsonObject(one) ? { file: textIn(one, "file"), label: textIn(one, "label") } : null)),
    bananaRows: readEach(json["bananaRows"], (one) => (isJsonObject(one) ? { member: textIn(one, "member"), objectId: textIn(one, "objectId") } : null)),
  };
}

// ---------- One value ----------

/** The items of a list that can be read. An item is left out when `read` gives null. */
export function readEach<Item>(json: JsonValue | undefined, read: (item: JsonValue) => Item | null): Item[] {
  return isJsonList(json) ? json.map(read).filter((item) => item !== null) : [];
}

export function readTexts(json: JsonValue | undefined): string[] {
  return readEach(json, (item) => (typeof item === "string" ? item : null));
}

/** The field, or an empty text when the field is missing. */
function textIn(json: JsonObject, name: string): string {
  const value = json[name];
  return typeof value === "string" ? value : "";
}

/** `missing` takes the place of each of the three numbers that is not there. */
function vectorIn(json: JsonObject, name: string, missing: number): Vector3 {
  const value = json[name];
  const [x, y, z] = isJsonList(value) ? value : [];
  return [numberOr(x, missing), numberOr(y, missing), numberOr(z, missing)];
}

function numberOr(value: JsonValue | undefined, missing: number): number {
  return typeof value === "number" ? value : missing;
}
