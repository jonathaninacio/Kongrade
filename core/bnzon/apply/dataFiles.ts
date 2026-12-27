/**
 * Changes the values of the game's data files.
 */

import { isDeepStrictEqual } from "node:util";
import { listValue, objectsOf } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlArray } from "../../formats/byml/bymlTypes.ts";
import type { AppendDataEntryOperation, SetDataValueOperation } from "../bnzonTypes.ts";
import { getAtPath, setAtPath } from "../fieldPath.ts";
import { asRoot, show } from "./bymlFields.ts";
import type { PatchRun } from "./patchRun.ts";

/** The document that an operation changes, for the messages. */
function describeDocument({ file, member }: SetDataValueOperation | AppendDataEntryOperation): string {
  return member === null ? file : `${member} in ${file}`;
}

export function setDataValue(run: PatchRun, operation: SetDataValueOperation): void {
  const { file, member, field, value, expected } = operation;
  const where = describeDocument(operation);
  const fieldText = field.join(".");
  const root = run.dataFiles.getDocument(file, member);
  const current = getAtPath(root, field);
  if (expected === null && current !== undefined) {
    throw new Error(`"${fieldText}" already exists in ${where} (${show(current)}): this patch is not applied.`);
  }
  if (expected !== null && !isDeepStrictEqual(current, expected)) {
    throw new Error(
      `"${fieldText}" in ${where} is ${show(current)}, but the patch expected ${show(expected)}. ` +
        "The game or another patch changed it: this patch is not applied.",
    );
  }
  run.dataFiles.setDocument(file, member, asRoot(setAtPath(root, field, value), where));
  run.report.push(`${where}: ${fieldText} ${expected === null ? "added" : "changed"}.`);
}

/** Adds an entry at the end of a list. It is a copy of an entry of the list, with some other values. */
export function appendDataEntry(run: PatchRun, operation: AppendDataEntryOperation): void {
  const { file, member, list: listPath, copyWhere, set } = operation;
  const where = describeDocument(operation);
  const listText = listPath.join(".");
  const root = run.dataFiles.getDocument(file, member);
  const list = getAtPath(root, listPath);
  if (!isBymlArray(list)) {
    throw new Error(`${where} has no list "${listText}".`);
  }
  const isModel = (item: BymlHash): boolean => [...copyWhere].every(([field, value]) => isDeepStrictEqual(item.entries.get(field), value));
  const models = objectsOf(list).filter(isModel);
  const [model] = models;
  if (models.length !== 1 || model === undefined) {
    throw new Error(`the list "${listText}" of ${where} has ${models.length} entries matching copyWhere; it needs exactly 1.`);
  }
  const entry = set.reduce<BymlValue>((changed, { field, value }) => setAtPath(changed, field, value), model);
  const updated = setAtPath(root, listPath, listValue([...list.items, entry]));
  run.dataFiles.setDocument(file, member, asRoot(updated, where));
  run.report.push(`${where}: entry added to ${listText}.`);
}
