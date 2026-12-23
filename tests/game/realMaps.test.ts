/**
 * Round trips on the user's real game maps.
 *
 * For each map archive: rewriting the SARC archive must give the same bytes, and the BYML document inside must keep
 * exactly the same content. Writing it twice must give the same bytes (the writer has no hidden randomness).
 *
 * By default a few maps are checked, chosen for being large or different (about 10 seconds). Set
 * BNZ_ALL_MAPS=1 to check all 234 maps (about 2 minutes). Without a game installation, these tests are skipped
 * and say why.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";
import { isStrictlySorted, readBymlTables } from "../support/bymlTables.ts";

/**
 * The maps checked by default: the largest shared map (Lake), the map our mods change (Race), a city map, and a small
 * challenge map that the game's own writer does not lay out like ours.
 */
const DEFAULT_MAPS = ["RaceLevelStage", "LakeLevelStage", "CityLevelStage", "AppearLavaStage"];
/** The data alignment of the game's map archives. */
const MAP_ARCHIVE_ALIGNMENT = 0x80;

const configured = openConfiguredRomfs();

function selectedMapPaths(): string[] {
  if ("skipReason" in configured) {
    return [];
  }
  if (process.env["BNZ_ALL_MAPS"] === "1") {
    return configured.romfs
      .listPaths()
      .filter((path) => path.startsWith("StageData/") && path.endsWith(".alsarc.zs"));
  }
  return DEFAULT_MAPS.map((name) => `StageData/${name}.alsarc.zs`);
}

if ("skipReason" in configured) {
  test("round trips on the real game maps", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;
  for (const path of selectedMapPaths()) {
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
        // The game's own tables are sorted with our order, and so are ours: this checks the order itself.
        const gameTables = readBymlTables(data);
        const ourTables = readBymlTables(first);
        assert.ok(isStrictlySorted(gameTables.keys) && isStrictlySorted(gameTables.strings), `${name}: game tables`);
        assert.deepEqual(ourTables, gameTables, `${name}: our tables must hold the game's strings in the game's order`);
      }
    });
  }
}
