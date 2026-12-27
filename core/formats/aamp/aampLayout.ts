/**
 * Where each value is in an AAMP file. The reader and the writer both use these places, so they always agree.
 *
 * The file has, in this order: the header, the name of its type, the lists, the objects, the parameters, the values and
 * the texts. The lists that are in the same list follow each other. It is the same for the objects and for the
 * parameters.
 *
 * ⚠️ A list says where its children are from its own place, in steps of 4 bytes. The objects and the parameters do the
 * same.
 */

import { PARAMETER_TYPE } from "./aampTypes.ts";

export const MAGIC = "AAMP";
export const VERSION = 2;
/** In the flags of the file: its numbers are little-endian. */
export const LITTLE_ENDIAN_FLAG = 1;
export const STEP = 4;

export const HEADER = {
  size: 0x30,
  version: 0x04,
  flags: 0x08,
  fileSize: 0x0c,
  pioVersion: 0x10,
  typeNameSize: 0x14,
  listCount: 0x18,
  objectCount: 0x1c,
  parameterCount: 0x20,
  valuesSize: 0x24,
  textsSize: 0x28,
} as const;

export const LIST = { size: 12, hash: 0, firstList: 4, listCount: 6, firstObject: 8, objectCount: 10 } as const;
export const OBJECT = { size: 8, hash: 0, firstParameter: 4, parameterCount: 6 } as const;
/** The place of the value has 3 bytes, and the type has the last one. */
export const PARAMETER = { size: 8, hash: 0, valueAndType: 4 } as const;
/** The highest place that these 3 bytes can have. */
export const LAST_VALUE_STEP = 0xffffff;

/**
 * The size of a value of each type, in bytes. The texts and the lists are not there, because each one has its own size.
 */
export const VALUE_SIZES: ReadonlyMap<number, number> = new Map([
  [PARAMETER_TYPE.boolean, 4],
  [PARAMETER_TYPE.float, 4],
  [PARAMETER_TYPE.wholeNumber, 4],
  [PARAMETER_TYPE.positiveWholeNumber, 4],
  [PARAMETER_TYPE.twoFloats, 8],
  [PARAMETER_TYPE.threeFloats, 12],
  [PARAMETER_TYPE.fourFloats, 16],
  [PARAMETER_TYPE.colour, 16],
  [PARAMETER_TYPE.quaternion, 16],
  [PARAMETER_TYPE.oneCurve, 0x80],
  [PARAMETER_TYPE.twoCurves, 2 * 0x80],
  [PARAMETER_TYPE.threeCurves, 3 * 0x80],
  [PARAMETER_TYPE.fourCurves, 4 * 0x80],
]);

/** The size of an item of each type of list. The length of a list is just before its first item. */
export const ITEM_SIZES: ReadonlyMap<number, number> = new Map([
  [PARAMETER_TYPE.wholeNumberList, 4],
  [PARAMETER_TYPE.floatList, 4],
  [PARAMETER_TYPE.positiveWholeNumberList, 4],
  [PARAMETER_TYPE.byteList, 1],
]);
export const LENGTH_SIZE = 4;

export const TEXT_TYPES: ReadonlySet<number> = new Set([PARAMETER_TYPE.text32, PARAMETER_TYPE.text64, PARAMETER_TYPE.text256, PARAMETER_TYPE.text]);
