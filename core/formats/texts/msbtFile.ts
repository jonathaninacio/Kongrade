/**
 * The files that have the texts of the game. Such a file has a group of texts in one language, for example all the
 * names of the bananas of a map. Its name ends with ".msbt".
 *
 * The file is a list of sections, and three of them matter here:
 *   - LBL1 has the label of each text (`msbtLabels.ts`);
 *   - ATR1 has the settings of each text, which Kongrade does not read (`addMsbtMessage.ts`);
 *   - TXT2 has the texts (`msbtMessages.ts`).
 * The other sections stay as they are.
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { ByteWriter } from "../../binary/ByteWriter.ts";

const MAGIC = "MsgStdBn";
/** The places of the fields of the header. */
const HEADER = { byteOrder: 0x08, encoding: 0x0c, sectionCount: 0x0e, fileSize: 0x12, size: 0x20 } as const;
/** The places of the fields at the start of a section. Its content comes right after. */
const SECTION = { name: 0x00, contentSize: 0x04, size: 0x10 } as const;
const SECTION_NAME_LENGTH = 4;
const SECTION_ALIGNMENT = 16;
/** The game fills the end of a section with this byte. */
const PADDING = 0xab;
const LITTLE_ENDIAN = 0xfeff;
const UTF16 = 1;

export type MsbtSectionName = "LBL1" | "ATR1" | "TXT2";

interface MsbtSection {
  readonly name: string;
  readonly content: Uint8Array;
}

export interface MsbtFile {
  readonly header: Uint8Array;
  readonly sections: readonly MsbtSection[];
}

export function readMsbt(data: Uint8Array): MsbtFile {
  const reader = new ByteReader(data);
  if (data.length < HEADER.size || reader.readAscii(0, MAGIC.length) !== MAGIC || reader.readUint16(HEADER.byteOrder) !== LITTLE_ENDIAN) {
    throw new Error("This is not a little-endian MSBT message file.");
  }
  if (reader.readUint8(HEADER.encoding) !== UTF16) {
    throw new Error("This MSBT file is not in UTF-16.");
  }
  const sections: MsbtSection[] = [];
  let place: number = HEADER.size;
  for (let index = 0; index < reader.readUint16(HEADER.sectionCount); index++) {
    const name = reader.readAscii(place + SECTION.name, SECTION_NAME_LENGTH);
    const content = reader.readBytes(place + SECTION.size, reader.readUint32(place + SECTION.contentSize));
    sections.push({ name, content });
    place = nextSection(place + SECTION.size + content.length);
  }
  return { header: reader.readBytes(0, HEADER.size), sections };
}

/** Where the next section starts, when this one ends here. */
function nextSection(end: number): number {
  return Math.ceil(end / SECTION_ALIGNMENT) * SECTION_ALIGNMENT;
}

export function writeMsbt({ header, sections }: MsbtFile): Uint8Array {
  const file = new ByteWriter();
  file.writeBytes(header);
  for (const { name, content } of sections) {
    const place = file.reserve(SECTION.size);
    file.setBytesAt(place + SECTION.name, new TextEncoder().encode(name));
    file.setUint32At(place + SECTION.contentSize, content.length);
    file.writeBytes(content);
    file.writeBytes(new Uint8Array(nextSection(file.size) - file.size).fill(PADDING));
  }
  file.setUint16At(HEADER.sectionCount, sections.length);
  file.setUint32At(HEADER.fileSize, file.size);
  return file.toBytes();
}

/** The content of a section. */
export function sectionOf(file: MsbtFile, name: MsbtSectionName): Uint8Array {
  const section = file.sections.find((candidate) => candidate.name === name);
  if (section === undefined) {
    throw new Error(`This MSBT file has no ${name} section.`);
  }
  return section.content;
}

/** The same file, with another content in one of its sections. */
export function withSection(file: MsbtFile, name: MsbtSectionName, content: Uint8Array): MsbtFile {
  return { ...file, sections: file.sections.map((section) => (section.name === name ? { name, content } : section)) };
}
