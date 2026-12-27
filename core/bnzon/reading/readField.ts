/**
 * Reads the fields of a patch, one kind of value per function: a text, a number, a place, a list, a value of the game.
 *
 * Each function checks the field and returns it with its type, or stops with an error that says where the problem is.
 * In these errors, "where" is the place in the patch: "operations[3].moveTo".
 */

import type { BymlValue } from "../../formats/byml/bymlTypes.ts";
import { isJsonList, isJsonObject, type JsonObject, type JsonValue } from "../../formats/json.ts";
import { unsafeCharacter } from "../../formats/unsafeCharacters.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { FieldChange, FieldPath, ScenarioSelection } from "../bnzonTypes.ts";
import { SUBLAYER_MAP } from "../patchTypes.ts";
import { decodeTaggedValue } from "../taggedValue.ts";
import { DATA_TEXT_MAX, DEPTH_MAX, KEY_LENGTH_MAX, NUMBER_MAX, TEXT_LENGTH_MAX } from "./patchLimits.ts";

/** The name of a map is the name of a file. With letters, digits and "_" only, it cannot lead to another folder. */
const STAGE_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
/**
 * A path to a file of the game or of the package: names separated by "/". It cannot start with "/", and no name can be
 * "." or "..". So a patch can never lead outside its folder.
 */
const SAFE_PATH_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/;
/** The patcher writes these files itself, so a patch cannot change them as data files. */
const FILES_THE_PATCHER_OWNS = [/^StageData\//, /^SystemData\/PreLoadList\//, /^System\/Resource\/ResourceSizeTable\./];

/**
 * Checks every text of the file, before anything else is read. No text can be too long, or have a character that could
 * harm (core/formats/unsafeCharacters.ts). No value can be too deep inside the others.
 */
export function checkTexts(value: JsonValue | undefined, where: string, depth = 0): void {
  if (typeof value === "string") {
    checkText(value, where);
    return;
  }
  if (typeof value !== "object" || value === null) {
    return;
  }
  if (depth > DEPTH_MAX) {
    throw new Error(`${where} is more than ${DEPTH_MAX} levels deep.`);
  }
  if (isJsonList(value)) {
    value.forEach((item, index) => checkTexts(item, `${where}[${index}]`, depth + 1));
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    checkFieldName(key, where);
    checkTexts(item, `${where}.${key}`, depth + 1);
  }
}

function checkText(text: string, where: string): void {
  if (text.length > TEXT_LENGTH_MAX) {
    throw new Error(`${where} has ${text.length} characters; ${TEXT_LENGTH_MAX} at most.`);
  }
  const unsafe = unsafeCharacter(text);
  if (unsafe !== null) {
    throw new Error(`${where} holds a character that no text of a mod may have (${unsafe}).`);
  }
}

function checkFieldName(name: string, where: string): void {
  if (name.length > KEY_LENGTH_MAX || name === "__proto__" || unsafeCharacter(name) !== null) {
    throw new Error(`${where} has a field whose name is too long or holds a character that no name may have.`);
  }
  // Only our own tools write raw bytes (core/bnzon/taggedValue.ts). Nothing here could check what they hold.
  if (name === "$raw" || name === "$binary") {
    throw new Error(`${where} gives raw bytes ("${name}"): a mod can only give texts and numbers.`);
  }
}

/** A value that goes in the data of the game. Its texts are short, as those of the game are. */
function readGameValue(json: JsonValue, where: string): BymlValue {
  const value = decodeTaggedValue(json, where);
  if (hasLongText(value)) {
    throw new Error(`${where} holds a text of more than ${DATA_TEXT_MAX} characters.`);
  }
  return value;
}

function hasLongText(value: BymlValue): boolean {
  if (typeof value === "string") {
    return value.length > DATA_TEXT_MAX;
  }
  if (value.kind === "array") {
    return value.items.some(hasLongText);
  }
  return value.kind === "hash" && [...value.entries].some(([key, item]) => key.length > DATA_TEXT_MAX || hasLongText(item));
}

export function requireText(object: JsonObject, key: string, where: string): string {
  const value = object[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${where}.${key} must be a non-empty text.`);
  }
  return value;
}

export function requireStageName(object: JsonObject, key: string, where: string): string {
  const name = requireText(object, key, where);
  if (!STAGE_NAME_PATTERN.test(name)) {
    throw new Error(`${where}.${key} must be a stage name such as "RaceLevelStage" (letters, digits and "_").`);
  }
  return name;
}

/** What an operation needs to know of its patch. */
export interface PatchContext {
  /** True for the patch of a sublayer. Its operations name no map, because Kongrade Patcher chooses it. */
  readonly isSublayer: boolean;
  /** The scenarios of an operation that names none. */
  readonly defaultScenarios: ScenarioSelection;
}

/** The map that an operation changes. `key` is the name of the field that gives it. */
export function readChangedMap(object: JsonObject, key: "map" | "toMap", where: string, { isSublayer }: PatchContext): string {
  if (!isSublayer) {
    return requireStageName(object, key, where);
  }
  if (object[key] !== undefined) {
    throw new Error(`${where}.${key}: an operation of a sublayer patch names no map (the patcher places the sublayer).`);
  }
  return SUBLAYER_MAP;
}

export function requireSafePath(object: JsonObject, key: string, where: string): string {
  const path = requireText(object, key, where);
  if (!SAFE_PATH_PATTERN.test(path) || path.split("/").some((part) => /^\.+$/.test(part))) {
    throw new Error(`${where}.${key} "${path}" is not a safe path (letters, digits, "_", "-", "." and "/", no "..").`);
  }
  return path;
}

export function readDataFile(object: JsonObject, where: string): { file: string; member: string | null } {
  const file = requireSafePath(object, "file", where);
  if (FILES_THE_PATCHER_OWNS.some((pattern) => pattern.test(file))) {
    throw new Error(
      `${where}.file "${file}" is written by the patcher itself (maps, preload lists, size table): use the map ` +
        "operations instead.",
    );
  }
  return { file, member: object["member"] === undefined ? null : requireSafePath(object, "member", where) };
}

/** Reads the changes of an object, written { "<path of the field>": <value>, … }. */
export function readChanges(object: JsonObject, key: string, where: string): FieldChange[] {
  const json = object[key] ?? {};
  if (!isJsonObject(json)) {
    throw new Error(`${where}.${key} must be an object whose keys are field paths.`);
  }
  return Object.keys(json).map((path) => ({
    field: parseFieldPath(path, `${where}.${key}`),
    value: requireValue(json, path, `${where}.${key}`),
  }));
}

export function readTextList(object: JsonObject, key: string, where: string): string[] {
  const value = object[key] ?? [];
  if (!isJsonList(value) || !value.every((item) => typeof item === "string" && item !== "")) {
    throw new Error(`${where}.${key} must be a list of texts.`);
  }
  return value.filter((item) => typeof item === "string");
}

export function requireValue(object: JsonObject, key: string, where: string): BymlValue {
  const value = object[key];
  if (value === undefined) {
    throw new Error(`${where}.${key} is missing.`);
  }
  return readGameValue(value, `${where}.${key}`);
}

/**
 * Reads the path of a field, such as "Translate.Y" or "Links.SwitchAreaOn.0.Id". A part made only of digits is a place
 * in a list.
 */
export function parseFieldPath(text: string, where: string): FieldPath {
  const parts = text.split(".");
  if (text === "" || parts.some((part) => part === "")) {
    throw new Error(`${where}: "${text}" is not a field path such as "Translate.Y".`);
  }
  return parts.map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

/** Fields that are paths, such as the ones to take out of a copy. */
export function readFieldPaths(object: JsonObject, key: string, where: string): FieldPath[] {
  return readTextList(object, key, where).map((path) => parseFieldPath(path, `${where}.${key}`));
}

export function isScenarioNumber(value: JsonValue | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

/** The scenarios that an operation changes. */
export function readScenarios(object: JsonObject, where: string, { defaultScenarios }: PatchContext): ScenarioSelection {
  const value = object["scenarios"];
  if (value === undefined) {
    return defaultScenarios;
  }
  if (value === "all") {
    return "all";
  }
  if (!isJsonList(value) || value.length === 0 || !value.every(isScenarioNumber)) {
    throw new Error(`${where}.scenarios must be "all" or a list of scenario numbers from 1, for example [3].`);
  }
  if (new Set(value).size !== value.length) {
    throw new Error(`${where}.scenarios lists the same scenario twice.`);
  }
  return [...value].sort((first, second) => first - second);
}

export function requireNumber(object: JsonObject, key: string, where: string): number {
  const value = object[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${where}.${key} must be a number.`);
  }
  if (Math.abs(value) > NUMBER_MAX) {
    throw new Error(`${where}.${key} must be from ${-NUMBER_MAX} to ${NUMBER_MAX}.`);
  }
  return value;
}

