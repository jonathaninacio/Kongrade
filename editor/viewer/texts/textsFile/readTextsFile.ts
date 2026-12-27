/**
 * Reads a file of texts that comes back from a person or an AI (`textsFileExport.ts` writes it).
 *
 * Only the marker lines count, and the texts under them. So the reader accepts what often happens to such a file. The
 * guide can be changed, a chat can put its own words around, and the spaces can be different.
 */

import { GAME_LANGUAGES, type GameLanguage, type TextsByLanguage } from "../../../../core/bnzon/gameLanguages.ts";
import { cleanedText } from "../cleanedText.ts";
import { TEXT_MAX, withLanguageText } from "../languageTexts.ts";
import type { FilledTexts } from "./fileTexts.ts";

const OWNER_LINE = /^====\s*(?:NPC|BANANA|CHECKPOINT)\s+(\S+)/;
const TEXT_LINE = /^----\s*(\S+)/;
const LANGUAGE_LINE = /^>>\s*([A-Za-z]{4})(?![A-Za-z])/;
const END_LINE = /^====\s*END\b/;
/** A chat often puts a file between two lines like this one. */
const FENCE_LINE = /^\s*```/;
const BYTE_ORDER_MARK = /^\uFEFF/;

/** The texts of the file, by the id of their element. */
export function readTextsFile(file: string): ReadonlyMap<string, FilledTexts> {
  const reader = new TextsFileReader();
  for (const line of file.replace(BYTE_ORDER_MARK, "").split(/\r?\n/)) {
    if (END_LINE.test(line)) {
      break;
    }
    reader.readLine(line.trimEnd());
  }
  reader.endText();
  if (reader.owners.size === 0) {
    throw new Error(`The file is not a file of texts: it has no "==== NPC <id> ====", "==== BANANA <id> ====" or "==== CHECKPOINT <id> ====" line.`);
  }
  return reader.owners;
}

/** Remembers where the last marker lines are: in which element, in which of its texts, and in which language. */
class TextsFileReader {
  readonly owners = new Map<string, Map<string, TextsByLanguage>>();
  #owner: Map<string, TextsByLanguage> | null = null;
  #key: string | null = null;
  #language: GameLanguage | null = null;
  #lines: string[] = [];

  readLine(line: string): void {
    if (!this.#readMarker(line) && this.#language !== null && line.trim() !== "" && !FENCE_LINE.test(line)) {
      this.#lines.push(line.trim());
    }
  }

  /** Keeps the text of the last language. An empty one is still to fill, so it is not kept. */
  endText(): void {
    const text = this.#lines.join("\n");
    if (this.#owner !== null && this.#key !== null && this.#language !== null && text !== "" && text.length <= TEXT_MAX) {
      this.#owner.set(this.#key, withLanguageText(this.#owner.get(this.#key) ?? {}, this.#language, cleanedText(text)));
    }
    this.#language = null;
    this.#lines = [];
  }

  /** Tells whether the line was a marker line. */
  #readMarker(line: string): boolean {
    const [, id] = OWNER_LINE.exec(line) ?? [];
    if (id !== undefined) {
      this.#startOwner(id);
      return true;
    }
    const [, key] = TEXT_LINE.exec(line) ?? [];
    if (key !== undefined && this.#owner !== null) {
      this.#startText(this.#owner, key);
      return true;
    }
    const [, code] = LANGUAGE_LINE.exec(line) ?? [];
    if (code !== undefined && this.#key !== null) {
      this.endText();
      this.#language = GAME_LANGUAGES.find((language) => language.toLowerCase() === code.toLowerCase()) ?? null;
      return true;
    }
    return false;
  }

  #startOwner(id: string): void {
    this.endText();
    this.#owner = new Map();
    this.#key = null;
    this.owners.set(id, this.#owner);
  }

  #startText(owner: Map<string, TextsByLanguage>, key: string): void {
    this.endText();
    this.#key = key;
    owner.set(key, {});
  }
}
