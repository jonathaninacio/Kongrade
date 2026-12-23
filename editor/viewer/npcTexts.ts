/**
 * An NPC's lines, or a banana's or checkpoint's name, in every language of the game: the messages labelled
 * "<NPC Id>_<line>" of its map, or "<Id>_<key>" of its map's names (editor/viewer/gameName.ts), read from each language's archive ("Mals/<language>.Product.<version>.sarc.zs", files
 * "StageMsg/<map>/….msbt"). The control codes (colours, pauses, icons) become tokens that keep all they hold:
 * "[[group.type]]", "[[group.type:parameters in hex]]", and "[[/group.type]]" for a closing one (editor/viewer/npcDialogue.ts).
 */

import { msbtLabels, msbtMessages, readMsbt } from "../../core/formats/msbt.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import type { GameNameKind } from "./gameName.ts";
import { GAME_LANGUAGES, type GameLanguage } from "./gameTexts.ts";

const MESSAGE_ARCHIVE_VERSIONS = ["300", "200", "100"];

/** A message as text, its control codes as tokens (see above). */
export function messageText(units: Uint16Array): string {
  let text = "";
  for (let index = 0; index < units.length; index++) {
    const unit = units[index] ?? 0;
    if (unit === 0x0e) {
      const group = units[index + 1] ?? 0;
      const type = units[index + 2] ?? 0;
      const size = units[index + 3] ?? 0;
      const parameters = units.slice(index + 4, index + 4 + Math.ceil(size / 2));
      const hex = [...parameters].map((value) => value.toString(16).padStart(4, "0")).join("");
      text += hex === "" ? `[[${group}.${type}]]` : `[[${group}.${type}:${hex}]]`;
      index += 3 + parameters.length;
    } else if (unit === 0x0f) {
      text += `[[/${units[index + 1] ?? 0}.${units[index + 2] ?? 0}]]`;
      index += 2;
    } else if (unit === 0) {
      break;
    } else {
      text += String.fromCharCode(unit);
    }
  }
  return text;
}

/** The lines of an NPC (by its Id) in a map, by language, then by line ("TalkBalloon", "TalkBalloon_SwitchOn"…). */
export function npcTexts(source: GameFileSource, stage: string, npcId: string): Partial<Record<GameLanguage, Record<string, string>>> {
  const folder = `StageMsg/${stage}/`;
  return labelledTexts(source, (file) => file.startsWith(folder) && file.endsWith(".msbt"), npcId);
}

/** The names of something of a map (by its Id), by language, then by key: its messages in that kind of names of the map. */
export function gameNameTexts(source: GameFileSource, stage: string, id: string, kind: Pick<GameNameKind, "messages">): Partial<Record<GameLanguage, Record<string, string>>> {
  const file = `Glossary/LevelMsg/Develop/${stage}/${kind.messages}.msbt`;
  return labelledTexts(source, (candidate) => candidate === file, id);
}

/** The messages labelled "<owner Id>_<key>" of the message files `isFile` takes, by language, then by key. */
function labelledTexts(source: GameFileSource, isFile: (file: string) => boolean, ownerId: string): Partial<Record<GameLanguage, Record<string, string>>> {
  const prefix = `${ownerId}_`;
  const found: Partial<Record<GameLanguage, Record<string, string>>> = {};
  for (const language of GAME_LANGUAGES) {
    const archive = MESSAGE_ARCHIVE_VERSIONS.map((version) => `Mals/${language}.Product.${version}.sarc.zs`).find((path) => source.has(path));
    if (archive === undefined) {
      continue;
    }
    const lines: Record<string, string> = {};
    for (const [file, data] of readSarc(source.readFile(archive)).files) {
      if (!isFile(file)) {
        continue;
      }
      const message = readMsbt(data);
      const texts = msbtMessages(message);
      for (const [label, index] of msbtLabels(message)) {
        if (label.startsWith(prefix)) {
          lines[label.slice(prefix.length)] = messageText(texts[index] ?? new Uint16Array());
        }
      }
    }
    if (Object.keys(lines).length > 0) {
      found[language] = lines;
    }
  }
  return found;
}
