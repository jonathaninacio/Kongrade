/**
 * Reads the text of a .bnzon file, checks everything in it, and returns a typed patch.
 *
 * A patch can come from anyone, so nothing is trusted: every field is checked, and an error message says where the
 * problem is ("operations[3].field") and what is expected. After this point, the code only works with typed data.
 */

import { isBymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import {
  BNZON_FORMAT_NAME,
  BNZON_FORMAT_VERSION,
  type BnzonOperation,
  type BnzonPatch,
  type FieldChange,
  type GameNameTexts,
  type NpcLine,
  type MoreBalloon,
  type MoreBalloonKey,
  type ObjectModel,
  type RemixCredit,
  type FieldPath,
  type ScenarioSelection,
  type PatchFloorBox,
  type PatchEnvEffect,
  type PatchEnvironment,
  type EnvironmentSettings,
  type EnvironmentSettingValue,
  type PatchFloorBoxes,
  type PatchTunnel,
  type VoxelPieceSource,
  SUBLAYER_MAP,
} from "./bnzonTypes.ts";
import { BALLOON_LINE_LENGTH, CONVERSATION_LINE_LENGTH, CONVERSATION_PAGE_LINES, CONVERSATION_PAGES_MAX } from "./balloonLength.ts";
import { GAME_TEXT_LANGUAGES, MORE_BALLOON_KEYS, SILHOUETTE_ANIMATIONS, SILHOUETTE_EYES, SILHOUETTE_FOLLOWS, isTurnedSource, type IntroRail, type NpcScene, type NpcSilhouette, type PatchSolid, type SceneCamera } from "./bnzonTypes.ts";
import { RAINFALL_AREA_MODELS, type RainfallAreaModel, type RainfallPaint } from "../voxel/rainfallPaint.ts";
import { ANY_MATERIAL } from "../voxel/rainfallAreas.ts";
import type { Shape } from "../voxel/shapes.ts";
import { ROUNDED_FORMS, SOLID_EFFECTS, SOLID_FORMS, readSolidRelief, SOLID_ROUNDING_LIMITS, SOLID_SIDES_LIMITS, type Solid } from "../voxel/solids.ts";
import type { Vector3 } from "../voxel/voxelGrid.ts";
import { decodeTaggedValue, type TaggedJson } from "./taggedValue.ts";
import { textCodeProblem, withoutTextCodes } from "../formats/textCodes.ts";
import { unsafeCharacter, unsafeNameCharacter } from "../formats/unsafeCharacters.ts";

type JsonObject = { readonly [key: string]: TaggedJson };

/**
 * The limits of a patch, far above what any mod needs (the largest made so far, 2026-12-22: 5 132 operations, texts of 832
 * characters, 10 levels): a small file never makes the apps work without end or fill the memory.
 */
const OPERATIONS_MAX = 100_000;
const TEXT_LENGTH_MAX = 20_000;
/** The longest text put in the game's data (the longest of all the game's maps: 73 characters). */
const DATA_TEXT_MAX = 512;
const KEY_LENGTH_MAX = 1000;
const DEPTH_MAX = 64;
/** The longest line or conversation of a character, its codes with it. */
const GAME_TEXT_MAX = 20_000;
/** The farthest place, the largest size, the longest time (in metres, degrees, steps…). */
const NUMBER_MAX = 1_000_000;
/** The most drops the rains of a piece let fall (the largest rain made so far: 60 900), and their smallest interval in metres. */
const RAIN_DROPS_MAX = 20_000_000;
const RAIN_INTERVAL_MIN = 0.1;
const RAINS_MAX = 1000;

/** Piece names become file names: letters, digits and "_" only, starting with a letter. */
const PIECE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
/** A material slot of a material preset: a nature name, "_Type_" and two digits, for example "Rock_Type_00". */
const MATERIAL_SLOT_PATTERN = /^[A-Za-z]+_Type_\d{2}$/;
/** A material name of a scene's precomputed terrain (its MaterialTable), such as "BaseRock026". */
const TERRAIN_MATERIAL_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

/** Stage names are file names in "StageData/": letters, digits and "_" only, so they cannot point elsewhere. */
const STAGE_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
/**
 * Game paths, archive member names and asset paths: parts made of letters, digits, "_", "-" and ".", separated by "/".
 * No part may be "." or "..", and nothing starts with "/": a path in a patch can never point outside its place.
 */
const SAFE_PATH_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/;
/** Files that the patcher writes itself: a patch cannot change them as data files. */
const FILES_THE_PATCHER_OWNS = [/^StageData\//, /^SystemData\/PreLoadList\//, /^System\/Resource\/ResourceSizeTable\./];
const KNOWN_OPERATIONS =
  "setField, addObject, copyObject, removeObject, addVoxelPiece, setDataValue, appendDataEntry, addPreloadEntries, " +
  "addBanana, addTalkingNpc, copySwitch, bakeVoxelShapes, addReturnCannon, useEnvironmentProfile, useEnvEffect, addVoxelNpcShape";
/** A name of an environment file or of one of its profiles ("RaceLevel", "forestlevel_f03"). */
const ENVIRONMENT_NAME_PATTERN = /^[A-Za-z0-9_]+$/;

/** An ambient effect's name, as the game's files name it ("EnvEffectIceLevelBlizzard"). */
function requireEnvEffectName(object: Readonly<Record<string, unknown>>, key: string, where: string): string {
  const value = object[key];
  if (typeof value !== "string" || !/^EnvEffect[A-Za-z0-9_]{1,64}$/.test(value)) {
    throw new Error(`${where}.${key} must be "none" or an ambient effect of the game, such as "EnvEffectIceLevelBlizzard".`);
  }
  return value;
}

/** A voxel NPC's body shape, as the game's shape holders name it ("VoxelBodyDodgeBoy"). */
function requireVoxelNpcShape(object: Readonly<Record<string, unknown>>, key: string, where: string): string {
  const value = object[key];
  if (typeof value !== "string" || !/^VoxelBody[A-Za-z0-9_]{1,64}$/.test(value)) {
    throw new Error(`${where}.${key} must be a body shape of the game's voxel NPCs, such as "VoxelBodyDodgeBoy".`);
  }
  return value;
}

/** A mood's "levelGrading": absent, or true (the level's own colour grading). */
function readLevelGrading(object: Readonly<Record<string, unknown>>, where: string): { levelGrading?: true } {
  const value = object["levelGrading"];
  if (value === undefined) {
    return {};
  }
  if (value !== true) {
    throw new Error(`${where}.levelGrading must be true, or absent (the borrowed profile's colour grading).`);
  }
  return { levelGrading: true };
}

/** A mood's "noGlow": absent, or true (the glow taken away). */
function readNoGlow(object: Readonly<Record<string, unknown>>, where: string): { noGlow?: true } {
  const value = object["noGlow"];
  if (value === undefined) {
    return {};
  }
  if (value !== true) {
    throw new Error(`${where}.noGlow must be true, or absent (the glow kept).`);
  }
  return { noGlow: true };
}

/** The kinds of an environment profile's files that a mood borrows: at least one, each once. */
function readEnvironmentKinds(object: JsonObject, where: string): string[] {
  const kinds = readTextList(object, "kinds", where);
  if (kinds.length === 0 || new Set(kinds).size !== kinds.length || kinds.some((kind) => !/^b[a-z]+$/.test(kind))) {
    throw new Error(`${where}.kinds must list file kinds of an environment profile, each once (such as "baglccr", "bprojgfxbase").`);
  }
  return kinds;
}

/** Settings changed in a mood's files: { "<kind>": { "<hash, 8 hex digits>": number, true/false or 2 to 4 numbers } }. */
function readEnvironmentSettings(object: JsonObject, where: string): EnvironmentSettings {
  const value = object["settings"];
  const shape = `${where}.settings must be { "<kind>": { "<setting's hash, 8 hex digits>": a number, true or false, or 2 to 4 numbers } }.`;
  if (!isJsonObject(value) || Object.keys(value).length === 0) {
    throw new Error(shape);
  }
  const settings: Record<string, Record<string, EnvironmentSettingValue>> = {};
  for (const [kind, values] of Object.entries(value)) {
    if (!/^b[a-z]+$/.test(kind) || !isJsonObject(values) || Object.keys(values).length === 0) {
      throw new Error(shape);
    }
    const read: Record<string, EnvironmentSettingValue> = {};
    for (const [hash, setting] of Object.entries(values)) {
      const ok =
        /^[0-9a-f]{8}$/.test(hash) &&
        ((typeof setting === "number" && Number.isFinite(setting)) ||
          typeof setting === "boolean" ||
          (Array.isArray(setting) && setting.length >= 2 && setting.length <= 4 && setting.every((number) => typeof number === "number" && Number.isFinite(number))));
      if (!ok) {
        throw new Error(shape);
      }
      read[hash] = setting as EnvironmentSettingValue;
    }
    settings[kind] = read;
  }
  return settings;
}

function requireEnvironmentName(object: JsonObject, key: string, where: string): string {
  const name = requireText(object, key, where);
  if (!ENVIRONMENT_NAME_PATTERN.test(name)) {
    throw new Error(`${where}.${key} must use only letters, digits and "_".`);
  }
  return name;
}
/**
 * A balloon: 1 or 2 lines, each at most its language's BALLOON_LINE_LENGTH characters (38 when the language is not
 * said), the [[…]] tokens not counted (the game's balloons never go beyond, and never chain).
 */
function fitsBalloonLines(text: string, language: (typeof GAME_TEXT_LANGUAGES)[number] | null): boolean {
  const most = language === null ? 38 : BALLOON_LINE_LENGTH[language];
  const lines = text.split("\n");
  return (
    lines.length <= 2 &&
    lines.every((line) => {
      const shown = [...withoutTextCodes(line)].length;
      return line.length > 0 && shown <= most && !/[\u0000-\u001f\u007f]/.test(line);
    })
  );
}
/**
 * A conversation: 1 to CONVERSATION_PAGES_MAX pages separated by an empty line ("\n\n"); a page has 1 to
 * CONVERSATION_PAGE_LINES lines, each at most its language's CONVERSATION_LINE_LENGTH characters (44 when the language
 * is not said), the [[…]] tokens not counted: as the game's conversation pages.
 */
function fitsConversation(text: string, language: (typeof GAME_TEXT_LANGUAGES)[number] | null): boolean {
  const most = language === null ? 44 : CONVERSATION_LINE_LENGTH[language];
  const pages = text.split("\n\n");
  return (
    pages.length <= CONVERSATION_PAGES_MAX &&
    pages.every((page) => {
      const lines = page.split("\n");
      return (
        lines.length <= CONVERSATION_PAGE_LINES &&
        lines.every((line) => line.length > 0 && [...withoutTextCodes(line)].length <= most && !/[\u0000-\u001f\u007f]/.test(line))
      );
    })
  );
}
/** A palette: a material preset of the game, by its name ("MeltLevel00", "2DStage00"). */
const PALETTE_NAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/;
/**
 * A banana's or a checkpoint's name is shown in game: printable text, no control characters. Its codes ("[[…]]") count:
 * the game's own Japanese names have up to 166 characters with them (read 2026-12-22).
 */
const GAME_NAME_PATTERN = /^[^\u0000-\u001f\u007f]{1,256}$/;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Every text, name of a field and level of the file, before anything else is read of it: no unsafe character anywhere
 * (core/formats/unsafeCharacters.ts), no text or nesting beyond the limits.
 */
function checkTexts(value: unknown, where: string, depth = 0): void {
  if (typeof value === "string") {
    if (value.length > TEXT_LENGTH_MAX) {
      throw new Error(`${where} has ${value.length} characters; ${TEXT_LENGTH_MAX} at most.`);
    }
    const unsafe = unsafeCharacter(value);
    if (unsafe !== null) {
      throw new Error(`${where} holds a character that no text of a mod may have (${unsafe}).`);
    }
    return;
  }
  if (typeof value !== "object" || value === null) {
    return;
  }
  if (depth > DEPTH_MAX) {
    throw new Error(`${where} is more than ${DEPTH_MAX} levels deep.`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => checkTexts(item, `${where}[${index}]`, depth + 1));
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (key.length > KEY_LENGTH_MAX || key === "__proto__" || unsafeCharacter(key) !== null) {
      throw new Error(`${where} has a field whose name is too long or holds a character that no name may have.`);
    }
    // Raw bytes (taggedValue.ts, for the tools): they would bring the game numbers and data that nothing here checks.
    if (key === "$raw" || key === "$binary") {
      throw new Error(`${where} gives raw bytes ("${key}"): a mod can only give texts and numbers.`);
    }
    checkTexts(item, `${where}.${key}`, depth + 1);
  }
}

/** A value a mod puts in the game's data: its texts are short, as the game's are. */
function readGameValue(json: TaggedJson, where: string): BymlValue {
  const check = (value: BymlValue): void => {
    const long = (text: string): boolean => text.length > DATA_TEXT_MAX;
    if (typeof value === "string" ? long(value) : value.kind === "hash" && [...value.entries.keys()].some(long)) {
      throw new Error(`${where} holds a text of more than ${DATA_TEXT_MAX} characters.`);
    }
    if (typeof value !== "string" && (value.kind === "hash" || value.kind === "array")) {
      (value.kind === "hash" ? [...value.entries.values()] : value.items).forEach(check);
    }
  };
  const value = decodeTaggedValue(json, where);
  check(value);
  return value;
}

/** A name the apps show on one line (a mod's, its author's…): at most `longest` characters, none that hides or deceives. */
function checkShownName(name: string, where: string, longest: number): string {
  if (name.length > longest) {
    throw new Error(`${where} has ${name.length} characters; ${longest} at most.`);
  }
  const unsafe = unsafeNameCharacter(name);
  if (unsafe !== null) {
    throw new Error(`${where} holds a character that does not show or breaks the line (${unsafe}).`);
  }
  return name;
}

function requireText(object: JsonObject, key: string, where: string): string {
  const value = object[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${where}.${key} must be a non-empty text.`);
  }
  return value;
}

function requireStageName(object: JsonObject, key: string, where: string): string {
  const name = requireText(object, key, where);
  if (!STAGE_NAME_PATTERN.test(name)) {
    throw new Error(`${where}.${key} must be a stage name such as "RaceLevelStage" (letters, digits and "_").`);
  }
  return name;
}

/**
 * The map an operation changes (its `key`: "map" or "toMap"). In a sublayer patch (`sublayer` true) it names none, the
 * patcher places the floor: `SUBLAYER_MAP` stands for it, and naming a map there is refused.
 */
function targetMap(object: JsonObject, key: string, where: string, sublayer: boolean): string {
  if (!sublayer) {
    return requireStageName(object, key, where);
  }
  if (object[key] !== undefined) {
    throw new Error(`${where}.${key}: an operation of a sublayer patch names no map (the patcher places the sublayer).`);
  }
  return SUBLAYER_MAP;
}

/** A tunnel a patch declares: { "position": {X, Y, Z}, "direction": degrees, "radius": more than 0 }. */
function readPatchTunnel(value: unknown, where: string): PatchTunnel {
  if (!isJsonObject(value)) {
    throw new Error(`${where} must be an object { "position": {X, Y, Z}, "direction": degrees, "radius": number }.`);
  }
  const direction = requireNumber(value, "direction", where);
  const radius = requireNumber(value, "radius", where);
  if (!(radius > 0)) {
    throw new Error(`${where}.radius must be more than 0.`);
  }
  return { position: requireVector(value, "position", where), direction, radius };
}

/** A sublayer's floor box: { "position": {X, Y, Z}, "scale": {X, Y, Z} }, its scale above 0. */
function readFloorBox(value: unknown, where: string): PatchFloorBox {
  if (!isJsonObject(value)) {
    throw new Error(`${where} must be an object { "position": {X, Y, Z}, "scale": {X, Y, Z} }.`);
  }
  const scale = requireVector(value, "scale", where);
  if (scale.some((side) => !(side > 0))) {
    throw new Error(`${where}.scale must be more than 0 on each axis.`);
  }
  return { position: requireVector(value, "position", where), scale };
}

/** A sublayer's floor boxes: the first three together, or none (null); its wall and its death zone with them, each if given. */
function readFloorBoxes(json: JsonObject): PatchFloorBoxes | null {
  const keys = ["mapBorder", "floorArea", "landing"] as const;
  const given = keys.filter((key) => json[key] !== undefined);
  const limits = (["worldWall", "deathZone"] as const).filter((key) => json[key] !== undefined);
  if (given.length === 0 && limits.length === 0) {
    return null;
  }
  if (given.length < keys.length) {
    throw new Error(`A sublayer patch gives its floor boxes together: "mapBorder", "floorArea" and "landing" (it gives ${[...given, ...limits].join(", ")}).`);
  }
  return {
    mapBorder: readFloorBox(json["mapBorder"], "patch.mapBorder"),
    floorArea: readFloorBox(json["floorArea"], "patch.floorArea"),
    landing: readFloorBox(json["landing"], "patch.landing"),
    ...Object.fromEntries(limits.map((key) => [key, readFloorBox(json[key], `patch.${key}`)])),
  };
}

/** How many remixes deep a credit may go (a remix of a remix of…): more is refused, a file stays small to read. */
const REMIX_DEPTH_MAX = 64;

/** A remix credit (absent or null: none). */
function readRemix(value: unknown, where: string, depth: number): RemixCredit | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (!isJsonObject(value)) {
    throw new Error(`${where} must be an object: the creation remixed (name, author…).`);
  }
  if (depth >= REMIX_DEPTH_MAX) {
    throw new Error(`${where} goes more than ${REMIX_DEPTH_MAX} remixes deep.`);
  }
  const optional = (key: string): string | null => {
    const text = value[key];
    if (text === undefined || text === null) {
      return null;
    }
    if (typeof text !== "string") {
      throw new Error(`${where}.${key} must be a text when it is given.`);
    }
    return text;
  };
  return {
    name: requireText(value, "name", where),
    author: requireText(value, "author", where),
    version: optional("version"),
    description: optional("description"),
    contact: optional("contact"),
    website: optional("website"),
    remix: readRemix(value["remix"], `${where}.remix`, depth + 1),
  };
}

function requireSafePath(object: JsonObject, key: string, where: string): string {
  const path = requireText(object, key, where);
  if (!SAFE_PATH_PATTERN.test(path) || path.split("/").some((part) => /^\.+$/.test(part))) {
    throw new Error(`${where}.${key} "${path}" is not a safe path (letters, digits, "_", "-", "." and "/", no "..").`);
  }
  return path;
}

function readDataFile(object: JsonObject, where: string): { file: string; member: string | null } {
  const file = requireSafePath(object, "file", where);
  if (FILES_THE_PATCHER_OWNS.some((pattern) => pattern.test(file))) {
    throw new Error(
      `${where}.file "${file}" is written by the patcher itself (maps, preload lists, size table): use the map ` +
        "operations instead.",
    );
  }
  return { file, member: object["member"] === undefined ? null : requireSafePath(object, "member", where) };
}

/** Reads { "<field path>": <value>, ... } into a list of changes. */
function readChanges(object: JsonObject, key: string, where: string): FieldChange[] {
  const json = object[key] ?? {};
  if (!isJsonObject(json)) {
    throw new Error(`${where}.${key} must be an object whose keys are field paths.`);
  }
  return Object.entries(json).map(([path, value]) => ({
    field: parseFieldPath(path, `${where}.${key}`),
    value: readGameValue(value, `${where}.${key}.${path}`),
  }));
}

function readTextList(object: JsonObject, key: string, where: string): string[] {
  const value = object[key] ?? [];
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string" && item !== "")) {
    throw new Error(`${where}.${key} must be a list of texts.`);
  }
  return value.filter((item) => typeof item === "string");
}

function requireValue(object: JsonObject, key: string, where: string): BymlValue {
  const value = object[key];
  if (value === undefined) {
    throw new Error(`${where}.${key} is missing.`);
  }
  return readGameValue(value, `${where}.${key}`);
}

/** Parses "Translate.Y" or "Links.SwitchAreaOn.0.Id": parts made only of digits are array positions. */
export function parseFieldPath(text: string, where: string): FieldPath {
  const parts = text.split(".");
  if (text === "" || parts.some((part) => part === "")) {
    throw new Error(`${where}: "${text}" is not a field path such as "Translate.Y".`);
  }
  return parts.map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

function isScenarioNumber(value: TaggedJson | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

/** Reads "scenarios": "all", or a list of different scenario numbers (from 1); missing, it means `unsaid`. */
function readScenarioSelection(object: JsonObject, where: string, unsaid: ScenarioSelection): ScenarioSelection {
  const value = object["scenarios"];
  if (value === undefined) {
    return unsaid;
  }
  if (value === "all") {
    return "all";
  }
  if (!Array.isArray(value) || value.length === 0 || !value.every(isScenarioNumber)) {
    throw new Error(`${where}.scenarios must be "all" or a list of scenario numbers from 1, for example [3].`);
  }
  if (new Set(value).size !== value.length) {
    throw new Error(`${where}.scenarios lists the same scenario twice.`);
  }
  return [...value].sort((first, second) => first - second);
}

function requireNumber(object: JsonObject, key: string, where: string): number {
  const value = object[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${where}.${key} must be a number.`);
  }
  if (Math.abs(value) > NUMBER_MAX) {
    throw new Error(`${where}.${key} must be from ${-NUMBER_MAX} to ${NUMBER_MAX}.`);
  }
  return value;
}

function requirePositive(object: JsonObject, key: string, where: string): number {
  const value = requireNumber(object, key, where);
  if (value <= 0) {
    throw new Error(`${where}.${key} must be more than 0.`);
  }
  return value;
}

/** Reads { "X": 1, "Y": 2, "Z": 3 } (plain numbers: these are positions, not game values). */
function requireVector(object: JsonObject, key: string, where: string): Vector3 {
  const value = object[key];
  if (!isJsonObject(value)) {
    throw new Error(`${where}.${key} must be an object { "X": ..., "Y": ..., "Z": ... }.`);
  }
  return [requireNumber(value, "X", `${where}.${key}`), requireNumber(value, "Y", `${where}.${key}`), requireNumber(value, "Z", `${where}.${key}`)];
}

/**
 * A shape; its material is a slot of the map's material preset ("Rock_Type_00"), or with `terrainMaterial` a name of a
 * scene's MaterialTable ("BaseRock026", for bakeVoxelShapes).
 */
function readShape(json: TaggedJson, where: string, terrainMaterial = false): Shape {
  if (!isJsonObject(json)) {
    throw new Error(`${where} must be an object.`);
  }
  const material = requireText(json, "material", where);
  if (terrainMaterial ? !TERRAIN_MATERIAL_PATTERN.test(material) : !MATERIAL_SLOT_PATTERN.test(material)) {
    throw new Error(
      terrainMaterial
        ? `${where}.material must be a material name of the scene's terrain, such as "BaseRock026".`
        : `${where}.material must be a material slot such as "Rock_Type_00".`,
    );
  }
  const kind = requireText(json, "shape", where);
  if (kind === "box") {
    const minimum = requireVector(json, "minimum", where);
    const maximum = requireVector(json, "maximum", where);
    if (minimum.some((value, axis) => value >= (maximum[axis] ?? value))) {
      throw new Error(`${where}: each coordinate of "minimum" must be smaller than the one of "maximum".`);
    }
    return { shape: "box", minimum, maximum, material };
  }
  if (kind === "cylinder") {
    const radius = requirePositive(json, "radius", where);
    const innerRadius = json["innerRadius"] === undefined ? 0 : requireNumber(json, "innerRadius", where);
    if (innerRadius < 0 || innerRadius >= radius) {
      throw new Error(`${where}.innerRadius must be from 0 (a solid cylinder) to less than the radius.`);
    }
    return {
      shape: "cylinder",
      centerX: requireNumber(json, "centerX", where),
      centerZ: requireNumber(json, "centerZ", where),
      baseY: requireNumber(json, "baseY", where),
      height: requirePositive(json, "height", where),
      radius,
      innerRadius,
      material,
    };
  }
  throw new Error(`${where}.shape "${kind}" is unknown. Known shapes: box, cylinder.`);
}

/** The optional "objectModel" of a piece: {"map": <game map>, "objectId": <Id of an object of its ObjectList>}. */
function readObjectModel(json: JsonObject, where: string): ObjectModel | null {
  const model = json["objectModel"];
  if (model === undefined) {
    return null;
  }
  if (!isJsonObject(model)) {
    throw new Error(`${where}.objectModel must be an object with "map" and "objectId".`);
  }
  const keepLinks = model["keepLinks"] === undefined ? [] : readTextList(model, "keepLinks", `${where}.objectModel`);
  for (const name of keepLinks) {
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) {
      throw new Error(`${where}.objectModel.keepLinks: "${name}" is not a link name.`);
    }
  }
  return {
    map: requireStageName(model, "map", `${where}.objectModel`),
    objectId: requireText(model, "objectId", `${where}.objectModel`),
    keepLinks,
  };
}

