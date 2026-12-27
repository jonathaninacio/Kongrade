/**
 * Reads the maps of the real game, writes them again, and compares.
 * The archive must have the same bytes. The document inside must have the same content. Written twice, it must have the
 * same bytes, so nothing is left to chance.
 * A few maps are checked, which are large or different (about 10 seconds). BNZ_ALL_MAPS=1 checks all the 234 maps
 * (about 2 minutes). Without the game, these tests are skipped, and say why.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { isStrictlySorted, readBymlTables } from "../support/bymlTables.ts";
import { testsOnGame } from "../support/gameFiles.ts";

/**
 * The maps that every run checks. "Lake" is the largest one, and "Race" is the one of the mods. The others are a city,
 * and a small map that the game itself writes in another way.
 */
const DEFAULT_MAPS = ["RaceLevelStage", "LakeLevelStage", "CityLevelStage", "AppearLavaStage"];
/** The files in the archive of a map start at a multiple of this number. */
const MAP_ARCHIVE_ALIGNMENT = 0x80;

/** The files of the maps to check. With BNZ_ALL_MAPS=1, they are all the maps of the game. */
function selectedMapPaths(romfs: RomfsReader): string[] {
  if (process.env["BNZ_ALL_MAPS"] === "1") {
    return romfs.listPaths().filter((path) => path.startsWith("StageData/") && path.endsWith(".alsarc.zs"));
  }
  return DEFAULT_MAPS.map((name) => `StageData/${name}.alsarc.zs`);
}

testsOnGame("round trips on the maps of the game", ({ romfs }) => {
  for (const path of selectedMapPaths(romfs)) {
    test(`round trip of ${path}`, () => {
      const stored = romfs.readFile(path);
      const archive = readSarc(stored);
      assert.deepEqual(
        writeSarc(archive.files, archive.hashMultiplier, MAP_ARCHIVE_ALIGNMENT),
        stored,
        "the rewritten archive must have the same bytes",
      );
      for (const [name, data] of archive.files) {
        if (!name.endsWith(".byml")) {
          continue;
        }
        const document = readByml(data);
        const options = { endianness: document.endianness, version: document.version, shareIdenticalNodes: true };
        const first = writeByml(document.root, options);
        const second = writeByml(readByml(first).root, options);
        assert.ok(isDeepStrictEqual(readByml(first).root, document.root), `${name}: the content must not change`);
        assert.deepEqual(second, first, `${name}: writing twice must give the same bytes`);
        // The tables of the game are sorted in the order that the project uses, and so are the ones that it
        // writes.
        const gameTables = readBymlTables(data);
        const ourTables = readBymlTables(first);
        assert.ok(isStrictlySorted(gameTables.keys) && isStrictlySorted(gameTables.strings), `${name}: game tables`);
        assert.deepEqual(ourTables, gameTables, `${name}: our tables must hold the game's strings in the game's order`);
      }
    });
  }
});
