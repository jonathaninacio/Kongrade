/**
 * Measures how exactly the format code rewrites the real game maps: for every map archive, it reads the archive and
 * the BYML documents inside, writes them back, and counts identical results. It reads the user's own game files.
 */

import { readSarc, writeSarc } from "../core/formats/sarc.ts";
import { readByml } from "../core/formats/byml/bymlReader.ts";
import { writeByml } from "../core/formats/byml/bymlWriter.ts";
import { openConfiguredRomfs } from "../tests/support/gameFiles.ts";
import { isDeepStrictEqual } from "node:util";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  console.log(configured.skipReason);
  process.exit(1);
}
const romfs = configured.romfs;
const mapPaths = romfs.listPaths().filter((path) => path.startsWith("StageData/") && path.endsWith(".alsarc.zs"));
let archivesIdentical = 0;
let documents = 0;
let documentsSameContent = 0;
let documentsIdenticalShared = 0;
let documentsIdenticalUnshared = 0;
const different: string[] = [];
const started = performance.now();
for (const path of mapPaths) {
  const raw = romfs.readFile(path);
  const archive = readSarc(raw);
  const dataOffset = new DataView(raw.buffer, raw.byteOffset).getUint32(0x0c, true);
  const alignment = dataOffset % 0x2000 === 0 ? 0x2000 : dataOffset % 0x80 === 0 ? 0x80 : 4;
  if (Buffer.compare(writeSarc(archive.files, archive.hashMultiplier, alignment), raw) === 0) archivesIdentical++;
  else different.push(`${path} (archive)`);
  for (const [name, data] of archive.files) {
    if (!name.endsWith(".byml")) continue;
    documents++;
    const document = readByml(data);
    const shared = writeByml(document.root, { endianness: document.endianness, version: document.version, shareIdenticalNodes: true });
    if (isDeepStrictEqual(readByml(shared).root, document.root)) documentsSameContent++;
    if (Buffer.compare(shared, data) === 0) documentsIdenticalShared++;
    else if (Buffer.compare(writeByml(document.root, { endianness: document.endianness, version: document.version }), data) === 0) documentsIdenticalUnshared++;
    else if (different.length < 15) different.push(`${path}/${name}`);
  }
}
console.log(`map archives: ${mapPaths.length}, rewritten identically: ${archivesIdentical}`);
console.log(`BYML documents: ${documents}, same content after a round trip: ${documentsSameContent}`);
console.log(`identical bytes with sharing: ${documentsIdenticalShared}, identical without sharing: ${documentsIdenticalUnshared}`);
console.log(`time: ${((performance.now() - started) / 1000).toFixed(1)} s`);
console.log(different.slice(0, 15).join("\n"));