/** A rain painted on a derived piece; without "seed", the piece's idSeed and the rain's place in the list. */
function readRainfallPaint(json: TaggedJson, where: string, defaultSeed: string): RainfallPaint {
  if (!isJsonObject(json)) {
    throw new Error(`${where} must be an object.`);
  }
  const slot = (key: string): string => {
    const value = requireText(json, key, where);
    if (!MATERIAL_SLOT_PATTERN.test(value)) {
      throw new Error(`${where}.${key} must be a material slot, such as "Grass_Type_00".`);
    }
    return value;
  };
  const optionalNumber = (key: string, fallback: number): number =>
    json[key] === undefined ? fallback : requireNumber(json, key, where);
  const scale = requireVector(json, "scale", where);
  if (scale.some((value) => value <= 0)) {
    throw new Error(`${where}.scale must be more than 0 on each axis.`);
  }
  const seed = json["seed"];
  if (seed !== undefined && typeof seed !== "string") {
    throw new Error(`${where}.seed must be a text.`);
  }
  const model = json["model"] ?? "AreaCubeCenter";
  if (typeof model !== "string" || !(RAINFALL_AREA_MODELS as readonly string[]).includes(model)) {
    throw new Error(`${where}.model must be one of ${RAINFALL_AREA_MODELS.join(", ")}.`);
  }
  const digDepth = optionalNumber("digDepth", 0);
  if (digDepth < 0) {
    throw new Error(`${where}.digDepth must be 0 or more.`);
  }
  const onTop = json["onTop"] ?? false;
  if (typeof onTop !== "boolean") {
    throw new Error(`${where}.onTop must be true or false.`);
  }
  // The target may be any material ("*").
  const target = json["target"] === ANY_MATERIAL ? ANY_MATERIAL : slot("target");
  const slopeLimit = json["slopeLimit"] === undefined ? undefined : requireNumber(json, "slopeLimit", where);
  if (slopeLimit !== undefined && (slopeLimit < 0 || slopeLimit > 180)) {
    throw new Error(`${where}.slopeLimit must be from 0 to 180 degrees.`);
  }
  return {
    model: model as RainfallAreaModel,
    center: requireVector(json, "center", where),
    rotation: requireVector(json, "rotation", where),
    scale,
    material: slot("material"),
    target,
    shapeWidth: requirePositive(json, "shapeWidth", where),
    shapeHeight: requirePositive(json, "shapeHeight", where),
    shapeWidthRandomRange: optionalNumber("shapeWidthRandomRange", 0),
    shapeHeightRandomRange: optionalNumber("shapeHeightRandomRange", 0),
    interval: requirePositive(json, "interval", where),
    intervalRandomRange: optionalNumber("intervalRandomRange", 0),
    seed: seed ?? defaultSeed,
    digDepth,
    ...(onTop ? { onTop } : {}),
    ...(slopeLimit === undefined ? {} : { slopeLimit }),
  };
}

