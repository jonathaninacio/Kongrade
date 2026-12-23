/**
 * The save data list of the game ("GameData/GameDataList.Product.<n>.byml"): every value the game saves or keeps
 * during play, declared in advance, by type ("Bool", "Int", "Struct"...). Each entry is found by its "Hash", the
 * murmur3 of its name. The save file "progress.sav" holds one pair (hash, value) of 8 bytes per saved entry.
 *
 * Bananas: one structure has one member per banana, named by murmur3 of the banana's Guid. Its value is the hash of a
 * small structure of the banana (5 members, the same names for every banana), whose values are the hashes of the
 * banana's cases (Bool entries: collected, hint open...). A banana without these entries can be collected, but the game
 * has nowhere to remember it (found in game: the collection does not show it as collected).
 *
 * Adding a banana's entries: a member in the big structure, a copy of the model banana's small structure, and copies of
 * its cases, all with new hashes that no entry uses. The sizes in "MetaData" grow with them, by the rules that fit
 * both versions of the game's list (1.0.0 and 3.2.0):
 *   - AllDataSaveOffset and AllDataSaveSize: + 8 bytes per new entry that is not a structure;
 *   - SaveDataOffsetPos[i] and SaveDataSize[i]: + 8 bytes per new entry saved in file i (SaveFileIndex i).
 * ⚠️ This changes the layout of the save file: to be tested on a save that can be lost.
 */

