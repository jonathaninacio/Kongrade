/**
 * The save data list of the game. It declares every value that the game keeps, before the game runs.
 *
 * It has one table for each type of value, such as "Bool" and "Int". An entry of a table has a "Hash", which is the
 * murmur3 number of its name. The table "Struct" has structures: a structure is a list of members, and each member
 * points to another entry by its Hash.
 *
 * The save file has 8 bytes for each saved entry: its Hash and its value. So a new entry changes the sizes that the
 * "MetaData" of the list gives.
 */

import { fieldOf, itemsOf, listValue, objectsOf, withFields } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash, isBymlScalar } from "../../formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { DataFileStore } from "../dataFiles.ts";

/** The versions of the list, newest first. */
const SAVE_DATA_LIST_VERSIONS = ["320", "310", "300", "200", "110", "100"];

export interface SaveDataList {
  readonly path: string;
  readonly root: BymlHash;
  /** The entries of each type. */
  readonly tables: ReadonlyMap<string, readonly BymlValue[]>;
}

function saveDataListPath(source: GameFileSource): string {
  const paths = SAVE_DATA_LIST_VERSIONS.map((version) => `GameData/GameDataList.Product.${version}.byml.zs`);
  const path = paths.find((candidate) => source.has(candidate));
  if (path === undefined) {
    throw new Error("the game has no save data list (GameData/GameDataList...).");
  }
  return path;
}

export function readSaveDataList(store: DataFileStore, source: GameFileSource): SaveDataList {
  const path = saveDataListPath(source);
  const root = store.getDocument(path, null);
  const data = fieldOf(root, "Data");
  if (!isBymlHash(root) || !isBymlHash(data)) {
    throw new Error(`"${path}" is not a save data list.`);
  }
  const tables = [...data.entries].map(([name, table]): [string, readonly BymlValue[]] => {
    if (!isBymlArray(table)) {
      throw new Error(`the table "${name}" of "${path}" is not a list.`);
    }
    return [name, table.items];
  });
  return { path, root, tables: new Map(tables) };
}

/** Writes the list with changed tables. `metaData` replaces the sizes, when they change too. */
export function writeSaveDataList(
  store: DataFileStore,
  { path, root }: SaveDataList,
  tables: ReadonlyMap<string, readonly BymlValue[]>,
  metaData?: BymlHash,
): void {
  const data: BymlHash = { kind: "hash", entries: new Map([...tables].map(([name, items]) => [name, listValue(items)])) };
  const changes: [string, BymlValue][] = metaData === undefined ? [["Data", data]] : [["Data", data], ["MetaData", metaData]];
  store.setDocument(path, null, withFields(root, changes));
}

export function structuresOf({ tables }: SaveDataList): readonly BymlValue[] {
  return tables.get("Struct") ?? [];
}

export function membersOf(structure: BymlValue | undefined): readonly BymlValue[] {
  return itemsOf(fieldOf(structure, "DefaultValue"));
}

/** A member of a structure, with the structure and its place in the table "Struct". */
export interface FoundMember {
  readonly structureIndex: number;
  readonly structure: BymlHash;
  readonly member: BymlHash;
}

/** The first member with this name in the structures. `name` is the murmur3 number of its name. */
export function findMember(structures: readonly BymlValue[], name: number): FoundMember | null {
  for (const [structureIndex, structure] of structures.entries()) {
    const member = objectsOf(fieldOf(structure, "DefaultValue")).find((candidate) => entryName(candidate) === name);
    if (isBymlHash(structure) && member !== undefined) {
      return { structureIndex, structure, member };
    }
  }
  return null;
}

/** The murmur3 number of the name of an entry, or of a member. */
export function entryName(entry: BymlValue): number | undefined {
  return numberAt(entry, "Hash");
}

/** Reads a number of 32 bits. Its type does not matter: the list uses several of them. */
export function numberAt(entry: BymlValue | undefined, field: string): number | undefined {
  return wordOf(fieldOf(entry, field));
}

export function wordOf(value: BymlValue | undefined): number | undefined {
  if (!isBymlScalar(value) || value.bytes.length !== 4) {
    return undefined;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getUint32(0, true);
}

/** The same type of number as `model`, with another value. `where` names the number in the refusal. */
export function wordLike(model: BymlValue | undefined, value: number, where: string): BymlValue {
  if (!isBymlScalar(model)) {
    throw new Error(`the save data list has no number at ${where}.`);
  }
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return { kind: "scalar", typeCode: model.typeCode, bytes };
}

/** The same entry, with other numbers in some of its fields. */
export function withNumbers(entry: BymlHash, numbers: Readonly<Record<string, number>>, what: string): BymlHash {
  const changes = Object.entries(numbers).map(([field, value]) => [field, wordLike(entry.entries.get(field), value, `${what}'s ${field}`)] as const);
  return withFields(entry, changes);
}

export function withMembers(structure: BymlHash, members: readonly BymlValue[]): BymlHash {
  return withFields(structure, [["DefaultValue", listValue(members)]]);
}