/** How many drops a rain lets fall: its area is 10 m wide at scale 1, a drop every `interval` metres (rainfallPaint.ts). */
function dropsOf({ scale, interval }: Pick<RainfallPaint, "scale" | "interval">): number {
  const step = Math.max(RAIN_INTERVAL_MIN, interval);
  return Math.ceil((10 * scale[0]) / step) * Math.ceil((10 * scale[2]) / step);
}

/** The rains of a piece, the drops of all of them limited: each one is followed down to the ground. */
function readRainfalls(rains: readonly TaggedJson[], where: string, idSeed: string): RainfallPaint[] {
  if (rains.length > RAINS_MAX) {
    throw new Error(`${where} has ${rains.length} rains; ${RAINS_MAX} at most.`);
  }
  const read = rains.map((rain, index) => readRainfallPaint(rain, `${where}[${index}]`, `${idSeed}/rainfall${index}`));
  const drops = read.reduce((total, rain) => total + dropsOf(rain), 0);
  if (drops > RAIN_DROPS_MAX) {
    throw new Error(`${where} would let ${drops} drops fall, ${RAIN_DROPS_MAX} at most: make the intervals larger or the areas smaller.`);
  }
  return read;
}

/** The most models a piece made from models may have. */
const MODEL_ELEMENTS_MAX = 64;

/**
 * A piece is made of shapes ("shapes"), of the author's voxel files ("asset"), of a game piece ("derived") or of the
 * author's 3D models ("model"): one of them.
 */
function readPieceSource(json: JsonObject, where: string, idSeed: string): VoxelPieceSource {
  const shapes = json["shapes"];
  const asset = json["asset"];
  const derived = json["derived"];
  const model = json["model"];
  const solids = json["solids"];
  if ([shapes, asset, derived, model, solids].filter((value) => value !== undefined).length !== 1) {
    throw new Error(`${where} needs one of "shapes", "asset", "derived", "model" or "solids".`);
  }
  if (solids !== undefined) {
    return readSolidsSource(solids, `${where}.solids`, idSeed);
  }
  if (model !== undefined) {
    if (!isJsonObject(model)) {
      throw new Error(`${where}.model must be an object { "elements", "rotation", "scale", "cellSize", "rainfalls" }.`);
    }
    const elements = model["elements"];
    if (!Array.isArray(elements) || elements.length === 0 || elements.length > MODEL_ELEMENTS_MAX) {
      throw new Error(`${where}.model.elements must be a list of 1 to ${MODEL_ELEMENTS_MAX} models.`);
    }
    const scale = requireVector(model, "scale", `${where}.model`);
    if (scale.some((value) => value <= 0)) {
      throw new Error(`${where}.model.scale must be more than 0 on each axis.`);
    }
    const cellSize = requirePositive(model, "cellSize", `${where}.model`);
    if (cellSize < 0.25 || cellSize > 4) {
      throw new Error(`${where}.model.cellSize must be between 0.25 and 4 metres.`);
    }
    const rainfalls = model["rainfalls"] ?? [];
    if (!Array.isArray(rainfalls)) {
      throw new Error(`${where}.model.rainfalls must be a list (it can be empty).`);
    }
    return {
      kind: "model",
      elements: elements.map((element, index) => {
        const at = `${where}.model.elements[${index}]`;
        if (!isJsonObject(element)) {
          throw new Error(`${at} must be an object { "file", "material" }.`);
        }
        const file = requireSafePath(element, "file", at);
        if (!file.toLowerCase().endsWith(".stl")) {
          throw new Error(`${at}.file must be an STL file (".stl").`);
        }
        const material = element["material"];
        if (typeof material !== "string" || !MATERIAL_SLOT_PATTERN.test(material)) {
          throw new Error(`${at}.material must be a material slot, such as "Rock_Type_00".`);
        }
        return { file, material };
      }),
      rotation: requireVector(model, "rotation", `${where}.model`),
      scale,
      cellSize,
      rainfalls: readRainfalls(rainfalls, `${where}.model.rainfalls`, idSeed),
    };
  }
  if (derived !== undefined) {
    if (!isJsonObject(derived)) {
      throw new Error(`${where}.derived must be an object { "piece", "rotation", "scale", "rainfalls" } (and "cellSize", "materials").`);
    }
    const piece = requireStageName(derived, "piece", `${where}.derived`);
    const scale = requireVector(derived, "scale", `${where}.derived`);
    if (scale.some((value) => value <= 0)) {
      throw new Error(`${where}.derived.scale must be more than 0 on each axis.`);
    }
    const cellSize = derived["cellSize"] === undefined ? null : requirePositive(derived, "cellSize", `${where}.derived`);
    if (cellSize !== null && (cellSize < 0.25 || cellSize > 4)) {
      throw new Error(`${where}.derived.cellSize must be between 0.25 and 4 metres.`);
    }
    const materialsJson = derived["materials"] ?? {};
    if (!isJsonObject(materialsJson)) {
      throw new Error(`${where}.derived.materials must be an object (material slot → material slot).`);
    }
    const materials: Record<string, string> = {};
    for (const [slot, material] of Object.entries(materialsJson)) {
      if (!MATERIAL_SLOT_PATTERN.test(slot) || typeof material !== "string" || !MATERIAL_SLOT_PATTERN.test(material)) {
        throw new Error(`${where}.derived.materials.${slot} must be a material slot, such as "Grass_Type_00".`);
      }
      materials[slot] = material;
    }
    const rainfalls = derived["rainfalls"];
    if (!Array.isArray(rainfalls)) {
      throw new Error(`${where}.derived.rainfalls must be a list (it can be empty).`);
    }
    return {
      kind: "derived",
      piece,
      rotation: requireVector(derived, "rotation", `${where}.derived`),
      scale,
      cellSize,
      materials,
      rainfalls: readRainfalls(rainfalls, `${where}.derived.rainfalls`, idSeed),
    };
  }
  if (asset !== undefined) {
    if (!isJsonObject(asset)) {
      throw new Error(`${where}.asset must be an object { "geometry": ..., "voxelData": ... }.`);
    }
    return {
      kind: "asset",
      geometry: requireSafePath(asset, "geometry", `${where}.asset`),
      voxelData: requireSafePath(asset, "voxelData", `${where}.asset`),
    };
  }
  if (!Array.isArray(shapes) || shapes.length === 0) {
    throw new Error(`${where}.shapes must be a list with at least one shape.`);
  }
  return { kind: "shapes", shapes: shapes.map((shape, index) => readShape(shape, `${where}.shapes[${index}]`)) };
}

