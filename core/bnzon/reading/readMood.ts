/**
 * Reads what a patch says of the mood of a place:
 * - the files that it takes from a level;
 * - the settings that it changes;
 * - the effect in the air, such as rain, snow or leaves in the wind.
 */

import { isJsonList, isJsonObject, type JsonObject, type JsonValue } from "../../formats/json.ts";
import type { EnvironmentSettings, EnvironmentSettingValue, MoodChanges } from "../moodTypes.ts";
import { ifGiven, readTextList, requireText } from "./readField.ts";

/** The name of a level or of one of its moods ("RaceLevel", "forestlevel_f03"). */
const MOOD_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
/** The kind of a file of a mood ("bprojgfxbase"). */
const FILE_KIND_PATTERN = /^b[a-z]+$/;
/** The name of a setting, as the file keeps it. */
const SETTING_NAME_PATTERN = /^[0-9a-f]{8}$/;
const EFFECT_NAME_PATTERN = /^EnvEffect[A-Za-z0-9_]{1,64}$/;

/** The name of an ambient effect of the game, such as "EnvEffectIceLevelBlizzard". */
export function requireEnvEffectName(object: JsonObject, key: string, where: string): string {
  const value = object[key];
  if (typeof value !== "string" || !EFFECT_NAME_PATTERN.test(value)) {
    throw new Error(`${where}.${key} must be "none" or an ambient effect of the game, such as "EnvEffectIceLevelBlizzard".`);
  }
  return value;
}

/** The name of a level or of one of its moods. */
export function requireMoodName(object: JsonObject, key: string, where: string): string {
  const name = requireText(object, key, where);
  if (!MOOD_NAME_PATTERN.test(name)) {
    throw new Error(`${where}.${key} must use only letters, digits and "_".`);
  }
  return name;
}

/** What a mood changes in the files that it takes. */
export function readMoodChanges(object: JsonObject, where: string): MoodChanges {
  return {
    kinds: ifGiven(object, "kinds", () => readFileKinds(object, where)),
    settings: ifGiven(object, "settings", (settings) => readSettings(settings, `${where}.settings`)),
    noGlow: ifGiven(object, "noGlow", (value) => requireTrue(value, `${where}.noGlow`, "the glow kept")),
    levelGrading: ifGiven(object, "levelGrading", (value) => requireTrue(value, `${where}.levelGrading`, "the colours of the mood that it takes")),
  };
}

/** A field that the file gives only to say "true". `otherwise` tells the user what its absence means. */
function requireTrue(value: JsonValue, where: string, otherwise: string): true {
  if (value !== true) {
    throw new Error(`${where} must be true, or absent (${otherwise}).`);
  }
  return value;
}

function readFileKinds(object: JsonObject, where: string): string[] {
  const kinds = readTextList(object, "kinds", where);
  if (kinds.length === 0 || new Set(kinds).size !== kinds.length || !kinds.every((kind) => FILE_KIND_PATTERN.test(kind))) {
    throw new Error(`${where}.kinds must list file kinds of an environment profile, each once (such as "baglccr", "bprojgfxbase").`);
  }
  return kinds;
}

function readSettings(json: JsonValue, where: string): EnvironmentSettings {
  const wrongShape = new Error(`${where} must be { "<kind>": { "<setting's hash, 8 hex digits>": a number, true or false, or 2 to 4 numbers } }.`);
  const entriesOf = (value: JsonValue | undefined, names: RegExp): [string, JsonValue | undefined][] => {
    const entries = isJsonObject(value) ? Object.entries(value) : [];
    if (entries.length === 0 || !entries.every(([name]) => names.test(name))) {
      throw wrongShape;
    }
    return entries;
  };
  const readSetting = (value: JsonValue | undefined): EnvironmentSettingValue => {
    if (!isSettingValue(value)) {
      throw wrongShape;
    }
    return value;
  };
  return Object.fromEntries(
    entriesOf(json, FILE_KIND_PATTERN).map(([kind, settings]) => [
      kind,
      Object.fromEntries(entriesOf(settings, SETTING_NAME_PATTERN).map(([name, value]) => [name, readSetting(value)])),
    ]),
  );
}

function isSettingValue(value: JsonValue | undefined): value is EnvironmentSettingValue {
  if (isJsonList(value)) {
    return value.length >= 2 && value.length <= 4 && value.every(isFiniteNumber);
  }
  return typeof value === "boolean" || isFiniteNumber(value);
}

function isFiniteNumber(value: JsonValue | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
