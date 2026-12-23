/**
 * MSBT: the game's message files (one per text group, in the "Mals/<language>.Product.<n>.sarc" archives).
 *
 * Layout (little-endian): a 32-byte header ("MsgStdBn", byte order mark FF FE, encoding 1 = UTF-16, section count at
 * 0x0E, file size at 0x12), then sections, each with a 16-byte header (4-letter name, body size, 8 zero bytes) and a
 * body padded with 0xAB bytes to a multiple of 16. Three sections matter here:
 *   - LBL1: the labels (message names), in hash buckets: each label is (length byte, name, message index);
 *   - ATR1: one attribute record of fixed size per message;
 *   - TXT2: the messages, as UTF-16 code units ending with 0; tags start with 0x0E (with their size) or 0x0F.
 * Other sections are kept byte for byte. Messages are kept as code units, so tags survive untouched.
 */

import { textCodeProblem, textParts, writtenTextCode } from "./textCodes.ts";
import { unsafeCharacter } from "./unsafeCharacters.ts";

const MAGIC = "MsgStdBn";
const HEADER_SIZE = 0x20;
const SECTION_HEADER_SIZE = 0x10;
const SECTION_ALIGNMENT = 16;
const PADDING_BYTE = 0xab;
const LABEL_HASH_MULTIPLIER = 0x492;
const TAG_START = 0x0e;
const TAG_END = 0x0f;

export interface MsbtSection {
  readonly name: string;
  readonly body: Uint8Array;
}

