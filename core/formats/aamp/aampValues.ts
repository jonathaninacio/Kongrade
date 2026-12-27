/**
 * Reads and changes the numbers of an AAMP document.
 */

import { isJsonList } from "../json.ts";
import { type AampDocument, type AampList, type AampObject, type AampParameter, hashText, PARAMETER_TYPE } from "./aampTypes.ts";

/** A new value: a number, true or false, or the numbers of a colour or of a point. */
export type AampValue = number | boolean | readonly number[];

/** How many numbers a value of each type has, for the types made of decimal numbers. */
const FLOAT_COUNTS: ReadonlyMap<number, number> = new Map([
  [PARAMETER_TYPE.float, 1],
  [PARAMETER_TYPE.twoFloats, 2],
  [PARAMETER_TYPE.threeFloats, 3],
  [PARAMETER_TYPE.fourFloats, 4],
  [PARAMETER_TYPE.colour, 4],
  [PARAMETER_TYPE.quaternion, 4],
]);

/** The decimal numbers of a parameter. It is undefined when its type has none. */
export function floatsOf({ type, value }: AampParameter): number[] | undefined {
  const count = FLOAT_COUNTS.get(type);
  if (count === undefined || typeof value === "string") {
    return undefined;
  }
  const view = new DataView(value.buffer, value.byteOffset, value.byteLength);
  return Array.from({ length: count }, (_, index) => view.getFloat32(index * 4, true));
}

/** Changes the parameters named by `values`, by their hash. The document must have all of them. */
export function withAampValues(document: AampDocument, values: ReadonlyMap<number, AampValue>): AampDocument {
  const missing = new Set(values.keys());
  const changedParameter = (parameter: AampParameter): AampParameter => {
    const value = values.get(parameter.hash);
    if (value === undefined) {
      return parameter;
    }
    missing.delete(parameter.hash);
    return { ...parameter, value: bytesOf(parameter, value) };
  };
  const changedObject = (object: AampObject): AampObject => ({ ...object, parameters: object.parameters.map(changedParameter) });
  const changedList = (list: AampList): AampList => ({ ...list, lists: list.lists.map(changedList), objects: list.objects.map(changedObject) });
  const root = changedList(document.root);
  if (missing.size > 0) {
    throw new Error(`no setting ${[...missing].map(hashText).join(", ")} in this file.`);
  }
  return { ...document, root };
}

/** The bytes of a new value. A value that the type of the parameter cannot have is refused. */
function bytesOf({ hash, type }: AampParameter, value: AampValue): Uint8Array {
  const refusal = (wanted: string): Error => new Error(`the setting ${hashText(hash)} takes ${wanted}.`);
  switch (type) {
    case PARAMETER_TYPE.boolean:
      if (typeof value !== "boolean") {
        throw refusal("true or false");
      }
      return new Uint8Array(Uint32Array.of(value ? 1 : 0).buffer);
    case PARAMETER_TYPE.wholeNumber:
      if (typeof value !== "number" || !Number.isInteger(value)) {
        throw refusal("a whole number");
      }
      return new Uint8Array(Int32Array.of(value).buffer);
    case PARAMETER_TYPE.positiveWholeNumber:
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
        throw refusal("a whole number");
      }
      return new Uint8Array(Uint32Array.of(value).buffer);
    default: {
      const count = FLOAT_COUNTS.get(type);
      if (count === undefined) {
        throw refusal("a value this tool cannot write");
      }
      const numbers = floatsIn(value, type === PARAMETER_TYPE.float);
      if (numbers.length !== count || !numbers.every(Number.isFinite)) {
        throw refusal(count === 1 ? "a number" : `${count} numbers`);
      }
      return new Uint8Array(Float32Array.from(numbers).buffer);
    }
  }
}

/** The decimal numbers of a new value. A type with only one number takes a number, and the others take a list. */
function floatsIn(value: AampValue, isOneNumber: boolean): readonly number[] {
  if (isOneNumber) {
    return typeof value === "number" ? [value] : [];
  }
  return isJsonList(value) ? value : [];
}
