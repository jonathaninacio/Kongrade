/**
 * The archives of the game's texts. There is one for each language.
 */

import { type MsbtFile, readMsbt } from "../../formats/texts/msbtFile.ts";
import { messageArchivePath } from "../../game/messageArchive.ts";
import { isOneOf } from "../../lists.ts";
import { GAME_LANGUAGES, type GameLanguage } from "../gameLanguages.ts";
import type { PatchRun } from "./patchRun.ts";

/** The archive of each language. There is always at least one. */
export function messageArchives(run: PatchRun): readonly [string, ...string[]] {
  const found = GAME_LANGUAGES.flatMap((language) => messageArchivePath(run.source, language) ?? []);
  const [first, ...others] = found;
  if (first === undefined) {
    throw new Error("the game has no message archive (Mals/...).");
  }
  return [first, ...others];
}

export function languageOfArchive(archive: string): GameLanguage | null {
  const language = /^Mals\/([A-Za-z]{4})\./.exec(archive)?.[1];
  return isOneOf(GAME_LANGUAGES, language) ? language : null;
}

/** The texts of a group, in the language of an archive. */
export function readMessages(run: PatchRun, archive: string, group: string): MsbtFile {
  return readMsbt(run.dataFiles.getRawMember(archive, `${group}.msbt`));
}