/** The most solids a piece made of solids may have. */
const SOLIDS_MAX = 256;

/** A piece made of Write / Erase / Dig solids: {"solids": [...], "rotation", "scale", "cellSize", "rainfalls"}. */
function readSolidsSource(json: TaggedJson, where: string, idSeed: string): VoxelPieceSource {
  if (!isJsonObject(json)) {
    throw new Error(`${where} must be an object { "solids", "rotation", "scale", "cellSize", "rainfalls" }.`);
  }
  const list = json["solids"];
  if (!Array.isArray(list) || list.length === 0 || list.length > SOLIDS_MAX) {
    throw new Error(`${where}.solids must be a list of 1 to ${SOLIDS_MAX} solids.`);
  }
  const solids = list.map((entry, index): PatchSolid => {
    const at = `${where}.solids[${index}]`;
    if (!isJsonObject(entry)) {
      throw new Error(`${at} must be an object { "form", "effect", "center", "size", "rotation", "material" }.`);
    }
    const form = requireText(entry, "form", at);
    const effect = requireText(entry, "effect", at);
    if (!(SOLID_FORMS as readonly string[]).includes(form)) {
      throw new Error(`${at}.form must be one of ${SOLID_FORMS.join(", ")}.`);
    }
    if (!(SOLID_EFFECTS as readonly string[]).includes(effect)) {
      throw new Error(`${at}.effect must be one of ${SOLID_EFFECTS.join(", ")}.`);
    }
    const size = requireVector(entry, "size", at);
    if (size.some((value) => value <= 0)) {
      throw new Error(`${at}.size must be more than 0 on each axis.`);
    }
    const material = requireText(entry, "material", at);
    if (!MATERIAL_SLOT_PATTERN.test(material)) {
      throw new Error(`${at}.material must be a material slot such as "Rock_Type_00".`);
    }
    // A model solid: its elements' STL files and material slots (the patcher reads their triangles).
    const model = entry["model"];
    if ((form === "model") !== (model !== undefined)) {
      throw new Error(`${at}: a "model" solid, and only it, has "model" (its elements' files).`);
    }
    if (model !== undefined && (!Array.isArray(model) || model.length === 0 || model.length > MODEL_ELEMENTS_MAX)) {
      throw new Error(`${at}.model must be a list of 1 to ${MODEL_ELEMENTS_MAX} elements { "file", "material" }.`);
    }
    // Its shape's settings: a cylinder's sides, a cube's, cylinder's or ring's rounding, a relief (not a model's).
    const inRange = (read: unknown, [low, high]: readonly [number, number], whole: boolean): read is number =>
      typeof read === "number" && Number.isFinite(read) && read >= low && read <= high && (!whole || Number.isInteger(read));
    const sides = entry["sides"];
    if (sides !== undefined && (form !== "cylinder" || !inRange(sides, SOLID_SIDES_LIMITS, true))) {
      throw new Error(`${at}.sides is a cylinder's: a whole number from ${SOLID_SIDES_LIMITS[0]} to ${SOLID_SIDES_LIMITS[1]}.`);
    }
    const rounding = entry["rounding"];
    if (rounding !== undefined && (!(ROUNDED_FORMS as readonly string[]).includes(form) || !inRange(rounding, SOLID_ROUNDING_LIMITS, false))) {
      throw new Error(`${at}.rounding is a cube's, a cylinder's or a ring's: a number from ${SOLID_ROUNDING_LIMITS[0]} to ${SOLID_ROUNDING_LIMITS[1]}.`);
    }
    const reliefValue = entry["relief"];
    if (reliefValue !== undefined && form === "model") {
      throw new Error(`${at}.relief is not a model's.`);
    }
    const relief = reliefValue === undefined ? undefined : readSolidRelief(reliefValue, `${at}.relief`);
    return {
      form: form as Solid["form"],
      effect: effect as Solid["effect"],
      center: requireVector(entry, "center", at),
      size,
      rotation: requireVector(entry, "rotation", at),
      material,
      ...(sides === undefined ? {} : { sides: sides as number }),
      ...(rounding === undefined ? {} : { rounding: rounding as number }),
      ...(relief === undefined ? {} : { relief }),
      ...(model === undefined
        ? {}
        : {
            model: model.map((element, elementIndex) => {
              const elementAt = `${at}.model[${elementIndex}]`;
              if (!isJsonObject(element)) {
                throw new Error(`${elementAt} must be an object { "file", "material" }.`);
              }
              const file = requireSafePath(element, "file", elementAt);
              if (!file.toLowerCase().endsWith(".stl")) {
                throw new Error(`${elementAt}.file must be an STL file (".stl").`);
              }
              const elementMaterial = element["material"];
              if (typeof elementMaterial !== "string" || !MATERIAL_SLOT_PATTERN.test(elementMaterial)) {
                throw new Error(`${elementAt}.material must be a material slot, such as "Rock_Type_00".`);
              }
              return { file, material: elementMaterial };
            }),
          }),
    };
  });
  if (!solids.some((solid) => solid.effect === "write")) {
    throw new Error(`${where}.solids needs at least one "write" solid.`);
  }
  const scale = requireVector(json, "scale", where);
  if (scale.some((value) => value <= 0)) {
    throw new Error(`${where}.scale must be more than 0 on each axis.`);
  }
  const cellSize = requirePositive(json, "cellSize", where);
  if (cellSize < 0.25 || cellSize > 4) {
    throw new Error(`${where}.cellSize must be between 0.25 and 4 metres.`);
  }
  const rainfalls = json["rainfalls"] ?? [];
  if (!Array.isArray(rainfalls)) {
    throw new Error(`${where}.rainfalls must be a list (it can be empty).`);
  }
  return {
    kind: "solids",
    solids,
    rotation: requireVector(json, "rotation", where),
    scale,
    cellSize,
    rainfalls: readRainfalls(rainfalls, `${where}.rainfalls`, idSeed),
  };
}

/** Reads "talk" ("balloon" by default, or "message" with its "messageModel"). */
function readTalk(object: JsonObject, where: string): { talk: "balloon" | "message"; messageModel: string | null } {
  const talk = object["talk"] ?? "balloon";
  if (talk === "balloon") {
    if (object["messageModel"] !== undefined) {
      throw new Error(`${where}.messageModel is only for "talk": "message".`);
    }
    return { talk, messageModel: null };
  }
  if (talk !== "message") {
    throw new Error(`${where}.talk must be "balloon" or "message".`);
  }
  // Absent: the character's own conversation line, else one of the map's (the patcher finds it).
  if (object["messageModel"] === undefined) {
    return { talk, messageModel: null };
  }
  const messageModel = requireText(object, "messageModel", where);
  if (!/_TalkMessage$/.test(messageModel)) {
    throw new Error(`${where}.messageModel must be a message label ending with "_TalkMessage".`);
  }
  return { talk, messageModel };
}

/** Refuses a text of the game with a code that is not the game's (core/formats/textCodes.ts). */
function checkTextCodes(text: string, where: string): void {
  if (text.length > GAME_TEXT_MAX) {
    throw new Error(`${where} has ${text.length} characters; ${GAME_TEXT_MAX} at most.`);
  }
  const problem = textCodeProblem(text);
  if (problem !== null) {
    throw new Error(`${where}: ${problem}`);
  }
}

/** A name the game shows: "name", and "names" by language (both checked). */
function readGameName(value: unknown, where: string): GameNameTexts {
  if (!isJsonObject(value)) {
    throw new Error(`${where} must be an object { "name", "names" }.`);
  }
  const name = requireText(value, "name", where);
  if (!GAME_NAME_PATTERN.test(name)) {
    throw new Error(`${where}.name must be printable text of 1 to 256 characters.`);
  }
  checkTextCodes(name, `${where}.name`);
  const given = value["names"];
  if (given === undefined) {
    return { name, names: null };
  }
  if (!isJsonObject(given)) {
    throw new Error(`${where}.names must be an object of names by language code ("EUfr": "…").`);
  }
  const names: Record<string, string> = {};
  for (const [language, text] of Object.entries(given)) {
    if (!(GAME_TEXT_LANGUAGES as readonly string[]).includes(language)) {
      throw new Error(`${where}.names: "${language}" is not a language of the game (${GAME_TEXT_LANGUAGES.join(", ")}).`);
    }
    if (typeof text !== "string" || !GAME_NAME_PATTERN.test(text)) {
      throw new Error(`${where}.names.${language} must be printable text of 1 to 256 characters.`);
    }
    checkTextCodes(text, `${where}.names.${language}`);
    names[language] = text;
  }
  return { name, names };
}

/** The map an operation changes, or null for an operation that changes no map (data files only). */
function changedMapOf(operation: BnzonOperation): string | null {
  switch (operation.operation) {
    case "copyObject":
      return operation.toMap;
    case "setDataValue":
    case "appendDataEntry":
    case "useEnvironmentProfile":
    case "useEnvEffect":
    case "addVoxelNpcShape":
      return null;
    default:
      return operation.map;
  }
}

/** A line of a character ("line", "talk", "messageModel"), checked against the sizes of the game's own lines. */
function readNpcLine(object: JsonObject, where: string): NpcLine {
  const line = requireText(object, "line", where);
  const talk = readTalk(object, where);
  const check = (text: string, at: string, language: (typeof GAME_TEXT_LANGUAGES)[number] | null = null): void => {
    checkTextCodes(text, at);
    if (talk.talk === "balloon" && !fitsBalloonLines(text, language)) {
      const most = language === null ? 38 : BALLOON_LINE_LENGTH[language];
      throw new Error(`${at}: a balloon has 1 or 2 lines of at most ${most} characters, separated by "\n".`);
    }
    if (talk.talk === "message" && !fitsConversation(text, language)) {
      const most = language === null ? 44 : CONVERSATION_LINE_LENGTH[language];
      throw new Error(
        `${at}: a conversation has 1 to ${CONVERSATION_PAGES_MAX} pages separated by an empty line, each of 1 to ` +
          `${CONVERSATION_PAGE_LINES} lines of at most ${most} characters.`,
      );
    }
  };
  check(line, `${where}.line`);
  // "lines": the text in some languages ({ "EUfr": "…" }); the others say "line".
  const given = object["lines"];
  if (given !== undefined && !isJsonObject(given)) {
    throw new Error(`${where}.lines must be an object of texts by language code ("EUfr": "…").`);
  }
  let lines: Record<string, string> | null = null;
  if (given !== undefined) {
    lines = {};
    for (const [language, text] of Object.entries(given)) {
      if (!(GAME_TEXT_LANGUAGES as readonly string[]).includes(language)) {
        throw new Error(`${where}.lines: "${language}" is not a language of the game (${GAME_TEXT_LANGUAGES.join(", ")}).`);
      }
      if (typeof text !== "string" || text.length === 0) {
        throw new Error(`${where}.lines.${language} must be a text.`);
      }
      check(text, `${where}.lines.${language}`, language as (typeof GAME_TEXT_LANGUAGES)[number]);
      lines[language] = text;
    }
  }
  return { line, lines, ...talk };
}