export interface MsbtFile {
  readonly header: Uint8Array;
  readonly sections: readonly MsbtSection[];
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function readMsbt(data: Uint8Array): MsbtFile {
  if (String.fromCharCode(...data.subarray(0, 8)) !== MAGIC || data[8] !== 0xff || data[9] !== 0xfe) {
    throw new Error("This is not a little-endian MSBT message file.");
  }
  if (data[0x0c] !== 1) {
    throw new Error("This MSBT file is not in UTF-16.");
  }
  const count = view(data).getUint16(0x0e, true);
  const sections: MsbtSection[] = [];
  let offset = HEADER_SIZE;
  for (let index = 0; index < count; index++) {
    if (offset + SECTION_HEADER_SIZE > data.length) {
      throw new Error("This MSBT file is shorter than its sections.");
    }
    const name = String.fromCharCode(...data.subarray(offset, offset + 4));
    const size = view(data).getUint32(offset + 4, true);
    const start = offset + SECTION_HEADER_SIZE;
    if (start + size > data.length) {
      throw new Error(`The MSBT section ${name} is longer than the file.`);
    }
    sections.push({ name, body: data.slice(start, start + size) });
    offset = Math.ceil((start + size) / SECTION_ALIGNMENT) * SECTION_ALIGNMENT;
  }
  return { header: data.slice(0, HEADER_SIZE), sections };
}

export function writeMsbt(file: MsbtFile): Uint8Array {
  let size = HEADER_SIZE;
  for (const section of file.sections) {
    size = Math.ceil((size + SECTION_HEADER_SIZE + section.body.length) / SECTION_ALIGNMENT) * SECTION_ALIGNMENT;
  }
  const out = new Uint8Array(size).fill(PADDING_BYTE);
  out.set(file.header, 0);
  const output = view(out);
  output.setUint16(0x0e, file.sections.length, true);
  output.setUint32(0x12, size, true);
  let offset = HEADER_SIZE;
  for (const section of file.sections) {
    for (let index = 0; index < 4; index++) {
      out[offset + index] = section.name.charCodeAt(index);
    }
    output.setUint32(offset + 4, section.body.length, true);
    out.fill(0, offset + 8, offset + SECTION_HEADER_SIZE);
    out.set(section.body, offset + SECTION_HEADER_SIZE);
    offset = Math.ceil((offset + SECTION_HEADER_SIZE + section.body.length) / SECTION_ALIGNMENT) * SECTION_ALIGNMENT;
  }
  return out;
}

function sectionBody(file: MsbtFile, name: string): Uint8Array {
  const section = file.sections.find((candidate) => candidate.name === name);
  if (section === undefined) {
    throw new Error(`This MSBT file has no ${name} section.`);
  }
  return section.body;
}

function withSection(file: MsbtFile, name: string, body: Uint8Array): MsbtFile {
  return { header: file.header, sections: file.sections.map((section) => (section.name === name ? { name, body } : section)) };
}

/** The labels by hash bucket, in file order: (name, message index). */
function readBuckets(file: MsbtFile): { name: string; index: number }[][] {
  const body = sectionBody(file, "LBL1");
  const data = view(body);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const buckets: { name: string; index: number }[][] = [];
  const bucketCount = data.getUint32(0, true);
  for (let bucket = 0; bucket < bucketCount; bucket++) {
    const count = data.getUint32(4 + 8 * bucket, true);
    let offset = data.getUint32(8 + 8 * bucket, true);
    const labels: { name: string; index: number }[] = [];
    for (let item = 0; item < count; item++) {
      const length = body[offset] ?? 0;
      labels.push({ name: decoder.decode(body.subarray(offset + 1, offset + 1 + length)), index: data.getUint32(offset + 1 + length, true) });
      offset += 1 + length + 4;
    }
    buckets.push(labels);
  }
  return buckets;
}

function writeBuckets(buckets: readonly (readonly { name: string; index: number }[])[]): Uint8Array {
  const encoder = new TextEncoder();
  const names = buckets.map((labels) => labels.map((label) => ({ ...label, bytes: encoder.encode(label.name) })));
  const tableSize = 4 + 8 * buckets.length;
  const dataSize = names.flat().reduce((total, label) => total + 1 + label.bytes.length + 4, 0);
  const body = new Uint8Array(tableSize + dataSize);
  const data = view(body);
  data.setUint32(0, buckets.length, true);
  let offset = tableSize;
  names.forEach((labels, bucket) => {
    data.setUint32(4 + 8 * bucket, labels.length, true);
    data.setUint32(8 + 8 * bucket, offset, true);
    for (const label of labels) {
      if (label.bytes.length > 255) {
        throw new Error(`The MSBT label "${label.name}" is longer than 255 bytes.`);
      }
      body[offset] = label.bytes.length;
      body.set(label.bytes, offset + 1);
      data.setUint32(offset + 1 + label.bytes.length, label.index, true);
      offset += 1 + label.bytes.length + 4;
    }
  });
  return body;
}

/** The game's label hash: bucket of a label name. */
export function msbtLabelBucket(name: string, bucketCount: number): number {
  let hash = 0;
  for (const byte of new TextEncoder().encode(name)) {
    hash = (Math.imul(hash, LABEL_HASH_MULTIPLIER) + byte) >>> 0;
  }
  return hash % bucketCount;
}

/** Message index of each label. */
export function msbtLabels(file: MsbtFile): Map<string, number> {
  return new Map(readBuckets(file).flat().map((label) => [label.name, label.index]));
}

/** The messages, as UTF-16 code units without their final 0. */
export function msbtMessages(file: MsbtFile): Uint16Array[] {
  const body = sectionBody(file, "TXT2");
  const data = view(body);
  const count = data.getUint32(0, true);
  const messages: Uint16Array[] = [];
  for (let index = 0; index < count; index++) {
    const start = data.getUint32(4 + 4 * index, true);
    const end = index + 1 < count ? data.getUint32(8 + 4 * index, true) : body.length;
    const units: number[] = [];
    let position = start;
    // The message ends at the first 0 that is not inside a tag.
    while (position + 1 < end) {
      const unit = data.getUint16(position, true);
      if (unit === 0) {
        break;
      }
      const tagLength = unit === TAG_START ? 4 + data.getUint16(position + 6, true) / 2 : unit === TAG_END ? 3 : 1;
      for (let part = 0; part < tagLength; part++) {
        units.push(data.getUint16(position + 2 * part, true));
      }
      position += 2 * tagLength;
    }
    messages.push(Uint16Array.from(units));
  }
  return messages;
}

function writeMessages(messages: readonly Uint16Array[]): Uint8Array {
  const tableSize = 4 + 4 * messages.length;
  const body = new Uint8Array(tableSize + messages.reduce((total, units) => total + 2 * (units.length + 1), 0));
  const data = view(body);
  data.setUint32(0, messages.length, true);
  let offset = tableSize;
  messages.forEach((units, index) => {
    data.setUint32(4 + 4 * index, offset, true);
    units.forEach((unit, position) => data.setUint16(offset + 2 * position, unit, true));
    offset += 2 * (units.length + 1);
  });
  return body;
}

/** The tag that starts a new page of a conversation (group 0, tag 4, no parameters). */
const PAGE_BREAK = [TAG_START, 0, 4, 0];

/** The code units of a page's text, its code marks ("[[g.t]]", "[[g.t:hex]]") made control codes again. */
function pageUnits(page: string, units: number[]): void {
  for (const part of textParts(page)) {
    if ("plain" in part) {
      for (let position = 0; position < part.plain.length; position++) {
        units.push(part.plain.charCodeAt(position));
      }
    } else if (part.code !== null) {
      const { group, type, parameters } = part.code;
      units.push(TAG_START, group, type, parameters.length * 2, ...parameters);
    }
  }
}

/**
 * The code units of a text; an empty line ("\n\n") becomes a page break, as in the game's conversations, and a code mark
 * ("[[1.4:cd0a]]", "[[0.0:0004000a…]]", as the editor reads the game's texts) the control code again. Refuses a code
 * that is not the game's, and a control character written by itself: nothing but these codes ever reaches the game.
 */
export function msbtTextUnits(text: string): Uint16Array {
  const problem = textCodeProblem(text) ?? (unsafeCharacter(text) === null ? null : `the text holds the character ${unsafeCharacter(text)}.`);
  if (problem !== null) {
    throw new Error(`This text cannot be given to the game: ${problem}`);
  }
  const units: number[] = [];
  text.split("\n\n").forEach((page, index) => {
    if (index > 0) {
      units.push(...PAGE_BREAK);
    }
    pageUnits(page, units);
  });
  return Uint16Array.from(units);
}

/**
 * Adds a message at the end: its label, its text (an empty line starts a new page), and a copy of the attribute record
 * of the message `attributesOf` (an existing label of the same kind). Refuses a label that already exists.
 */
export function addMsbtMessage(file: MsbtFile, label: string, text: string, attributesOf: string): MsbtFile {
  const labels = msbtLabels(file);
  if (labels.has(label)) {
    throw new Error(`the message "${label}" already exists.`);
  }
  const modelIndex = labels.get(attributesOf);
  if (modelIndex === undefined) {
    throw new Error(`there is no message "${attributesOf}" to copy the attributes of.`);
  }
  const messages = msbtMessages(file);
  const attributes = sectionBody(file, "ATR1");
  const attributeData = view(attributes);
  const count = attributeData.getUint32(0, true);
  const recordSize = attributeData.getUint32(4, true);
  if (count !== messages.length || attributes.length !== 8 + count * recordSize) {
    throw new Error("this MSBT file has attribute records that do not match its messages.");
  }
  const newIndex = messages.length;
  const newAttributes = new Uint8Array(attributes.length + recordSize);
  newAttributes.set(attributes, 0);
  view(newAttributes).setUint32(0, count + 1, true);
  newAttributes.set(attributes.subarray(8 + modelIndex * recordSize, 8 + (modelIndex + 1) * recordSize), attributes.length);

  const buckets = readBuckets(file);
  const bucket = buckets[msbtLabelBucket(label, buckets.length)];
  if (bucket === undefined) {
    throw new Error("this MSBT file has no label buckets.");
  }
  bucket.push({ name: label, index: newIndex });
  const units = msbtTextUnits(text);
  let result = withSection(file, "LBL1", writeBuckets(buckets));
  result = withSection(result, "ATR1", newAttributes);
  return withSection(result, "TXT2", writeMessages([...messages, units]));
}

/** Every code the messages of a file hold, as a text writes them (`writtenTextCode`). */
export function msbtTextCodes(file: MsbtFile): Set<string> {
  const found = new Set<string>();
  for (const units of msbtMessages(file)) {
    for (let at = 0; at < units.length; at++) {
      if (units[at] === TAG_START) {
        const length = (units[at + 3] ?? 0) / 2;
        found.add(writtenTextCode({ group: units[at + 1] ?? 0, type: units[at + 2] ?? 0, parameters: [...units.subarray(at + 4, at + 4 + length)] }));
        at += 3 + length;
      } else if (units[at] === TAG_END) {
        at += 2;
      }
    }
  }
  return found;
}

/** The same file with its labels and messages rebuilt from their parsed form (what an added message rewrites). */
export function rebuildMsbt(file: MsbtFile): MsbtFile {
  return withSection(withSection(file, "LBL1", writeBuckets(readBuckets(file))), "TXT2", writeMessages(msbtMessages(file)));
}
