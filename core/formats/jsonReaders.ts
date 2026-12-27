/**
 * Reads the fields of an object of a JSON text, one by one. Each reader checks a value, or stops with an error that
 * says where the problem is.
 *
 * `fieldsOf` gives the fields of an object to the readers. The functions after it make the readers that many files
 * need.
 */

import type { Vector3 } from "../geometry/vector3.ts";
import { isJsonList, type JsonObject, type JsonValue } from "./json.ts";
import { type NumberLimits, requireJsonList, requireJsonObject, requireNumberIn, requireOneOf, requireThreeNumbers, requireWholeNumberIn } from "./readJson.ts";

/** `where` is the place of the value, such as "document.placements[3].label". */
export type JsonReader<Value> = (value: JsonValue | undefined, where: string) => Value;

export interface JsonFields {
  /** Reads a field. The reader of the field says what happens when it is not there. */
  readonly read: <Value>(name: string, reader: JsonReader<Value>) => Value;
  /** Reads a field that can be missing. The answer is then undefined. */
  readonly readIfGiven: <Value>(name: string, reader: JsonReader<Value>) => Value | undefined;
}

export function fieldsOf(value: JsonValue | undefined, where: string, shape = "an object"): JsonFields {
  return readersOf(requireJsonObject(value, where, shape), `${where}.`);
}

/** The same for an object that comes alone. The errors only say the name of the field. */
export function ownFieldsOf(json: JsonObject): JsonFields {
  return readersOf(json, "");
}

function readersOf(json: JsonObject, start: string): JsonFields {
  const read = <Value>(name: string, reader: JsonReader<Value>): Value => reader(json[name], `${start}${name}`);
  return { read, readIfGiven: (name, reader) => (json[name] === undefined ? undefined : read(name, reader)) };
}

export function numberIn(limits: NumberLimits): JsonReader<number> {
  return (value, where) => requireNumberIn(value, where, limits);
}

export function wholeNumberIn(limits: NumberLimits): JsonReader<number> {
  return (value, where) => requireWholeNumberIn(value, where, limits);
}

export function oneOf<Choice extends string | number>(choices: readonly Choice[]): JsonReader<Choice> {
  return (value, where) => requireOneOf(choices, value, where);
}

export function threeNumbersIn(limits: NumberLimits): JsonReader<Vector3> {
  return (value, where) => requireThreeNumbers(value, where, limits);
}

/** Three numbers of any size. */
export function readThreeNumbers(value: JsonValue | undefined, where: string): Vector3 {
  const [x, y, z] = isJsonList(value) && value.length === 3 ? value : [];
  if (!isNumber(x) || !isNumber(y) || !isNumber(z)) {
    throw new Error(`${where} must be three numbers.`);
  }
  return [x, y, z];
}

export function readNumber(value: JsonValue | undefined, where: string): number {
  if (!isNumber(value)) {
    throw new Error(`${where} must be a number.`);
  }
  return value;
}

function isNumber(value: JsonValue | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function readYesOrNo(value: JsonValue | undefined, where: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${where} must be true or false.`);
  }
  return value;
}

/** A text of any length. */
export function readText(value: JsonValue | undefined, where: string): string {
  if (typeof value !== "string") {
    throw new Error(`${where} must be a text.`);
  }
  return value;
}

/** A text that can be empty. */
export function textUpTo(longest: number): JsonReader<string> {
  return (value, where) => {
    if (typeof value !== "string" || value.length > longest) {
      throw new Error(`${where} must be a text of ${longest} characters at most.`);
    }
    return value;
  };
}

/** A text that is not empty. */
export function filledTextUpTo(longest: number): JsonReader<string> {
  return (value, where) => {
    if (typeof value !== "string" || value.length === 0 || value.length > longest) {
      throw new Error(`${where} must be a text of 1 to ${longest} characters.`);
    }
    return value;
  };
}

/** A text that has a given form. `shape` ends the sentence of the error: "a material slot, such as "Snow_Type_00"". */
export function textLike(pattern: RegExp, shape: string): JsonReader<string> {
  return (value, where) => {
    if (typeof value !== "string" || !pattern.test(value)) {
      throw new Error(`${where} must be ${shape}.`);
    }
    return value;
  };
}

/** The reader also accepts null, and gives it back. */
export function orNull<Value>(reader: JsonReader<Value>): JsonReader<Value | null> {
  return (value, where) => (value === null ? null : reader(value, where));
}

/** A list where `reader` reads each item. */
export function listOf<Item>(reader: JsonReader<Item>, longest = Infinity): JsonReader<Item[]> {
  return (value, where) => {
    const list = requireJsonList(value, where, "a list");
    if (list.length > longest) {
      throw new Error(`${where} must be a list of ${longest} items at most.`);
    }
    return list.map((item, index) => reader(item, `${where}[${index}]`));
  };
}

/** An object with any names. `readName` checks each name, and `readValue` each value. */
export function tableOf<Value>(readName: JsonReader<string>, readValue: JsonReader<Value>, shape: string): JsonReader<Record<string, Value>> {
  return (value, where) => {
    const entries = Object.entries(requireJsonObject(value, where, shape));
    return Object.fromEntries(entries.map(([name, item]) => [readName(name, `${where} (a name)`), readValue(item, `${where}.${name}`)]));
  };
}