/** Reads "savedAs": { "bananaCollected": "<idSeed>" }; not together with "saveData". */
function readSavedAs(object: JsonObject, where: string): string | null {
  const value = object["savedAs"];
  if (value === undefined) {
    return null;
  }
  if (object["saveData"] === true) {
    throw new Error(`${where}: "savedAs" and "saveData" cannot be used together.`);
  }
  if (!isJsonObject(value) || Object.keys(value).length !== 1) {
    throw new Error(`${where}.savedAs must be { "bananaCollected": "<idSeed of a banana of this patch>" }.`);
  }
  return requireText(value, "bananaCollected", `${where}.savedAs`);
}

/** Reads a copySwitch's "saveKept" (its case kept at a change of stratum): only with "saveData": true. */
function readSaveKept(object: JsonObject, where: string): boolean {
  const kept = readOptionalBoolean(object, "saveKept", where);
  if (kept && object["saveData"] !== true) {
    throw new Error(`${where}: "saveKept" keeps the switch's own save case: it needs "saveData": true.`);
  }
  return kept;
}

/** Reads an NPC's "silhouette": { "models": ["<file>.stl", …], "follow"?: "place" | "joint", "materialId"?: <whole number>, "eyes"?: "body" | "joint", "animations"?: "small" | "game", "materials"?: { "<file>.stl": "<material>" }, "eyesAt"?: [x, y, z], "bodyLook"?: "rocket" }. */
function readNpcSilhouette(value: TaggedJson | undefined, where: string): NpcSilhouette {
  if (!isJsonObject(value)) {
    throw new Error(`${where} must be an object { "models" }.`);
  }
  const models = readTextList(value, "models", where);
  if (models.length === 0) {
    throw new Error(`${where}.models must name at least one STL file.`);
  }
  for (const file of models) {
    requireSafePath({ file }, "file", `${where}.models`);
    if (!file.toLowerCase().endsWith(".stl")) {
      throw new Error(`${where}.models: "${file}" must be an STL file (".stl").`);
    }
  }
  if (new Set(models).size !== models.length) {
    throw new Error(`${where}.models names a file twice.`);
  }
  const unknown = Object.keys(value).find((key) => !["models", "follow", "materialId", "eyes", "animations", "materials", "eyesAt", "bodyLook"].includes(key));
  if (unknown !== undefined) {
    throw new Error(`${where}.${unknown} is not known: a silhouette only has "models", "follow", "materialId", "eyes", "animations", "materials", "eyesAt" and "bodyLook".`);
  }
  const eyesValue = value["eyes"];
  const eyes = eyesValue === undefined ? undefined : SILHOUETTE_EYES.find((one) => one === eyesValue);
  if (eyesValue !== undefined && eyes === undefined) {
    throw new Error(`${where}.eyes must be one of: ${SILHOUETTE_EYES.map((one) => `"${one}"`).join(", ")}.`);
  }
  const materialsValue = value["materials"];
  if (materialsValue !== undefined && !isJsonObject(materialsValue)) {
    throw new Error(`${where}.materials must be an object { "<file>.stl": "<material>" }.`);
  }
  const materials: Record<string, string> = {};
  for (const [file, material] of Object.entries(materialsValue ?? {})) {
    if (!models.includes(file)) {
      throw new Error(`${where}.materials names "${file}", which is not one of its models.`);
    }
    if (typeof material !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,38}$/.test(material)) {
      throw new Error(`${where}.materials["${file}"] must be the name of a voxel material of the game, such as "VoxelNPC012".`);
    }
    materials[file] = material;
  }
  const eyesAtValue = value["eyesAt"];
  if (eyesAtValue !== undefined && (!Array.isArray(eyesAtValue) || eyesAtValue.length !== 3 || !eyesAtValue.every((one) => typeof one === "number" && Number.isFinite(one)))) {
    throw new Error(`${where}.eyesAt must be three numbers [x, y, z], in metres from the NPC's feet.`);
  }
  const bodyLookValue = value["bodyLook"];
  if (bodyLookValue !== undefined && bodyLookValue !== "rocket") {
    throw new Error(`${where}.bodyLook must be "rocket" (a test setting), or absent.`);
  }
  const bodyLook = bodyLookValue === "rocket" ? "rocket" : undefined;
  const eyesAt = eyesAtValue === undefined ? undefined : ([eyesAtValue[0], eyesAtValue[1], eyesAtValue[2]] as [number, number, number]);
  const animationsValue = value["animations"];
  const animations = animationsValue === undefined ? undefined : SILHOUETTE_ANIMATIONS.find((one) => one === animationsValue);
  if (animationsValue !== undefined && animations === undefined) {
    throw new Error(`${where}.animations must be one of: ${SILHOUETTE_ANIMATIONS.map((one) => `"${one}"`).join(", ")}.`);
  }
  const materialId = value["materialId"];
  if (materialId !== undefined && (typeof materialId !== "number" || !Number.isInteger(materialId) || materialId < 0 || materialId >= 2 ** 31)) {
    throw new Error(`${where}.materialId must be a whole number from 0.`);
  }
  const follow = value["follow"];
  const chosen = follow === undefined ? undefined : SILHOUETTE_FOLLOWS.find((one) => one === follow);
  if (follow !== undefined && chosen === undefined) {
    throw new Error(`${where}.follow must be one of: ${SILHOUETTE_FOLLOWS.map((one) => `"${one}"`).join(", ")}.`);
  }
  return { models, ...(chosen === undefined ? {} : { follow: chosen }), ...(materialId === undefined ? {} : { materialId }), ...(eyes === undefined ? {} : { eyes }), ...(animations === undefined ? {} : { animations }), ...(materialsValue === undefined ? {} : { materials }), ...(eyesAt === undefined ? {} : { eyesAt }), ...(bodyLook === undefined ? {} : { bodyLook }) };
}

/** The fields of a banana giver that the patcher sets: its actor and its parameter file. */
const BANANA_GIVER_FIELDS: readonly string[] = ["UnitConfigName", "ObjectName", "EventFileParamPath"];

/** The longest time a scene may hold the player, in frames: one minute. */
const LONGEST_SCENE_FRAMES = 3600;
const FARTHEST_SCENE_CAMERA = 1000;

/** A talking character's optional "scene": { "waitFrames", "camera": { "lookAt", "angleH", "angleV", "distance" } }. */
function readNpcScene(value: unknown, where: string): NpcScene {
  if (!isJsonObject(value) || !isJsonObject(value["camera"])) {
    throw new Error(`${where} must be an object { "waitFrames", "camera": { "lookAt", "angleH", "angleV", "distance" } }.`);
  }
  const waitFrames = requireNumber(value, "waitFrames", where);
  if (!Number.isInteger(waitFrames) || waitFrames < 1 || waitFrames > LONGEST_SCENE_FRAMES) {
    throw new Error(`${where}.waitFrames must be a whole number from 1 to ${LONGEST_SCENE_FRAMES} (60 a second).`);
  }
  return { waitFrames, camera: readFixedCamera(value["camera"], `${where}.camera`) };
}

/** A fixed camera: { "lookAt", "angleH", "angleV", "distance" } (an NPC's scene, a copied camera zone). */
function readFixedCamera(camera: unknown, at: string): SceneCamera {
  if (!isJsonObject(camera)) {
    throw new Error(`${at} must be an object { "lookAt", "angleH", "angleV", "distance" }.`);
  }
  const angleV = requireNumber(camera, "angleV", at);
  if (Math.abs(angleV) > 89) {
    throw new Error(`${at}.angleV must be from -89 to 89 degrees.`);
  }
  const distance = requireNumber(camera, "distance", at);
  if (distance <= 0 || distance > FARTHEST_SCENE_CAMERA) {
    throw new Error(`${at}.distance must be more than 0 and at most ${FARTHEST_SCENE_CAMERA} metres.`);
  }
  return { lookAt: requireVector(camera, "lookAt", at), angleH: requireNumber(camera, "angleH", at), angleV, distance };
}

function readOptionalBoolean(object: JsonObject, key: string, where: string): boolean {
  const value = object[key] ?? false;
  if (typeof value !== "boolean") {
    throw new Error(`${where}.${key} must be true or false.`);
  }
  return value;
}

function readOptionalVector(object: JsonObject, key: string, where: string): Vector3 | null {
  return object[key] === undefined ? null : requireVector(object, key, where);
}

/** A copy's optional "turnY" (degrees), which needs "moveTo". */
function readTurnY(object: JsonObject, where: string): { turnY?: number } {
  const turnY = object["turnY"];
  if (turnY === undefined) {
    return {};
  }
  if (typeof turnY !== "number" || !Number.isFinite(turnY)) {
    throw new Error(`${where}.turnY must be a number (degrees around the vertical).`);
  }
  if (object["moveTo"] === undefined) {
    throw new Error(`${where}.turnY needs "moveTo": the copy turns around its new place.`);
  }
  return { turnY };
}

function readLinkIdSeeds(object: JsonObject, where: string): Map<string, string> {
  const json = object["linkIdSeeds"] ?? {};
  if (!isJsonObject(json)) {
    throw new Error(`${where}.linkIdSeeds must be an object { "<link path>": "<seed>" }.`);
  }
  const seeds = new Map<string, string>();
  for (const [path, seed] of Object.entries(json)) {
    const parts = parseFieldPath(path, `${where}.linkIdSeeds`);
    const isLinkPath = parts.length % 3 === 0 && parts.every((part, index) => (index % 3 === 0 ? part === "Links" : index % 3 === 2 ? typeof part === "number" : typeof part === "string"));
    if (!isLinkPath || typeof seed !== "string" || seed === "") {
      throw new Error(`${where}.linkIdSeeds: "${path}" must be a link path such as "Links.SwitchKeepOpen.0", with a text seed.`);
    }
    seeds.set(path, seed);
  }
  return seeds;
}

/** True when a parsed field path is a link path ("Links.<name>.<position>", repeated for deeper links). */
function isLinkPath(parts: FieldPath): boolean {
  return parts.length > 0 && parts.length % 3 === 0 && parts.every((part, index) => (index % 3 === 0 ? part === "Links" : index % 3 === 2 ? typeof part === "number" : typeof part === "string"));
}

/**
 * A copy's optional "linkedOffsets": { "<link path>": { "X", "Y", "Z" } }, where a linked object goes, from the copy's
 * new place (it needs "moveTo"). A RecycleVoxel's box B, for example, is the object at "Links.RecycleTarget.0".
 */
