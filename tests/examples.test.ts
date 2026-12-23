/**
 * Every patch and every package in the "examples" folder is checked automatically: adding an example needs no new test
 * code. Each one must be valid, and must apply without error to the user's game files when they are available.
 * A package (.bnzmap) next to a patch (.bnzon) of the same name must hold exactly that patch.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import type { BnzonPatch } from "../core/bnzon/bnzonTypes.ts";
import { readBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import { openConfiguredRomfs } from "./support/gameFiles.ts";

const examplesFolder = resolve(dirname(fileURLToPath(import.meta.url)), "..", "examples");
const examples = readdirSync(examplesFolder).filter((name) => name.endsWith(".bnzon") || name.endsWith(".bnzmap"));
const configured = openConfiguredRomfs();

function readExample(name: string): BnzonPatch {
  const path = join(examplesFolder, name);
  return name.endsWith(".bnzmap") ? readBnzmap(readFileSync(path)).patch : parseBnzon(readFileSync(path, "utf-8"));
}

test("the examples folder holds at least one patch", () => {
  assert.ok(examples.length > 0);
});

for (const name of examples) {
  test(`example ${name} is valid`, () => {
    readExample(name);
  });
  if (name.endsWith(".bnzmap")) {
    const patchName = name.replace(/\.bnzmap$/, ".bnzon");
    if (existsSync(join(examplesFolder, patchName))) {
      test(`example ${name} holds exactly ${patchName}`, () => {
        const packed = readBnzmap(readFileSync(join(examplesFolder, name))).patchText;
        assert.equal(packed, readFileSync(join(examplesFolder, patchName), "utf-8"));
      });
    }
  }
  if ("skipReason" in configured) {
    test(`example ${name} applies to the game files`, { skip: configured.skipReason }, () => {});
  } else {
    const romfs = configured.romfs;
    test(`example ${name} applies to the game files`, () => {
      const result = applyBnzonPatch(readExample(name), romfs);
      assert.ok(result.files.size > 0, "a patch must change at least one file");
    });
  }
}
