/**
 * The texts of a file, as numbers of 16 bits. A number is a character, or a part of a code (`textCodes.ts`). So a text
 * that nobody changes is written again exactly as it was, with its codes.
 *
 * A code starts with the number 14. Then come its group, its type, the size of its parameters in bytes, and its
 * parameters. A text ends with the number 0. But the parameters of a code can also have a 0, so the end of a text is
 * not always its first 0.
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { ByteWriter } from "../../binary/ByteWriter.ts";
import { type MsbtFile, sectionOf, withSection } from "./msbtFile.ts";
import { type TextCode, writtenTextCode } from "./textCodes.ts";

const CODE_START = 0x0e;
/** The game can also close a code. Then there are only its group and its type. */
const CODE_CLOSE = 0x0f;
const CODE_HEAD_LENGTH = 4;
const CODE_CLOSE_LENGTH = 3;
const UNIT = 2;
/** The section starts with the number of its texts. Then it has the place of each one. */
const PLACES_START = 4;
const PLACE_SIZE = 4;

/** A text: its characters and its codes, without its last 0. */
export type MessageUnits = Uint16Array;

/** A code, as the numbers of a text. */
export function unitsOfCode({ group, type, parameters }: TextCode): number[] {
  return [CODE_START, group, type, parameters.length * UNIT, ...parameters];
}

/** How many numbers the character or the code at this place has. */
function lengthAt(units: MessageUnits, at: number): number {
  switch (units[at]) {
    case CODE_START:
      return CODE_HEAD_LENGTH + (units[at + 3] ?? 0) / UNIT;
    case CODE_CLOSE:
      return CODE_CLOSE_LENGTH;
    default:
      return 1;
  }
}

/** The texts, in the order of the file. */
export function msbtMessages(file: MsbtFile): MessageUnits[] {
  const reader = new ByteReader(sectionOf(file, "TXT2"));
  const places = Array.from({ length: reader.readUint32(0) }, (_, index) => reader.readUint32(PLACES_START + PLACE_SIZE * index));
  return places.map((start, index) => readMessage(reader, start, places[index + 1] ?? reader.length));
}

function readMessage(reader: ByteReader, start: number, end: number): MessageUnits {
  const units = new Uint16Array((end - start) / UNIT);
  for (let index = 0; index < units.length; index++) {
    units[index] = reader.readUint16(start + UNIT * index);
  }
  let length = 0;
  while (length < units.length && units[length] !== 0) {
    length += lengthAt(units, length);
  }
  return units.slice(0, length);
}

export function withMessages(file: MsbtFile, messages: readonly MessageUnits[]): MsbtFile {
  const output = new ByteWriter();
  output.writeUint32(messages.length);
  output.reserve(PLACE_SIZE * messages.length);
  messages.forEach((units, index) => {
    output.setUint32At(PLACES_START + PLACE_SIZE * index, output.size);
    units.forEach((unit) => output.writeUint16(unit));
    output.writeUint16(0);
  });
  return withSection(file, "TXT2", output.toBytes());
}

/** A text with its codes, as a mod writes it. A code that closes another one is written "[[/group.type]]". */
export function writtenMessage(units: MessageUnits): string {
  let text = "";
  for (let at = 0; at < units.length; at += lengthAt(units, at)) {
    const [unit = 0, group = 0, type = 0] = units.subarray(at, at + CODE_CLOSE_LENGTH);
    if (unit === CODE_START) {
      text += writtenTextCode({ group, type, parameters: parametersAt(units, at) });
    } else {
      text += unit === CODE_CLOSE ? `[[/${group}.${type}]]` : String.fromCharCode(unit);
    }
  }
  return text;
}

/** The parameters of the code at this place. */
function parametersAt(units: MessageUnits, at: number): number[] {
  return [...units.subarray(at + CODE_HEAD_LENGTH, at + lengthAt(units, at))];
}

/** All the codes of the texts of a file, as a text writes them. */
export function msbtTextCodes(file: MsbtFile): Set<string> {
  const codes = new Set<string>();
  for (const units of msbtMessages(file)) {
    for (let at = 0; at < units.length; at += lengthAt(units, at)) {
      if (units[at] === CODE_START) {
        const [, group = 0, type = 0] = units.subarray(at);
        codes.add(writtenTextCode({ group, type, parameters: parametersAt(units, at) }));
      }
    }
  }
  return codes;
}
