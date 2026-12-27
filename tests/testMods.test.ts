/**
 * Checks the small mods of the folder tests/mods, which the other tests use. A new mod needs no new test.
 * Each one must be valid. When the files of the game are there, it must also apply to them without an error. When a
 * package (.bnzmap) and a patch (.bnzon) have the same name, the package must hold this patch.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../core/bnzon/patchTypes.ts";
import { testOnGame } from "./support/gameFiles.ts";

const modsFolder = resolve(dirname(fileURLToPath(import.meta.url)), "mods");
const mods = readdirSync(modsFolder).filter((name) => name.endsWith(".bnzon") || name.endsWith(".bnzmap"));

function readMod(name: string): BnzonPatch {
  const path = join(modsFolder, name);
  return name.endsWith(".bnzmap") ? readBnzmap(readFileSync(path)).patch : parseBnzon(readFileSync(path, "utf-8"));
}

test("the folder holds at least one mod", () => {
  assert.ok(mods.length > 0);
});

for (const name of mods) {
  test(`${name} is valid`, () => {
    readMod(name);
  });
  if (name.endsWith(".bnzmap")) {
    const patchName = name.replace(/\.bnzmap$/, ".bnzon");
    if (existsSync(join(modsFolder, patchName))) {
      test(`${name} holds exactly ${patchName}`, () => {
        const packed = readBnzmap(readFileSync(join(modsFolder, name))).patchText;
        assert.equal(packed, readFileSync(join(modsFolder, patchName), "utf-8"));
      });
    }
  }
  testOnGame(`${name} applies to the game files`, ({ romfs }) => {
    const result = applyBnzonPatch(readMod(name), romfs);
    assert.ok(result.files.size > 0, "a patch must change at least one file");
  });
}
