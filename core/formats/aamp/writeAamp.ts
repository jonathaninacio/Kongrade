/**
 * Writes an AAMP file.
 */

import { ByteWriter } from "../../binary/ByteWriter.ts";
import { HEADER, ITEM_SIZES, LAST_VALUE_STEP, LENGTH_SIZE, LIST, MAGIC, OBJECT, PARAMETER, STEP } from "./aampLayout.ts";
import type { AampDocument, AampList, AampObject, AampParameter } from "./aampTypes.ts";

/** The highest place that the 2 bytes of a list or of an object can have. */
const LAST_CHILD_STEP = 0xffff;

/** All the lists, objects and parameters of a document, in the order of the file. */
interface Entries {
  readonly lists: readonly AampList[];
  readonly objects: readonly AampObject[];
  readonly parameters: readonly AampParameter[];
}

/** Where the entries of each kind start in the file. */
interface EntryPlaces {
  readonly lists: number;
  readonly objects: number;
  readonly parameters: number;
}

export function writeAamp(document: AampDocument): Uint8Array {
  const entries = entriesOf(document.root);
  const file = new ByteWriter();
  file.writeZeros(HEADER.size);
  writeText(file, document.typeName);
  const typeNameSize = file.size - HEADER.size;
  const places: EntryPlaces = {
    lists: file.reserve(entries.lists.length * LIST.size),
    objects: file.reserve(entries.objects.length * OBJECT.size),
    parameters: file.reserve(entries.parameters.length * PARAMETER.size),
  };
  writeLists(file, entries.lists, places);
  writeObjects(file, entries.objects, places);
  const valuesAt = file.size;
  const valuePlaces = writeValues(file, entries.parameters);
  const textsAt = file.size;
  const textPlaces = writeTexts(file, entries.parameters);
  entries.parameters.forEach((parameter, index) => {
    const valueAt = typeof parameter.value === "string" ? textPlaces.get(parameter.value) : valuePlaces[index];
    writeParameter(file, places.parameters + index * PARAMETER.size, parameter, valueAt ?? 0);
  });

  file.setBytesAt(0, new TextEncoder().encode(MAGIC));
  const header: (readonly [number, number])[] = [
    [HEADER.version, document.version],
    [HEADER.flags, document.flags],
    [HEADER.fileSize, file.size],
    [HEADER.pioVersion, document.pioVersion],
    [HEADER.typeNameSize, typeNameSize],
    [HEADER.listCount, entries.lists.length],
    [HEADER.objectCount, entries.objects.length],
    [HEADER.parameterCount, entries.parameters.length],
    [HEADER.valuesSize, textsAt - valuesAt],
    [HEADER.textsSize, file.size - textsAt],
  ];
  header.forEach(([place, value]) => file.setUint32At(place, value));
  return file.toBytes();
}

/** The lists come level by level, so the lists that are in the same list follow each other. */
function entriesOf(root: AampList): Entries {
  const lists: AampList[] = [root];
  // The loop also visits the lists that it adds.
  for (const list of lists) {
    lists.push(...list.lists);
  }
  const objects = lists.flatMap((list) => list.objects);
  return { lists, objects, parameters: objects.flatMap((object) => object.parameters) };
}

function writeText(file: ByteWriter, text: string): void {
  file.writeBytes(new TextEncoder().encode(text));
  file.writeUint8(0);
  file.alignTo(STEP);
}

/** The number of steps from an entry to what it has. */
function stepsBetween(entry: number, target: number, last: number): number {
  const steps = (target - entry) / STEP;
  if (steps < 0 || steps > last) {
    throw new Error("This AAMP document is too large to write.");
  }
  return steps;
}

/** The place of the children of an entry, from this entry. It is 0 when there are none. */
function stepsToChildren(entry: number, childCount: number, first: number): number {
  return childCount === 0 ? 0 : stepsBetween(entry, first, LAST_CHILD_STEP);
}

function writeLists(file: ByteWriter, lists: readonly AampList[], places: EntryPlaces): void {
  // The first list of the file is the root. It is in no other list.
  let nextList = places.lists + LIST.size;
  let nextObject = places.objects;
  lists.forEach((list, index) => {
    const at = places.lists + index * LIST.size;
    file.setUint32At(at + LIST.hash, list.hash);
    file.setUint16At(at + LIST.firstList, stepsToChildren(at, list.lists.length, nextList));
    file.setUint16At(at + LIST.listCount, list.lists.length);
    file.setUint16At(at + LIST.firstObject, stepsToChildren(at, list.objects.length, nextObject));
    file.setUint16At(at + LIST.objectCount, list.objects.length);
    nextList += list.lists.length * LIST.size;
    nextObject += list.objects.length * OBJECT.size;
  });
}

function writeObjects(file: ByteWriter, objects: readonly AampObject[], places: EntryPlaces): void {
  let nextParameter = places.parameters;
  objects.forEach((object, index) => {
    const at = places.objects + index * OBJECT.size;
    file.setUint32At(at + OBJECT.hash, object.hash);
    file.setUint16At(at + OBJECT.firstParameter, stepsToChildren(at, object.parameters.length, nextParameter));
    file.setUint16At(at + OBJECT.parameterCount, object.parameters.length);
    nextParameter += object.parameters.length * PARAMETER.size;
  });
}

/**
 * Writes the values that are not texts. The result is the place of each value. The place of a list is the one of its
 * first item.
 */
function writeValues(file: ByteWriter, parameters: readonly AampParameter[]): (number | undefined)[] {
  return parameters.map(({ type, value }) => {
    if (typeof value === "string") {
      return undefined;
    }
    const place = file.size + (ITEM_SIZES.has(type) ? LENGTH_SIZE : 0);
    file.writeBytes(value);
    file.alignTo(STEP);
    return place;
  });
}

/** Writes each text once, and gives their places. */
function writeTexts(file: ByteWriter, parameters: readonly AampParameter[]): Map<string, number> {
  const places = new Map<string, number>();
  for (const { value } of parameters) {
    if (typeof value === "string" && !places.has(value)) {
      places.set(value, file.size);
      writeText(file, value);
    }
  }
  return places;
}

function writeParameter(file: ByteWriter, at: number, { hash, type }: AampParameter, valueAt: number): void {
  file.setUint32At(at + PARAMETER.hash, hash);
  file.setUint32At(at + PARAMETER.valueAndType, ((type & 0xff) << 24) | stepsBetween(at, valueAt, LAST_VALUE_STEP));
}