export function requirePositive(object: JsonObject, key: string, where: string): number {
  const value = requireNumber(object, key, where);
  if (value <= 0) {
    throw new Error(`${where}.${key} must be more than 0.`);
  }
  return value;
}

/** An angle in degrees. Absent: 0. */
export function readDegrees(object: JsonObject, key: string, where: string): number {
  return object[key] === undefined ? 0 : requireNumber(object, key, where);
}

/** A place, a size or a turn: { "X": 1, "Y": 2, "Z": 3 }. */
export function readVector(value: JsonValue | undefined, where: string): Vector3 {
  if (!isJsonObject(value)) {
    throw new Error(`${where} must be an object { "X": ..., "Y": ..., "Z": ... }.`);
  }
  return [requireNumber(value, "X", where), requireNumber(value, "Y", where), requireNumber(value, "Z", where)];
}

export function requireVector(object: JsonObject, key: string, where: string): Vector3 {
  return readVector(object[key], `${where}.${key}`);
}

/** A size or a scale: each of its three numbers is more than 0. */
export function requirePositiveVector(object: JsonObject, key: string, where: string): Vector3 {
  const vector = requireVector(object, key, where);
  if (vector.some((side) => side <= 0)) {
    throw new Error(`${where}.${key} must be more than 0 on each axis.`);
  }
  return vector;
}

export function readOptionalBoolean(object: JsonObject, key: string, where: string): boolean {
  const value = object[key] ?? false;
  if (typeof value !== "boolean") {
    throw new Error(`${where}.${key} must be true or false.`);
  }
  return value;
}

export function readOptionalText(object: JsonObject, key: string, where: string): string | null {
  const value = object[key] ?? null;
  if (value !== null && typeof value !== "string") {
    throw new Error(`${where}.${key} must be a text when it is given.`);
  }
  return value;
}

/** Reads a field only when the file gives it. Otherwise the result is `undefined`. */
export function ifGiven<Value>(object: JsonObject, key: string, read: (value: JsonValue) => Value): Value | undefined {
  const value = object[key];
  return value === undefined ? undefined : read(value);
}
