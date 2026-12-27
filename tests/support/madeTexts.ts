/** What a mod says in the game, read in the files of texts that the patcher makes. */

import assert from "node:assert/strict";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { type MsbtFile, readMsbt } from "../../core/formats/texts/msbtFile.ts";
import { msbtLabels } from "../../core/formats/texts/msbtLabels.ts";
import { msbtMessages } from "../../core/formats/texts/msbtMessages.ts";
import { madeFile, settingIn } from "./madeFiles.ts";
import { present } from "./present.ts";

type MadeFiles = Pick<PatchResult, "files">;

/** The files of texts of the rhinodrome that the tests read. */
export const RACE_TEXTS = {
  bananas: "Glossary/LevelMsg/Develop/RaceLevelStage/Bananamond",
  checkpoints: "Glossary/LevelMsg/Develop/RaceLevelStage/Location",
  characters: "StageMsg/RaceLevelStage/SimpleNpcEvent",
} as const;

/** The game is in 17 languages, and each one has its own archive of texts. */
export const LANGUAGE_COUNT = 17;

/** What a label says in each language, by the code of the language ("USen"). */
export function textInEachLanguage(made: MadeFiles, textFile: string, label: string): ReadonlyMap<string, string> {
  const archives = [...made.files.keys()].filter((path) => path.startsWith("Mals/"));
  return new Map(
    archives.map((archive) => [present(/^Mals\/(\w{4})\./.exec(archive)?.[1]), textIn(textFileIn(made, archive, textFile), label)]),
  );
}

/** What a label says in one language. */
export function textInLanguage(made: MadeFiles, language: string, textFile: string, label: string): string {
  return textIn(madeTextFile(made, language, textFile), label);
}

/** A file of texts in one language. */
export function madeTextFile(made: MadeFiles, language: string, textFile: string): MsbtFile {
  const archive = [...made.files.keys()].find((path) => path.startsWith(`Mals/${language}.Product`));
  return textFileIn(made, present(archive), textFile);
}

/** The settings of the labels of a file of texts. */
export function labelSettings(made: MadeFiles, textFile: string): JsonObject {
  const path = `Event/MalsAttributesExporterParam/${textFile}.ss__MalsAttributesExporterParam.bgyml`;
  return settingIn(madeFile(made, path), "LabelList");
}

function textFileIn(made: MadeFiles, archive: string, textFile: string): MsbtFile {
  return readMsbt(present(readSarc(madeFile(made, archive)).files.get(`${textFile}.msbt`)));
}

function textIn(file: MsbtFile, label: string): string {
  const index = msbtLabels(file).get(label);
  assert.ok(index !== undefined, `no text "${label}"`);
  return String.fromCharCode(...present(msbtMessages(file)[index]));
}
