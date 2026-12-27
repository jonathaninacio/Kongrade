/**
 * Reads, in every language of the game, what a character says, or the name of a banana or of a checkpoint.
 *
 * The label of such a text starts with the Id of its object: "<Id>_TalkBalloon" is a balloon of a character. What comes
 * after the Id is the key of the text.
 */

import { GAME_LANGUAGES } from "../../../core/bnzon/gameLanguages.ts";
import { readSarc } from "../../../core/formats/sarc.ts";
import { readMsbt } from "../../../core/formats/texts/msbtFile.ts";
import { msbtLabels } from "../../../core/formats/texts/msbtLabels.ts";
import { msbtMessages, writtenMessage } from "../../../core/formats/texts/msbtMessages.ts";
import { messageArchivePath } from "../../../core/game/messageArchive.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import type { GameNameKind } from "../texts/gameName.ts";
import type { TextsOfGame } from "./textsOfGame.ts";

/** What a character of a map says. */
export function npcTexts(source: GameFileSource, stage: string, npcId: string): TextsOfGame {
  const folder = `StageMsg/${stage}/`;
  return textsOf(source, npcId, (file) => file.startsWith(folder) && file.endsWith(".msbt"));
}

/** The names of a banana or of a checkpoint of a map. */
export function gameNameTexts(source: GameFileSource, stage: string, id: string, { messages }: Pick<GameNameKind, "messages">): TextsOfGame {
  const nameFile = `Glossary/LevelMsg/Develop/${stage}/${messages}.msbt`;
  return textsOf(source, id, (file) => file === nameFile);
}

/** The texts of an object, in the files that `isWanted` chooses. */
function textsOf(source: GameFileSource, id: string, isWanted: (file: string) => boolean): TextsOfGame {
  return Object.fromEntries(
    GAME_LANGUAGES.flatMap((language) => {
      const archive = messageArchivePath(source, language);
      const files = archive === undefined ? [] : [...readSarc(source.readFile(archive)).files];
      const texts = files.filter(([file]) => isWanted(file)).flatMap(([, data]) => labelledTexts(data, `${id}_`));
      return texts.length === 0 ? [] : [[language, Object.fromEntries(texts)]];
    }),
  );
}

function labelledTexts(data: Uint8Array, prefix: string): (readonly [key: string, text: string])[] {
  const file = readMsbt(data);
  const messages = msbtMessages(file);
  const labels = [...msbtLabels(file)].filter(([label]) => label.startsWith(prefix));
  return labels.map(([label, index]) => [label.slice(prefix.length), writtenMessage(messages[index] ?? new Uint16Array())]);
}
