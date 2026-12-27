/**
 * The labels of the texts of a file. The game asks for a text by its label.
 *
 * The labels are in several lists. A number computed from a label says which list it is in, so the game finds it
 * quickly. A label has its length, its characters, then the number of its text.
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { ByteWriter } from "../../binary/ByteWriter.ts";
import { type MsbtFile, sectionOf, withSection } from "./msbtFile.ts";

/** The section starts with the number of its lists. Then each list has how many labels it has, and where they start. */
const LISTS_START = 4;
const LIST = { labelCount: 0, firstLabel: 4, size: 8 } as const;
const LABEL_MAX_BYTES = 255;
const HASH_MULTIPLIER = 0x492;

export interface MsbtLabel {
  readonly name: string;
  /** The number of the text, in the order of the file. */
  readonly index: number;
}

export type MsbtLabelLists = readonly (readonly MsbtLabel[])[];

/** The number of the text of each label. */
export function msbtLabels(file: MsbtFile): Map<string, number> {
  const labels = readLabelLists(file).flat();
  return new Map(labels.map(({ name, index }) => [name, index]));
}

export function readLabelLists(file: MsbtFile): MsbtLabelLists {
  const reader = new ByteReader(sectionOf(file, "LBL1"));
  return Array.from({ length: reader.readUint32(0) }, (_, list) => {
    const place = LISTS_START + LIST.size * list;
    const labelCount = reader.readUint32(place + LIST.labelCount);
    const labels: MsbtLabel[] = [];
    let label = reader.readUint32(place + LIST.firstLabel);
    while (labels.length < labelCount) {
      const length = reader.readUint8(label);
      const end = label + 1 + length;
      labels.push({ name: reader.readText(label + 1, length), index: reader.readUint32(end) });
      label = end + 4;
    }
    return labels;
  });
}

export function withLabelLists(file: MsbtFile, lists: MsbtLabelLists): MsbtFile {
  const output = new ByteWriter();
  output.writeUint32(lists.length);
  output.reserve(LIST.size * lists.length);
  lists.forEach((labels, list) => {
    const place = LISTS_START + LIST.size * list;
    output.setUint32At(place + LIST.labelCount, labels.length);
    output.setUint32At(place + LIST.firstLabel, output.size);
    labels.forEach((label) => writeLabel(output, label));
  });
  return withSection(file, "LBL1", output.toBytes());
}

function writeLabel(output: ByteWriter, { name, index }: MsbtLabel): void {
  const bytes = new TextEncoder().encode(name);
  if (bytes.length > LABEL_MAX_BYTES) {
    throw new Error(`The MSBT label "${name}" is longer than ${LABEL_MAX_BYTES} bytes.`);
  }
  output.writeUint8(bytes.length);
  output.writeBytes(bytes);
  output.writeUint32(index);
}

/** The number of the list that a label goes in. */
export function labelListOf(name: string, listCount: number): number {
  let hash = 0;
  for (const byte of new TextEncoder().encode(name)) {
    hash = (Math.imul(hash, HASH_MULTIPLIER) + byte) >>> 0;
  }
  return hash % listCount;
}
