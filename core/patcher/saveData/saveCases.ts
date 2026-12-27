/**
 * Gives the objects of a mod their place in the save. Without one, DK can take a banana, but his collection never shows
 * it.
 *
 * The game finds the place of an object by a member of a structure, whose name is the Guid of the object. The value of
 * this member is a structure of cases, such as the five cases of a banana, or one case, for a switch. A case is a plain
 * entry of the list.
 *
 * ⚠️ A new place changes the layout of the save file.
 */

import { fieldOf, listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { murmur3Text } from "../../identity/murmur3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { DataFileStore } from "../dataFiles.ts";
import {
  entryName,
  findMember,
  type FoundMember,
  membersOf,
  numberAt,
  readSaveDataList,
  type SaveDataList,
  structuresOf,
  withMembers,
  withNumbers,
  wordLike,
  wordOf,
  writeSaveDataList,
} from "./saveDataList.ts";

/** The size of a saved entry in the save file. */
const ENTRY_SIZE = 8;
/** The tables of the plain values. Only a plain value can be a copied case: the size of the others is not known. */
const PLAIN_TABLES = ["Bool", "Int", "UInt", "Float"];
/** The file number of an entry that is not saved. */
const NOT_SAVED = 0xffffffff;

/**
 * The member of a banana's structure that says whether the banana is in the collection. The game only gives its number,
 * and its name is not known.
 */
const BANANA_COLLECTED = 0xeeee8049;

/**
 * The "ResetTypeValue" of a case that the game keeps until the save is erased, as for the bananas.
 *
 * The switches of the game have 33, and the game forgets them when DK goes to another stratum.
 */
export const KEPT_RESET_TYPE = 1;

/** The place that a new object takes in the save. */
export interface NewSaveCase {
  /** The Guid, or the Id, of an object of the game of the same kind. Its place is copied. */
  readonly modelName: string;
  /** The Guid, or the Id, of the new object. */
  readonly newName: string;
  /** The names of the new entries are computed from this text. */
  readonly hashSeed: string;
  /** The "ResetTypeValue" of the new cases. Absent: the one of the model. */
  readonly resetType?: number | undefined;
}

/** True when the list has a place for an object, named by its Id or its Guid. */
export function hasSaveMember(store: DataFileStore, source: GameFileSource, name: string): boolean {
  return findMember(structuresOf(readSaveDataList(store, source)), murmur3Text(name)) !== null;
}

/** Gives a new object its place in the save. Gives the line of the report. */
export function addSaveEntriesLike(store: DataFileStore, source: GameFileSource, added: NewSaveCase): string {
  const list = readSaveDataList(store, source);
  const metaData = fieldOf(list.root, "MetaData");
  if (!isBymlHash(metaData)) {
    throw new Error(`"${list.path}" is not a save data list.`);
  }
  const model = modelMember(list, added);
  const copies = startCopies(list, added);
  const place = copyPlace(copies, numberAt(model.member, "Value"));
  const member = withNumbers(model.member, { Hash: murmur3Text(added.newName), Value: place }, "a member");
  const structures = copies.tables.get("Struct") ?? [];
  structures[model.structureIndex] = withMembers(model.structure, [...membersOf(model.structure), member]);
  writeSaveDataList(store, list, copies.tables, grownMetaData(metaData, copies));
  const saved = [...copies.savedByFile.values()].reduce((total, count) => total + count, 0);
  const kept = added.resetType === undefined ? "" : `, reset ${added.resetType}`;
  return `${list.path}: save cases added for ${added.newName} (${copies.count} cases, ${saved} saved: +${ENTRY_SIZE * saved} bytes in the save${kept}).`;
}

function modelMember(list: SaveDataList, { modelName, newName }: NewSaveCase): FoundMember {
  const model = findMember(structuresOf(list), murmur3Text(modelName));
  if (model === null) {
    throw new Error(`the save data list has no case for the model object (Guid ${modelName}).`);
  }
  if (membersOf(model.structure).some((member) => entryName(member) === murmur3Text(newName))) {
    throw new Error(`the save data list already has a case for the Guid ${newName}.`);
  }
  return model;
}

/** The entries that are being copied, and the tables that receive them. */
interface Copies {
  readonly tables: Map<string, BymlValue[]>;
  readonly added: NewSaveCase;
  /** The names that a new entry cannot take. */
  readonly usedNames: Set<number>;
  /** How many names were tried. */
  tried: number;
  /** How many cases were copied. */
  count: number;
  /** How many of them each save file keeps. */
  readonly savedByFile: Map<number, number>;
}

function startCopies(list: SaveDataList, added: NewSaveCase): Copies {
  const entries = [...list.tables.values()].flat();
  const names = [...entries, ...structuresOf(list).flatMap(membersOf)].map(entryName).filter((name) => name !== undefined);
  return {
    tables: new Map([...list.tables].map(([name, items]) => [name, [...items]])),
    added,
    usedNames: new Set([...names, murmur3Text(added.newName)]),
    tried: 0,
    count: 0,
    savedByFile: new Map(),
  };
}

function freshName(copies: Copies): number {
  for (;;) {
    const name = murmur3Text(`${copies.added.hashSeed}/save/${copies.tried++}`);
    if (!copies.usedNames.has(name)) {
      copies.usedNames.add(name);
      return name;
    }
  }
}

/** Copies the place of the model: a structure of cases, or one case. Gives the name of the copy. */
function copyPlace(copies: Copies, name: number | undefined): number {
  const structures = copies.tables.get("Struct") ?? [];
  const structure = structures.find((entry) => entryName(entry) === name);
  if (!isBymlHash(structure)) {
    return copyCase(copies, name);
  }
  if (!isBymlArray(structure.entries.get("DefaultValue"))) {
    throw new Error("the model object's save structure has no members.");
  }
  const newName = freshName(copies);
  const members = membersOf(structure).map((member) => {
    if (!isBymlHash(member)) {
      throw new Error("the model object's save structure has a broken member.");
    }
    return withNumbers(member, { Value: copyCase(copies, numberAt(member, "Value")) }, "a member");
  });
  structures.push(withMembers(withNumbers(structure, { Hash: newName }, "a structure"), members));
  return newName;
}

/** Copies a plain entry. Gives the name of the copy. */
function copyCase(copies: Copies, name: number | undefined): number {
  const table = PLAIN_TABLES.map((kind) => copies.tables.get(kind) ?? []).find((entries) => entries.some((entry) => entryName(entry) === name));
  const model = table?.find((entry) => entryName(entry) === name);
  if (table === undefined || !isBymlHash(model)) {
    throw new Error("a case of the model object is not a plain value (Bool, Int, UInt, Float): it cannot be copied.");
  }
  const newName = freshName(copies);
  const { resetType } = copies.added;
  table.push(withNumbers(model, resetType === undefined ? { Hash: newName } : { Hash: newName, ResetTypeValue: resetType }, "a case"));
  copies.count++;
  const saveFile = numberAt(model, "SaveFileIndex");
  if (saveFile !== undefined && saveFile !== NOT_SAVED) {
    copies.savedByFile.set(saveFile, (copies.savedByFile.get(saveFile) ?? 0) + 1);
  }
  return newName;
}

/** The sizes of the save, with room for the copied cases. */
function grownMetaData(metaData: BymlHash, { count, savedByFile }: Copies): BymlHash {
  const grown = (key: string): [string, BymlValue] => {
    const size = metaData.entries.get(key);
    return [key, wordLike(size, (wordOf(size) ?? 0) + ENTRY_SIZE * count, `MetaData.${key}`)];
  };
  /** A list with one number for each save file. */
  const grownForFiles = (key: string): [string, BymlValue] => {
    const sizes = metaData.entries.get(key);
    if (!isBymlArray(sizes)) {
      throw new Error(`the save data list has no MetaData.${key}.`);
    }
    if ([...savedByFile.keys()].some((file) => file >= sizes.items.length)) {
      throw new Error("a case of the model banana is saved in a file that the save data list does not describe.");
    }
    return [
      key,
      listValue(sizes.items.map((size, file) => wordLike(
        size,
        (wordOf(size) ?? 0) + ENTRY_SIZE * (savedByFile.get(file) ?? 0),
        `MetaData.${key}`,
      ))),
    ];
  };
  return withFields(metaData, [grown("AllDataSaveOffset"), grown("AllDataSaveSize"), grownForFiles("SaveDataOffsetPos"), grownForFiles("SaveDataSize")]);
}

/** A saved switch of the mod that is on when a banana is in the collection. */
export interface SwitchOnBanana {
  /** The Guid of the switch of the game that it is a copy of. */
  readonly modelGuid: string;
  readonly switchGuid: string;
  readonly bananaGuid: string;
}

/**
 * Makes a saved switch use the case of a banana as its own. The switch is then on exactly when the banana is in the
 * collection. The banana must have its place in the save already. Gives the line of the report.
 */
export function useBananaCollectedCase(store: DataFileStore, source: GameFileSource, { modelGuid, switchGuid, bananaGuid }: SwitchOnBanana): string {
  const list = readSaveDataList(store, source);
  const structures = [...structuresOf(list)];
  const collectedCase = collectedCaseOf(structures, bananaGuid);
  const model = findMember(structures, murmur3Text(modelGuid));
  if (model === null) {
    throw new Error(`the save data list has no case for the model switch (Guid ${modelGuid}).`);
  }
  const switchName = murmur3Text(switchGuid);
  if (membersOf(model.structure).some((member) => entryName(member) === switchName)) {
    throw new Error(`the save data list already has a case for the switch ${switchGuid}.`);
  }
  const member = withNumbers(model.member, { Hash: switchName, Value: collectedCase }, "a member");
  structures[model.structureIndex] = withMembers(model.structure, [...membersOf(model.structure), member]);
  writeSaveDataList(store, list, new Map([...list.tables, ["Struct", structures]]));
  return `${list.path}: the switch ${switchGuid} uses the "in the collection" case of the banana ${bananaGuid}.`;
}

/** The name of the case that says whether a banana is in the collection. */
function collectedCaseOf(structures: readonly BymlValue[], bananaGuid: string): number {
  const place = numberAt(findMember(structures, murmur3Text(bananaGuid))?.member, "Value");
  const cases = place === undefined ? undefined : structures.find((entry) => entryName(entry) === place);
  const collected = numberAt(membersOf(cases).find((member) => entryName(member) === BANANA_COLLECTED), "Value");
  if (collected === undefined) {
    throw new Error(`the banana ${bananaGuid} has no save entries: give it "saveData": true first.`);
  }
  return collected;
}
