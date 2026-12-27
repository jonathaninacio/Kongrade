/**
 * The files of settings of the characters that talk. Such a file names the dialogue, and has its cameras and what the
 * character can do, such as giving a banana.
 *
 * ⚠️ The game only reads one when the actor of the character lists it (see core/patcher/actors/npcActorPack.ts).
 */

import { withFields } from "../../formats/byml/bymlEdits.ts";
import { booleanOf } from "../../formats/byml/bymlNumbers.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { writeByml } from "../../formats/byml/bymlWriter.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";

/** The pack of the game that has all these files. */
export const PARAMETER_FILE_PACK = "Pack/EvfcParam.pack.zs";
/** The settings of the game that the ones of a banana giver are made from. */
export const BANANA_PARAMETER_MODEL = "SimpleTalkGetBanana_Balloon";
/** A character gives a banana when both are on. */
const BANANA_FIELDS = ["IsExistGetBananamond", "IsUseBananamondEvent"];
/** The field that names the dialogue. */
export const DIALOGUE_FIELD = "EvfcPath";

/** The path of a file of settings, in the game and in a pack. */
export function parameterFileGamePath(name: string): string {
  return `Event/EvfcParam/SimpleNpc/${name}.ss__EventFlow__EvfcParamSimpleNpc.bgyml`;
}

/** The name of a file of settings in the list of an actor. */
export function parameterFileListedPath(name: string): string {
  return `Work/Event/EvfcParam/SimpleNpc/${name}.ss__EventFlow__EvfcParamSimpleNpc.gyml`;
}

/** The name of a dialogue in a file of settings. The game only uses the last part of it. */
export function dialogueReference(dialogueName: string): string {
  return `Work/Event/EventFlow/SimpleNpc/${dialogueName}.evfc`;
}

export function findGameParameterFile(source: GameFileSource, name: string): Uint8Array | undefined {
  return source.has(PARAMETER_FILE_PACK) ? readSarc(source.readFile(PARAMETER_FILE_PACK)).files.get(parameterFileGamePath(name)) : undefined;
}

export function readBananaParameterModel(source: GameFileSource): Uint8Array {
  const model = findGameParameterFile(source, BANANA_PARAMETER_MODEL);
  if (model === undefined) {
    throw new Error(`the game has no parameter file "${BANANA_PARAMETER_MODEL}", whose banana settings are copied.`);
  }
  return model;
}

/**
 * The settings of a character that gives a banana. They are the ones of `model`, and name the dialogue `dialogueName`.
 */
export function makeBananaParameterFile(model: Uint8Array, dialogueName: string): Uint8Array {
  const { root, version, endianness } = readByml(model);
  if (root === null || !isBymlHash(root) || typeof root.entries.get(DIALOGUE_FIELD) !== "string") {
    throw new Error(`the game's parameter file "${BANANA_PARAMETER_MODEL}" names no dialogue (${DIALOGUE_FIELD}).`);
  }
  const offField = BANANA_FIELDS.find((field) => !isOn(root.entries.get(field)));
  if (offField !== undefined) {
    throw new Error(`the game's parameter file "${BANANA_PARAMETER_MODEL}" does not have "${offField}" on: it gives no banana.`);
  }
  return writeByml(withFields(root, [[DIALOGUE_FIELD, dialogueReference(dialogueName)]]), { version, endianness });
}

function isOn(value: BymlValue | undefined): boolean {
  return booleanOf(value) === true;
}
