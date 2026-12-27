/**
 * Reads the operations that copy an object or a switch of the game.
 */

import { isJsonList, type JsonObject, type JsonValue } from "../../formats/json.ts";
import { requireJsonObject } from "../../formats/readJson.ts";
import type { CopyObjectOperation, CopySwitchOperation, FieldPath } from "../bnzonTypes.ts";
import { readFixedCamera } from "./readCamera.ts";
import {
  ifGiven,
  isScenarioNumber,
  parseFieldPath,
  type PatchContext,
  readChangedMap,
  readChanges,
  readFieldPaths,
  readOptionalBoolean,
  readScenarios,
  readTextList,
  readVector,
  requireNumber,
  requireStageName,
  requireText,
} from "./readField.ts";
import { readPalette } from "./readMaterial.ts";
import { readGameName } from "./readShownName.ts";

export function readCopyObject(json: JsonObject, where: string, context: PatchContext): CopyObjectOperation {
  const fromList = requireText(json, "fromList", where);
  return {
    operation: "copyObject",
    fromMap: requireStageName(json, "fromMap", where),
    fromScenario: ifGiven(json, "fromScenario", (value) => readFromScenario(value, where)) ?? null,
    fromList,
    objectId: requireText(json, "objectId", where),
    toMap: readChangedMap(json, "toMap", where, context),
    scenarios: readScenarios(json, where, context),
    toList: json["toList"] === undefined ? fromList : requireText(json, "toList", where),
    idSeed: requireText(json, "idSeed", where),
    remove: readFieldPaths(json, "remove", where),
    linkIdSeeds: readLinkIdSeeds(json, where),
    moveTo: ifGiven(json, "moveTo", (value) => readVector(value, `${where}.moveTo`)) ?? null,
    set: readChanges(json, "set", where),
    palette: readPalette(json, where),
    saveData: readOptionalBoolean(json, "saveData", where),
    ...readMovedParts(json, where),
    ...readCopiedCameras(json, where),
    checkpointName: ifGiven(json, "checkpointName", (value) =>
      readGameName(requireJsonObject(value, `${where}.checkpointName`, 'an object { "name", "names" }'), `${where}.checkpointName`),
    ),
    takes: ifGiven(json, "takes", () => readTextList(json, "takes", where)),
  };
}

export function readCopySwitch(json: JsonObject, where: string, context: PatchContext): CopySwitchOperation {
  const saveData = readOptionalBoolean(json, "saveData", where);
  const saveKept = readOptionalBoolean(json, "saveKept", where);
  if (saveKept && !saveData) {
    throw new Error(`${where}: "saveKept" keeps the switch's own save case: it needs "saveData": true.`);
  }
  return {
    operation: "copySwitch",
    map: readChangedMap(json, "map", where, context),
    fromMap: requireStageName(json, "fromMap", where),
    fromList: requireText(json, "fromList", where),
    objectId: requireText(json, "objectId", where),
    link: parseFieldPath(requireText(json, "link", where), `${where}.link`),
    idSeed: requireText(json, "idSeed", where),
    saveData,
    saveKept,
    savedAsBananaCollected: ifGiven(json, "savedAs", (value) => readSavedAs(value, where, saveData)) ?? null,
    set: readChanges(json, "set", where),
  };
}

/** The seeds of the objects held in the links of a copy, by link path. */
export function readLinkIdSeeds(object: JsonObject, where: string): Map<string, string> {
  const seeds = ifGiven(object, "linkIdSeeds", (value) =>
    readByLink(value, `${where}.linkIdSeeds`, "<seed>", (seed, at) => {
      if (typeof seed !== "string" || seed === "") {
        throw new Error(`${at} must be a text: the seed of the linked object.`);
      }
      return seed;
    }),
  );
  return seeds ?? new Map<string, string>();
}

function readFromScenario(value: JsonValue, where: string): number {
  if (!isScenarioNumber(value)) {
    throw new Error(`${where}.fromScenario must be a scenario number from 1.`);
  }
  return value;
}

/** "savedAs": { "bananaCollected": "<idSeed of a banana>" }. */
function readSavedAs(value: JsonValue, where: string, saveData: boolean): string {
  if (saveData) {
    throw new Error(`${where}: "savedAs" and "saveData" cannot be used together.`);
  }
  const shape = '{ "bananaCollected": "<idSeed of a banana of this patch>" }';
  const savedAs = requireJsonObject(value, `${where}.savedAs`, shape);
  if (Object.keys(savedAs).length !== 1) {
    throw new Error(`${where}.savedAs must be ${shape}.`);
  }
  return requireText(savedAs, "bananaCollected", `${where}.savedAs`);
}