function readLinkedOffsets(object: JsonObject, where: string): { linkedOffsets?: Map<string, Vector3> } {
  const json = object["linkedOffsets"];
  if (json === undefined) {
    return {};
  }
  if (!isJsonObject(json)) {
    throw new Error(`${where}.linkedOffsets must be an object { "<link path>": { "X": ..., "Y": ..., "Z": ... } }.`);
  }
  if (object["moveTo"] === undefined) {
    throw new Error(`${where}.linkedOffsets needs "moveTo": the offsets are from the copy's new place.`);
  }
  const offsets = new Map<string, Vector3>();
  for (const path of Object.keys(json)) {
    if (!isLinkPath(parseFieldPath(path, `${where}.linkedOffsets`))) {
      throw new Error(`${where}.linkedOffsets: "${path}" must be a link path such as "Links.RecycleTarget.0".`);
    }
    offsets.set(path, requireVector(json, path, `${where}.linkedOffsets`));
  }
  return { linkedOffsets: offsets };
}

/**
 * A copy's optional "railPoints": { "<link path of a rail>": [{ "X", "Y", "Z" }, ...] }, where its nodes go, from the
 * copy's new place (it needs "moveTo").
 */
function readRailPoints(object: JsonObject, where: string): { railPoints?: Map<string, Vector3[]> } {
  const json = object["railPoints"];
  if (json === undefined) {
    return {};
  }
  if (!isJsonObject(json)) {
    throw new Error(`${where}.railPoints must be an object { "<link path of a rail>": [{ "X": ..., "Y": ..., "Z": ... }, ...] }.`);
  }
  if (object["moveTo"] === undefined) {
    throw new Error(`${where}.railPoints needs "moveTo": the points are offsets from the copy's new place.`);
  }
  const rails = new Map<string, Vector3[]>();
  for (const path of Object.keys(json)) {
    if (!isLinkPath(parseFieldPath(path, `${where}.railPoints`))) {
      throw new Error(`${where}.railPoints: "${path}" must be a link path such as "Links.WaterFlowGraphRail.0".`);
    }
    const points = json[path];
    if (!Array.isArray(points) || points.length < 2) {
      throw new Error(`${where}.railPoints["${path}"] must be a list of at least two points.`);
    }
    rails.set(
      path,
      points.map((_, index) => requireVector(points as unknown as JsonObject, String(index), `${where}.railPoints["${path}"]`)),
    );
  }
  return { railPoints: rails };
}

/**
 * A copy's optional "cameraSet": { "<"" or link path>": { "<field path in the ticket>": value } }, changes to the camera
 * tickets copied with it ("" the copy itself).
 */
function readCameraSet(object: JsonObject, where: string): { cameraSet?: Map<string, FieldChange[]> } {
  const json = object["cameraSet"];
  if (json === undefined) {
    return {};
  }
  if (!isJsonObject(json)) {
    throw new Error(`${where}.cameraSet must be an object { "<link path, or empty for the copy>": { "<ticket field>": value } }.`);
  }
  const changes = new Map<string, FieldChange[]>();
  for (const path of Object.keys(json)) {
    if (path !== "" && !isLinkPath(parseFieldPath(path, `${where}.cameraSet`))) {
      throw new Error(`${where}.cameraSet: "${path}" must be empty (the copy) or a link path such as "Links.LevelIntroCamera.0".`);
    }
    changes.set(path, readChanges(json, path, `${where}.cameraSet`));
  }
  return { cameraSet: changes };
}

/** A copy's optional "cameraFrom": { "<"" or link path>": { "map": name, "objectId": id } }. */
function readCameraFrom(object: JsonObject, where: string): { cameraFrom?: Map<string, { map: string; objectId: string }> } {
  const json = object["cameraFrom"];
  if (json === undefined) {
    return {};
  }
  if (!isJsonObject(json)) {
    throw new Error(`${where}.cameraFrom must be an object { "<link path, or empty for the copy>": { "map", "objectId" } }.`);
  }
  const from = new Map<string, { map: string; objectId: string }>();
  for (const [path, value] of Object.entries(json)) {
    if (path !== "" && !isLinkPath(parseFieldPath(path, `${where}.cameraFrom`))) {
      throw new Error(`${where}.cameraFrom: "${path}" must be empty (the copy) or a link path such as "Links.FloorIntroCamera.0".`);
    }
    if (!isJsonObject(value)) {
      throw new Error(`${where}.cameraFrom.${path} must be an object { "map", "objectId" }.`);
    }
    from.set(path, { map: requireText(value, "map", `${where}.cameraFrom.${path}`), objectId: requireText(value, "objectId", `${where}.cameraFrom.${path}`) });
  }
  return { cameraFrom: from };
}

/** A sublayer's floor intro made a rail camera: 2 to 16 keys (a camera and the point it looks at), a duration in steps. */
function readIntroRail(json: TaggedJson, where: string): IntroRail {
  if (!isJsonObject(json) || !Array.isArray(json["keys"])) {
    throw new Error(`${where} must be an object { "keys": [{ "camera": {X, Y, Z}, "target": {X, Y, Z} }], "duration": steps }.`);
  }
  const keys = json["keys"];
  if (keys.length < 2 || keys.length > 16) {
    throw new Error(`${where}.keys must hold 2 to 16 keys.`);
  }
  const duration = json["duration"];
  if (typeof duration !== "number" || !Number.isInteger(duration) || duration < 1 || duration > 36000) {
    throw new Error(`${where}.duration must be a whole number of steps from 1 to 36000.`);
  }
  return {
    keys: keys.map((key, index) => {
      if (!isJsonObject(key)) {
        throw new Error(`${where}.keys[${index}] must be an object { "camera", "target" }.`);
      }
      return { camera: requireVector(key, "camera", `${where}.keys[${index}]`), target: requireVector(key, "target", `${where}.keys[${index}]`) };
    }),
    duration,
  };
}

