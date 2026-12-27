/** Adds a text to a file of the game. */

import { ByteReader } from "../../binary/ByteReader.ts";
import { ByteWriter } from "../../binary/ByteWriter.ts";
import { unsafeCharacter } from "../unsafeCharacters.ts";
import { textCodeProblem } from "./gameTextCodes.ts";
import { type MsbtFile, sectionOf, withSection } from "./msbtFile.ts";
import { labelListOf, msbtLabels, readLabelLists, withLabelLists } from "./msbtLabels.ts";
import { type MessageUnits, msbtMessages, unitsOfCode, withMessages } from "./msbtMessages.ts";
import { type TextCode, textParts } from "./textCodes.ts";

/** An empty line of a text starts a new page in the game. This code does it. */
const PAGE_MARK = "\n\n";
const NEXT_PAGE: TextCode = { group: 0, type: 4, parameters: [] };

/** The section of the settings starts with the number of its texts, then the size of the settings of one text. */
const SETTINGS = { count: 0, size: 4, first: 8 } as const;

/**
 * Turns a text into the numbers that the game reads. Stops with an error when the text has a character or a code that
 * the game does not take, so nothing else ever reaches the game.
 */
export function msbtTextUnits(text: string): MessageUnits {
  const unsafe = unsafeCharacter(text);
  const problem = textCodeProblem(text) ?? (unsafe === null ? null : `the text holds the character ${unsafe}.`);
  if (problem !== null) {
    throw new Error(`This text cannot be given to the game: ${problem}`);
  }
  const pages = text.split(PAGE_MARK).map(unitsOfPage);
  return Uint16Array.from(pages.flatMap((page, index) => (index === 0 ? page : [...unitsOfCode(NEXT_PAGE), ...page])));
}

function unitsOfPage(page: string): number[] {
  return textParts(page).flatMap((part) => {
    if ("plain" in part) {
      return Array.from({ length: part.plain.length }, (_, index) => part.plain.charCodeAt(index));
    }
    return part.code === null ? [] : unitsOfCode(part.code);
  });
}

/** Adds a text at the end of a file. It takes its settings from the text that has the label `modelLabel`. */
export function addMsbtMessage(file: MsbtFile, label: string, text: string, modelLabel: string): MsbtFile {
  const labels = msbtLabels(file);
  if (labels.has(label)) {
    throw new Error(`the message "${label}" already exists.`);
  }
  const model = labels.get(modelLabel);
  if (model === undefined) {
    throw new Error(`there is no message "${modelLabel}" to copy the attributes of.`);
  }
  const messages = msbtMessages(file);
  const withText = withMessages(file, [...messages, msbtTextUnits(text)]);
  return withLabel(withSettingsOf(withText, model, messages.length), label, messages.length);
}

function withLabel(file: MsbtFile, name: string, index: number): MsbtFile {
  const lists = readLabelLists(file);
  const chosen = labelListOf(name, lists.length);
  return withLabelLists(file, lists.map((labels, list) => (list === chosen ? [...labels, { name, index }] : labels)));
}

/** Adds the settings of a new text: the same as the ones of the text number `model`. */
function withSettingsOf(file: MsbtFile, model: number, messageCount: number): MsbtFile {
  const settings = sectionOf(file, "ATR1");
  const reader = new ByteReader(settings);
  const size = reader.readUint32(SETTINGS.size);
  if (reader.readUint32(SETTINGS.count) !== messageCount || settings.length !== SETTINGS.first + messageCount * size) {
    throw new Error("this MSBT file has attribute records that do not match its messages.");
  }
  const output = new ByteWriter();
  output.writeBytes(settings);
  output.writeBytes(reader.readBytes(SETTINGS.first + model * size, size));
  output.setUint32At(SETTINGS.count, messageCount + 1);
  return withSection(file, "ATR1", output.toBytes());
}
