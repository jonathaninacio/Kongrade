/**
 * Checks that the maps of the game are written back exactly as they were read. It reads the archive of every map and
 * the documents inside, writes them again, and counts the ones that are the same. It reads the game of the user.
 * node tools/measureRoundTrip.ts
 */

import { isDeepStrictEqual } from "node:util";
import { readByml } from "../core/formats/byml/bymlReader.ts";
import { writeByml } from "../core/formats/byml/bymlWriter.ts";
import { readSarc, writeSarc } from "../core/formats/sarc.ts";
import { openInstalledGame } from "./support/installedGame.ts";

/**
 * What a document is after it is read and written again. "shared" is a document where the identical parts are written
 * once.
 */
type RoundTrip = "same bytes, shared" | "same bytes, not shared" | "same content" | "another content";

const DIFFERENCES_SHOWN = 15;
/** The files of an archive start at a multiple of one of these numbers. */
const ALIGNMENTS = [0x2000, 0x80, 4] as const;

function roundTripOf(data: Uint8Array): RoundTrip {
  const { root, endianness, version } = readByml(data);
  const shared = writeByml(root, { endianness, version, shareIdenticalNodes: true });
  if (Buffer.compare(shared, data) === 0) {
    return "same bytes, shared";
  }
  if (Buffer.compare(writeByml(root, { endianness, version }), data) === 0) {
    return "same bytes, not shared";
  }
  return isDeepStrictEqual(readByml(shared).root, root) ? "same content" : "another content";
}

function isArchiveWrittenBack(data: Uint8Array): boolean {
  const { files, hashMultiplier } = readSarc(data);
  const startOfFiles = new DataView(data.buffer, data.byteOffset).getUint32(0x0c, true);
  const alignment = ALIGNMENTS.find((candidate) => startOfFiles % candidate === 0) ?? 4;
  return Buffer.compare(writeSarc(files, hashMultiplier, alignment), data) === 0;
}

const { romfs } = openInstalledGame();
const started = performance.now();
const maps = romfs.listPaths().filter((path) => path.startsWith("StageData/") && path.endsWith(".alsarc.zs"));
const differentArchives: string[] = [];
const documents: { readonly path: string; readonly result: RoundTrip }[] = [];
for (const path of maps) {
  const data = romfs.readFile(path);
  if (!isArchiveWrittenBack(data)) {
    differentArchives.push(path);
  }
  const members = [...readSarc(data).files].filter(([name]) => name.endsWith(".byml"));
  documents.push(...members.map(([name, member]) => ({ path: `${path}/${name}`, result: roundTripOf(member) })));
}
console.log(`${maps.length} archives of maps, ${maps.length - differentArchives.length} written back with the same bytes.`);
console.log(`${documents.length} documents:`);
for (const [result, same] of Map.groupBy(documents, (document) => document.result)) {
  console.log(`  ${result}: ${same.length}`);
}
const differentDocuments = documents.filter(({ result }) => !result.startsWith("same bytes")).map(({ path }) => path);
[...differentArchives, ...differentDocuments].slice(0, DIFFERENCES_SHOWN).forEach((path) => console.log(`different: ${path}`));
console.log(`${((performance.now() - started) / 1000).toFixed(1)} s.`);
