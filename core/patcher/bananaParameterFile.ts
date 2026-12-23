/**
 * The parameter file of an NPC that gives a banana, made by the patcher on the player's computer from the game's own.
 *
 * An NPC's placement names a parameter file (`EventFileParamPath`), which names its dialogue (`EvfcPath`) and holds its
 * settings: its cameras and, for an NPC that gives a banana, `IsExistGetBananamond` and `IsUseBananamondEvent`. The
 * recipe copies the parameter file of the game's Cranky (BANANA_PARAMETER_MODEL, in `Pack/EvfcParam.pack`) and
 * changes only the dialogue it names: our banana dialogue (core/patcher/bananaDialogue.ts).
 *
 * The game reads the settings of a parameter file only when the file is in the `EvfcParams` list of the NPC's actor
 * (its actor pack): otherwise the dialogue plays, but the NPC has no banana to give (found in the game). So this file
 * goes with an actor of the mod that lists it (a later step of the patcher).
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { BymlTypeCode, isBymlHash, isBymlScalar, type BymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

/** The game's parameter file whose settings the copy keeps: the one of the game's Cranky, who gives a banana. */
export const BANANA_PARAMETER_MODEL = "SimpleTalkGetBanana_Balloon";
/** The archive of the game's parameter files. */
export const PARAMETER_FILE_PACK = "Pack/EvfcParam.pack.zs";
/** The settings that make an NPC give a banana; both must be on in the model. */
const BANANA_SETTINGS = ["IsExistGetBananamond", "IsUseBananamondEvent"] as const;
/** The setting that names the dialogue. */
const DIALOGUE_SETTING = "EvfcPath";

/** The game path of a parameter file, as a member of a pack or as a file of its own. */
export function parameterFileGamePath(name: string): string {
  return `Event/EvfcParam/SimpleNpc/${name}.ss__EventFlow__EvfcParamSimpleNpc.bgyml`;
}

/** How an actor's `EvfcParams` list names a parameter file. */
export function parameterFileListedPath(name: string): string {
  return `Work/Event/EvfcParam/SimpleNpc/${name}.ss__EventFlow__EvfcParamSimpleNpc.gyml`;
}

/**
 * How a parameter file names a dialogue. The game finds the dialogue by its name only (its file is
 * `Event/EventFlow/<name>.bfevfl`); the folder "SimpleNpc" is the one tested in the game for our dialogues.
 */
export function dialogueReference(dialogueName: string): string {
  return `Work/Event/EventFlow/SimpleNpc/${dialogueName}.evfc`;
}

function isTrueBoolean(value: BymlValue | undefined): boolean {
  return isBymlScalar(value) && value.typeCode === BymlTypeCode.boolean && value.bytes[0] === 1;
}

/** The root of the model, checked: it names a dialogue and its banana settings are on. */
function checkedModelRoot(model: Uint8Array): { readonly root: BymlHash; readonly version: number; readonly endianness: "little" | "big" } {
  const document = readByml(model);
  const root = document.root;
  if (root === null || !isBymlHash(root) || typeof root.entries.get(DIALOGUE_SETTING) !== "string") {
    throw new Error(`the game's parameter file "${BANANA_PARAMETER_MODEL}" names no dialogue (${DIALOGUE_SETTING}).`);
  }
  for (const setting of BANANA_SETTINGS) {
    if (!isTrueBoolean(root.entries.get(setting))) {
      throw new Error(`the game's parameter file "${BANANA_PARAMETER_MODEL}" does not have "${setting}" on: it gives no banana.`);
    }
  }
  return { root, version: document.version, endianness: document.endianness };
}

/** The parameter file of a banana giver: the model's settings, naming the dialogue `dialogueName`. */
export function makeBananaParameterFile(model: Uint8Array, dialogueName: string): Uint8Array {
  const { root, version, endianness } = checkedModelRoot(model);
  const entries = new Map(root.entries);
  entries.set(DIALOGUE_SETTING, dialogueReference(dialogueName));
  return writeByml({ kind: "hash", entries }, { version, endianness });
}

/** The model parameter file, from the player's game. */
export function readBananaParameterModel(source: GameFileSource): Uint8Array {
  if (!source.has(PARAMETER_FILE_PACK)) {
    throw new Error(`the game has no "${PARAMETER_FILE_PACK}", where the banana settings are read.`);
  }
  const model = readSarc(source.readFile(PARAMETER_FILE_PACK)).files.get(parameterFileGamePath(BANANA_PARAMETER_MODEL));
  if (model === undefined) {
    throw new Error(`the game has no parameter file "${BANANA_PARAMETER_MODEL}", whose banana settings are copied.`);
  }
  return model;
}