import { isBymlArray, isBymlHash, type BymlHash, type BymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { murmur3Text } from "../identity/murmur3.ts";
import type { DataFileStore } from "./dataFiles.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

const SAVE_DATA_LIST_VERSIONS = ["320", "310", "300", "200", "110", "100"];
const ENTRY_SIZE = 8;
/** Only plain values can be copied as a banana's case: their size in the save is one pair. */
const PLAIN_TABLES = ["Bool", "Int", "UInt", "Float"];
const NOT_SAVED = 0xffffffff;

export function saveDataListPath(source: GameFileSource): string {
  const path = SAVE_DATA_LIST_VERSIONS.map((version) => `GameData/GameDataList.Product.${version}.byml.zs`).find((candidate) =>
    source.has(candidate),
  );
  if (path === undefined) {
    throw new Error("the game has no save data list (GameData/GameDataList...).");
  }
  return path;
}

function word(value: BymlValue | undefined): number | undefined {
  if (value === undefined || typeof value === "string" || value.kind !== "scalar" || value.bytes.length !== 4) {
    return undefined;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getUint32(0, true);
}

function withWord(model: BymlScalar, value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return { kind: "scalar", typeCode: model.typeCode, bytes };
}

function scalarOf(value: BymlValue | undefined, where: string): BymlScalar {
  if (value === undefined || typeof value === "string" || value.kind !== "scalar") {
    throw new Error(`the save data list has no number at ${where}.`);
  }
  return value;
}

function hashOf(entry: BymlValue): number | undefined {
  return isBymlHash(entry) ? word(entry.entries.get("Hash")) : undefined;
}

function replaceEntries(hash: BymlHash, changes: [string, BymlValue][]): BymlHash {
  return { kind: "hash", entries: new Map([...hash.entries, ...changes]) };
}

/**
 * The member of a banana's save structure that holds "this banana is in the collection". Found by comparing saves: it
 * turns on when the banana is collected, and a save with 385 bananas in its collection has it on for 377 bananas (the
 * others are rewards without a structure). Its name is not known.
 */
export const BANANA_COLLECTED_FIELD = 0xeeee8049;

/**
 * Makes a saved switch use a banana's "in the collection" case as its own saved case: the switch is on exactly when the
 * banana is in the collection, whatever turned it on. No case is added: the switch's member points to the banana's case.
 * The switch is found like the game's saved switches (a member named murmur3 of its Guid, in the structure of the
 * model switch); the banana must already have its save entries.
 */
export function useBananaCollectedCase(
  store: DataFileStore,
  source: GameFileSource,
  modelSwitchGuid: string,
  switchGuid: string,
  bananaGuid: string,
): string {
  const file = saveDataListPath(source);
  const root = store.getDocument(file, null);
  const data = isBymlHash(root) ? root.entries.get("Data") : undefined;
  const structsValue = isBymlHash(data) ? data.entries.get("Struct") : undefined;
  if (!isBymlHash(root) || !isBymlHash(data) || !isBymlArray(structsValue)) {
    throw new Error(`"${file}" is not a save data list.`);
  }
  const structs = [...structsValue.items];
  const holderOf = (memberName: number): number =>
    structs.findIndex((entry) => {
      const members = isBymlHash(entry) ? entry.entries.get("DefaultValue") : undefined;
      return isBymlArray(members) && members.items.some((member) => hashOf(member) === memberName);
    });
  const memberOf = (structIndex: number, memberName: number): BymlHash | undefined => {
    const entry = structs[structIndex];
    const members = isBymlHash(entry) ? entry.entries.get("DefaultValue") : undefined;
    const found = isBymlArray(members) ? members.items.find((member) => hashOf(member) === memberName) : undefined;
    return isBymlHash(found) ? found : undefined;
  };
  const bananaName = murmur3Text(bananaGuid);
  const bananaMember = memberOf(holderOf(bananaName), bananaName);
  const smallHash = bananaMember === undefined ? undefined : word(bananaMember.entries.get("Value"));
  const smallIndex = structs.findIndex((entry) => hashOf(entry) === smallHash);
  const collected = memberOf(smallIndex, BANANA_COLLECTED_FIELD);
  const collectedCase = collected === undefined ? undefined : word(collected.entries.get("Value"));
  if (collectedCase === undefined) {
    throw new Error(`the banana ${bananaGuid} has no save entries: give it "saveData": true first.`);
  }
  const modelName = murmur3Text(modelSwitchGuid);
  const switchesIndex = holderOf(modelName);
  const switches = structs[switchesIndex];
  const switchMembers = isBymlHash(switches) ? switches.entries.get("DefaultValue") : undefined;
  const modelMember = memberOf(switchesIndex, modelName);
  if (!isBymlHash(switches) || !isBymlArray(switchMembers) || modelMember === undefined) {
    throw new Error(`the save data list has no case for the model switch (Guid ${modelSwitchGuid}).`);
  }
  const switchName = murmur3Text(switchGuid);
  if (switchMembers.items.some((member) => hashOf(member) === switchName)) {
    throw new Error(`the save data list already has a case for the switch ${switchGuid}.`);
  }
  structs[switchesIndex] = replaceEntries(switches, [
    [
      "DefaultValue",
      {
        kind: "array",
        items: [
          ...switchMembers.items,
          replaceEntries(modelMember, [
            ["Hash", withWord(scalarOf(modelMember.entries.get("Hash"), "a member's Hash"), switchName)],
            ["Value", withWord(scalarOf(modelMember.entries.get("Value"), "a member's Value"), collectedCase)],
          ]),
        ],
      },
    ],
  ]);
  const newData = replaceEntries(data, [["Struct", { kind: "array", items: structs }]]);
  store.setDocument(file, null, replaceEntries(root, [["Data", newData]]));
  return `${file}: the switch ${switchGuid} uses the "in the collection" case of the banana ${bananaGuid}.`;
}

/** True when the save data list has a member (in any structure) named murmur3 of `name` (an object's Id or Guid). */
export function hasSaveMember(store: DataFileStore, source: GameFileSource, name: string): boolean {
  const root = store.getDocument(saveDataListPath(source), null);
  const data = isBymlHash(root) ? root.entries.get("Data") : undefined;
  const structs = isBymlHash(data) ? data.entries.get("Struct") : undefined;
  const hash = murmur3Text(name);
  return (
    isBymlArray(structs) &&
    structs.items.some((entry) => {
      const members = isBymlHash(entry) ? entry.entries.get("DefaultValue") : undefined;
      return isBymlArray(members) && members.items.some((member) => hashOf(member) === hash);
    })
  );
}

/**
 * The "ResetTypeValue" of a case kept until the save is erased: a banana's "in the collection" case (all 763 of them).
 * The game's saved switches have 33 (1 + 32): probably, 32 resets them at a change of stratum, which forgot the scripts'
 * switches (seen in game).
 */
export const KEPT_RESET_TYPE = 1;

/**
 * Adds the save entries of a new object, copied from those of a model object of the same kind; returns a line for the
 * report. The game finds an object's entries by a member named murmur3(Guid) in one structure. Its value is either a
 * small structure of cases (bananas: 5 cases) or one case (saved switches "StageSwitchSave": one Bool). `resetType`:
 * the copied cases' "ResetTypeValue" (null: the model's).
 */
export function addSaveEntriesLike(
  store: DataFileStore,
  source: GameFileSource,
  modelGuid: string,
  newGuid: string,
  hashSeed: string,
  resetType: number | null = null,
): string {
  const file = saveDataListPath(source);
  const root = store.getDocument(file, null);
  const data = isBymlHash(root) ? root.entries.get("Data") : undefined;
  const meta = isBymlHash(root) ? root.entries.get("MetaData") : undefined;
  if (!isBymlHash(root) || !isBymlHash(data) || !isBymlHash(meta)) {
    throw new Error(`"${file}" is not a save data list.`);
  }
  const tables = new Map<string, BymlValue[]>();
  const used = new Set<number>();
  for (const [name, table] of data.entries) {
    if (!isBymlArray(table)) {
      throw new Error(`the table "${name}" of "${file}" is not a list.`);
    }
    tables.set(name, [...table.items]);
    for (const entry of table.items) {
      const hash = hashOf(entry);
      if (hash !== undefined) {
        used.add(hash);
      }
      const members = isBymlHash(entry) ? entry.entries.get("DefaultValue") : undefined;
      if (name === "Struct" && isBymlArray(members)) {
        for (const member of members.items) {
          const memberHash = hashOf(member);
          if (memberHash !== undefined) {
            used.add(memberHash);
          }
        }
      }
    }
  }
  const structs = tables.get("Struct") ?? [];
  const modelName = murmur3Text(modelGuid);
  const newName = murmur3Text(newGuid);
  const bigIndex = structs.findIndex((entry) => {
    const members = isBymlHash(entry) ? entry.entries.get("DefaultValue") : undefined;
    return isBymlArray(members) && members.items.some((member) => hashOf(member) === modelName);
  });
  const big = structs[bigIndex];
  const bigMembers = isBymlHash(big) ? big.entries.get("DefaultValue") : undefined;
  if (!isBymlHash(big) || !isBymlArray(bigMembers)) {
    throw new Error(`the save data list has no case for the model object (Guid ${modelGuid}).`);
  }
  if (bigMembers.items.some((member) => hashOf(member) === newName)) {
    throw new Error(`the save data list already has a case for the Guid ${newGuid}.`);
  }
  const modelMember = bigMembers.items.find((member) => hashOf(member) === modelName);
  if (!isBymlHash(modelMember)) {
    throw new Error("the model object's save member is missing.");
  }
  const targetHash = word(modelMember.entries.get("Value"));

  let counter = 0;
  const freshHash = (): number => {
    for (;;) {
      const candidate = murmur3Text(`${hashSeed}/save/${counter++}`);
      if (!used.has(candidate) && candidate !== newName) {
        used.add(candidate);
        return candidate;
      }
    }
  };
  const savedByFile = new Map<number, number>();
  let plainEntries = 0;
  /** Copies one plain case with a new hash; returns the new hash. */
  const copyCase = (caseHash: number | undefined): number => {
    let found: { table: string; entry: BymlHash } | undefined;
    for (const table of PLAIN_TABLES) {
      const entry = (tables.get(table) ?? []).find((candidate) => hashOf(candidate) === caseHash);
      if (isBymlHash(entry)) {
        found = { table, entry };
        break;
      }
    }
    if (found === undefined) {
      throw new Error("a case of the model object is not a plain value (Bool, Int, UInt, Float): it cannot be copied.");
    }
    const newCase = freshHash();
    const changes: [string, BymlValue][] = [["Hash", withWord(scalarOf(found.entry.entries.get("Hash"), "a case's Hash"), newCase)]];
    if (resetType !== null) {
      changes.push(["ResetTypeValue", withWord(scalarOf(found.entry.entries.get("ResetTypeValue"), "a case's ResetTypeValue"), resetType)]);
    }
    tables.get(found.table)?.push(replaceEntries(found.entry, changes));
    plainEntries++;
    const saveFile = word(found.entry.entries.get("SaveFileIndex"));
    if (saveFile !== undefined && saveFile !== NOT_SAVED) {
      savedByFile.set(saveFile, (savedByFile.get(saveFile) ?? 0) + 1);
    }
    return newCase;
  };

  let newTarget: number;
  const smallIndex = structs.findIndex((entry) => hashOf(entry) === targetHash);
  const small = structs[smallIndex];
  if (isBymlHash(small)) {
    // A small structure of cases (a banana).
    const smallMembers = small.entries.get("DefaultValue");
    if (!isBymlArray(smallMembers)) {
      throw new Error("the model object's save structure has no members.");
    }
    newTarget = freshHash();
    const newSmallMembers = smallMembers.items.map((member) => {
      if (!isBymlHash(member)) {
        throw new Error("the model object's save structure has a broken member.");
      }
      const newCase = copyCase(word(member.entries.get("Value")));
      return replaceEntries(member, [["Value", withWord(scalarOf(member.entries.get("Value"), "a member's Value"), newCase)]]);
    });
    structs.push(
      replaceEntries(small, [
        ["Hash", withWord(scalarOf(small.entries.get("Hash"), "a structure's Hash"), newTarget)],
        ["DefaultValue", { kind: "array", items: newSmallMembers }],
      ]),
    );
  } else {
    // One case (a saved switch).
    newTarget = copyCase(targetHash);
  }
  structs[bigIndex] = replaceEntries(big, [
    [
      "DefaultValue",
      {
        kind: "array",
        items: [
          ...bigMembers.items,
          replaceEntries(modelMember, [
            ["Hash", withWord(scalarOf(modelMember.entries.get("Hash"), "a member's Hash"), newName)],
            ["Value", withWord(scalarOf(modelMember.entries.get("Value"), "a member's Value"), newTarget)],
          ]),
        ],
      },
    ],
  ]);

  // The sizes of the save data.
  const grow = (key: string, by: number): [string, BymlValue] => {
    const scalar = scalarOf(meta.entries.get(key), `MetaData.${key}`);
    return [key, withWord(scalar, (word(scalar) ?? 0) + by)];
  };
  const growAt = (key: string): [string, BymlValue] => {
    const list = meta.entries.get(key);
    if (!isBymlArray(list)) {
      throw new Error(`the save data list has no MetaData.${key}.`);
    }
    return [
      key,
      {
        kind: "array",
        items: list.items.map((item, index) => withWord(scalarOf(item, `MetaData.${key}`), (word(item) ?? 0) + ENTRY_SIZE * (savedByFile.get(index) ?? 0))),
      },
    ];
  };
  const saveSizes = meta.entries.get("SaveDataSize");
  const saveFileCount = isBymlArray(saveSizes) ? saveSizes.items.length : 0;
  if ([...savedByFile.keys()].some((index) => index >= saveFileCount)) {
    throw new Error("a case of the model banana is saved in a file that the save data list does not describe.");
  }
  const newMeta = replaceEntries(meta, [
    grow("AllDataSaveOffset", ENTRY_SIZE * plainEntries),
    grow("AllDataSaveSize", ENTRY_SIZE * plainEntries),
    growAt("SaveDataOffsetPos"),
    growAt("SaveDataSize"),
  ]);
  const newData: BymlHash = { kind: "hash", entries: new Map([...tables].map(([name, items]) => [name, { kind: "array", items }])) };
  store.setDocument(file, null, replaceEntries(root, [["Data", newData], ["MetaData", newMeta]]));
  const saved = [...savedByFile.values()].reduce((total, count) => total + count, 0);
  const kept = resetType === null ? "" : `, reset ${resetType}`;
  return `${file}: save cases added for ${newGuid} (${plainEntries} cases, ${saved} saved: +${ENTRY_SIZE * saved} bytes in the save${kept}).`;
}
