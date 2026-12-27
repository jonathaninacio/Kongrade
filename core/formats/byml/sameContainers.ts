/**
 * Finds the lists and the objects of a document that have the same content. The game writes such a content once, and
 * uses it in several places. It makes a large map three times smaller.
 */

import type { BymlArray, BymlHash, BymlValue } from "./bymlTypes.ts";
import { compareUtf8 } from "./utf8Order.ts";

export type BymlContainer = BymlArray | BymlHash;

/** A number for each list and object. Two of them that have the same content have the same number. */
export type ContainerNumbers = ReadonlyMap<BymlContainer, number>;

/** The fields of an object, in the order of the file. */
export function sortedFields({ entries }: BymlHash): (readonly [string, BymlValue])[] {
  return [...entries].sort(([first], [second]) => compareUtf8(first, second));
}

export function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("hex");
}

export function numberContainers(root: BymlContainer): ContainerNumbers {
  const numbers = new Map<BymlContainer, number>();
  const known = new Map<string, number>();
  // Each value gets a number. A container is described with the numbers of its values, so its description is always
  // short.
  const numberOf = (value: BymlValue): number => {
    const description = describe(value, numberOf);
    const number = known.get(description) ?? known.size;
    known.set(description, number);
    if (typeof value !== "string" && (value.kind === "array" || value.kind === "hash")) {
      numbers.set(value, number);
    }
    return number;
  };
  numberOf(root);
  return numbers;
}

/** A text that is the same for two values only when they are the same. The first letter says the kind of the value. */
function describe(value: BymlValue, numberOf: (value: BymlValue) => number): string {
  if (typeof value === "string") {
    return `t${JSON.stringify(value)}`;
  }
  switch (value.kind) {
    case "scalar":
      return `s${value.typeCode}:${bytesToHex(value.bytes)}`;
    case "binary":
      return `b${bytesToHex(value.data)}`;
    case "array":
      return `l${value.items.map(numberOf).join(",")}`;
    case "hash":
      return `d${sortedFields(value)
        .map(([name, field]) => `${JSON.stringify(name)}=${numberOf(field)}`)
        .join(",")}`;
  }
}