function readOperation(json: TaggedJson, where: string, sublayer: boolean, unsaid: ScenarioSelection): BnzonOperation {
  if (!isJsonObject(json)) {
    throw new Error(`${where} must be an object.`);
  }
  const kind = requireText(json, "operation", where);
  switch (kind) {
    case "setField":
      return {
        operation: "setField",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        list: requireText(json, "list", where),
        objectId: requireText(json, "objectId", where),
        field: parseFieldPath(requireText(json, "field", where), `${where}.field`),
        expected: requireValue(json, "expected", where),
        value: requireValue(json, "value", where),
      };
    case "addObject": {
      const object = requireValue(json, "object", where);
      if (!isBymlHash(object)) {
        throw new Error(`${where}.object must be an object (a hash).`);
      }
      return {
        operation: "addObject",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        list: requireText(json, "list", where),
        object,
      };
    }
    case "copyObject": {
      const set = readChanges(json, "set", where);
      const remove = readTextList(json, "remove", where).map((path) => parseFieldPath(path, `${where}.remove`));
      const fromList = requireText(json, "fromList", where);
      const fromScenario = json["fromScenario"];
      if (fromScenario !== undefined && !isScenarioNumber(fromScenario)) {
        throw new Error(`${where}.fromScenario must be a scenario number from 1.`);
      }
      const palette = json["palette"];
      if (palette !== undefined && (typeof palette !== "string" || !PALETTE_NAME_PATTERN.test(palette))) {
        throw new Error(`${where}.palette must be the name of a game palette (a material preset), such as "LakeLevel00".`);
      }
      return {
        operation: "copyObject",
        fromMap: requireStageName(json, "fromMap", where),
        fromScenario: fromScenario ?? null,
        fromList,
        objectId: requireText(json, "objectId", where),
        toMap: targetMap(json, "toMap", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        toList: typeof json["toList"] === "string" ? json["toList"] : fromList,
        idSeed: requireText(json, "idSeed", where),
        remove,
        linkIdSeeds: readLinkIdSeeds(json, where),
        moveTo: readOptionalVector(json, "moveTo", where),
        set,
        ...(palette === undefined ? {} : { palette }),
        saveData: readOptionalBoolean(json, "saveData", where),
        ...readTurnY(json, where),
        ...readLinkedOffsets(json, where),
        ...readRailPoints(json, where),
        ...readCameraSet(json, where),
        ...readCameraFrom(json, where),
        ...(json["camera"] === undefined ? {} : { camera: readFixedCamera(json["camera"], `${where}.camera`) }),
        ...(json["checkpointName"] === undefined ? {} : { checkpointName: readGameName(json["checkpointName"], `${where}.checkpointName`) }),
        ...(json["takes"] === undefined ? {} : { takes: readTextList(json, "takes", where) }),
      };
    }
    case "setDataValue": {
      const isNew = json["isNew"];
      if (isNew !== undefined && isNew !== true) {
        throw new Error(`${where}.isNew can only be true (the field must not exist yet).`);
      }
      if ((isNew === true) === (json["expected"] !== undefined)) {
        throw new Error(`${where} needs either "expected" (the value before the change) or "isNew": true.`);
      }
      return {
        operation: "setDataValue",
        ...readDataFile(json, where),
        field: parseFieldPath(requireText(json, "field", where), `${where}.field`),
        expected: isNew === true ? null : requireValue(json, "expected", where),
        value: requireValue(json, "value", where),
      };
    }
    case "appendDataEntry": {
      const whereJson = json["copyWhere"];
      if (!isJsonObject(whereJson) || Object.keys(whereJson).length === 0) {
        throw new Error(`${where}.copyWhere must be an object { "<field>": <value> } that picks the entry to copy.`);
      }
      const copyWhere = new Map<string, BymlValue>();
      for (const [key, value] of Object.entries(whereJson)) {
        copyWhere.set(key, readGameValue(value, `${where}.copyWhere.${key}`));
      }
      return {
        operation: "appendDataEntry",
        ...readDataFile(json, where),
        list: parseFieldPath(requireText(json, "list", where), `${where}.list`),
        copyWhere,
        set: readChanges(json, "set", where),
      };
    }
    case "addBanana": {
      const { name, names } = readGameName(json, where);
      // A sublayer's banana is on the sublayer's floor, which the patcher gives when it places it.
      if (sublayer && json["floor"] !== undefined) {
        throw new Error(`${where}.floor: a sublayer's banana is on the sublayer's floor (the patcher gives it).`);
      }
      const floor = sublayer ? 0 : requireNumber(json, "floor", where);
      if (!Number.isInteger(floor) || floor < 0 || floor >= 2 ** 31) {
        throw new Error(`${where}.floor must be a floor number such as 1101.`);
      }
      return {
        operation: "addBanana",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        fromMap: json["fromMap"] === undefined ? null : requireStageName(json, "fromMap", where),
        copyOf: requireText(json, "copyOf", where),
        idSeed: requireText(json, "idSeed", where),
        moveTo: requireVector(json, "moveTo", where),
        floor,
        name,
        names,
        linkIdSeeds: readLinkIdSeeds(json, where),
        saveData: readOptionalBoolean(json, "saveData", where),
        set: readChanges(json, "set", where),
        // The talking character of the patch that gives it (its idSeed).
        givenBy: json["givenBy"] === undefined ? null : requireText(json, "givenBy", where),
      };
    }
    case "copySwitch":
      return {
        operation: "copySwitch",
        map: targetMap(json, "map", where, sublayer),
        fromMap: requireStageName(json, "fromMap", where),
        fromList: requireText(json, "fromList", where),
        objectId: requireText(json, "objectId", where),
        link: parseFieldPath(requireText(json, "link", where), `${where}.link`),
        idSeed: requireText(json, "idSeed", where),
        saveData: readOptionalBoolean(json, "saveData", where),
        saveKept: readSaveKept(json, where),
        savedAsBananaCollected: readSavedAs(json, where),
        set: readChanges(json, "set", where),
      };
    case "addReturnCannon": {
      if (!sublayer) {
        throw new Error(`${where}: a return cannon belongs to a sublayer patch (it sends the player up to the floor above).`);
      }
      const rotationY = json["rotationY"] ?? 0;
      if (typeof rotationY !== "number" || !Number.isFinite(rotationY)) {
        throw new Error(`${where}.rotationY must be a number (degrees).`);
      }
      return {
        operation: "addReturnCannon",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        idSeed: requireText(json, "idSeed", where),
        position: requireVector(json, "position", where),
        rotationY,
      };
    }
    case "addTalkingNpc": {
      const { line, ...talk } = readNpcLine(json, where);
      const after = json["afterSwitch"];
      if (after !== undefined && !isJsonObject(after)) {
        throw new Error(`${where}.afterSwitch must be an object with "line" (and "talk", "messageModel" if needed).`);
      }
      // The other balloons of a character of two or three balloons.
      const more = json["moreBalloons"] ?? [];
      if (!Array.isArray(more)) {
        throw new Error(`${where}.moreBalloons must be a list of { "key", "line" }.`);
      }
      const moreBalloons = more.map((entry: unknown, index): MoreBalloon => {
        const at = `${where}.moreBalloons[${index}]`;
        if (!isJsonObject(entry) || !(MORE_BALLOON_KEYS as readonly unknown[]).includes(entry["key"])) {
          throw new Error(`${at} must be { "key": ${MORE_BALLOON_KEYS.map((key) => `"${key}"`).join(" or ")}, "line": … }.`);
        }
        const { line: said, lines: saidLines } = readNpcLine({ ...entry, talk: "balloon" }, at);
        return { key: entry["key"] as MoreBalloonKey, line: said, lines: saidLines };
      });
      if (new Set(moreBalloons.map((balloon) => balloon.key)).size !== moreBalloons.length) {
        throw new Error(`${where}.moreBalloons names a balloon twice.`);
      }
      if (moreBalloons.length > 0 && talk.talk !== "balloon") {
        throw new Error(`${where}.moreBalloons: only a character that talks by balloons has other balloons.`);
      }
      // The third line of a conversation, with the first line's settings.
      const third = json["thirdLine"];
      if (third !== undefined && !isJsonObject(third)) {
        throw new Error(`${where}.thirdLine must be an object with "line" (and "lines" if needed).`);
      }
      if (third !== undefined && talk.talk !== "message") {
        throw new Error(`${where}.thirdLine: only a conversation (talk "message") has a third line.`);
      }
      const thirdLine = third === undefined ? null : readNpcLine({ ...third, talk: "message" }, `${where}.thirdLine`);
      const afterSwitch = after === undefined ? null : readNpcLine(after, `${where}.afterSwitch`);
      const set = readChanges(json, "set", where);
      const remove = readTextList(json, "remove", where).map((path) => parseFieldPath(path, `${where}.remove`));
      // A banana giver: a conversation of three lines, its dialogue, parameter file and actor chosen by the patcher.
      const givesBanana = readOptionalBoolean(json, "givesBanana", where);
      if (givesBanana) {
        if (talk.talk !== "message" || afterSwitch?.talk !== "message" || thirdLine === null) {
          throw new Error(
            `${where}.givesBanana: a banana giver talks by conversation (talk "message") and has the line it says as it ` +
              `gives ("afterSwitch", talk "message") and the one once DK has the banana ("thirdLine").`,
          );
        }
        const chosen = set.find(({ field }) => BANANA_GIVER_FIELDS.includes(String(field[0])) && field.length === 1);
        if (chosen !== undefined) {
          throw new Error(`${where}.set: the patcher chooses "${String(chosen.field[0])}" of a banana giver.`);
        }
      }
      // Sub-actors left out (the plain Void's flying pod): the patcher makes an actor of the mod and names it.
      const withoutSubActors = readTextList(json, "withoutSubActors", where);
      if (new Set(withoutSubActors).size !== withoutSubActors.length) {
        throw new Error(`${where}.withoutSubActors names a sub-actor twice.`);
      }
      // A silhouette of the author's own, for a voxel NPC: the patcher makes the character's actors, and chooses its class.
      const silhouette = json["silhouette"] === undefined ? null : readNpcSilhouette(json["silhouette"], `${where}.silhouette`);
      if (withoutSubActors.length > 0 && silhouette !== null) {
        throw new Error(`${where}: "withoutSubActors" and "silhouette" cannot be used together.`);
      }
      if (withoutSubActors.length > 0 || silhouette !== null) {
        const fields = ["UnitConfigName", "ObjectName", ...(silhouette === null ? [] : ["ParameterClassName", "UnitConfig.ParameterConfigName", "UnitConfig"])];
        const chosen = set.find(({ field }) => fields.includes(field.join(".")));
        if (chosen !== undefined) {
          const kind = withoutSubActors.length > 0 ? "without some of its sub-actors" : "with a silhouette of the mod";
          throw new Error(`${where}.set: the patcher chooses "${chosen.field.join(".")}" of a character ${kind}.`);
        }
      }
      // A scene shown by the conversation: its dialogue, parameter file and actor are chosen by the patcher.
      const scene = json["scene"] === undefined ? null : readNpcScene(json["scene"], `${where}.scene`);
      if (scene !== null) {
        if (talk.talk !== "message") {
          throw new Error(`${where}.scene: only a conversation (talk "message") can show a scene.`);
        }
        if (givesBanana || withoutSubActors.length > 0 || silhouette !== null) {
          throw new Error(`${where}: "scene" cannot be used with "givesBanana", "withoutSubActors" or "silhouette".`);
        }
        const chosen = set.find(({ field }) => BANANA_GIVER_FIELDS.slice(0, 2).includes(String(field[0])) && field.length === 1);
        if (chosen !== undefined) {
          throw new Error(`${where}.set: the patcher chooses "${String(chosen.field[0])}" of a character that shows a scene.`);
        }
      }
      const map = targetMap(json, "map", where, sublayer);
      return {
        operation: "addTalkingNpc",
        map,
        scenarios: readScenarioSelection(json, where, unsaid),
        // Absent: the character is one of the map's own.
        fromMap: json["fromMap"] === undefined ? null : requireStageName(json, "fromMap", where),
        copyOf: requireText(json, "copyOf", where),
        idSeed: requireText(json, "idSeed", where),
        moveTo: requireVector(json, "moveTo", where),
        line,
        ...talk,
        afterSwitch,
        thirdLine: thirdLine === null ? null : { line: thirdLine.line, lines: thirdLine.lines },
        givesBanana,
        moreBalloons,
        remove,
        withoutSubActors,
        silhouette,
        ...(scene === null ? {} : { scene }),
        set,
      };
    }
    case "useEnvEffect":
      return { operation: "useEnvEffect", map: requireStageName(json, "map", where), effect: requireEnvEffectName(json, "effect", where) };
    case "addVoxelNpcShape":
      return { operation: "addVoxelNpcShape", shape: requireVoxelNpcShape(json, "shape", where) };
    case "useEnvironmentProfile":
      return {
        operation: "useEnvironmentProfile",
        environment: requireEnvironmentName(json, "environment", where),
        name: requireEnvironmentName(json, "name", where),
        fromEnvironment: requireEnvironmentName(json, "fromEnvironment", where),
        profile: requireEnvironmentName(json, "profile", where),
        ...(json["kinds"] === undefined ? {} : { kinds: readEnvironmentKinds(json, where) }),
        ...(json["settings"] === undefined ? {} : { settings: readEnvironmentSettings(json, where) }),
        ...readNoGlow(json, where),
        ...readLevelGrading(json, where),
      };
    case "addPreloadEntries": {
      const entries = readTextList(json, "entries", where);
      if (entries.length === 0) {
        throw new Error(`${where}.entries must list at least one game path.`);
      }
      entries.forEach((entry, index) => requireSafePath({ entry }, "entry", `${where}.entries[${index}]`));
      return {
        operation: "addPreloadEntries",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        entries,
      };
    }
    case "addVoxelPiece": {
      const name = requireText(json, "name", where);
      if (!PIECE_NAME_PATTERN.test(name)) {
        throw new Error(`${where}.name must start with a letter and use only letters, digits and "_".`);
      }
      const comment = json["comment"];
      if (comment !== undefined && typeof comment !== "string") {
        throw new Error(`${where}.comment must be a text.`);
      }
      const baseActor = json["baseActor"];
      if (baseActor !== undefined && (typeof baseActor !== "string" || !STAGE_NAME_PATTERN.test(baseActor))) {
        throw new Error(`${where}.baseActor must be the name of a game terrain piece, such as "RaceLevelParts05".`);
      }
      const objectModel = readObjectModel(json, where);
      if (objectModel !== null && baseActor !== undefined) {
        throw new Error(`${where}: a piece takes its actor from "baseActor" or from "objectModel", not both.`);
      }
      const rotationY = json["rotationY"] ?? 0;
      if (typeof rotationY !== "number" || !Number.isFinite(rotationY)) {
        throw new Error(`${where}.rotationY must be a number of degrees.`);
      }
      const idSeed = requireText(json, "idSeed", where);
      const source = readPieceSource(json, where, idSeed);
      const palette = json["palette"];
      if (palette !== undefined && (typeof palette !== "string" || !PALETTE_NAME_PATTERN.test(palette))) {
        throw new Error(`${where}.palette must be the name of a game palette (a material preset), such as "MeltLevel00".`);
      }
      const removeActorDecor = json["removeActorDecor"];
      if (removeActorDecor !== undefined && typeof removeActorDecor !== "boolean") {
        throw new Error(`${where}.removeActorDecor must be true or false.`);
      }
      // A turned piece turns with its own rotation. A piece made of solids may take an object's actor (a Write block a
      // Script breaks: the actor of a game piece that breaks); the others are terrain.
      if (isTurnedSource(source) && (rotationY !== 0 || (objectModel !== null && source.kind !== "solids"))) {
        throw new Error(`${where}: a ${source.kind} piece turns with "${source.kind}.rotation" ("rotationY" stays 0)${source.kind === "solids" ? "" : " and is terrain"}.`);
      }
      return {
        operation: "addVoxelPiece",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        name,
        partsType: requireText(json, "partsType", where),
        baseActor: baseActor ?? null,
        objectModel,
        position: requireVector(json, "position", where),
        rotationY,
        idSeed,
        source,
        comment: comment ?? null,
        set: readChanges(json, "set", where),
        ...(palette === undefined ? {} : { palette }),
        ...(removeActorDecor === true ? { removeActorDecor } : {}),
      };
    }
    case "bakeVoxelShapes": {
      const shapes = json["shapes"];
      if (!Array.isArray(shapes) || shapes.length === 0) {
        throw new Error(`${where}.shapes must be a list with at least one shape.`);
      }
      return {
        operation: "bakeVoxelShapes",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        shapes: shapes.map((shape, index) => readShape(shape, `${where}.shapes[${index}]`, true)),
      };
    }
    case "removeObject":
      return {
        operation: "removeObject",
        map: targetMap(json, "map", where, sublayer),
        scenarios: readScenarioSelection(json, where, unsaid),
        list: requireText(json, "list", where),
        objectId: requireText(json, "objectId", where),
      };
    default:
      throw new Error(`${where}.operation "${kind}" is unknown. Known operations: ${KNOWN_OPERATIONS}.`);
  }
}

export function parseBnzon(text: string): BnzonPatch {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error: unknown) {
    throw new Error(`This .bnzon file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isJsonObject(json)) {
    throw new Error("A .bnzon file must contain one JSON object.");
  }
  if (json["format"] !== BNZON_FORMAT_NAME) {
    throw new Error(`This is not a .bnzon patch: its "format" must be "${BNZON_FORMAT_NAME}".`);
  }
  const formatVersion = json["formatVersion"];
  if (formatVersion !== BNZON_FORMAT_VERSION) {
    throw new Error(
      `This patch uses format version ${JSON.stringify(formatVersion)}; this tool reads version ${BNZON_FORMAT_VERSION}.`,
    );
  }
  const operations = json["operations"];
  if (!Array.isArray(operations)) {
    throw new Error("patch.operations must be a list.");
  }
  if (operations.length > OPERATIONS_MAX) {
    throw new Error(`patch.operations has ${operations.length} operations; ${OPERATIONS_MAX} at most.`);
  }
  checkTexts(json, "patch");
  // A "map" patch changes one game map; a "sublayer" patch is a new floor, which the patcher places (no map, no scenario).
  const kind = json["kind"] ?? "map";
  if (kind !== "map" && kind !== "sublayer") {
    throw new Error('patch.kind must be "map" (the patch changes a game map) or "sublayer" (a new floor the patcher places).');
  }
  const isSublayer = kind === "sublayer";
  let map: string;
  let scenario: number;
  let scenarios: readonly number[];
  // The scenarios an operation changes when it does not say: the ones the patch lists, or all of them.
  let unsaid: ScenarioSelection = "all";
  let tunnels: BnzonPatch["tunnels"];
  let floorBoxes: PatchFloorBoxes | null = null;
  let introCamera: Vector3 | undefined;
  let introCameraSet: Readonly<Record<string, unknown>> | undefined;
  let introSet: Readonly<Record<string, unknown>> | undefined;
  let introPreload: readonly string[] | undefined;
  let introRail: IntroRail | undefined;
  let returnCamera: Vector3 | undefined;
  let returnRail: IntroRail | undefined;
  let environment: PatchEnvironment | undefined;
  let envEffect: PatchEnvEffect | undefined;
  if (isSublayer) {
    if (json["map"] !== undefined || json["scenario"] !== undefined) {
      throw new Error("A sublayer patch names no map and no scenario: the patcher places the sublayer under the last floor.");
    }
    map = SUBLAYER_MAP;
    scenario = 1;
    scenarios = [1];
    const arrival = readPatchTunnel(json["arrival"], "patch.arrival");
    if (arrival.position.some((value) => value !== 0)) {
      throw new Error("patch.arrival.position must be 0, 0, 0: a sublayer's places are relative to its arrival tunnel.");
    }
    tunnels = { arrival, exit: readPatchTunnel(json["exit"], "patch.exit") };
    floorBoxes = readFloorBoxes(json);
    const camera = json["introCamera"];
    if (camera !== undefined) {
      if (!isJsonObject(camera)) {
        throw new Error('patch.introCamera must be an object { "position": {X, Y, Z} }.');
      }
      introCamera = requireVector(camera, "position", "patch.introCamera");
      if (camera["cameraSet"] !== undefined) {
        // Checked now as a copy's (the intro's copy reads it again when the sublayer is placed).
        readCameraSet(camera, "patch.introCamera");
        introCameraSet = camera["cameraSet"] as Record<string, unknown>;
      }
      if (camera["set"] !== undefined) {
        if (!isJsonObject(camera["set"])) {
          throw new Error('patch.introCamera.set must be an object { "field.path": value }.');
        }
        introSet = camera["set"];
      }
      if (camera["rail"] !== undefined) {
        introRail = readIntroRail(camera["rail"], "patch.introCamera.rail");
      }
      const preload = camera["preload"];
      if (preload !== undefined) {
        if (!Array.isArray(preload) || preload.some((entry) => typeof entry !== "string" || !/^Pack\/Actor\/[A-Za-z0-9_]+\.pack$/.test(entry))) {
          throw new Error('patch.introCamera.preload must be a list of "Pack/Actor/<name>.pack".');
        }
        introPreload = preload as string[];
      }
    }
    const back = json["returnCamera"];
    if (back !== undefined) {
      if (!isJsonObject(back)) {
        throw new Error('patch.returnCamera must be an object { "position": {X, Y, Z}, "rail": { "keys": [ … ], "duration": steps } }.');
      }
      returnCamera = requireVector(back, "position", "patch.returnCamera");
      returnRail = readIntroRail(back["rail"] ?? null, "patch.returnCamera.rail");
    }
    if (json["envEffect"] !== undefined) {
      envEffect = json["envEffect"] === "none" ? "none" : requireEnvEffectName(json, "envEffect", "patch");
    }
    const mood = json["environment"];
    if (mood !== undefined) {
      if (!isJsonObject(mood)) {
        throw new Error('patch.environment must be an object { "from": "<level>", "profile": "<profile>", "kinds": [ … ] }.');
      }
      environment = {
        from: requireEnvironmentName(mood, "from", "patch.environment"),
        profile: requireEnvironmentName(mood, "profile", "patch.environment"),
        ...(mood["kinds"] === undefined ? {} : { kinds: readEnvironmentKinds(mood, "patch.environment") }),
        ...(mood["settings"] === undefined ? {} : { settings: readEnvironmentSettings(mood, "patch.environment") }),
        ...readNoGlow(mood, "patch.environment"),
        ...readLevelGrading(mood, "patch.environment"),
      };
    }
  } else {
    if (json["environment"] !== undefined) {
      throw new Error("patch.environment is a sublayer's: a map patch has no floor of its own.");
    }
    if (json["envEffect"] !== undefined) {
      throw new Error("patch.envEffect is a sublayer's: a map patch has no floor of its own.");
    }
    if (json["introCamera"] !== undefined) {
      throw new Error("patch.introCamera is a sublayer's: a map patch has no floor intro of its own.");
    }
    if (json["returnCamera"] !== undefined) {
      throw new Error("patch.returnCamera is a sublayer's: a map patch has no floor intro of its own.");
    }
    if (typeof json["map"] !== "string") {
      throw new Error('patch.map must name the one map this patch changes, such as "RaceLevelStage".');
    }
    map = requireStageName(json, "map", "patch");
    const scenarioValue = json["scenario"];
    const listed = Array.isArray(scenarioValue) ? scenarioValue : [scenarioValue];
    const numbers = listed.filter(isScenarioNumber).filter((number) => number <= 99);
    const [opened] = numbers;
    if (opened === undefined || new Set(numbers).size !== listed.length) {
      throw new Error("patch.scenario must be a scenario's number (from 1 to 99), or a list of them: the first is the one the editor opens.");
    }
    scenario = opened;
    scenarios = [...numbers].sort((first, second) => first - second);
    if (Array.isArray(scenarioValue)) {
      unsaid = scenarios;
    }
    // A game layer may declare a tunnel or two (in its map's places), which the patcher makes.
    const optionalTunnel = (key: string): PatchTunnel | null => (json[key] === undefined ? null : readPatchTunnel(json[key], `patch.${key}`));
    tunnels = { arrival: optionalTunnel("arrival"), exit: optionalTunnel("exit") };
  }
  // The creation's version, description, contact and website: optional texts.
  const optionalText = (key: string, longest: number): string | null => {
    const value = json[key];
    if (value === undefined || value === null) {
      return null;
    }
    if (typeof value !== "string") {
      throw new Error(`patch.${key} must be a text when it is given.`);
    }
    if (value.length > longest) {
      throw new Error(`patch.${key} has ${value.length} characters; ${longest} at most.`);
    }
    return value;
  };
  const version = optionalText("version", 50);
  if (version !== null) {
    checkShownName(version, "patch.version", 50);
  }
  const description = optionalText("description", 10_000);
  const contact = optionalText("contact", 1000);
  const website = optionalText("website", 1000);
  const releaseNotes = optionalText("releaseNotes", 10_000);
  // How many layers the creation makes; patches written before this field make 1.
  const layerCount = json["layerCount"] ?? 1;
  if (typeof layerCount !== "number" || !Number.isInteger(layerCount) || layerCount < 1 || layerCount > 99) {
    throw new Error("patch.layerCount must be how many layers the creation makes: a whole number from 1 to 99.");
  }
  // The layers' names: optional, at most one per layer.
  const namesValue = json["sublayerNames"] ?? [];
  if (!Array.isArray(namesValue) || !namesValue.every((name): name is string => typeof name === "string")) {
    throw new Error("patch.sublayerNames must be a list of texts when it is given.");
  }
  if (namesValue.length > layerCount) {
    throw new Error(`patch.sublayerNames gives ${namesValue.length} names for ${layerCount} layer(s).`);
  }
  const sublayerNames: readonly string[] = namesValue.map((name, index) => checkShownName(name, `patch.sublayerNames[${index}]`, 200));
  // Risky: a patch that changes the game's own content (the editor warns); not risky when it does not say.
  const risky = json["risky"] ?? false;
  if (typeof risky !== "boolean") {
    throw new Error("patch.risky must be true or false when it is given.");
  }
  const shownName = (key: string, longest: number): string => checkShownName(requireText(json, key, "patch"), `patch.${key}`, longest);
  const remix = readRemix(json["remix"], "patch.remix", 0);
  const read = operations.map((operation, index) => readOperation(operation, `operations[${index}]`, isSublayer, unsaid));
  read.forEach((operation, index) => {
    const changed = changedMapOf(operation);
    if (changed !== null && changed !== map) {
      throw new Error(
        `operations[${index}] (${operation.operation}) changes the map "${changed}", but this patch only changes ` +
          `"${map}" (its "map"). A patch changes one map only.`,
      );
    }
  });
  return {
    formatVersion,
    kind,
    tunnels,
    floorBoxes,
    ...(introCamera === undefined ? {} : { introCamera }),
    ...(introCameraSet === undefined ? {} : { introCameraSet }),
    ...(introSet === undefined ? {} : { introSet }),
    ...(introPreload === undefined ? {} : { introPreload }),
    ...(introRail === undefined ? {} : { introRail }),
    ...(returnCamera === undefined ? {} : { returnCamera }),
    ...(returnRail === undefined ? {} : { returnRail }),
    ...(environment === undefined ? {} : { environment }),
    ...(envEffect === undefined ? {} : { envEffect }),
    recompVersion: shownName("recompVersion", 100),
    game: shownName("game", 200),
    gameVersion: shownName("gameVersion", 100),
    tool: shownName("tool", 200),
    name: shownName("name", 200),
    author: shownName("author", 200),
    version,
    description,
    contact,
    website,
    releaseNotes,
    idNamespace: shownName("idNamespace", 1000),
    map,
    scenario,
    scenarios,
    layerCount,
    sublayerNames,
    risky,
    remix,
    operations: read,
  };
}