/**
 * The turn of a copy, and the places of the objects held in its links. They only mean something for a copy that moves.
 */
function readMovedParts(json: JsonObject, where: string): Pick<CopyObjectOperation, "turnY" | "linkedOffsets" | "railPoints"> {
  const givenField = ["turnY", "linkedOffsets", "railPoints"].find((key) => json[key] !== undefined);
  if (givenField !== undefined && json["moveTo"] === undefined) {
    throw new Error(`${where}.${givenField} needs "moveTo": it is measured from the new place of the copy.`);
  }
  return {
    turnY: ifGiven(json, "turnY", () => requireNumber(json, "turnY", where)),
    linkedOffsets: ifGiven(json, "linkedOffsets", (value) =>
      readByLink(value, `${where}.linkedOffsets`, '{ "X": ..., "Y": ..., "Z": ... }', (offset, at) => readVector(offset, at)),
    ),
    railPoints: ifGiven(json, "railPoints", (value) =>
      readByLink(value, `${where}.railPoints`, '[{ "X": ..., "Y": ..., "Z": ... }, ...]', (points, at) => {
        if (!isJsonList(points) || points.length < 2) {
          throw new Error(`${at} must be a list of at least two points.`);
        }
        return points.map((point, index) => readVector(point, `${at}[${index}]`));
      }),
    ),
  };
}

/** The changes to the cameras of a copy. An empty link path is the camera of the copy itself. */
function readCopiedCameras(json: JsonObject, where: string): Pick<CopyObjectOperation, "cameraSet" | "cameraFrom" | "camera"> {
  return {
    cameraSet: ifGiven(json, "cameraSet", (value) => readCameraSet(value, `${where}.cameraSet`)),
    cameraFrom: ifGiven(json, "cameraFrom", (value) =>
      readByCamera(value, `${where}.cameraFrom`, '{ "map", "objectId" }', (camera, at) => {
        const from = requireJsonObject(camera, at, 'an object { "map", "objectId" }');
        return { map: requireText(from, "map", at), objectId: requireText(from, "objectId", at) };
      }),
    ),
    camera: ifGiven(json, "camera", (value) => readFixedCamera(value, `${where}.camera`)),
  };
}

/** Changes to the settings of cameras, by link path. */
export function readCameraSet(value: JsonValue, where: string): NonNullable<CopyObjectOperation["cameraSet"]> {
  return readByCamera(value, where, '{ "<field>": value }', (_changes, _where, path, byCamera) => readChanges(byCamera, path, where));
}

type ReadEntry<Value> = (value: JsonValue | undefined, where: string, path: string, object: JsonObject) => Value;

/** An object whose keys are link paths, such as "Links.RecycleTarget.0". `shape` describes its values in an error. */
function readByLink<Value>(json: JsonValue, where: string, shape: string, read: ReadEntry<Value>): Map<string, Value> {
  const object = requireJsonObject(json, where, `an object { "<link path>": ${shape} }`);
  return new Map(
    Object.entries(object).map(([path, value]) => {
      if (!isLinkPath(parseFieldPath(path, where))) {
        throw new Error(`${where}: "${path}" must be a link path such as "Links.RecycleTarget.0".`);
      }
      return [path, read(value, `${where}["${path}"]`, path, object)];
    }),
  );
}

/** The same, where a key can also be empty: it is then the camera of the copy itself. */
function readByCamera<Value>(json: JsonValue, where: string, shape: string, read: ReadEntry<Value>): Map<string, Value> {
  const { "": own, ...linked } = requireJsonObject(json, where, `an object { "<link path, or empty for the copy>": ${shape} }`);
  const byLink = readByLink(linked, where, shape, read);
  return own === undefined ? byLink : new Map([["", read(own, `${where}[""]`, "", { "": own })], ...byLink]);
}

/**
 * True for a path such as "Links.<name>.0". An object held in the links of another one has a longer path of the same
 * kind.
 */
function isLinkPath(path: FieldPath): boolean {
  const isPartOfLink = (part: string | number, index: number): boolean =>
    index % 3 === 0 ? part === "Links" : typeof part === (index % 3 === 1 ? "string" : "number");
  return path.length > 0 && path.length % 3 === 0 && path.every(isPartOfLink);
}
