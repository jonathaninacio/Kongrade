/**
 * Adds a banana: its object in the map, its line in the game's list of bananas, its name, and its place in the save.
 */

import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { addSaveEntriesLike } from "../../patcher/saveData/saveCases.ts";
import type { AddBananaOperation } from "../characterTypes.ts";
import { addBananaLine, type BananaLine, findBananaLine } from "./bananaList.ts";
import { copyObject } from "./copiedObject.ts";
import { giveToCharacter } from "./givenBanana.ts";
import { findObject } from "./mapObjects.ts";
import { addMessageEverywhere, nameModel } from "./messages.ts";
import type { PatchRun } from "./patchRun.ts";

/** The end of the label of a banana's name. */
const NAME_ENDING = "_Bananamond";

export function addBanana(run: PatchRun, operation: AddBananaOperation): void {
  const { map, copyOf, floor, name, idSeed, givenBy } = operation;
  copyBanana(run, operation);
  const objectId = computeUuid5(run.idNamespace, `${idSeed}/id`);
  const guid = computeUuid5(run.idNamespace, `${idSeed}/guid`);
  if (givenBy !== null) {
    giveToCharacter(run, { map, bananaId: objectId, bananaName: name, giverSeed: givenBy });
  }
  const modelLine = findBananaLine(run, copyOf);
  const text = nameTextOf(run, operation, modelLine);
  const line: BananaLine = { objectId, guid, label: `${objectId}${NAME_ENDING}`, map, textFile: `${text.group}.mstxt` };
  const member = addBananaLine(run, floor, modelLine, line);
  const archives = addMessageEverywhere(run, text.group, line.label, { line: name, lines: operation.names }, text.model);
  if (operation.saveData) {
    addSavePlace(run, operation, modelLine, guid);
  }
  const giver = givenBy === null ? "" : `, given by the character "${givenBy}"`;
  run.report.push(`${map}: banana "${name}" (${objectId}) in floor ${floor} of ${member}, named in ${archives.length} languages${giver}.`);
}

/** Copies the object of the banana into the map. */
function copyBanana(run: PatchRun, operation: AddBananaOperation): void {
  const { copyOf, map, scenarios, idSeed, linkIdSeeds, moveTo, name } = operation;
  const fromMap = operation.fromMap ?? map;
  const kind = findObject(run, fromMap, null, "ObjectList", copyOf).entries.get("UnitConfigName");
  if (typeof kind !== "string" || !kind.startsWith("Bananamond")) {
    throw new Error(`"${copyOf}" is not a banana of map "${fromMap}" (it is ${String(kind)}).`);
  }
  copyObject(run, {
    operation: "copyObject",
    fromMap,
    fromScenario: null,
    fromList: "ObjectList",
    objectId: copyOf,
    toMap: map,
    scenarios,
    toList: "ObjectList",
    idSeed,
    remove: [],
    linkIdSeeds,
    moveTo,
    set: [{ field: ["comment"], value: `MOD: banana "${name}"` }, ...operation.set],
  });
}

/**
 * Where the name of the new banana goes: with the names of the other bananas of its map. `model` is the label of the
 * text whose settings it takes.
 */
function nameTextOf(run: PatchRun, { copyOf, map }: AddBananaOperation, { entries }: BymlHash): { readonly group: string; readonly model: string } {
  const modelLabel = `${copyOf}${NAME_ENDING}`;
  if (entries.get("Label") !== modelLabel) {
    throw new Error(`the banana list line of "${copyOf}" does not have the usual label "${modelLabel}".`);
  }
  const textFile = entries.get("Mstxt");
  if (typeof textFile !== "string" || !/^[A-Za-z0-9_/]+\.mstxt$/.test(textFile)) {
    throw new Error(`the banana list line of "${copyOf}" names no message file.`);
  }
  const group = `Glossary/LevelMsg/Develop/${map}/Bananamond`;
  const model = textFile === `${group}.mstxt` ? modelLabel : nameModel(run, group, NAME_ENDING);
  if (model === null) {
    throw new Error(`the game has no banana names for this map ("${group}"): a banana cannot be added there.`);
  }
  return { group, model };
}

function addSavePlace(run: PatchRun, { copyOf, idSeed }: AddBananaOperation, modelLine: BymlHash, guid: string): void {
  const modelName = modelLine.entries.get("Guid");
  if (typeof modelName !== "string") {
    throw new Error(`the banana list line of "${copyOf}" has no Guid.`);
  }
  run.report.push(addSaveEntriesLike(run.dataFiles, run.source, { modelName, newName: guid, hashSeed: `${run.idNamespace}/${idSeed}` }));
}
