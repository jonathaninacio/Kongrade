/**
 * The settings files of the game named AAMP. The light, the mist and the colours of the levels are in such files.
 *
 * A file is a tree. A list has other lists and objects, and an object has parameters. A parameter is a value, such as a
 * number, a colour or a text. The names are not in the file: it only has a number computed from each name, its hash.
 */

import { crc32 } from "node:zlib";

/** What a parameter can be, with the number that the files have for it. */
export const PARAMETER_TYPE = {
  boolean: 0,
  float: 1,
  wholeNumber: 2,
  twoFloats: 3,
  threeFloats: 4,
  fourFloats: 5,
  colour: 6,
  text32: 7,
  text64: 8,
  oneCurve: 9,
  twoCurves: 10,
  threeCurves: 11,
  fourCurves: 12,
  wholeNumberList: 13,
  floatList: 14,
  text256: 15,
  quaternion: 16,
  positiveWholeNumber: 17,
  positiveWholeNumberList: 18,
  byteList: 19,
  text: 20,
} as const;

export interface AampParameter {
  readonly hash: number;
  /** One of `PARAMETER_TYPE`. */
  readonly type: number;
  /** A text, or the bytes of any other value as they are in the file. The bytes of a list start with its length. */
  readonly value: string | Uint8Array;
}

export interface AampObject {
  readonly hash: number;
  readonly parameters: readonly AampParameter[];
}

export interface AampList {
  readonly hash: number;
  readonly lists: readonly AampList[];
  readonly objects: readonly AampObject[];
}

export interface AampDocument {
  readonly version: number;
  readonly flags: number;
  readonly pioVersion: number;
  /** What the file is for, such as "genv" for the list of the moods of a level. */
  readonly typeName: string;
  readonly root: AampList;
}

export function aampHash(name: string): number {
  return crc32(name) >>> 0;
}

/** A hash as it is written in the messages and in the patches: eight digits, such as "63aadc70". */
export function hashText(hash: number): string {
  return (hash >>> 0).toString(16).padStart(8, "0");
}
