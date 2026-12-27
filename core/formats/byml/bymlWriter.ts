/**
 * Writes a BYML document. Kongrade reads the values of a document with `bymlReader.ts`, changes some of them, and
 * writes the document again.
 *
 * The file has a header, then the names of the fields, then the texts, then the values. Everything is in the same order
 * as in the files of the game, so a document that did not change gives the same bytes again.
 */

import { ByteWriter, type Endianness } from "../../binary/ByteWriter.ts";
import { BymlOutput, type TextPlaces, writeTextTable } from "./BymlOutput.ts";
import type { BymlValue } from "./bymlTypes.ts";
import { type BymlContainer, numberContainers } from "./sameContainers.ts";
import { compareUtf8 } from "./utf8Order.ts";

/** The header has 16 bytes. These are the places of its fields. */
const HEADER = { signature: 0x00, version: 0x02, names: 0x04, texts: 0x08, root: 0x0c, size: 0x10 } as const;
/** The version of all the documents of the game. */
const GAME_VERSION = 7;

export interface BymlWriteOptions {
  readonly version?: number;
  readonly endianness?: Endianness;
  /**
   * Whether a content that is used several times is written only once. Some documents of the game do it, and some do
   * not.
   */
  readonly shareIdenticalNodes?: boolean;
}

export function writeByml(
  root: BymlContainer | null,
  { version = GAME_VERSION, endianness = "little", shareIdenticalNodes = false }: BymlWriteOptions = {},
): Uint8Array {
  const { names, texts } = textsOf(root);
  const output = new ByteWriter(endianness);
  output.reserve(HEADER.size);
  output.setBytesAt(HEADER.signature, new TextEncoder().encode(endianness === "little" ? "YB" : "BY"));
  output.setUint16At(HEADER.version, version);
  output.setUint32At(HEADER.names, writeTextTable(output, names));
  output.setUint32At(HEADER.texts, writeTextTable(output, texts));
  if (root !== null) {
    const values = new BymlOutput(output, placesOf(names), placesOf(texts), shareIdenticalNodes ? numberContainers(root) : null);
    output.setUint32At(HEADER.root, values.writeContainer(root));
  }
  return output.toBytes();
}

/** All the names of fields and all the texts of a document, in the order of the file. */
function textsOf(root: BymlContainer | null): { readonly names: readonly string[]; readonly texts: readonly string[] } {
  const names = new Set<string>();
  const texts = new Set<string>();
  const visit = (value: BymlValue): void => {
    if (typeof value === "string") {
      texts.add(value);
    } else if (value.kind === "array") {
      value.items.forEach(visit);
    } else if (value.kind === "hash") {
      value.entries.forEach((field, name) => {
        names.add(name);
        visit(field);
      });
    }
  };
  if (root !== null) {
    visit(root);
  }
  return { names: [...names].sort(compareUtf8), texts: [...texts].sort(compareUtf8) };
}

function placesOf(texts: readonly string[]): TextPlaces {
  return new Map(texts.map((text, index) => [text, index]));
}
