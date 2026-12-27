/**
 * Checks the codes in the texts of a mod.
 *
 * Some codes name something of the game: a number, a name or a button. The game may not have the thing that such a code
 * names. So the patcher only takes a code that is already in a text of the game.
 */

import { namesGameData } from "../../formats/texts/gameTextCodes.ts";
import { readMsbt } from "../../formats/texts/msbtFile.ts";
import { msbtTextCodes } from "../../formats/texts/msbtMessages.ts";
import { textParts, writtenTextCode } from "../../formats/texts/textCodes.ts";
import { messageArchives } from "./messageArchives.ts";
import type { PatchRun } from "./patchRun.ts";

/** Refuses the texts when one has a code that no text of the game has. */
export function checkNamedCodes(run: PatchRun, texts: readonly string[]): void {
  const missing = new Set(texts.flatMap(namedCodesOf));
  // To read all the texts of the game takes time, and few texts of the mods have such a code.
  for (const archive of missing.size === 0 ? [] : messageArchives(run)) {
    codesOfArchive(run, archive).forEach((code) => missing.delete(code));
    if (missing.size === 0) {
      return;
    }
  }
  const [code] = missing;
  if (code !== undefined) {
    throw new Error(`the code "${code}" of a text is not in the game's texts: it cannot be given to the game.`);
  }
}

function namedCodesOf(text: string): string[] {
  return textParts(text).flatMap((part) => ("code" in part && part.code !== null && namesGameData(part.code) ? [writtenTextCode(part.code)] : []));
}

function codesOfArchive(run: PatchRun, archive: string): string[] {
  const members = run.dataFiles.members(archive).filter((member) => member.endsWith(".msbt"));
  return members.flatMap((member) => [...msbtTextCodes(readMsbt(run.dataFiles.getRawMember(archive, member)))]);
}
